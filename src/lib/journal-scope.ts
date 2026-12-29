import type { AccountVisibility } from "./account-directory";
import {
  getAccountBadgeMeta,
  isPracticeAccount,
  isRetiredLifecycle,
} from "./prop-hub";
import type { JournalAccount, JournalTrade } from "@/types/journal";

type Account = Pick<
  JournalAccount,
  "id" | "name" | "lifecycleStatus" | "accountType" | "firmName"
>;
type Option = { value: string; label: string; sublabel?: string };
export type ScopeControl = AccountVisibility & {
  directoryAccounts: JournalAccount[];
  accountOptions: Option[];
  selectedAccountId: string;
  onAccount: (id: string) => void;
  onEditAccount: (account: JournalAccount) => void;
  onManageAccounts: () => void;
};

export function accountLabel(a: Pick<Account, "name"> & Partial<Account>) {
  if (a.lifecycleStatus === "BREACHED") return a.name + " · Breached";
  if (a.lifecycleStatus === "ARCHIVED") return a.name + " · Arsip";
  return a.name + (isPracticeAccount(a) ? " · Latihan" : "");
}

// Read scopes are independent from account eligibility for trade entry and import.
export function journalScopes<T extends Account>(
  accounts: T[],
  trades: Pick<JournalTrade, "accountId" | "entryTime">[],
  hidden: ReadonlySet<string> = new Set(),
) {
  const active = accounts.filter((a) => !isRetiredLifecycle(a.lifecycleStatus));
  const main = accounts.filter((a) => !isPracticeAccount(a));
  const live = active.filter((a) => !isPracticeAccount(a));
  const practice = accounts.filter(isPracticeAccount);
  const retired = accounts.filter((a) => isRetiredLifecycle(a.lifecycleStatus));
  const breached = accounts.filter((a) => a.lifecycleStatus === "BREACHED");
  const pools = new Map<string, T[]>();
  const options: Option[] = [];
  function add(value: string, label: string, members: T[], sublabel?: string) {
    if (!members.length) return;
    pools.set(value, members);
    options.push({ value, label, sublabel });
  }
  const latest = new Map<string, number>();
  for (const t of trades)
    latest.set(
      t.accountId,
      Math.max(latest.get(t.accountId) ?? 0, Date.parse(t.entryTime)),
    );
  // Hiding affects individual choices only, never historical totals.
  const shownRetired = retired.filter((a) => !hidden.has(a.id));
  for (const a of [...active, ...shownRetired]) {
    add(
      a.id,
      accountLabel(a),
      [a],
      [getAccountBadgeMeta(a).label, a.firmName].filter(Boolean).join(" · "),
    );
  }
  if (active.length > 1)
    add(
      "ALL",
      live.length ? "Semua akun utama aktif" : "Semua akun latihan aktif",
      live.length ? live : active,
    );
  if (main.length > live.length)
    add(
      "ALL_MAIN",
      "Utama + riwayat",
      main,
      "Termasuk breached dan arsip, tanpa simulasi",
    );
  if (breached.length > 1) add("BREACHED", "Semua akun breached", breached);
  if (practice.length && main.length) {
    add("PRACTICE", "Semua akun latihan", practice);
    add(
      "ALL_WITH_SIM",
      "Semua + simulasi",
      accounts,
      "Termasuk riwayat, paper dan hindsight",
    );
  }
  const history = main
    .filter(
      (a) =>
        isRetiredLifecycle(a.lifecycleStatus) &&
        !hidden.has(a.id) &&
        latest.has(a.id),
    )
    .sort((a, b) => latest.get(b.id)! - latest.get(a.id)!);
  // Prefer live trading. An empty replacement account should not hide the last journal.
  const initial =
    live.find((a) => latest.has(a.id)) ??
    history[0] ??
    live[0] ??
    active[0] ??
    shownRetired[0];
  return { active, pools, options, initialId: initial?.id ?? "ALL" };
}
