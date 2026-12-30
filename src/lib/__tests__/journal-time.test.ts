import { describe, expect, it } from "vitest";
import { defaultJournalZone, journalTime } from "../journal-time";
import { computeAnalyticsSummary } from "../futures-math";
import { parseBrokerCsv } from "../csv-importers";
import { newFills } from "../account-fills";
import type { JournalTrade } from "@/types/journal";

describe("journal reporting date", () => {
  it("retains the CSV morning in WIB without moving the fill or changing its NY session", () => {
    const csv = [
      '"Time","Market","Side","Quantity","Price","Fees","Net P&L"',
      '"Dec 30, 2026, 08:12 AM",MNQH7,Sell,5,20005.75,$3.10,+$54.40',
      '"Dec 30, 2026, 08:07 AM",MNQH7,Buy,5,20000.00,$3.10,-$3.10',
    ].join("\n");
    const { trades } = parseBrokerCsv(csv, "AUTO", undefined, undefined, {
      zone: "WIB",
      accountId: "a",
    });
    expect(trades[0]).toMatchObject({
      entryTime: "2026-12-30T01:07:00.000Z",
      nySession: "ASIA",
      netPnl: 51.3,
    });
    const rows = trades.map((t) => ({
      ...t,
      accountId: "a",
      id: "t",
      followedPlan: true,
      rMultiple: null,
    }));
    const wib = computeAnalyticsSummary(
      rows,
      25000,
      journalTime("WIB").dateKey,
    );
    const et = computeAnalyticsSummary(rows, 25000, journalTime("ET").dateKey);
    expect(wib.dailyCalendar["2026-12-30"]).toMatchObject({
      trades: 1,
      netPnl: 51.3,
    });
    expect(et.dailyCalendar["2026-12-29"]).toMatchObject({
      trades: 1,
      netPnl: 51.3,
    });
    expect(wib.netPnl).toBe(et.netPnl);
    expect(newFills(trades, rows as unknown as JournalTrade[], "a")).toEqual(
      [],
    );
  });
  it("keeps the four shifted entries together with the rest of the CSV day", () => {
    const rows = [40, 30, 20, 10, -8, 18, -50, -150, -60, 10, 740].map(
      (netPnl, i) => ({
        id: String(i),
        entryTime: i < 4 ? "2026-12-30T01:07:00Z" : "2026-12-30T11:02:00Z",
        symbol: "MNQ",
        direction: "LONG",
        status: netPnl > 0 ? "WIN" : "LOSS",
        nySession: "ASIA",
        netPnl,
        grossPnl: netPnl,
        commissions: 0,
        rMultiple: null,
        followedPlan: true,
      }),
    );
    expect(
      computeAnalyticsSummary(rows, 0, journalTime("WIB").dateKey)
        .dailyCalendar,
    ).toMatchObject({ "2026-12-30": { trades: 11, netPnl: 600 } });
    expect(computeAnalyticsSummary(rows).dailyCalendar).toMatchObject({
      "2026-12-29": { trades: 4, netPnl: 100 },
      "2026-12-30": { trades: 7, netPnl: 500 },
    });
  });
  it("uses calendar dates through DST and year boundaries", () => {
    const et = journalTime("ET").dateKey;
    expect(et("2026-07-01T04:30Z")).toBe("2026-07-01");
    expect(et("2026-01-01T04:30Z")).toBe("2025-12-31");
    expect(journalTime("WIB").dateKey("2026-12-31T17:00Z")).toBe("2027-01-01");
  });
  it("uses the remembered CSV source and falls back to ET for mixed zones or manual journals", () => {
    const row = { accountId: "a", externalHash: "fills_imp_a_1" };
    expect(defaultJournalZone([row], {})).toBe("WIB");
    expect(defaultJournalZone([row], { a: "WITA" })).toBe("WITA");
    expect(
      defaultJournalZone([row, { ...row, accountId: "b" }], { b: "UTC" }),
    ).toBe("ET");
    expect(defaultJournalZone([{ ...row, externalHash: null }], {})).toBe("ET");
  });
});
