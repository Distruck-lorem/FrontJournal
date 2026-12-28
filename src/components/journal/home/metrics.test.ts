import { describe, expect, it } from "vitest";
import { homeStats, nyDay } from "./metrics";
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
    expect(result.current.values).toEqual([14.5, 50, 2.5, 3]);
    expect(result.previous.values).toEqual([-5, 0, 0, 1]);
    expect(result.series[0]).toEqual([25, 15, 14.5]);
    expect(result.series[3]).toEqual([1, 1, 1]);
  });
  it("handles no closed trades and no loss without fabricated ratios", () => {
    expect(homeStats([], 30, today).current.values).toEqual([0, null, null, 0]);
    expect(
      homeStats([entry("2020-02-29T10:00:00Z", 60, "WIN")], "all", today)
        .current.values,
    ).toEqual([60, 100, Infinity, 1]);
  });
  it("keeps the final net and every trade in long series", () => {
    const data = Array.from({ length: 100 }, (_, i) =>
      entry(new Date(i * 86400000).toISOString(), 1, "WIN"),
    );
    const result = homeStats(data, "all", today);
    expect(result.series[0].at(-1)).toBe(100);
    expect(result.series[3].reduce((a, b) => a + b, 0)).toBe(100);
  });
});
