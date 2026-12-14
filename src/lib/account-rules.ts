import { round2 } from "./futures-math";

export type DrawdownType = "STATIC" | "EOD_TRAILING" | "INTRADAY_TRAILING";
export type DailyLossAction = "SOFT_LOCK" | "HARD_BREACH";

export interface AccountRulesConfig {
  // Pass Profit Target
  profitTargetEnabled: boolean;
  profitTargetUsd: number;

  // Consistency Rule
  consistencyEnabled: boolean;
  consistencyMaxPercent: number; // 1..100

  // Loss Breach Limit / Max Drawdown
  maxDrawdownEnabled: boolean;
  drawdownType: DrawdownType;
  maxDrawdownUsd: number;
  drawdownLockEnabled: boolean;
  drawdownLockBufferUsd: number; // e.g., 0 (Topstep/Alpha) or 100 (Apex)

  // Daily Loss Limit
  dailyLossEnabled: boolean;
  dailyLossLimitUsd: number;
  dailyLossAction: DailyLossAction;

  // Trading Days Limits
  minTradingDaysEnabled: boolean;
  minTradingDays: number;
  minQualifyingDayProfitEnabled: boolean;
  minQualifyingDayProfitUsd: number;
  maxTradingDaysEnabled: boolean;
  maxTradingDays: number;
  startDateIso?: string | null;

  // Position Size Limit & Profit Split
  maxContractsEnabled: boolean;
  maxMiniContracts: number;
  maxMicroContracts: number;
  profitSplitPercent: number;
}

export const DEFAULT_CUSTOM_RULES: AccountRulesConfig = {
  profitTargetEnabled: false,
  profitTargetUsd: 3000,

  consistencyEnabled: false,
  consistencyMaxPercent: 50,

  maxDrawdownEnabled: false,
  drawdownType: "EOD_TRAILING",
  maxDrawdownUsd: 2000,
  drawdownLockEnabled: true,
  drawdownLockBufferUsd: 0,

  dailyLossEnabled: false,
  dailyLossLimitUsd: 1000,
  dailyLossAction: "SOFT_LOCK",

  minTradingDaysEnabled: false,
  minTradingDays: 2,
  minQualifyingDayProfitEnabled: false,
  minQualifyingDayProfitUsd: 0,
  maxTradingDaysEnabled: false,
  maxTradingDays: 30,
  startDateIso: null,

  maxContractsEnabled: false,
  maxMiniContracts: 5,
  maxMicroContracts: 50,
  profitSplitPercent: 100,
};

export interface PropRuleTemplate {
  id: string;
  label: string;
  subtitle: string;
  accountType: "personal" | "prop_eval" | "prop_funded" | "demo";
  initialBalance: number;
  defaultSymbol: string;
  defaultFeePerSide: number;
  rules: AccountRulesConfig;
}

