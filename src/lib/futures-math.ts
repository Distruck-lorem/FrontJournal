import { getInstrumentSpec, type FuturesSymbol } from "./futures-specs";

export type TradeDirection = "LONG" | "SHORT";
export type TradeStatus = "OPEN" | "WIN" | "LOSS" | "BREAKEVEN";
export type NySession =
  | "ASIA"
  | "LONDON"
  | "NY_PRE"
  | "NY_AM"
  | "NY_LUNCH"
  | "NY_PM";

export const NY_SESSION_LABELS: Record<NySession, string> = {
  ASIA: "Asia Session (18:00–02:00 ET)",
  LONDON: "London Killzone (02:00–08:00 ET)",
  NY_PRE: "NY Pre-Market / News (08:00–09:30 ET)",
  NY_AM: "NY AM Open (09:30–12:00 ET)",
  NY_LUNCH: "NY Lunch (12:00–13:30 ET)",
  NY_PM: "NY PM Session (13:30–16:00 ET)",
};

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}

const sessionClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour12: false,
  hour: "2-digit",
  minute: "2-digit",
});
const nyDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function nyDateKey(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return Number.isNaN(date.getTime()) ? "1970-01-01" : nyDay.format(date);
}

/**
 * Classifies an entry timestamp into the corresponding New York trading session
 * using America/New_York timezone (automatically accounting for EST/EDT DST).
 */
export function classifyNySession(dateInput: Date | string): NySession {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "NY_AM";

  const parts = sessionClock.formatToParts(date);
  const hourStr = parts.find((p) => p.type === "hour")?.value ?? "9";
  const minStr = parts.find((p) => p.type === "minute")?.value ?? "30";
  let hour = Number.parseInt(hourStr, 10);
  if (hour === 24) hour = 0;
  const minute = Number.parseInt(minStr, 10);
  const totalMinutes = hour * 60 + minute;

  if (totalMinutes >= 120 && totalMinutes < 480) return "LONDON"; // 02:00 - 08:00
  if (totalMinutes >= 480 && totalMinutes < 570) return "NY_PRE"; // 08:00 - 09:30
  if (totalMinutes >= 570 && totalMinutes < 720) return "NY_AM"; // 09:30 - 12:00
  if (totalMinutes >= 720 && totalMinutes < 810) return "NY_LUNCH"; // 12:00 - 13:30
  if (totalMinutes >= 810 && totalMinutes < 960) return "NY_PM"; // 13:30 - 16:00
  return "ASIA";
}

export interface TradeCalcInput {
  symbol: string;
  direction: TradeDirection;
  contracts: number;
  entryPrice: number;
  exitPrice?: number | null;
  stopLoss?: number | null;
  commissionsOverride?: number | null;
  feePerSide?: number | null;
}

export interface TradeCalcResult {
  normalizedSymbol: FuturesSymbol;
  status: TradeStatus;
  pointsCaptured: number;
  ticksCaptured: number;
  grossPnl: number;
  commissions: number;
  netPnl: number;
  initialRiskUsd: number | null;
  rMultiple: number | null;
}

