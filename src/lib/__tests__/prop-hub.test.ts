import { describe, expect, it } from "vitest";
import { DEFAULT_CUSTOM_RULES } from "../account-rules";
import {
  computePropHubSummary,
  getAccountBadgeMeta,
  isPracticeAccount,
  type PropFirmTransactionItem,
} from "../prop-hub";
import type { JournalAccount, JournalTrade } from "@/types/journal";

const mockAccounts: JournalAccount[] = [
  {
    id: "acc-eval",
    name: "50K Eval #1",
    firmName: "Topstep",
    accountType: "prop_eval",
    lifecycleStatus: "EVAL_ACTIVE",
    initialBalance: 50000,
    dailyLossLimit: 1000,
    maxDrawdownLimit: 2000,
    profitTarget: 3000,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      profitSplitPercent: 90,
    },
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
  },
  {
    id: "acc-funded",
    name: "50K Funded XFA",
    firmName: "Topstep",
    accountType: "prop_funded",
    lifecycleStatus: "FUNDED_ACTIVE",
    initialBalance: 50000,
    dailyLossLimit: 1000,
    maxDrawdownLimit: 2000,
    profitTarget: null,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      maxDrawdownEnabled: true,
      maxDrawdownUsd: 2000,
      profitSplitPercent: 80,
    },
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
  },
];

const mockTrades: JournalTrade[] = [
  {
    id: "tr-1",
    accountId: "acc-funded",
    playbookId: null,
    symbol: "MNQ",
    direction: "LONG",
    status: "WIN",
    entryTime: "2026-12-08T14:40:00Z",
    exitTime: "2026-12-08T15:00:00Z",
    nySession: "NY_AM",
    contracts: 5,
    entryPrice: 21500,
    exitPrice: 21600,
    stopLoss: 21450,
    takeProfit: 21600,
    pointsCaptured: 100,
    ticksCaptured: 400,
    grossPnl: 1000,
    commissions: 0,
    netPnl: 1000,
    initialRiskUsd: 500,
    rMultiple: 2,
    setupGrade: "A",
    checkedRules: [],
    followedPlan: true,
    emotionState: "Calm",
    notes: null,
    tagIds: [],
    screenshots: [],
  },
];