export const PROP_RULE_TEMPLATES: PropRuleTemplate[] = [
  {
    id: "custom_blank",
    label: "Custom Bebas (Semua OFF)",
    subtitle: "Akun pribadi / atur sendiri setiap rule",
    accountType: "personal",
    initialBalance: 10000,
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
    rules: { ...DEFAULT_CUSTOM_RULES },
  },
  {
    id: "topstep_50k",
    label: "Topstep 50K Combine",
    subtitle: "Target $3K • Cons 55% • EOD $2K Lock • Min 2d",
    accountType: "prop_eval",
    initialBalance: 50000,
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: true,
      consistencyMaxPercent: 55,
      maxDrawdownEnabled: true,
      drawdownType: "EOD_TRAILING",
      maxDrawdownUsd: 2000,
      drawdownLockEnabled: true,
      drawdownLockBufferUsd: 0,
      dailyLossEnabled: true,
      dailyLossLimitUsd: 1000,
      dailyLossAction: "SOFT_LOCK",
      minTradingDaysEnabled: true,
      minTradingDays: 2,
      maxContractsEnabled: true,
      maxMiniContracts: 5,
      maxMicroContracts: 50,
      profitSplitPercent: 90,
    },
  },
  {
    id: "alpha_50k_std",
    label: "Alpha Futures 50K Standard",
    subtitle: "Target $3K • Cons 50% • EOD $2K • Min 2d",
    accountType: "prop_eval",
    initialBalance: 50000,
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: true,
      consistencyMaxPercent: 50,
      maxDrawdownEnabled: true,
      drawdownType: "EOD_TRAILING",
      maxDrawdownUsd: 2000,
      drawdownLockEnabled: true,
      drawdownLockBufferUsd: 0,
      dailyLossEnabled: false,
      dailyLossLimitUsd: 1000,
      dailyLossAction: "SOFT_LOCK",
      minTradingDaysEnabled: true,
      minTradingDays: 2,
      maxContractsEnabled: true,
      maxMiniContracts: 5,
      maxMicroContracts: 50,
      profitSplitPercent: 80,
    },
  },
  {
    id: "fff_50k_prime",
    label: "Funded Family One 50K Prime",
    subtitle: "Target $3K • Cons 40% • EOD $2K • 3 Qual Days ($150+)",
    accountType: "prop_eval",
    initialBalance: 50000,
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: true,
      consistencyMaxPercent: 40,
      maxDrawdownEnabled: true,
      drawdownType: "EOD_TRAILING",
      maxDrawdownUsd: 2000,
      drawdownLockEnabled: true,
      drawdownLockBufferUsd: 0,
      dailyLossEnabled: false,
      dailyLossLimitUsd: 1000,
      dailyLossAction: "SOFT_LOCK",
      minTradingDaysEnabled: true,
      minTradingDays: 3,
      minQualifyingDayProfitEnabled: true,
      minQualifyingDayProfitUsd: 150,
      maxContractsEnabled: true,
      maxMiniContracts: 5,
      maxMicroContracts: 50,
      profitSplitPercent: 80,
    },
  },
  {
    id: "apex_50k_eval",
    label: "Apex 50K Eval (Intraday)",
    subtitle: "Target $3K • Cons OFF • Intraday $2.5K (+$100 Lock)",
    accountType: "prop_eval",
    initialBalance: 50000,
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: false,
      consistencyMaxPercent: 50,
      maxDrawdownEnabled: true,
      drawdownType: "INTRADAY_TRAILING",
      maxDrawdownUsd: 2500,
      drawdownLockEnabled: true,
      drawdownLockBufferUsd: 100,
      dailyLossEnabled: false,
      dailyLossLimitUsd: 1000,
      dailyLossAction: "SOFT_LOCK",
      minTradingDaysEnabled: false,
      minTradingDays: 1,
      maxContractsEnabled: true,
      maxMiniContracts: 10,
      maxMicroContracts: 100,
      profitSplitPercent: 90,
    },
  },
  {
    id: "mffu_50k_rapid_eod",
    label: "MyFundedFutures 50K Rapid EOD",
    subtitle: "Target $3K • Cons 30% • EOD $2K • No DLL",
    accountType: "prop_eval",
    initialBalance: 50000,
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: true,
      consistencyMaxPercent: 30,
      maxDrawdownEnabled: true,
      drawdownType: "EOD_TRAILING",
      maxDrawdownUsd: 2000,
      drawdownLockEnabled: true,
      drawdownLockBufferUsd: 0,
      dailyLossEnabled: false,
      dailyLossLimitUsd: 1000,
      dailyLossAction: "SOFT_LOCK",
      minTradingDaysEnabled: false,
      minTradingDays: 1,
      maxContractsEnabled: true,
      maxMiniContracts: 5,
      maxMicroContracts: 50,
      profitSplitPercent: 80,
    },
  },
  {
    id: "tpt_50k_test",
    label: "Take Profit Trader 50K Test",
    subtitle: "Target $3K • Cons 50% • EOD $2K • Min 5d",
    accountType: "prop_eval",
    initialBalance: 50000,
    defaultSymbol: "MNQ",
    defaultFeePerSide: 0.62,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      profitTargetEnabled: true,
      profitTargetUsd: 3000,
      consistencyEnabled: true,
      consistencyMaxPercent: 50,
      maxDrawdownEnabled: true,
      drawdownType: "EOD_TRAILING",
      maxDrawdownUsd: 2000,
      drawdownLockEnabled: true,
      drawdownLockBufferUsd: 0,
      dailyLossEnabled: false,
      dailyLossLimitUsd: 1000,
      dailyLossAction: "SOFT_LOCK",
      minTradingDaysEnabled: true,
      minTradingDays: 5,
      maxContractsEnabled: true,
      maxMiniContracts: 6,
      maxMicroContracts: 60,
      profitSplitPercent: 80,
    },
  },
];

