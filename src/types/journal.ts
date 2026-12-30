import type { AccountRulesConfig } from "@/lib/account-rules";

export interface JournalAccount {
  id: string;
  name: string;
  firmName: string | null;
  accountType:
    | "personal"
    | "prop_eval"
    | "prop_funded"
    | "demo"
    | "hindsight"
    | string;
  lifecycleStatus:
    | "EVAL_ACTIVE"
    | "EVAL_PASSED"
    | "FUNDED_ACTIVE"
    | "BREACHED"
    | "ARCHIVED"
    | string;
  initialBalance: number;
  dailyLossLimit: number | null;
  maxDrawdownLimit: number | null;
  profitTarget: number | null;
  rules: AccountRulesConfig;
  defaultSymbol: string;
  defaultFeePerSide: number;
}

export interface JournalPlaybook {
  id: string;
  name: string;
  description: string | null;
  checklistRules: string[];
  targetRrr: number;
}

export interface JournalTag {
  id: string;
  category: "psychology" | "mistake" | "confluence" | string;
  label: string;
  color: string;
}

export interface JournalScreenshot {
  id: string;
  tradeId: string;
  storageKey: string;
  stage: "HTF_BIAS" | "ENTRY" | "EXIT" | "REVIEW" | "TAKEAWAY" | string;
  caption: string | null;
  url: string | null;
}

export interface JournalTrade {
  id: string;
  accountId: string;
  playbookId: string | null;
  symbol: string;
  direction: "LONG" | "SHORT";
  status: "OPEN" | "WIN" | "LOSS" | "BREAKEVEN";
  entryTime: string;
  exitTime: string | null;
  nySession: string;
  contracts: number;
  entryPrice: number | null;
  exitPrice: number | null;
  stopLoss: number | null;
  takeProfit: number | null;
  pointsCaptured: number;
  ticksCaptured: number;
  grossPnl: number;
  commissions: number;
  netPnl: number;
  initialRiskUsd: number | null;
  rMultiple: number | null;
  setupGrade: string | null;
  checkedRules: string[];
  followedPlan: boolean;
  emotionState: string | null;
  notes: string | null;
  importantTakeaway?: boolean;
  takeawayNote?: string | null;
  takeawayPhotos?: JournalScreenshot[];
  externalHash?: string | null;
  importGroupId?: string | null;
  importOrder?: number | null;
  tagIds: string[];
  screenshots: JournalScreenshot[];
}

export interface JournalBootstrapData {
  user: {
    id: string;
    name: string | null;
    email: string;
  };
  accounts: JournalAccount[];
  playbooks: JournalPlaybook[];
  tags: JournalTag[];
  trades: JournalTrade[];
}

export interface DraftTradePrefill {
  symbol?: string;
  direction?: "LONG" | "SHORT";
  contracts?: number;
  entryPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
}
