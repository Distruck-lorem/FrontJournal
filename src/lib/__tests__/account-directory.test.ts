import { describe, expect, it } from "vitest";
import {
  accountDirectory,
  category,
  hiddenAccounts,
} from "../account-directory";
import { journalScopes } from "../journal-scope";
import { DEFAULT_CUSTOM_RULES } from "../account-rules";
import type { JournalAccount } from "@/types/journal";

const live: JournalAccount = {
  id: "eval",
  name: "Velocity",
  firmName: "FFONE Futures",
  accountType: "prop_eval",
  lifecycleStatus: "EVAL_ACTIVE",
  defaultSymbol: "MNQ",
  defaultFeePerSide: 0.62,
  initialBalance: 25000,
  dailyLossLimit: null,
  maxDrawdownLimit: null,
  profitTarget: null,
  rules: DEFAULT_CUSTOM_RULES,
};
const sim = { ...live, id: "sim", accountType: "demo", firmName: null };
const lost = { ...live, id: "old", lifecycleStatus: "BREACHED" };
const accounts = [lost, sim, live];
const trades = [{ accountId: lost.id, entryTime: "2026-12-01T12:00:00Z" }];
const hidden = new Set([lost.id]);

describe("account directory", () => {
  it("counts actual accounts, groups by firm and puts active rows first", () => {
    const { tabs, firms } = accountDirectory(accounts, hidden, true, "All", "");
    expect(tabs.map((t) => [t.key, t.count])).toEqual([
      ["All", 3],
      ["Sim", 1],
      ["Evals", 1],
      ["Funded", 0],
      ["Breached", 1],
    ]);
    expect(new Map(firms).get("FFONE Futures")).toEqual([live, lost]);
    expect(
      accountDirectory(accounts, hidden, true, "Breached", "ffone").firms,
    ).toEqual([["FFONE Futures", [lost]]]);
  });
  it("cannot reveal a hidden account through search or a category", () => {
    const view = accountDirectory(
      accounts,
      hidden,
      false,
      "Breached",
      "velocity",
    );
    expect(view.firms).toEqual([]);
    expect(view.tabs.map((t) => t.count)).toEqual([2, 1, 1, 0, 0]);
  });
  it("handles funded, passed, replay, personal and archived accounts", () => {
    expect(category({ ...live, lifecycleStatus: "EVAL_PASSED" })).toBe("Evals");
    expect(category({ ...live, accountType: "prop_funded" })).toBe("Funded");
    expect(category({ ...live, accountType: "hindsight" })).toBe("Sim");
    expect(category({ ...live, accountType: "personal" })).toBe("Personal");
    expect(category({ ...sim, lifecycleStatus: "ARCHIVED" })).toBe("Arsip");
  });
  it("ignores malformed, unknown, and reactivated IDs in stored preferences", () => {
    for (const raw of ["not JSON", "{}", null])
      expect(hiddenAccounts(accounts, raw).size).toBe(0);
    expect(
      hiddenAccounts(accounts, '["eval","sim","missing","old","old"]'),
    ).toEqual(hidden);
    expect(hiddenAccounts([live, sim], '["eval","sim"]')).toEqual(new Set());
  });
  it("skips hidden defaults without changing history, totals or write eligibility", () => {
    const before = journalScopes(accounts, trades);
    const after = journalScopes(accounts, trades, hidden);
    expect(before.initialId).toBe(lost.id);
    expect(after.initialId).toBe(live.id);
    expect(after.pools.has(lost.id)).toBe(false);
    expect(after.active).toEqual(before.active);
    expect(after.pools.get("ALL_MAIN")).toEqual(before.pools.get("ALL_MAIN"));
    expect(after.pools.get("ALL_WITH_SIM")).toEqual(accounts);
    expect(journalScopes([lost], trades, hidden).initialId).not.toBe(lost.id);
    expect(journalScopes([lost], trades).pools.get(lost.id)).toEqual([lost]);
  });
});
