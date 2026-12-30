import { describe, expect, it } from "vitest";
import { computeAnalyticsSummary } from "../futures-math";
import {
  parseNetCents,
  parseContracts,
  resultTime,
  splitResults,
  pasteAmounts,
  summarizeResults,
  MAX_NET_CENTS,
} from "../multi-trade";
import {
  batchFields,
  resolveResults,
  centsSchema,
  isNetRecord,
  netFields,
} from "../net-trade-record";

describe("Multi Trade", () => {
  it("keeps a mixed setup intact when pasting amounts or appending rows", () => {
    const rows = pasteAmounts(
      [
        { direction: "LONG", contracts: "2", time: "09:57", amount: "" },
        { direction: "SHORT", contracts: "5", time: "10:08", amount: "" },
      ],
      0,
      ["-50", "+120", "-22"],
    );
    expect(rows.map((r) => r.direction)).toEqual(["LONG", "SHORT", "SHORT"]);
    expect(rows.map((r) => r.contracts)).toEqual(["2", "5", "5"]);
    expect(rows.map((r) => r.time)).toEqual(["09:57", "10:08", ""]);
    expect(summarizeResults(rows).total).toBe(48);
  });
  it("keeps direction and size paired, with a fallback for legacy clients", () => {
    const trade = { cents: 123, entryTime: "2026-12-28T14:30:00.000Z" };
    const mixed = [
      { ...trade, direction: "LONG", contracts: 2 },
      { ...trade, direction: "SHORT", contracts: 5 },
    ];
    const parsed = batchFields.results.parse(mixed);
    expect(resolveResults(parsed)).toEqual(mixed);
    expect(
      resolveResults(parsed, { contracts: 3, direction: "SHORT" }),
    ).toEqual(mixed);
    expect(
      resolveResults(
        [
          { ...trade, direction: "LONG" },
          { ...trade, direction: "SHORT" },
        ],
        { contracts: 4 },
      )?.map((r) => r.contracts),
    ).toEqual([4, 4]);
    expect(
      resolveResults([trade, trade], { direction: "SHORT", contracts: 2 }),
    ).toEqual(
      [trade, trade].map((t) => ({ ...t, direction: "SHORT", contracts: 2 })),
    );
    expect(resolveResults([trade, trade], { direction: "LONG" })).toBeNull();
    expect(resolveResults([trade, trade], { contracts: 2 })).toBeNull();
    expect(
      batchFields.results.safeParse([trade, { ...trade, direction: "invalid" }])
        .success,
    ).toBe(false);
    for (const contracts of [0, -2, 1.111, 1e8]) {
      expect(
        batchFields.results.safeParse([trade, { ...trade, contracts }]).success,
      ).toBe(false);
    }
  });
  it("validates sizes without rounding, dropping minus signs or altering net P&L", () => {
    for (const value of ["", "0", "-2", "2.123", "1e2", "100000000"])
      expect(parseContracts(value)).toBeNull();
    expect(parseContracts("0,25")).toBe(0.25);
    expect(parseContracts("5")).toBe(5);
    const rows = [
      { amount: "-50", time: "", contracts: "2" },
      { amount: "120", time: "", contracts: "5" },
    ];
    expect(summarizeResults(rows).total).toBe(70);
  });
  it("keeps both trades in analytics and the calendar at the same time", () => {
    const trades = [-5000, 12000].map((cents, i) => {
      const record = netFields(cents);
      return {
        id: String(i),
        symbol: "MNQ",
        direction: "LONG",
        entryTime: "2026-12-28T14:30:00.000Z",
        nySession: "NY_AM",
        status: record.status,
        netPnl: Number(record.netPnl),
        grossPnl: Number(record.grossPnl),
        commissions: Number(record.commissions),
        rMultiple: record.rMultiple,
        followedPlan: true,
      };
    });
    const stats = computeAnalyticsSummary(trades);
    expect(stats).toMatchObject({
      totalTrades: 2,
      winCount: 1,
      lossCount: 1,
      netPnl: 70,
      maxDrawdown: 50,
    });
    expect(Object.values(stats.dailyCalendar)).toMatchObject([
      { trades: 2, wins: 1, losses: 1, netPnl: 70 },
    ]);
  });

  it("counts a loss and win separately even when entered together", () => {
    const amounts = splitResults("−50 +120")!;
    expect(
      summarizeResults(amounts.map((amount) => ({ amount, time: "" }))),
    ).toEqual({
      cents: [-5000, 12000],
      complete: true,
      total: 70,
      wins: 1,
      losses: 1,
      flat: 0,
    });
  });

  it("accepts signed USD, pasted lines and decimal commas", () => {
    expect(splitResults("-1,25,+0.25\n$-2.50;0+5")?.map(parseNetCents)).toEqual(
      [-125, 25, -250, 0, 500],
    );
    expect(parseNetCents("+$2.5")).toBe(250);
    expect(splitResults("-30\ninvalid\n50")).toBeNull();
  });

  it("rejects incomplete, ambiguous or out of range results", () => {
    for (const amount of [
      "",
      "-",
      "+",
      "--1",
      "1e2",
      "0.123",
      "1000000000000",
    ]) {
      expect(parseNetCents(amount)).toBeNull();
    }
    expect(centsSchema.safeParse(MAX_NET_CENTS + 1).success).toBe(false);
    expect(centsSchema.safeParse(2.5).success).toBe(false);
    expect(summarizeResults([{ amount: "", time: "" }]).complete).toBe(false);
  });

  it("sums in cents and keeps an explicit breakeven", () => {
    expect(
      summarizeResults(
        ["0", "-0.1", "+0.3"].map((amount) => ({ amount, time: "" })),
      ),
    ).toMatchObject({ total: 0.2, flat: 1 });
  });

  it("uses the shared ET day for optional entry times", () => {
    const base = new Date("2026-12-29T01:15:00Z");
    expect(resultTime("", base, "ET")).toEqual(base);
    expect(resultTime("09:30", base, "ET")?.toISOString()).toBe(
      "2026-12-28T14:30:00.000Z",
    );
    expect(resultTime("24:00", base, "ET")).toBeNull();
    expect(resultTime("12:60", base, "ET")).toBeNull();
  });

  it("does not deduct fees twice or treat missing prices as an open trade", () => {
    expect(netFields(-1234)).toMatchObject({
      netPnl: "-12.34",
      commissions: "0",
      status: "LOSS",
      exitPrice: null,
      rMultiple: null,
    });
    expect(netFields(0).status).toBe("BREAKEVEN");
    expect(netFields(15).status).toBe("WIN");
    expect(isNetRecord("multi:batch:01")).toBe(true);
    expect(isNetRecord(null)).toBe(false);
    expect(isNetRecord("import")).toBe(false);
  });
});
