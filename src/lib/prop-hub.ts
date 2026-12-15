import {
  evaluateAccountRules,
  type AccountRulesEvaluation,
} from "./account-rules";
import { round2 } from "./futures-math";
import type { JournalAccount, JournalTrade } from "@/types/journal";

export type AccountLifecycleStatus =
  | "EVAL_ACTIVE"
  | "EVAL_PASSED"
  | "FUNDED_ACTIVE"
  | "BREACHED"
  | "ARCHIVED";

export type PropTxType =
  | "EVAL_FEE"
  | "RESET_FEE"
  | "ACTIVATION_FEE"
  | "SUBSCRIPTION"
  | "OTHER_EXPENSE"
  | "PAYOUT";

export type PropTxStatus =
  | "COMPLETED"
  | "REQUESTED"
  | "APPROVED"
  | "PAID"
  | "DENIED";

export interface PropFirmTransactionItem {
  id: string;
  accountId: string | null;
  firmName: string;
  txType: PropTxType;
  amountUsd: number;
  status: PropTxStatus;
  txDate: string;
  notes: string | null;
}

export const PROP_FIRM_PRESETS = [
  "Topstep",
  "Funded Family One",
  "Alpha Futures",
  "Apex Trader Funding",
  "MyFundedFutures",
  "Take Profit Trader",
  "Tradeify",
  "Bulenox",
  "Custom",
] as const;

export const LIFECYCLE_STATUS_META: Record<
  AccountLifecycleStatus,
  { label: string; shortLabel: string; tone: "cyan" | "emerald" | "teal" | "rose" | "slate" }
> = {
  EVAL_ACTIVE: {
    label: "Eval Aktif",
    shortLabel: "Eval Aktif",
    tone: "cyan",
  },
  EVAL_PASSED: {
    label: "Lulus Eval",
    shortLabel: "Lulus Eval",
    tone: "teal",
  },
  FUNDED_ACTIVE: {
    label: "Funded Aktif",
    shortLabel: "Funded",
    tone: "emerald",
  },
  BREACHED: {
    label: "Breached / Blown",
    shortLabel: "Breached",
    tone: "rose",
  },
  ARCHIVED: {
    label: "Arsip",
    shortLabel: "Arsip",
    tone: "slate",
  },
};

export const PROP_TX_TYPE_META: Record<
  PropTxType,
  { label: string; category: "EXPENSE" | "PAYOUT" }
> = {
  EVAL_FEE: { label: "Beli Eval", category: "EXPENSE" },
  RESET_FEE: { label: "Reset Akun", category: "EXPENSE" },
  ACTIVATION_FEE: { label: "Biaya Aktivasi", category: "EXPENSE" },
  SUBSCRIPTION: { label: "Langganan Bulanan", category: "EXPENSE" },
  OTHER_EXPENSE: { label: "Biaya Lainnya", category: "EXPENSE" },
  PAYOUT: { label: "Payout / Pencairan", category: "PAYOUT" },
};

export const PROP_TX_STATUS_META: Record<
  PropTxStatus,
  { label: string; tone: "emerald" | "amber" | "cyan" | "rose" | "slate" }
> = {
  COMPLETED: { label: "Tercatat", tone: "slate" },
  REQUESTED: { label: "Diajukan", tone: "amber" },
  APPROVED: { label: "Disetujui", tone: "cyan" },
  PAID: { label: "Sudah Cair", tone: "emerald" },
  DENIED: { label: "Ditolak", tone: "rose" },
};

/** Breached & archived accounts are retired: hidden from the active workspace, kept in Calendar & Prop Hub. */
export function isRetiredLifecycle(status: string | null | undefined): boolean {
  return status === "BREACHED" || status === "ARCHIVED";
}

/** Paper/Demo & Hindsight accounts are simulation/study workspaces, isolated from Prop Hub, Auto-Breach, and main Real/Prop totals. */
export function isPracticeAccount(
  account: { accountType?: string | null } | null | undefined
): boolean {
  return (
    account?.accountType === "demo" || account?.accountType === "hindsight"
  );
}

export function getAccountBadgeMeta(
  account: { accountType?: string | null; lifecycleStatus?: string | null } | null | undefined
): {
  label: string;
  shortLabel: string;
  tone: "cyan" | "emerald" | "teal" | "rose" | "slate" | "violet";
} {
  if (account?.accountType === "hindsight") {
    return {
      label: "Hindsight / Replay",
      shortLabel: "Hindsight",
      tone: "violet",
    };
  }
  if (account?.accountType === "demo") {
    return {
      label: "Paper / Demo",
      shortLabel: "Paper/Demo",
      tone: "cyan",
    };
  }
  const status = normalizeLifecycleStatus(
    account?.lifecycleStatus,
    account?.accountType
  );
  return LIFECYCLE_STATUS_META[status];
}

