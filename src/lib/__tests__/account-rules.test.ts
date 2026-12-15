import { describe, expect, it } from "vitest";
import {
  DEFAULT_CUSTOM_RULES,
  buildDefaultFundedRules,
  canPromoteEvalToFunded,
  detectBreachEvent,
  evaluateAccountRules,
  shouldShowPromoteBanner,
  suggestFundedAccountName,
  type AccountRulesConfig,
} from "../account-rules";

describe("Customizable Account Rules Engine", () => {
  it("calculates dynamic adjusted profit target when Best Day violates Consistency Rule", () => {
    const rules: AccountRulesConfig = {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: true,
      consistencyMaxPercent: 50, // best day <= 50% -> max $1,500 on $3,000 target
      minTradingDaysEnabled: true,
      minTradingDays: 2,
    };

    // Day 1: +$2,000, Day 2: +$1,000 -> total $3,000 (hits base target, but best day is 66.7% > 50%!)
    // Required adjusted total = $2,000 / 0.50 = $4,000 -> remaining $1,000
    const res = evaluateAccountRules(
      [
        { entryTime: "2026-12-01T15:00:00Z", status: "WIN", netPnl: 2000 },
        { entryTime: "2026-12-02T15:00:00Z", status: "WIN", netPnl: 1000 },
      ],
      50000,
      rules
    );

    expect(res.totalNetPnl).toBe(3000);
    expect(res.bestDayProfitUsd).toBe(2000);
    expect(res.currentConsistencyPercent).toBe(66.67);
    expect(res.isConsistencyCompliant).toBe(false);
    expect(res.effectiveProfitTargetUsd).toBe(4000);
    expect(res.remainingProfitToPassUsd).toBe(1000);
    expect(res.dailyProfitCapUsd).toBe(1500);
    expect(res.overallStatus).toBe("WARNING");
  });

  it("tracks EOD Trailing Drawdown vs Intraday Trailing Drawdown and Lock Buffer", () => {
    // EOD Trailing $2,000 lock at Initial Balance ($50,000)
    const eodRules: AccountRulesConfig = {
      ...DEFAULT_CUSTOM_RULES,
      maxDrawdownEnabled: true,
      drawdownType: "EOD_TRAILING",
      maxDrawdownUsd: 2000,
      drawdownLockEnabled: true,
      drawdownLockBufferUsd: 0,
    };

    // Day 1: trade 1 +$1,500 (intraday peak 51,500), trade 2 -$1,000 (EOD equity = $50,500)
    // EOD floor moves to 50,500 - 2,000 = $48,500 (NOT $49,500!)
    // Day 2: +$2,500 -> EOD equity $53,000 -> floor locks at $50,000 (not $51,000)
    const eodRes = evaluateAccountRules(
      [
        { entryTime: "2026-12-01T14:35:00Z", status: "WIN", netPnl: 1500 },
        { entryTime: "2026-12-01T15:30:00Z", status: "LOSS", netPnl: -1000 },
        { entryTime: "2026-12-02T15:00:00Z", status: "WIN", netPnl: 2500 },
      ],
      50000,
      eodRules
    );

    expect(eodRes.breachFloorBalance).toBe(50000);
    expect(eodRes.isDrawdownLocked).toBe(true);
    expect(eodRes.isMaxDrawdownBreached).toBe(false);
    expect(eodRes.remainingDrawdownBufferUsd).toBe(3000);

    // Intraday Trailing $2,000 (Apex style lock at +$100 = $50,100)
    const intraRules: AccountRulesConfig = {
      ...eodRules,
      drawdownType: "INTRADAY_TRAILING",
      drawdownLockBufferUsd: 100,
    };

    // Trade 1 +$1,500 (peak 51,500 -> floor jumps to $49,500), Trade 2 -$2,100 (equity 49,400 <= 49,500 -> BREACHED!)
    const intraRes = evaluateAccountRules(
      [
        { entryTime: "2026-12-01T14:35:00Z", status: "WIN", netPnl: 1500 },
        { entryTime: "2026-12-01T15:30:00Z", status: "LOSS", netPnl: -2100 },
      ],
      50000,
      intraRules
    );

    expect(intraRes.breachFloorBalance).toBe(49500);
    expect(intraRes.isMaxDrawdownBreached).toBe(true);
    expect(intraRes.overallStatus).toBe("BREACHED");
  });

  it("enforces qualifying trading days with minimum profit per day and marks PASSED when all enabled rules pass", () => {
    const rules: AccountRulesConfig = {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: true,
      consistencyMaxPercent: 50,
      maxDrawdownEnabled: true,
      drawdownType: "STATIC",
      maxDrawdownUsd: 2000,
      minTradingDaysEnabled: true,
      minTradingDays: 3,
      minQualifyingDayProfitEnabled: true,
      minQualifyingDayProfitUsd: 150,
    };

    // 3 trading days, all >= $150, best day = $1,400 / $3,100 = 45.16% <= 50%
    const res = evaluateAccountRules(
      [
        { entryTime: "2026-12-01T15:00:00Z", status: "WIN", netPnl: 1400 },
        { entryTime: "2026-12-02T15:00:00Z", status: "WIN", netPnl: 1200 },
        { entryTime: "2026-12-03T15:00:00Z", status: "WIN", netPnl: 500 },
      ],
      50000,
      rules
    );

    expect(res.qualifyingTradingDays).toBe(3);
    expect(res.minTradingDaysMet).toBe(true);
    expect(res.isConsistencyCompliant).toBe(true);
    expect(res.breachFloorBalance).toBe(48000); // static
    expect(res.overallStatus).toBe("PASSED");
  });

  it("ignores disabled rules cleanly when toggled OFF", () => {
    const res = evaluateAccountRules(
      [{ entryTime: "2026-12-01T15:00:00Z", status: "LOSS", netPnl: -5000 }],
      50000,
      DEFAULT_CUSTOM_RULES // everything OFF
    );

    expect(res.hasAnyRuleEnabled).toBe(false);
    expect(res.checklist).toHaveLength(0);
    expect(res.isMaxDrawdownBreached).toBe(false);
    expect(res.overallStatus).toBe("ACTIVE");
  });

  it("suggests clean Funded account names and builds Funded rules from Eval rules", () => {
    expect(suggestFundedAccountName("Topstep 50K Combine")).toBe(
      "Topstep 50K Funded"
    );
    expect(suggestFundedAccountName("25k FFO")).toBe("25k FFO — Funded");
    expect(suggestFundedAccountName("Funded Family One 50K Prime")).toBe(
      "Funded Family One 50K Prime — Funded"
    );
    expect(suggestFundedAccountName("50K Eval Alpha")).toBe("50K Funded Alpha");

    const evalRules: AccountRulesConfig = {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: true,
      consistencyMaxPercent: 40,
      maxDrawdownEnabled: true,
      drawdownType: "EOD_TRAILING",
      maxDrawdownUsd: 2000,
      dailyLossEnabled: true,
      dailyLossLimitUsd: 1000,
      minTradingDaysEnabled: true,
      minTradingDays: 3,
      maxTradingDaysEnabled: true,
      maxTradingDays: 30,
      profitSplitPercent: 80,
    };

    const fundedRules = buildDefaultFundedRules(evalRules);
    expect(fundedRules.profitTargetEnabled).toBe(false);
    expect(fundedRules.consistencyEnabled).toBe(false);
    expect(fundedRules.consistencyMaxPercent).toBe(40);
    expect(fundedRules.minTradingDaysEnabled).toBe(false);
    expect(fundedRules.maxTradingDaysEnabled).toBe(false);
    expect(fundedRules.maxDrawdownEnabled).toBe(true);
    expect(fundedRules.maxDrawdownUsd).toBe(2000);
    expect(fundedRules.dailyLossEnabled).toBe(true);
    expect(fundedRules.profitSplitPercent).toBe(80);
  });

  it("pinpoints the exact NY trading day and reason of an intraday trailing breach", () => {
    const rules: AccountRulesConfig = {
      ...DEFAULT_CUSTOM_RULES,
      maxDrawdownEnabled: true,
      drawdownType: "INTRADAY_TRAILING",
      maxDrawdownUsd: 1000,
      drawdownLockEnabled: true,
      drawdownLockBufferUsd: 0,
    };

    const info = detectBreachEvent(
      [
        { entryTime: "2026-12-10T15:00:00Z", status: "WIN", netPnl: 600 },
        { entryTime: "2026-12-11T15:00:00Z", status: "LOSS", netPnl: -500 },
        // Breach trade: equity 24,000 <= floor 24,600 on Dec 14 (NY)
        { entryTime: "2026-12-14T15:30:00Z", status: "LOSS", netPnl: -1100 },
        { entryTime: "2026-12-14T16:30:00Z", status: "LOSS", netPnl: -50 },
      ],
      25000,
      rules
    );

    expect(info.breached).toBe(true);
    expect(info.isManual).toBe(false);
    expect(info.breachNyDate).toBe("2026-12-14");
    expect(info.reason).toContain("Loss Breach");

    const healthy = detectBreachEvent(
      [{ entryTime: "2026-12-10T15:00:00Z", status: "WIN", netPnl: 300 }],
      25000,
      rules
    );
    expect(healthy.breached).toBe(false);

    const manual = detectBreachEvent(
      [{ entryTime: "2026-12-10T15:00:00Z", status: "WIN", netPnl: 300 }],
      25000,
      rules,
      { assumeBreached: true }
    );
    expect(manual.breached).toBe(true);
    expect(manual.isManual).toBe(true);
    expect(manual.breachNyDate).toBe("2026-12-10");
  });

  it("checks eval-to-funded promotion eligibility accurately", () => {
    const passedEval = { overallStatus: "PASSED" as const };
    const activeEval = { overallStatus: "ACTIVE" as const };

    expect(
      canPromoteEvalToFunded(
        { accountType: "prop_eval", lifecycleStatus: "EVAL_ACTIVE" },
        passedEval
      )
    ).toBe(true);
    expect(
      shouldShowPromoteBanner(
        { accountType: "prop_eval", lifecycleStatus: "EVAL_ACTIVE" },
        passedEval
      )
    ).toBe(true);

    // Already marked EVAL_PASSED: still allowed via secondary button, but hero banner retires
    expect(
      canPromoteEvalToFunded(
        { accountType: "prop_eval", lifecycleStatus: "EVAL_PASSED" },
        passedEval
      )
    ).toBe(true);
    expect(
      shouldShowPromoteBanner(
        { accountType: "prop_eval", lifecycleStatus: "EVAL_PASSED" },
        passedEval
      )
    ).toBe(false);

    // Not eligible if already funded or not yet passed
    expect(
      canPromoteEvalToFunded(
        { accountType: "prop_funded", lifecycleStatus: "FUNDED_ACTIVE" },
        passedEval
      )
    ).toBe(false);
    expect(
      canPromoteEvalToFunded(
        { accountType: "prop_eval", lifecycleStatus: "EVAL_ACTIVE" },
        activeEval
      )
    ).toBe(false);
    expect(
      canPromoteEvalToFunded(
        { accountType: "demo", lifecycleStatus: "EVAL_ACTIVE" },
        passedEval
      )
    ).toBe(false);
    expect(
      canPromoteEvalToFunded(
        { accountType: "hindsight", lifecycleStatus: "EVAL_ACTIVE" },
        passedEval
      )
    ).toBe(false);
  });
});
