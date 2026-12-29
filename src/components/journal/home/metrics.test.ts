import { describe, expect, it } from "vitest";
import { dashboardStats, homeStats, nyDay } from "./metrics";
const today = nyDay(new Date("2026-03-09T12:00:00Z"));
type Status = "OPEN" | "WIN" | "LOSS" | "BREAKEVEN";
const entry = (entryTime: string, netPnl: number, status: Status) => ({
  entryTime,
  netPnl,
  status,
});
describe("Obsidian metrics", () => {
  it("uses NY entry dates across DST, with a separate comparison period", () => {
    expect(today).toBe(Date.UTC(2026, 2, 9) / 86400000);
    const result = homeStats(
      [
        entry("2026-03-10T04:00:00Z", 100, "WIN"),
        entry("2026-03-10T03:59:59Z", -0.5, "BREAKEVEN"),
        entry("2026-03-08T05:00:00Z", -10, "LOSS"),
        entry("2026-03-07T05:00:00Z", 2000, "OPEN"),
        entry("2026-03-03T05:00:00Z", 25, "WIN"),
        entry("2026-03-03T04:59:59Z", -5, "LOSS"),
        entry("2026-02-24T04:59:59Z", 10, "WIN"),
      ],
      7,
      today,
    );
    expect(result.current.values).toEqual([0, 50, 2.5, 3]);
    expect(result.previous.values).toEqual([0, 0, 0, 1]);
    expect(result.series[0]).toEqual([]);
    expect(result.series[3]).toEqual([1, 1, 1]);
  });
  it("handles no closed trades and no loss without fabricated ratios", () => {
    expect(homeStats([], 30, today).current.values).toEqual([0, null, null, 0]);
    expect(
      homeStats([entry("2020-02-29T10:00:00Z", 60, "WIN")], "all", today)
        .current.values,
    ).toEqual([0, 100, Infinity, 1]);
  });
  it("keeps the final paid total and every trade in long series", () => {
    const data = Array.from({ length: 100 }, (_, i) =>
      entry(new Date(i * 86400000).toISOString(), 1, "WIN"),
    );
    const result = homeStats(
      data,
      "all",
      today,
      data.map(() => ({ day: today, cents: 100 })),
    );
    expect(result.series[0].at(-1)).toBe(100);
    expect(result.series[3].reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe("Dashboard payout and evaluation scope", () => {
  const accounts = ["prop_eval", "prop_funded", "personal", "demo"].map(
    (accountType) => ({ id: accountType, accountType }),
  );
  const [evaluation, funded] = accounts;
  const trades = accounts.map((a) => ({
    ...entry("2026-03-09T12:00:00Z", a === evaluation ? -2000 : 130, "WIN"),
    accountId: a.id,
  }));
  const tx = {
    accountId: funded.id,
    txType: "PAYOUT" as const,
    status: "PAID" as const,
    amountUsd: 123.45,
    txDate: "2026-03-09T12:00:00Z",
  };
  it("hides all evaluation stats while retaining lifetime payouts in the goal", () => {
    const stats = dashboardStats(
      trades,
      accounts,
      [evaluation],
      [tx],
      "prop_eval",
      7,
      today,
    );
    expect(stats.evalOnly).toBe(true);
    expect(stats.current.values).toEqual([0, null, null, 0]);
    expect(stats.series).toEqual([[], [], [], []]);
    expect(stats.goalSaved).toBe(123.45);
    expect(trades).toHaveLength(4);
  });
  it("includes funded and personal performance, never eval P&L, estimates or unpaid ledger entries", () => {
    const stats = dashboardStats(
      trades,
      accounts,
      accounts.slice(0, 3),
      [
        tx,
        { ...tx, status: "REQUESTED" },
        { ...tx, status: "APPROVED" },
        { ...tx, status: "DENIED" },
        { ...tx, txType: "OTHER_EXPENSE" },
        { ...tx, accountId: "demo" },
        { ...tx, accountId: "prop_eval" },
        { ...tx, txDate: "2026-03-10T05:00:00Z" },
        { ...tx, txDate: "invalid" },
      ],
      "ALL",
      7,
      today,
    );
    expect(stats.current.values).toEqual([123.45, 100, Infinity, 2]);
    expect(stats.current.payoutCount).toBe(1);
    expect(stats.goalSaved).toBe(123.45);
  });
  it("distinguishes scoped payouts, unlinked payments and prior NY periods without rounding drift", () => {
    const payouts = [
      tx,
      { ...tx, amountUsd: 0.1 },
      { ...tx, amountUsd: 0.2 },
      { ...tx, accountId: null, amountUsd: 5 },
      { ...tx, txDate: "2026-03-03T04:59:59Z", amountUsd: 20 },
    ];
    const single = dashboardStats(
      [],
      accounts,
      [funded],
      payouts,
      funded.id,
      7,
      today,
    );
    expect(single.current.values[0]).toBe(123.75);
    expect(single.previous.values[0]).toBe(20);
    expect(single.goalSaved).toBe(148.75);
    expect(single.series[0]).toEqual([0, 123.45, 123.55, 123.75]);
    expect(
      dashboardStats([], accounts, accounts, payouts, "ALL_MAIN", "all", today)
        .current.values[0],
    ).toBe(148.75);
  });
});
