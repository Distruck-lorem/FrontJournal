import { describe, expect, it } from "vitest";
import {
  calculatePositionSize,
  calculateTradeMetrics,
  classifyNySession,
  computeAnalyticsSummary,
} from "../futures-math";

describe("NASDAQ Futures Math Engine", () => {
  it("calculates MNQ Long PnL ($2/pt, $0.50/tick) and R-Multiple accurately", () => {
    const res = calculateTradeMetrics({
      symbol: "MNQZ6",
      direction: "LONG",
      contracts: 5,
      entryPrice: 21450.25,
      exitPrice: 21475.25, // +25 points = 100 ticks
      stopLoss: 21437.75, // 12.5 points risk
      feePerSide: 0.62, // 5 * 0.62 * 2 = $6.20 round turn
    });

    expect(res.normalizedSymbol).toBe("MNQ");
    expect(res.status).toBe("WIN");
    expect(res.pointsCaptured).toBe(25);
    expect(res.ticksCaptured).toBe(100);
    // Gross: 25 * 5 * $2 = $250
    expect(res.grossPnl).toBe(250);
    expect(res.commissions).toBe(6.2);
    expect(res.netPnl).toBe(243.8);
    // Initial risk: 12.5 * 5 * $2 + $6.20 = 125 + 6.20 = 131.20
    expect(res.initialRiskUsd).toBe(131.2);
    expect(res.rMultiple).toBeCloseTo(243.8 / 131.2, 2);
  });

  it("calculates NQ Short PnL ($20/pt, $5/tick) accurately", () => {
    const res = calculateTradeMetrics({
      symbol: "NQH27",
      direction: "SHORT",
      contracts: 2,
      entryPrice: 21500.0,
      exitPrice: 21515.5, // -15.5 points loss
      stopLoss: 21515.0,
      feePerSide: 2.1, // 2 * 2.1 * 2 = $8.40
    });

    expect(res.normalizedSymbol).toBe("NQ");
    expect(res.status).toBe("LOSS");
    expect(res.pointsCaptured).toBe(-15.5);
    expect(res.ticksCaptured).toBe(-62);
    expect(res.grossPnl).toBe(-620);
    expect(res.commissions).toBe(8.4);
    expect(res.netPnl).toBe(-628.4);
  });

  it("recommends MNQ contracts automatically when risk budget is too small for 1 full NQ", () => {
    // $50,000 account, 0.5% risk = $250 budget, 20 points SL
    // 1 NQ costs 20 * $20 + $4.20 = $404.20 (> $250 -> 0 NQ)
    // 1 MNQ costs 20 * $2 + $1.24 = $41.24 -> floor(250 / 41.24) = 6 MNQ ($247.44 risk)
    const sizing = calculatePositionSize({
      accountBalance: 50000,
      riskMode: "PERCENT",
      riskValue: 0.5,
      symbol: "NQ",
      direction: "LONG",
      entryPrice: 21400,
      stopLossPoints: 20,
    });

    expect(sizing.riskBudgetUsd).toBe(250);
    expect(sizing.nqComparison.maxContracts).toBe(0);
    expect(sizing.mnqComparison.maxContracts).toBe(6);
    expect(sizing.recommendedSymbol).toBe("MNQ");
    expect(sizing.recommendedContracts).toBe(6);
    expect(sizing.targets[1].rMultiple).toBe(2);
    expect(sizing.targets[1].targetPrice).toBe(21440);
  });

  it("classifies WIB timestamps into accurate New York Sessions across EST and EDT", () => {
    // Winter (EST = UTC-5): 09:45 ET = 14:45 UTC = 21:45 WIB
    expect(classifyNySession("2026-12-10T14:45:00Z")).toBe("NY_AM");
    // Summer (EDT = UTC-4): 09:45 ET = 13:45 UTC = 20:45 WIB
    expect(classifyNySession("2026-07-15T13:45:00Z")).toBe("NY_AM");
    // 08:30 ET Macro news in Winter = 13:30 UTC
    expect(classifyNySession("2026-12-10T13:30:00Z")).toBe("NY_PRE");
    // London Killzone 03:30 ET in Winter = 08:30 UTC
    expect(classifyNySession("2026-12-10T08:30:00Z")).toBe("LONDON");
  });

  it("computes Cost of Mistakes and Equity Drawdown in analytics summary", () => {
    const summary = computeAnalyticsSummary(
      [
        {
          id: "1",
          symbol: "MNQ",
          direction: "LONG",
          status: "WIN",
          entryTime: "2026-12-08T14:45:00Z",
          nySession: "NY_AM",
          netPnl: 400,
          grossPnl: 406,
          commissions: 6,
          rMultiple: 2.0,
          followedPlan: true,
        },
        {
          id: "2",
          symbol: "MNQ",
          direction: "SHORT",
          status: "LOSS",
          entryTime: "2026-12-09T15:10:00Z",
          nySession: "NY_AM",
          netPnl: -250,
          grossPnl: -244,
          commissions: 6,
          rMultiple: -1.25,
          followedPlan: false,
          hasMistakeTag: true,
        },
      ],
      50000
    );

    expect(summary.totalTrades).toBe(2);
    expect(summary.netPnl).toBe(150);
    expect(summary.winRate).toBe(50);
    expect(summary.maxDrawdown).toBe(250);
    expect(summary.costOfMistakes).toBe(250);
    expect(summary.disciplinedNetPnl).toBe(400);
  });
});
