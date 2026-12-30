import {
  pgTable,
  uuid,
  text,
  numeric,
  integer,
  timestamp,
  boolean,
  jsonb,
  index,
  uniqueIndex,
  primaryKey,
} from "drizzle-orm/pg-core";
import type { AccountRulesConfig } from "@/lib/account-rules";

export const tradingAccounts = pgTable(
  "trading_accounts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    firmName: text("firm_name"),
    accountType: text("account_type").notNull().default("personal"), // personal | prop_eval | prop_funded | demo
    lifecycleStatus: text("lifecycle_status").notNull().default("EVAL_ACTIVE"), // EVAL_ACTIVE | EVAL_PASSED | FUNDED_ACTIVE | BREACHED | ARCHIVED
    initialBalance: numeric("initial_balance", { precision: 14, scale: 2 })
      .notNull()
      .default("50000.00"),
    dailyLossLimit: numeric("daily_loss_limit", { precision: 14, scale: 2 }),
    maxDrawdownLimit: numeric("max_drawdown_limit", { precision: 14, scale: 2 }),
    profitTarget: numeric("profit_target", { precision: 14, scale: 2 }),
    rules: jsonb("rules").$type<AccountRulesConfig>(),
    defaultSymbol: text("default_symbol").notNull().default("MNQ"),
    defaultFeePerSide: numeric("default_fee_per_side", { precision: 10, scale: 2 })
      .notNull()
      .default("0.62"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_trading_accounts_user").on(table.userId)]
);

export const playbooks = pgTable(
  "playbooks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    checklistRules: jsonb("checklist_rules").$type<string[]>().notNull().default([]),
    targetRrr: numeric("target_rrr", { precision: 6, scale: 2 }).default("2.00"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_playbooks_user").on(table.userId)]
);

export const tags = pgTable(
  "tags",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    category: text("category").notNull(), // psychology | mistake | confluence
    label: text("label").notNull(),
    color: text("color").notNull().default("#10b981"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_tags_user").on(table.userId)]
);

export const trades = pgTable(
  "trades",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    accountId: uuid("account_id")
      .references(() => tradingAccounts.id, { onDelete: "cascade" })
      .notNull(),
    playbookId: uuid("playbook_id").references(() => playbooks.id, {
      onDelete: "set null",
    }),
    symbol: text("symbol").notNull().default("MNQ"),
    direction: text("direction").notNull(), // LONG | SHORT
    status: text("status").notNull().default("WIN"), // OPEN | WIN | LOSS | BREAKEVEN
    entryTime: timestamp("entry_time", { withTimezone: true }).notNull(),
    exitTime: timestamp("exit_time", { withTimezone: true }),
    nySession: text("ny_session").notNull().default("NY_AM"), // ASIA | LONDON | NY_PRE | NY_AM | NY_LUNCH | NY_PM
    contracts: numeric("contracts", { precision: 10, scale: 2 }).notNull(),
    entryPrice: numeric("entry_price", { precision: 14, scale: 4 }).notNull(),
    exitPrice: numeric("exit_price", { precision: 14, scale: 4 }),
    stopLoss: numeric("stop_loss", { precision: 14, scale: 4 }),
    takeProfit: numeric("take_profit", { precision: 14, scale: 4 }),
    pointsCaptured: numeric("points_captured", { precision: 14, scale: 4 })
      .notNull()
      .default("0"),
    ticksCaptured: numeric("ticks_captured", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    grossPnl: numeric("gross_pnl", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    commissions: numeric("commissions", { precision: 14, scale: 2 })
      .notNull()
      .default("0"),
    netPnl: numeric("net_pnl", { precision: 14, scale: 2 }).notNull().default("0"),
    initialRiskUsd: numeric("initial_risk_usd", { precision: 14, scale: 2 }),
    rMultiple: numeric("r_multiple", { precision: 10, scale: 2 }),
    setupGrade: text("setup_grade").default("A"), // A+ | A | B | C
    checkedRules: jsonb("checked_rules").$type<string[]>().default([]),
    followedPlan: boolean("followed_plan").notNull().default(true),
    emotionState: text("emotion_state").default("Calm"),
    notes: text("notes"),
    importantTakeaway: boolean("important_takeaway").notNull().default(false),
    takeawayNote: text("takeaway_note"),
    externalHash: text("external_hash"),
    importGroupId: uuid("import_group_id"),
    importOrder: integer("import_order"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_trades_user_account_time").on(
      table.userId,
      table.accountId,
      table.entryTime
    ),
    uniqueIndex("uq_trades_user_external_hash").on(table.userId, table.externalHash),
  ]
);

export const tradeTags = pgTable(
  "trade_tags",
  {
    tradeId: uuid("trade_id")
      .references(() => trades.id, { onDelete: "cascade" })
      .notNull(),
    tagId: uuid("tag_id")
      .references(() => tags.id, { onDelete: "cascade" })
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.tradeId, table.tagId] })]
);

export const tradeScreenshots = pgTable(
  "trade_screenshots",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    tradeId: uuid("trade_id")
      .references(() => trades.id, { onDelete: "cascade" })
      .notNull(),
    storageKey: text("storage_key").notNull(),
    stage: text("stage").notNull().default("ENTRY"), // HTF_BIAS | ENTRY | EXIT | REVIEW
    caption: text("caption"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("idx_screenshots_trade").on(table.tradeId)]
);

export const economicEvents = pgTable(
  "economic_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    externalKey: text("external_key").notNull(),
    title: text("title").notNull(),
    country: text("country").notNull().default("USD"),
    impact: text("impact").notNull(), // High (Red) | Medium (Orange)
    eventTime: timestamp("event_time", { withTimezone: true }).notNull(),
    forecast: text("forecast"),
    previous: text("previous"),
    source: text("source").notNull().default("forexfactory"), // forexfactory | manual
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_economic_events_key").on(table.externalKey),
    index("idx_economic_events_time").on(table.eventTime),
  ]
);

export const economicSyncState = pgTable("economic_sync_state", {
  id: text("id").primaryKey(),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }).notNull(),
  lastStatus: text("last_status").notNull().default("ok"),
  eventCount: text("event_count").default("0"),
});

export const propFirmTransactions = pgTable(
  "prop_firm_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: text("user_id").notNull(),
    accountId: uuid("account_id").references(() => tradingAccounts.id, {
      onDelete: "set null",
    }),
    firmName: text("firm_name").notNull().default("Custom"),
    txType: text("tx_type").notNull(), // EVAL_FEE | RESET_FEE | ACTIVATION_FEE | SUBSCRIPTION | OTHER_EXPENSE | PAYOUT
    amountUsd: numeric("amount_usd", { precision: 14, scale: 2 }).notNull(),
    status: text("status").notNull().default("COMPLETED"), // COMPLETED | REQUESTED | APPROVED | PAID | DENIED
    txDate: timestamp("tx_date", { withTimezone: true }).defaultNow().notNull(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("idx_prop_tx_user_date").on(table.userId, table.txDate),
    index("idx_prop_tx_account").on(table.accountId),
  ]
);