export function calculateTradeMetrics(input: TradeCalcInput): TradeCalcResult {
  const spec = getInstrumentSpec(input.symbol);
  const dirMultiplier = input.direction === "LONG" ? 1 : -1;
  const contracts = Math.max(0, Number(input.contracts) || 0);
  const feePerSide =
    input.feePerSide != null ? Number(input.feePerSide) : spec.defaultFeePerSide;

  const defaultRoundTurnFee = round2(contracts * feePerSide * 2);
  const commissions =
    input.commissionsOverride != null
      ? round2(Math.max(0, Number(input.commissionsOverride)))
      : defaultRoundTurnFee;

  let initialRiskUsd: number | null = null;
  if (input.stopLoss != null && Number(input.stopLoss) > 0) {
    const slPoints = Math.abs(input.entryPrice - Number(input.stopLoss));
    const rawRisk = slPoints * contracts * spec.pointValue + commissions;
    initialRiskUsd = rawRisk > 0 ? round2(rawRisk) : null;
  }

  if (input.exitPrice == null || Number.isNaN(Number(input.exitPrice))) {
    return {
      normalizedSymbol: spec.symbol,
      status: "OPEN",
      pointsCaptured: 0,
      ticksCaptured: 0,
      grossPnl: 0,
      commissions: round2(contracts * feePerSide), // half-turn while open
      netPnl: round2(-(contracts * feePerSide)),
      initialRiskUsd,
      rMultiple: null,
    };
  }

  const exit = Number(input.exitPrice);
  const pointsCaptured = round4((exit - input.entryPrice) * dirMultiplier);
  const ticksCaptured = round2(pointsCaptured / spec.tickSize);
  const grossPnl = round2(pointsCaptured * contracts * spec.pointValue);
  const netPnl = round2(grossPnl - commissions);

  let status: TradeStatus = "WIN";
  // Treat trades within +/- $1.00 or strictly zero points after fee tolerance as BREAKEVEN
  if (Math.abs(pointsCaptured) < spec.tickSize * 0.5 || Math.abs(netPnl) <= 0.5) {
    status = "BREAKEVEN";
  } else if (netPnl > 0) {
    status = "WIN";
  } else {
    status = "LOSS";
  }

  const rMultiple =
    initialRiskUsd != null && initialRiskUsd > 0
      ? round2(netPnl / initialRiskUsd)
      : null;

  return {
    normalizedSymbol: spec.symbol,
    status,
    pointsCaptured,
    ticksCaptured,
    grossPnl,
    commissions,
    netPnl,
    initialRiskUsd,
    rMultiple,
  };
}

export interface PositionSizeInput {
  accountBalance: number;
  riskMode: "PERCENT" | "USD";
  riskValue: number; // e.g., 1 (%) or 250 ($)
  symbol: FuturesSymbol;
  direction: TradeDirection;
  entryPrice?: number;
  stopLossPoints: number;
  customFeePerSide?: number;
}

export interface ContractSizingOption {
  symbol: FuturesSymbol;
  maxContracts: number;
  riskPerContractUsd: number;
  totalDollarRisk: number;
  roundTurnFee: number;
  unusedRiskBudget: number;
}

export interface PositionSizeResult {
  riskBudgetUsd: number;
  stopLossPoints: number;
  stopLossTicks: number;
  selected: ContractSizingOption;
  nqComparison: ContractSizingOption;
  mnqComparison: ContractSizingOption;
  recommendedSymbol: FuturesSymbol;
  recommendedContracts: number;
  targets: Array<{
    rMultiple: number;
    targetPoints: number;
    targetPrice: number | null;
    projectedNetProfit: number;
  }>;
}

function sizeForSymbol(
  symbol: FuturesSymbol,
  riskBudgetUsd: number,
  stopLossPoints: number,
  overrideFeePerSide?: number
): ContractSizingOption {
  const spec = getInstrumentSpec(symbol);
  const feePerSide =
    overrideFeePerSide != null ? overrideFeePerSide : spec.defaultFeePerSide;
  const feePerContractRoundTurn = feePerSide * 2;
  const riskPerContractUsd = round2(
    stopLossPoints * spec.pointValue + feePerContractRoundTurn
  );

  if (stopLossPoints <= 0 || riskPerContractUsd <= 0 || riskBudgetUsd <= 0) {
    return {
      symbol,
      maxContracts: 0,
      riskPerContractUsd: 0,
      totalDollarRisk: 0,
      roundTurnFee: 0,
      unusedRiskBudget: round2(Math.max(0, riskBudgetUsd)),
    };
  }

  const maxContracts = Math.max(0, Math.floor(riskBudgetUsd / riskPerContractUsd));
  const totalDollarRisk = round2(maxContracts * riskPerContractUsd);
  const roundTurnFee = round2(maxContracts * feePerContractRoundTurn);
  const unusedRiskBudget = round2(Math.max(0, riskBudgetUsd - totalDollarRisk));

  return {
    symbol,
    maxContracts,
    riskPerContractUsd,
    totalDollarRisk,
    roundTurnFee,
    unusedRiskBudget,
  };
}