/**
 * Safely merges partial/legacy account fields into a complete AccountRulesConfig.
 */
export function normalizeAccountRules(
  rawRules: Partial<AccountRulesConfig> | null | undefined,
  legacy?: {
    profitTarget?: number | null;
    maxDrawdownLimit?: number | null;
    dailyLossLimit?: number | null;
  }
): AccountRulesConfig {
  if (rawRules && typeof rawRules === "object" && Object.keys(rawRules).length > 0) {
    return {
      ...DEFAULT_CUSTOM_RULES,
      ...rawRules,
    };
  }
  return {
    ...DEFAULT_CUSTOM_RULES,
    profitTargetEnabled: Boolean(legacy?.profitTarget && legacy.profitTarget > 0),
    profitTargetUsd: legacy?.profitTarget ?? DEFAULT_CUSTOM_RULES.profitTargetUsd,
    maxDrawdownEnabled: Boolean(
      legacy?.maxDrawdownLimit && legacy.maxDrawdownLimit > 0
    ),
    maxDrawdownUsd:
      legacy?.maxDrawdownLimit ?? DEFAULT_CUSTOM_RULES.maxDrawdownUsd,
    dailyLossEnabled: Boolean(
      legacy?.dailyLossLimit && legacy.dailyLossLimit > 0
    ),
    dailyLossLimitUsd:
      legacy?.dailyLossLimit ?? DEFAULT_CUSTOM_RULES.dailyLossLimitUsd,
  };
}

export interface RuleTradeSample {
  entryTime: string | Date;
  exitTime?: string | Date | null;
  status: string;
  netPnl: number;
}

export type RuleItemStatus = "PASS" | "IN_PROGRESS" | "WARNING" | "BREACHED";

export interface RuleChecklistItem {
  key: string;
  label: string;
  status: RuleItemStatus;
  detail: string;
}

export interface AccountRulesEvaluation {
  hasAnyRuleEnabled: boolean;
  overallStatus: "PASSED" | "ACTIVE" | "WARNING" | "BREACHED";
  currentEquity: number;
  totalNetPnl: number;

  // Profit & Consistency
  baseProfitTargetUsd: number;
  effectiveProfitTargetUsd: number; // adjusted upwards if best day breaches consistency
  remainingProfitToPassUsd: number;
  profitProgressPercent: number;

  bestDayDate: string | null;
  bestDayProfitUsd: number;
  currentConsistencyPercent: number;
  isConsistencyCompliant: boolean;
  dailyProfitCapUsd: number | null; // ideal daily cap = baseTarget * consistency%

  // Drawdown / Loss Breach Limit
  breachFloorBalance: number;
  remainingDrawdownBufferUsd: number;
  usedDrawdownPercent: number;
  isDrawdownLocked: boolean;
  isMaxDrawdownBreached: boolean;

  // Daily Loss Limit
  todayNyDate: string;
  todayNyPnl: number;
  todayLossUsedUsd: number;
  isTodayDailyLossHit: boolean;
  isDailyLossHardBreached: boolean;

  // Trading Days
  totalTradingDays: number;
  qualifyingTradingDays: number;
  minTradingDaysMet: boolean;
  daysElapsed: number;
  daysRemaining: number | null;
  isMaxDaysExceeded: boolean;

