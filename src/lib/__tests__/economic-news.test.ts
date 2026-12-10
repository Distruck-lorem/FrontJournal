import { describe, expect, it } from "vitest";
import {
  buildWeeklyNewsDigest,
  computeNewsLeakageSummary,
  findNearestNewsForTrade,
  parseForexFactoryUsdEvents,
  type EconomicNewsItem,
} from "../economic-news";

describe("ForexFactory USD News Overlay & Leakage Engine", () => {
  it("filters ForexFactory JSON feed strictly to USD High (Red) and Medium (Orange) events", () => {
    const parsed = parseForexFactoryUsdEvents([
      {
        title: "CPI m/m",
        country: "USD",
        date: "2026-12-10T08:30:00-05:00",
        impact: "High",
        forecast: "0.3%",
        previous: "0.2%",
      },
      {
        title: "Unemployment Claims",
        country: "USD",
        date: "2026-12-10T08:30:00-05:00",
        impact: "Medium",
        forecast: "220K",
        previous: "224K",
      },
      {
        title: "Natural Gas Storage",
        country: "USD",
        date: "2026-12-10T10:30:00-05:00",
        impact: "Low",
      },
      {
        title: "ECB Main Refinancing Rate",
        country: "EUR",
        date: "2026-12-10T08:15:00-05:00",
        impact: "High",
      },
    ]);

    expect(parsed).toHaveLength(2);
    expect(parsed[0].title).toBe("CPI m/m");
    expect(parsed[0].impact).toBe("High");
    expect(parsed[1].title).toBe("Unemployment Claims");
    expect(parsed[1].impact).toBe("Medium");
  });

  it("matches trades within ±15m of news, prioritizing Red (High) over Orange (Medium)", () => {
    const events: EconomicNewsItem[] = [
      {
        id: "1",
        externalKey: "k1",
        title: "CPI m/m",
        country: "USD",
        impact: "High",
        eventTime: "2026-12-10T13:30:00.000Z", // 08:30 ET
        forecast: "0.3%",
        previous: "0.2%",
        source: "forexfactory",
      },
      {
        id: "2",
        externalKey: "k2",
        title: "Unemployment Claims",
        country: "USD",
        impact: "Medium",
        eventTime: "2026-12-10T13:32:00.000Z", // 08:32 ET (closer, but Medium!)
        forecast: "220K",
        previous: "224K",
        source: "forexfactory",
      },
    ];

    // Trade at 08:33 ET -> within 15m of both, must prioritize High (CPI m/m)
    const match = findNearestNewsForTrade(
      "2026-12-10T13:33:00.000Z",
      events,
      15
    );
    expect(match).not.toBeNull();
    expect(match!.event.title).toBe("CPI m/m");
    expect(match!.offsetMinutes).toBe(3);

    // Trade at 10:00 ET -> outside 15m window -> null
    const outside = findNearestNewsForTrade(
      "2026-12-10T15:00:00.000Z",
      events,
      15
    );
    expect(outside).toBeNull();
  });

  it("computes News Leakage metrics and Weekly Digest accurately", () => {
    const events: EconomicNewsItem[] = [
      {
        id: "1",
        externalKey: "k1",
        title: "CPI m/m",
        country: "USD",
        impact: "High",
        eventTime: "2026-12-10T13:30:00.000Z",
        forecast: "0.3%",
        previous: "0.2%",
        source: "forexfactory",
      },
      {
        id: "2",
        externalKey: "k2",
        title: "Prelim UoM Consumer Sentiment",
        country: "USD",
        impact: "Medium",
        eventTime: "2026-12-11T15:00:00.000Z",
        forecast: "72.0",
        previous: "71.8",
        source: "forexfactory",
      },
    ];

    const leakage = computeNewsLeakageSummary(
      [
        {
          id: "t1",
          entryTime: "2026-12-10T13:32:00.000Z", // +2m after Red CPI
          status: "LOSS",
          netPnl: -250,
        },
        {
          id: "t2",
          entryTime: "2026-12-10T15:00:00.000Z", // Clean NY AM
          status: "WIN",
          netPnl: 420,
        },
      ],
      events,
      15
    );

    expect(leakage.redNews.trades).toBe(1);
    expect(leakage.redNews.netPnl).toBe(-250);
    expect(leakage.cleanMarket.trades).toBe(1);
    expect(leakage.cleanMarket.netPnl).toBe(420);
    expect(leakage.cleanMarket.winRate).toBe(100);

    const digest = buildWeeklyNewsDigest(
      events,
      new Date("2026-12-10T10:00:00.000Z")
    );
    expect(digest.redCount).toBe(1);
    expect(digest.orangeCount).toBe(1);
    expect(digest.nextEvent?.title).toBe("CPI m/m");
  });
});