export function isExpenseTx(txType: PropTxType): boolean {
  return txType !== "PAYOUT";
}

export function normalizeLifecycleStatus(
  raw: string | null | undefined,
  accountType?: string | null
): AccountLifecycleStatus {
  const valid: AccountLifecycleStatus[] = [
    "EVAL_ACTIVE",
    "EVAL_PASSED",
    "FUNDED_ACTIVE",
    "BREACHED",
    "ARCHIVED",
  ];
  if (raw && valid.includes(raw as AccountLifecycleStatus)) {
    return raw as AccountLifecycleStatus;
  }
  if (accountType === "prop_funded") return "FUNDED_ACTIVE";
  return "EVAL_ACTIVE";
}

export interface MonthlyCashflowPoint {
  monthKey: string; // YYYY-MM
  label: string;
  expenses: number;
  payouts: number;
  net: number;
  cumulativeNet: number;
}

export interface PropAccountPortfolioRow {
  account: JournalAccount;
  firmName: string;
  lifecycleStatus: AccountLifecycleStatus;
  tradingNetPnl: number;
  currentBalance: number;
  tradeCount: number;
  accountExpensesUsd: number;
  accountPayoutUsd: number;
  accountPendingPayoutUsd: number;
  accountNetCashflowUsd: number;
  rulesEval: AccountRulesEvaluation;
}

export interface PropHubSummary {
  totalExpensesUsd: number;
  totalPaidPayoutUsd: number;
  pendingPayoutUsd: number;
  estimatedActiveFundedPayoutUsd: number;
  netCashflowUsd: number;
  roiPercent: number | null;
  remainingToBreakEvenUsd: number;
  isHouseMoney: boolean;
  expenseBreakdown: {
    evalFee: number;
    resetFee: number;
    activationFee: number;
    subscription: number;
    other: number;
  };
  counts: {
    totalAccounts: number;
    evalActive: number;
    evalPassed: number;
    fundedActive: number;
    breached: number;
    archived: number;
  };
  monthlySeries: MonthlyCashflowPoint[];
  accountRows: PropAccountPortfolioRow[];
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split("-").map(Number);
  if (!y || !m) return monthKey;
  const d = new Date(Date.UTC(y, m - 1, 15));
  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(d);
}