  // Payout estimate
  estimatedPayoutUsd: number;

  // Dynamic checklist (only enabled rules)
  checklist: RuleChecklistItem[];
}

function toNyDateStr(dateInput: Date | string): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export function evaluateAccountRules(
  trades: RuleTradeSample[],
  initialBalance: number,
  rules: AccountRulesConfig,
  referenceNow: Date = new Date()
): AccountRulesEvaluation {
  const closed = trades
    .filter((t) => t.status !== "OPEN")
    .sort(
      (a, b) =>
        new Date(a.exitTime || a.entryTime).getTime() -
        new Date(b.exitTime || b.entryTime).getTime()
    );

  const todayNyDate = toNyDateStr(referenceNow);

  // Group trades by NY trading day in chronological order
  const dayOrder: string[] = [];
  const dayBuckets = new Map<string, RuleTradeSample[]>();
  for (const t of closed) {
    const dayStr = toNyDateStr(t.exitTime || t.entryTime);
    if (!dayBuckets.has(dayStr)) {
      dayOrder.push(dayStr);
      dayBuckets.set(dayStr, []);
    }
    dayBuckets.get(dayStr)!.push(t);
  }

  let runningEquity = initialBalance;
  let totalNetPnl = 0;
  let bestDayDate: string | null = null;
  let bestDayProfitUsd = 0;
  let worstDayPnl = 0;
  let todayNyPnl = 0;
  let qualifyingTradingDays = 0;

  // Drawdown tracking
  const maxDd = Math.max(0, rules.maxDrawdownUsd || 0);
  const lockCeiling = initialBalance + (rules.drawdownLockBufferUsd || 0);
  let breachFloorBalance = round2(initialBalance - maxDd);
  let peakEodEquity = initialBalance;
  let peakIntradayEquity = initialBalance;
  let isMaxDrawdownBreached = false;

  for (const dayStr of dayOrder) {
    const dayTrades = dayBuckets.get(dayStr)!;
    let dayPnl = 0;

    for (const t of dayTrades) {
      const pnl = Number(t.netPnl) || 0;
      dayPnl = round2(dayPnl + pnl);
      totalNetPnl = round2(totalNetPnl + pnl);
      runningEquity = round2(initialBalance + totalNetPnl);

      if (rules.maxDrawdownEnabled) {
        if (runningEquity <= breachFloorBalance) {
          isMaxDrawdownBreached = true;
        }
        if (rules.drawdownType === "INTRADAY_TRAILING") {
          if (runningEquity > peakIntradayEquity) {
            peakIntradayEquity = runningEquity;
            let nextFloor = round2(peakIntradayEquity - maxDd);
            if (rules.drawdownLockEnabled) {
              nextFloor = Math.min(nextFloor, lockCeiling);
            }
            breachFloorBalance = Math.max(breachFloorBalance, nextFloor);
          }
        }
      }
    }

    // End of NY day calculations
    if (rules.maxDrawdownEnabled && rules.drawdownType === "EOD_TRAILING") {
      if (runningEquity > peakEodEquity) {
        peakEodEquity = runningEquity;
        let nextFloor = round2(peakEodEquity - maxDd);
        if (rules.drawdownLockEnabled) {
          nextFloor = Math.min(nextFloor, lockCeiling);
        }
        breachFloorBalance = Math.max(breachFloorBalance, nextFloor);
      }
    }

    if (dayPnl > bestDayProfitUsd) {
      bestDayProfitUsd = dayPnl;
      bestDayDate = dayStr;
    }
    if (dayPnl < worstDayPnl) {
      worstDayPnl = dayPnl;
    }
    if (dayStr === todayNyDate) {
      todayNyPnl = dayPnl;
    }

    if (rules.minQualifyingDayProfitEnabled) {
      if (dayPnl >= (rules.minQualifyingDayProfitUsd || 0)) {
        qualifyingTradingDays++;
      }
    } else {
      qualifyingTradingDays++;
    }
  }

  const currentEquity = round2(initialBalance + totalNetPnl);
  const totalTradingDays = dayOrder.length;

  // Consistency & Adjusted Target Calculation
  const baseProfitTargetUsd = rules.profitTargetEnabled
    ? Math.max(0, rules.profitTargetUsd || 0)
    : 0;
  const maxPct = Math.min(100, Math.max(1, rules.consistencyMaxPercent || 50));

  const currentConsistencyPercent =
    totalNetPnl > 0 && bestDayProfitUsd > 0
      ? round2((bestDayProfitUsd / totalNetPnl) * 100)
      : 0;

  const isConsistencyCompliant =
    !rules.consistencyEnabled ||
    totalNetPnl <= 0 ||
    currentConsistencyPercent <= maxPct + 0.05;

  const consistencyAdjustedTarget =
    rules.consistencyEnabled && bestDayProfitUsd > 0
      ? round2(bestDayProfitUsd / (maxPct / 100))
      : 0;

  const effectiveProfitTargetUsd = round2(
    Math.max(baseProfitTargetUsd, consistencyAdjustedTarget)
  );

  const remainingProfitToPassUsd =
    effectiveProfitTargetUsd > 0
      ? round2(Math.max(0, effectiveProfitTargetUsd - totalNetPnl))
      : 0;

  const profitProgressPercent =
    effectiveProfitTargetUsd > 0
      ? round2(
          Math.min(100, Math.max(0, (totalNetPnl / effectiveProfitTargetUsd) * 100))
        )
      : 0;

  const dailyProfitCapUsd =
    rules.consistencyEnabled && baseProfitTargetUsd > 0
      ? round2(baseProfitTargetUsd * (maxPct / 100))
      : null;

  // Drawdown metrics
  const remainingDrawdownBufferUsd = rules.maxDrawdownEnabled
    ? round2(Math.max(0, currentEquity - breachFloorBalance))
    : 0;
  const usedDrawdownPercent =
    rules.maxDrawdownEnabled && maxDd > 0
      ? round2(
          Math.min(
            100,
            Math.max(0, ((maxDd - remainingDrawdownBufferUsd) / maxDd) * 100)
          )
        )
      : 0;
  const isDrawdownLocked =
    rules.maxDrawdownEnabled &&
    rules.drawdownType !== "STATIC" &&
    rules.drawdownLockEnabled &&
    breachFloorBalance >= lockCeiling - 0.01;

  // Daily Loss Limit metrics
  const todayLossUsedUsd = todayNyPnl < 0 ? round2(Math.abs(todayNyPnl)) : 0;
  const isTodayDailyLossHit =
    rules.dailyLossEnabled &&
    rules.dailyLossLimitUsd > 0 &&
    todayLossUsedUsd >= rules.dailyLossLimitUsd;
  const isDailyLossHardBreached =
    rules.dailyLossEnabled &&
    rules.dailyLossAction === "HARD_BREACH" &&
    rules.dailyLossLimitUsd > 0 &&
    worstDayPnl <= -rules.dailyLossLimitUsd;

  // Trading Days & Deadline
  const minTradingDaysMet =
    !rules.minTradingDaysEnabled ||
    qualifyingTradingDays >= Math.max(1, rules.minTradingDays || 1);

  let daysElapsed = 0;
  let daysRemaining: number | null = null;
  let isMaxDaysExceeded = false;
  if (rules.maxTradingDaysEnabled && rules.maxTradingDays > 0) {
    const startRef = rules.startDateIso
      ? new Date(`${rules.startDateIso}T00:00:00Z`)
      : closed[0]
      ? new Date(closed[0].entryTime)
      : referenceNow;
    const diffMs = Math.max(0, referenceNow.getTime() - startRef.getTime());
    daysElapsed = Math.floor(diffMs / (1000 * 60 * 60 * 24));
    daysRemaining = Math.max(0, rules.maxTradingDays - daysElapsed);
    isMaxDaysExceeded = daysElapsed > rules.maxTradingDays;
  }

  // Dynamic Checklist (only enabled rules!)
  const checklist: RuleChecklistItem[] = [];

  if (rules.profitTargetEnabled) {
    const passed = totalNetPnl >= effectiveProfitTargetUsd && effectiveProfitTargetUsd > 0;
    checklist.push({
      key: "profit_target",
      label: "Pass Profit Target",
      status: passed ? "PASS" : "IN_PROGRESS",
      detail: passed
        ? `Tercapai ($${totalNetPnl.toFixed(2)} / $${effectiveProfitTargetUsd.toFixed(2)})`
        : `Kurang $${remainingProfitToPassUsd.toFixed(2)} (Target $${effectiveProfitTargetUsd.toFixed(2)})`,
    });
  }

  if (rules.consistencyEnabled) {
    const status: RuleItemStatus =
      totalNetPnl <= 0
        ? "IN_PROGRESS"
        : isConsistencyCompliant
        ? "PASS"
        : "WARNING";
    checklist.push({
      key: "consistency",
      label: `Consistency ≤ ${maxPct}%`,
      status,
      detail:
        totalNetPnl <= 0
          ? `Cap ideal/hari $${(dailyProfitCapUsd ?? 0).toFixed(0)}`
          : isConsistencyCompliant
          ? `Skor ${currentConsistencyPercent.toFixed(1)}% (Best day $${bestDayProfitUsd.toFixed(2)})`
          : `Skor ${currentConsistencyPercent.toFixed(1)}% > ${maxPct}% (Butuh total $${effectiveProfitTargetUsd.toFixed(2)})`,
    });
  }

  if (rules.maxDrawdownEnabled) {
    const ddStatus: RuleItemStatus = isMaxDrawdownBreached
      ? "BREACHED"
      : usedDrawdownPercent >= 75
      ? "WARNING"
      : "PASS";
    checklist.push({
      key: "max_drawdown",
      label: `Loss Breach (${rules.drawdownType.replace("_", " ")})`,
      status: ddStatus,
      detail: isMaxDrawdownBreached
        ? `BREACHED — Ekuitas menyentuh lantai $${breachFloorBalance.toFixed(2)}`
        : `Floor $${breachFloorBalance.toFixed(2)} • Sisa buffer $${remainingDrawdownBufferUsd.toFixed(2)}${isDrawdownLocked ? " (Locked)" : ""}`,
    });
  }

  if (rules.dailyLossEnabled) {
    const dllStatus: RuleItemStatus = isDailyLossHardBreached
      ? "BREACHED"
      : isTodayDailyLossHit
      ? "WARNING"
      : "PASS";
    checklist.push({
      key: "daily_loss",
      label: `Daily Loss Limit (${rules.dailyLossAction === "HARD_BREACH" ? "Hard" : "Soft"})`,
      status: dllStatus,
      detail: isDailyLossHardBreached
        ? `BREACHED — Rugi harian melewati -$${rules.dailyLossLimitUsd.toFixed(0)}`
        : isTodayDailyLossHit
        ? `Tersentuh hari ini (-$${todayLossUsedUsd.toFixed(2)} / -$${rules.dailyLossLimitUsd.toFixed(0)})`
        : `Hari ini ${todayNyPnl >= 0 ? "+" : "-"}$${Math.abs(todayNyPnl).toFixed(2)} (Limit -$${rules.dailyLossLimitUsd.toFixed(0)})`,
    });
  }

  if (rules.minTradingDaysEnabled) {
    checklist.push({
      key: "min_days",
      label: `Min Trading Days (${rules.minTradingDays} hari)`,
      status: minTradingDaysMet ? "PASS" : "IN_PROGRESS",
      detail: `${qualifyingTradingDays} / ${rules.minTradingDays} hari sah${
        rules.minQualifyingDayProfitEnabled && rules.minQualifyingDayProfitUsd > 0
          ? ` (≥ $${rules.minQualifyingDayProfitUsd}/hari)`
          : ""
      }`,
    });
  }

  if (rules.maxTradingDaysEnabled) {
    checklist.push({
      key: "max_days",
      label: `Batas Waktu (${rules.maxTradingDays} hari)`,
      status: isMaxDaysExceeded
        ? "BREACHED"
        : (daysRemaining ?? 99) <= 3
        ? "WARNING"
        : "PASS",
      detail: isMaxDaysExceeded
        ? `Lewat batas waktu (${daysElapsed} / ${rules.maxTradingDays} hari)`
        : `Sisa ${daysRemaining} hari (${daysElapsed} hari berjalan)`,
    });
  }

  const hasAnyRuleEnabled = checklist.length > 0 || rules.maxContractsEnabled;
  const hasPassObjective =
    rules.profitTargetEnabled ||
    rules.minTradingDaysEnabled ||
    rules.consistencyEnabled;

  let overallStatus: AccountRulesEvaluation["overallStatus"] = "ACTIVE";
  if (isMaxDrawdownBreached || isDailyLossHardBreached || isMaxDaysExceeded) {
    overallStatus = "BREACHED";
  } else if (
    hasPassObjective &&
    checklist.length > 0 &&
    checklist.every((c) => c.status === "PASS")
  ) {
    overallStatus = "PASSED";
  } else if (checklist.some((c) => c.status === "WARNING")) {
    overallStatus = "WARNING";
  }

  const estimatedPayoutUsd =
    totalNetPnl > 0
      ? round2(totalNetPnl * ((rules.profitSplitPercent || 100) / 100))
      : 0;

  return {
    hasAnyRuleEnabled,
    overallStatus,
    currentEquity,
    totalNetPnl,
    baseProfitTargetUsd,
    effectiveProfitTargetUsd,
    remainingProfitToPassUsd,
    profitProgressPercent,
    bestDayDate,
    bestDayProfitUsd,
    currentConsistencyPercent,
    isConsistencyCompliant,
    dailyProfitCapUsd,
    breachFloorBalance,
    remainingDrawdownBufferUsd,
    usedDrawdownPercent,
    isDrawdownLocked,
    isMaxDrawdownBreached,
    todayNyDate,
    todayNyPnl,
    todayLossUsedUsd,
    isTodayDailyLossHit,
    isDailyLossHardBreached,
    totalTradingDays,
    qualifyingTradingDays,
    minTradingDaysMet,
    daysElapsed,
    daysRemaining,
    isMaxDaysExceeded,
    estimatedPayoutUsd,
    checklist,
  };
}

