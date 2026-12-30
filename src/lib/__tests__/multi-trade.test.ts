import { describe, expect, it } from "vitest";
import { computeAnalyticsSummary } from "../futures-math";
import {
  parseNetCents,
  resultTime,
  splitResults,
  pasteAmounts,
  summarizeResults,
  MAX_NET_CENTS,
} from "../multi-trade";
import {
  batchFields,
  resolveDirections,
  centsSchema,
  isNetRecord,
  netFields,
} from "../net-trade-record";

describe("Multi Trade", () => {
  it("keeps a mixed setup intact when pasting amounts or appending rows", () => {
    const rows = pasteAmounts(
      [
        { direction: "LONG", time: "09:57", amount: "" },
        { direction: "SHORT", time: "10:08", amount: "" },
      ],
      0,
      ["-50", "+120", "-22"],
    );
    expect(rows.map((r) => r.direction)).toEqual(["LONG", "SHORT", "SHORT"]);
    expect(rows.map((r) => r.time)).toEqual(["09:57", "10:08", ""]);
    expect(summarizeResults(rows).total).toBe(48);
  });
  it("validates direction per entry while supporting the old shared field", () => {
    const trade = { cents: 123, entryTime: "2026-12-28T14:30:00.000Z" };
    const mixed = batchFields.results.parse([
      { ...trade, direction: "LONG" },
      { ...trade, direction: "SHORT" },
    ]);
    expect(resolveDirections(mixed)?.map((t) => t.direction)).toEqual([
      "LONG",
      "SHORT",
    ]);
    expect(
      resolveDirections([trade, trade], "SHORT")?.map((t) => t.direction),
    ).toEqual(["SHORT", "SHORT"]);
    expect(resolveDirections([trade, trade])).toBeNull();
    expect(
      batchFields.results.safeParse([trade, { ...trade, direction: "invalid" }])
        .success,
    ).toBe(false);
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