export function computePropHubSummary(
  transactions: PropFirmTransactionItem[],
  accounts: JournalAccount[],
  trades: JournalTrade[]
): PropHubSummary {
  let totalExpensesUsd = 0;
  let totalPaidPayoutUsd = 0;
  let pendingPayoutUsd = 0;

  const expenseBreakdown = {
    evalFee: 0,
    resetFee: 0,
    activationFee: 0,
    subscription: 0,
    other: 0,
  };

  const monthMap = new Map<string, { expenses: number; payouts: number }>();
  const accountExpenseMap = new Map<string, number>();
  const accountPayoutMap = new Map<string, number>();
  const accountPendingMap = new Map<string, number>();

  for (const tx of transactions) {
    const amt = Math.max(0, Number(tx.amountUsd) || 0);
    if (amt <= 0 || tx.status === "DENIED") continue;

    const d = new Date(tx.txDate);
    const monthKey = !Number.isNaN(d.getTime())
      ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`
      : "Unknown";

    const bucket = monthMap.get(monthKey) ?? { expenses: 0, payouts: 0 };

    if (tx.txType === "PAYOUT") {
      if (tx.status === "PAID") {
        totalPaidPayoutUsd = round2(totalPaidPayoutUsd + amt);
        bucket.payouts = round2(bucket.payouts + amt);
        if (tx.accountId) {
          accountPayoutMap.set(
            tx.accountId,
            round2((accountPayoutMap.get(tx.accountId) ?? 0) + amt)
          );
        }
      } else if (tx.status === "REQUESTED" || tx.status === "APPROVED") {
        pendingPayoutUsd = round2(pendingPayoutUsd + amt);
        if (tx.accountId) {
          accountPendingMap.set(
            tx.accountId,
            round2((accountPendingMap.get(tx.accountId) ?? 0) + amt)
          );
        }
      }
    } else {
      totalExpensesUsd = round2(totalExpensesUsd + amt);
      bucket.expenses = round2(bucket.expenses + amt);
      if (tx.txType === "EVAL_FEE")
        expenseBreakdown.evalFee = round2(expenseBreakdown.evalFee + amt);
      else if (tx.txType === "RESET_FEE")
        expenseBreakdown.resetFee = round2(expenseBreakdown.resetFee + amt);
      else if (tx.txType === "ACTIVATION_FEE")
        expenseBreakdown.activationFee = round2(
          expenseBreakdown.activationFee + amt
        );
      else if (tx.txType === "SUBSCRIPTION")
        expenseBreakdown.subscription = round2(
          expenseBreakdown.subscription + amt
        );
      else expenseBreakdown.other = round2(expenseBreakdown.other + amt);

      if (tx.accountId) {
        accountExpenseMap.set(
          tx.accountId,
          round2((accountExpenseMap.get(tx.accountId) ?? 0) + amt)
        );
      }
    }

    if (monthKey !== "Unknown" && (bucket.expenses > 0 || bucket.payouts > 0)) {
      monthMap.set(monthKey, bucket);
    }
  }

  const tradesByAccount = new Map<string, JournalTrade[]>();
  for (const tr of trades) {
    const arr = tradesByAccount.get(tr.accountId) ?? [];
    arr.push(tr);
    tradesByAccount.set(tr.accountId, arr);
  }

  const propAccounts = accounts.filter((acc) => !isPracticeAccount(acc));

  const counts = {
    totalAccounts: propAccounts.length,
    evalActive: 0,
    evalPassed: 0,
    fundedActive: 0,
    breached: 0,
    archived: 0,
  };

  let estimatedActiveFundedPayoutUsd = 0;

  const accountRows: PropAccountPortfolioRow[] = propAccounts.map((acc) => {
    const accTrades = tradesByAccount.get(acc.id) ?? [];
    const rulesEval = evaluateAccountRules(
      accTrades.map((t) => ({
        entryTime: t.entryTime,
        exitTime: t.exitTime,
        netPnl: t.netPnl,
        status: t.status,
      })),
      acc.initialBalance,
      acc.rules
    );

    const lifecycleStatus = normalizeLifecycleStatus(
      acc.lifecycleStatus,
      acc.accountType
    );

    if (lifecycleStatus === "EVAL_ACTIVE") counts.evalActive++;
    else if (lifecycleStatus === "EVAL_PASSED") counts.evalPassed++;
    else if (lifecycleStatus === "FUNDED_ACTIVE") counts.fundedActive++;
    else if (lifecycleStatus === "BREACHED") counts.breached++;
    else counts.archived++;

    if (lifecycleStatus === "FUNDED_ACTIVE") {
      estimatedActiveFundedPayoutUsd = round2(
        estimatedActiveFundedPayoutUsd + Math.max(0, rulesEval.estimatedPayoutUsd)
      );
    }

    const accountExpensesUsd = accountExpenseMap.get(acc.id) ?? 0;
    const accountPayoutUsd = accountPayoutMap.get(acc.id) ?? 0;
    const accountPendingPayoutUsd = accountPendingMap.get(acc.id) ?? 0;

    return {
      account: acc,
      firmName: acc.firmName?.trim() || "Custom",
      lifecycleStatus,
      tradingNetPnl: rulesEval.totalNetPnl,
      currentBalance: round2(acc.initialBalance + rulesEval.totalNetPnl),
      tradeCount: accTrades.length,
      accountExpensesUsd,
      accountPayoutUsd,
      accountPendingPayoutUsd,
      accountNetCashflowUsd: round2(accountPayoutUsd - accountExpensesUsd),
      rulesEval,
    };
  });

  const sortedMonths = Array.from(monthMap.keys()).sort();
  let cumulativeNet = 0;
  const monthlySeries: MonthlyCashflowPoint[] = sortedMonths.map((monthKey) => {
    const m = monthMap.get(monthKey)!;
    const net = round2(m.payouts - m.expenses);
    cumulativeNet = round2(cumulativeNet + net);
    return {
      monthKey,
      label: formatMonthLabel(monthKey),
      expenses: m.expenses,
      payouts: m.payouts,
      net,
      cumulativeNet,
    };
  });

  const netCashflowUsd = round2(totalPaidPayoutUsd - totalExpensesUsd);
  const roiPercent =
    totalExpensesUsd > 0
      ? round2((netCashflowUsd / totalExpensesUsd) * 100)
      : null;
  const remainingToBreakEvenUsd = Math.max(
    0,
    round2(totalExpensesUsd - totalPaidPayoutUsd)
  );
  const isHouseMoney = totalPaidPayoutUsd > 0 && netCashflowUsd >= 0;

  return {
    totalExpensesUsd,
    totalPaidPayoutUsd,
    pendingPayoutUsd,
    estimatedActiveFundedPayoutUsd,
    netCashflowUsd,
    roiPercent,
    remainingToBreakEvenUsd,
    isHouseMoney,
    expenseBreakdown,
    counts,
    monthlySeries,
    accountRows,
  };
}