export function suggestFundedAccountName(evalName: string): string {
  const cleaned = evalName.trim().replace(/\s+/g, " ");
  if (!cleaned) return "Akun Funded";

  const evalKeywordRegex =
    /\b(combine|evaluation|eval|challenge|phase\s*1|test)\b/i;
  if (evalKeywordRegex.test(cleaned)) {
    return cleaned.replace(evalKeywordRegex, "Funded").replace(/\s+/g, " ").trim();
  }

  if (/(?:^|[\s—-])funded(?:\s*#?\d+)?$/i.test(cleaned)) {
    return cleaned;
  }

  return `${cleaned} — Funded`;
}

export function buildDefaultFundedRules(
  evalRules: Partial<AccountRulesConfig> | null | undefined
): AccountRulesConfig {
  const base = normalizeAccountRules(evalRules);
  return {
    ...base,
    profitTargetEnabled: false,
    consistencyEnabled: false,
    minTradingDaysEnabled: false,
    maxTradingDaysEnabled: false,
    startDateIso: null,
  };
}

export function canPromoteEvalToFunded(
  account: { accountType: string; lifecycleStatus?: string | null } | null | undefined,
  rulesEval: Pick<AccountRulesEvaluation, "overallStatus"> | null | undefined
): boolean {
  if (!account || !rulesEval) return false;
  if (rulesEval.overallStatus !== "PASSED") return false;
  const status = account.lifecycleStatus ?? "EVAL_ACTIVE";
  if (
    status === "FUNDED_ACTIVE" ||
    status === "BREACHED" ||
    status === "ARCHIVED"
  ) {
    return false;
  }
  return (
    account.accountType === "prop_eval" ||
    status === "EVAL_ACTIVE" ||
    status === "EVAL_PASSED"
  );
}

export interface BreachEventInfo {
  breached: boolean;
  reason: string | null;
  breachNyDate: string | null;
  breachTradeTime: string | null;
  isManual: boolean;
}

const NO_BREACH: BreachEventInfo = {
  breached: false,
  reason: null,
  breachNyDate: null,
  breachTradeTime: null,
  isManual: false,
};

/**
 * Detects whether an account has breached its rules and pinpoints the exact
 * trade / NY trading day that triggered the breach (for calendar overlays).
 * When `assumeBreached` is true (account manually marked BREACHED) but no
 * rule-based breach is found, falls back to the last traded day.
 */
export function detectBreachEvent(
  trades: RuleTradeSample[],
  initialBalance: number,
  rules: AccountRulesConfig,
  options: { assumeBreached?: boolean; referenceNow?: Date } = {}
): BreachEventInfo {
  const referenceNow = options.referenceNow ?? new Date();
  const closed = trades
    .filter((t) => t.status !== "OPEN")
    .sort(
      (a, b) =>
        new Date(a.exitTime || a.entryTime).getTime() -
        new Date(b.exitTime || b.entryTime).getTime()
    );

  const tradeTimeIso = (t: RuleTradeSample): string => {
    const raw = t.exitTime || t.entryTime;
    const d = typeof raw === "string" ? new Date(raw) : raw;
    return Number.isNaN(d.getTime()) ? String(raw) : d.toISOString();
  };

  const full = evaluateAccountRules(closed, initialBalance, rules, referenceNow);

  if (full.overallStatus === "BREACHED") {
    if (full.isMaxDrawdownBreached || full.isDailyLossHardBreached) {
      for (let i = 1; i <= closed.length; i++) {
        const partial = evaluateAccountRules(
          closed.slice(0, i),
          initialBalance,
          rules,
          referenceNow
        );
        if (partial.isMaxDrawdownBreached || partial.isDailyLossHardBreached) {
          const trigger = closed[i - 1];
          return {
            breached: true,
            reason: partial.isMaxDrawdownBreached
              ? `Loss Breach (${rules.drawdownType.replace("_", " ")})`
              : "Daily Loss Limit (Hard Breach)",
            breachNyDate: toNyDateStr(trigger.exitTime || trigger.entryTime),
            breachTradeTime: tradeTimeIso(trigger),
            isManual: false,
          };
        }
      }
    }

    const last = closed[closed.length - 1];
    return {
      breached: true,
      reason: full.isMaxDaysExceeded
        ? `Batas Waktu ${rules.maxTradingDays} Hari Terlewati`
        : "Rule Akun Dilanggar",
      breachNyDate: last
        ? toNyDateStr(last.exitTime || last.entryTime)
        : toNyDateStr(referenceNow),
      breachTradeTime: last ? tradeTimeIso(last) : null,
      isManual: false,
    };
  }

  if (options.assumeBreached) {
    const last = closed[closed.length - 1];
    return {
      breached: true,
      reason: "Ditandai Breached (Manual)",
      breachNyDate: last ? toNyDateStr(last.exitTime || last.entryTime) : null,
      breachTradeTime: last ? tradeTimeIso(last) : null,
      isManual: true,
    };
  }

  return NO_BREACH;
}

export function shouldShowPromoteBanner(
  account: { accountType: string; lifecycleStatus?: string | null } | null | undefined,
  rulesEval: Pick<AccountRulesEvaluation, "overallStatus"> | null | undefined
): boolean {
  if (!canPromoteEvalToFunded(account, rulesEval)) return false;
  return (account?.lifecycleStatus ?? "EVAL_ACTIVE") === "EVAL_ACTIVE";
}