describe("computePropHubSummary", () => {
  it("calculates net cashflow, ROI, BEP, pending payouts, and house money status accurately", () => {
    const txs: PropFirmTransactionItem[] = [
      {
        id: "tx-1",
        accountId: "acc-eval",
        firmName: "Topstep",
        txType: "EVAL_FEE",
        amountUsd: 49,
        status: "COMPLETED",
        txDate: "2026-11-10T10:00:00Z",
        notes: "Promo eval",
      },
      {
        id: "tx-2",
        accountId: "acc-eval",
        firmName: "Topstep",
        txType: "RESET_FEE",
        amountUsd: 49,
        status: "COMPLETED",
        txDate: "2026-11-20T10:00:00Z",
        notes: null,
      },
      {
        id: "tx-3",
        accountId: "acc-funded",
        firmName: "Topstep",
        txType: "ACTIVATION_FEE",
        amountUsd: 149,
        status: "COMPLETED",
        txDate: "2026-12-01T10:00:00Z",
        notes: null,
      },
      {
        id: "tx-4",
        accountId: "acc-funded",
        firmName: "Topstep",
        txType: "PAYOUT",
        amountUsd: 1000,
        status: "PAID",
        txDate: "2026-12-09T10:00:00Z",
        notes: "Payout #1 via Rise",
      },
      {
        id: "tx-5",
        accountId: "acc-funded",
        firmName: "Topstep",
        txType: "PAYOUT",
        amountUsd: 400,
        status: "REQUESTED",
        txDate: "2026-12-10T10:00:00Z",
        notes: "Pending review",
      },
      {
        id: "tx-6",
        accountId: null,
        firmName: "Apex",
        txType: "PAYOUT",
        amountUsd: 500,
        status: "DENIED",
        txDate: "2026-12-05T10:00:00Z",
        notes: "Ignored in totals",
      },
    ];

    const summary = computePropHubSummary(txs, mockAccounts, mockTrades);

    expect(summary.totalExpensesUsd).toBe(247);
    expect(summary.totalPaidPayoutUsd).toBe(1000);
    expect(summary.pendingPayoutUsd).toBe(400);
    expect(summary.netCashflowUsd).toBe(753);
    expect(summary.remainingToBreakEvenUsd).toBe(0);
    expect(summary.isHouseMoney).toBe(true);
    expect(summary.roiPercent).toBeCloseTo(304.86, 1);
    expect(summary.estimatedActiveFundedPayoutUsd).toBe(800); // 80% of $1,000 funded profit
    expect(summary.monthlySeries).toHaveLength(2);
    expect(summary.monthlySeries[0]).toMatchObject({
      monthKey: "2026-11",
      expenses: 98,
      payouts: 0,
      net: -98,
      cumulativeNet: -98,
    });
    expect(summary.monthlySeries[1]).toMatchObject({
      monthKey: "2026-12",
      expenses: 149,
      payouts: 1000,
      net: 851,
      cumulativeNet: 753,
    });
  });

  it("tracks remaining amount to break-even when expenses exceed payouts", () => {
    const txs: PropFirmTransactionItem[] = [
      {
        id: "tx-a",
        accountId: null,
        firmName: "Funded Family One",
        txType: "EVAL_FEE",
        amountUsd: 150,
        status: "COMPLETED",
        txDate: "2026-12-02T10:00:00Z",
        notes: null,
      },
    ];

    const summary = computePropHubSummary(txs, mockAccounts, []);
    expect(summary.netCashflowUsd).toBe(-150);
    expect(summary.remainingToBreakEvenUsd).toBe(150);
    expect(summary.isHouseMoney).toBe(false);
    expect(summary.roiPercent).toBe(-100);
  });

  it("excludes demo and hindsight practice accounts from Prop Hub portfolio counts and cashflow rows", () => {
    const withPractice: JournalAccount[] = [
      ...mockAccounts,
      {
        id: "acc-demo",
        name: "Paper / Demo",
        firmName: null,
        accountType: "demo",
        lifecycleStatus: "EVAL_ACTIVE",
        initialBalance: 50000,
        dailyLossLimit: null,
        maxDrawdownLimit: null,
        profitTarget: null,
        rules: DEFAULT_CUSTOM_RULES,
        defaultSymbol: "MNQ",
        defaultFeePerSide: 0.62,
      },
      {
        id: "acc-hindsight",
        name: "Hindsight / Replay",
        firmName: null,
        accountType: "hindsight",
        lifecycleStatus: "EVAL_ACTIVE",
        initialBalance: 50000,
        dailyLossLimit: null,
        maxDrawdownLimit: null,
        profitTarget: null,
        rules: DEFAULT_CUSTOM_RULES,
        defaultSymbol: "MNQ",
        defaultFeePerSide: 0,
      },
    ];

    expect(isPracticeAccount(withPractice[2])).toBe(true);
    expect(isPracticeAccount(withPractice[3])).toBe(true);
    expect(isPracticeAccount(withPractice[0])).toBe(false);

    expect(getAccountBadgeMeta(withPractice[2]).shortLabel).toBe("Paper/Demo");
    expect(getAccountBadgeMeta(withPractice[3]).shortLabel).toBe("Hindsight");

    const summary = computePropHubSummary([], withPractice, []);
    expect(summary.counts.totalAccounts).toBe(2);
    expect(summary.counts.evalActive).toBe(1);
    expect(summary.counts.fundedActive).toBe(1);
    expect(summary.accountRows.map((r) => r.account.id)).toEqual([
      "acc-eval",
      "acc-funded",
    ]);
  });
});