export function calculatePositionSize(input: PositionSizeInput): PositionSizeResult {
  const spec = getInstrumentSpec(input.symbol);
  const riskBudgetUsd = round2(
    input.riskMode === "PERCENT"
      ? (input.accountBalance * input.riskValue) / 100
      : input.riskValue
  );
  const slPoints = Math.max(0, input.stopLossPoints);
  const slTicks = spec.tickSize > 0 ? round2(slPoints / spec.tickSize) : 0;

  const selected = sizeForSymbol(
    input.symbol,
    riskBudgetUsd,
    slPoints,
    input.customFeePerSide
  );
  const nqComparison = sizeForSymbol("NQ", riskBudgetUsd, slPoints);
  const mnqComparison = sizeForSymbol("MNQ", riskBudgetUsd, slPoints);

  // Recommend MNQ automatically if user picked NQ/MNQ and NQ gives 0 contracts or wastes >35% of risk budget
  let recommendedSymbol: FuturesSymbol = selected.symbol;
  let recommendedContracts = selected.maxContracts;
  if (input.symbol === "NQ" || input.symbol === "MNQ") {
    if (
      nqComparison.maxContracts === 0 ||
      nqComparison.unusedRiskBudget / Math.max(1, riskBudgetUsd) > 0.25
    ) {
      recommendedSymbol = "MNQ";
      recommendedContracts = mnqComparison.maxContracts;
    } else {
      recommendedSymbol = "NQ";
      recommendedContracts = nqComparison.maxContracts;
    }
  }

  const activeSpec = getInstrumentSpec(recommendedSymbol);
  const activeOption =
    recommendedSymbol === "NQ"
      ? nqComparison
      : recommendedSymbol === "MNQ"
      ? mnqComparison
      : selected;

  const dirMult = input.direction === "LONG" ? 1 : -1;
  const targets = [1, 2, 3, 4].map((r) => {
    const targetPoints = round2(slPoints * r);
    const targetPrice =
      input.entryPrice != null && input.entryPrice > 0
        ? round4(input.entryPrice + targetPoints * dirMult)
        : null;
    const gross =
      targetPoints * activeOption.maxContracts * activeSpec.pointValue;
    const projectedNetProfit = round2(gross - activeOption.roundTurnFee);

    return {
      rMultiple: r,
      targetPoints,
      targetPrice,
      projectedNetProfit,
    };
  });

  return {
    riskBudgetUsd,
    stopLossPoints: slPoints,
    stopLossTicks: slTicks,
    selected,
    nqComparison,
    mnqComparison,
    recommendedSymbol,
    recommendedContracts,
    targets,
  };
}

export interface AnalyticsTradeItem {
  id: string;
  symbol: string;
  direction: string;
  status: string;
  entryTime: Date | string;
  nySession: string;
  netPnl: number;
  grossPnl: number;
  commissions: number;
  rMultiple: number | null;
  followedPlan: boolean;
  playbookName?: string | null;
  emotionState?: string | null;
  hasMistakeTag?: boolean;
}

export interface AnalyticsSummary {
  totalTrades: number;
  winCount: number;
  lossCount: number;
  breakevenCount: number;
  winRate: number;
  netPnl: number;
  grossPnl: number;
  totalCommissions: number;
  profitFactor: number;
  expectancy: number;
  avgWin: number;
  avgLoss: number;
  avgRMultiple: number;
  largestWin: number;
  largestLoss: number;
  maxDrawdown: number;
  currentDrawdown: number;
  planAdherenceRate: number;
  costOfMistakes: number;
  disciplinedNetPnl: number;
  equityCurve: Array<{
    index: number;
    dateLabel: string;
    equity: number;
    cumulativePnl: number;
    drawdown: number;
  }>;
  sessionBreakdown: Array<{
    session: NySession;
    label: string;
    trades: number;
    netPnl: number;
    winRate: number;
  }>;
  dayOfWeekBreakdown: Array<{
    day: string;
    trades: number;
    netPnl: number;
    winRate: number;
  }>;
  dailyCalendar: Record<
    string,
    {
      date: string;
      netPnl: number;
      trades: number;
      wins: number;
      losses: number;
      rTotal: number;
    }
  >;
}

export function computeAnalyticsSummary(
  rawTrades: AnalyticsTradeItem[],
  initialBalance = 50000,
  reportDay: (date: Date) => string = nyDateKey
): AnalyticsSummary {
  const closedTrades = rawTrades
    .filter((t) => t.status !== "OPEN")
    .sort(
      (a, b) =>
        new Date(a.entryTime).getTime() - new Date(b.entryTime).getTime()
    );

  const totalTrades = closedTrades.length;
  let winCount = 0;
  let lossCount = 0;
  let breakevenCount = 0;
  let grossWins = 0;
  let grossLossesAbs = 0;
  let netPnl = 0;
  let grossPnl = 0;
  let totalCommissions = 0;
  let largestWin = 0;
  let largestLoss = 0;
  let rSum = 0;
  let rCount = 0;
  let followedPlanCount = 0;
  let costOfMistakes = 0;
  let disciplinedNetPnl = 0;

  let runningPnl = 0;
  let peakEquity = initialBalance;
  let maxDrawdown = 0;

  const equityCurve: AnalyticsSummary["equityCurve"] = [
    {
      index: 0,
      dateLabel: "Start",
      equity: round2(initialBalance),
      cumulativePnl: 0,
      drawdown: 0,
    },
  ];

  const sessionsOrder: NySession[] = [
    "NY_AM",
    "NY_PRE",
    "NY_PM",
    "NY_LUNCH",
    "LONDON",
    "ASIA",
  ];
  const sessionMap = new Map<
    NySession,
    { trades: number; wins: number; netPnl: number }
  >();
  for (const s of sessionsOrder) {
    sessionMap.set(s, { trades: 0, wins: 0, netPnl: 0 });
  }

  const dayNames = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
  const dayMap = new Map<string, { trades: number; wins: number; netPnl: number }>();
  for (const d of ["Sen", "Sel", "Rab", "Kam", "Jum"]) {
    dayMap.set(d, { trades: 0, wins: 0, netPnl: 0 });
  }

  const dailyCalendar: AnalyticsSummary["dailyCalendar"] = {};

  closedTrades.forEach((t, idx) => {
    const pnl = Number(t.netPnl) || 0;
    const gPnl = Number(t.grossPnl) || 0;
    const comm = Number(t.commissions) || 0;

    netPnl += pnl;
    grossPnl += gPnl;
    totalCommissions += comm;

    if (t.status === "BREAKEVEN") {
      breakevenCount++;
    } else if (pnl > 0) {
      winCount++;
      grossWins += pnl;
      if (pnl > largestWin) largestWin = pnl;
    } else {
      lossCount++;
      grossLossesAbs += Math.abs(pnl);
      if (pnl < largestLoss) largestLoss = pnl;
    }

    if (t.rMultiple != null && !Number.isNaN(Number(t.rMultiple))) {
      rSum += Number(t.rMultiple);
      rCount++;
    }

    const isIndiscipline = !t.followedPlan || Boolean(t.hasMistakeTag);
    if (t.followedPlan) followedPlanCount++;
    if (isIndiscipline && pnl < 0) {
      costOfMistakes += Math.abs(pnl);
    }
    if (!isIndiscipline) {
      disciplinedNetPnl += pnl;
    }

    runningPnl = round2(runningPnl + pnl);
    const currentEquity = round2(initialBalance + runningPnl);
    if (currentEquity > peakEquity) peakEquity = currentEquity;
    const dd = round2(peakEquity - currentEquity);
    if (dd > maxDrawdown) maxDrawdown = dd;

    const dt = new Date(t.entryTime);
    const reportDate = reportDay(dt);

    equityCurve.push({
      index: idx + 1,
      dateLabel: reportDate,
      equity: currentEquity,
      cumulativePnl: runningPnl,
      drawdown: -dd,
    });

    const sess = (t.nySession as NySession) || classifyNySession(dt);
    const sStat = sessionMap.get(sess) ?? { trades: 0, wins: 0, netPnl: 0 };
    sStat.trades += 1;
    if (pnl > 0 && t.status !== "BREAKEVEN") sStat.wins += 1;
    sStat.netPnl = round2(sStat.netPnl + pnl);
    sessionMap.set(sess, sStat);

    const dayLabel = dayNames[new Date(reportDate).getUTCDay()] ?? "Sen";
    if (dayMap.has(dayLabel)) {
      const dStat = dayMap.get(dayLabel)!;
      dStat.trades += 1;
      if (pnl > 0 && t.status !== "BREAKEVEN") dStat.wins += 1;
      dStat.netPnl = round2(dStat.netPnl + pnl);
    }

    if (!dailyCalendar[reportDate]) {
      dailyCalendar[reportDate] = {
        date: reportDate,
        netPnl: 0,
        trades: 0,
        wins: 0,
        losses: 0,
        rTotal: 0,
      };
    }
    dailyCalendar[reportDate].netPnl = round2(dailyCalendar[reportDate].netPnl + pnl);
    dailyCalendar[reportDate].trades += 1;
    if (pnl > 0 && t.status !== "BREAKEVEN") dailyCalendar[reportDate].wins += 1;
    if (pnl < 0 && t.status !== "BREAKEVEN") dailyCalendar[reportDate].losses += 1;
    if (t.rMultiple != null) {
      dailyCalendar[reportDate].rTotal = round2(
        dailyCalendar[reportDate].rTotal + Number(t.rMultiple)
      );
    }
  });

  const decisiveTrades = winCount + lossCount;
  const winRate =
    decisiveTrades > 0 ? round2((winCount / decisiveTrades) * 100) : 0;
  const profitFactor =
    grossLossesAbs > 0
      ? round2(grossWins / grossLossesAbs)
      : grossWins > 0
      ? 99.99
      : 0;
  const avgWin = winCount > 0 ? round2(grossWins / winCount) : 0;
  const avgLoss = lossCount > 0 ? round2(-(grossLossesAbs / lossCount)) : 0;
  const expectancy = totalTrades > 0 ? round2(netPnl / totalTrades) : 0;
  const avgRMultiple = rCount > 0 ? round2(rSum / rCount) : 0;
  const planAdherenceRate =
    totalTrades > 0 ? round2((followedPlanCount / totalTrades) * 100) : 100;
  const finalEquity = round2(initialBalance + runningPnl);
  const currentDrawdown = round2(Math.max(0, peakEquity - finalEquity));

  const sessionBreakdown = sessionsOrder.map((session) => {
    const s = sessionMap.get(session)!;
    return {
      session,
      label: NY_SESSION_LABELS[session],
      trades: s.trades,
      netPnl: s.netPnl,
      winRate: s.trades > 0 ? round2((s.wins / s.trades) * 100) : 0,
    };
  });

  const dayOfWeekBreakdown = ["Sen", "Sel", "Rab", "Kam", "Jum"].map((day) => {
    const d = dayMap.get(day)!;
    return {
      day,
      trades: d.trades,
      netPnl: d.netPnl,
      winRate: d.trades > 0 ? round2((d.wins / d.trades) * 100) : 0,
    };
  });

  return {
    totalTrades,
    winCount,
    lossCount,
    breakevenCount,
    winRate,
    netPnl: round2(netPnl),
    grossPnl: round2(grossPnl),
    totalCommissions: round2(totalCommissions),
    profitFactor,
    expectancy,
    avgWin,
    avgLoss,
    avgRMultiple,
    largestWin: round2(largestWin),
    largestLoss: round2(largestLoss),
    maxDrawdown,
    currentDrawdown,
    planAdherenceRate,
    costOfMistakes: round2(costOfMistakes),
    disciplinedNetPnl: round2(disciplinedNetPnl),
    equityCurve,
    sessionBreakdown,
    dayOfWeekBreakdown,
    dailyCalendar,
  };
}
