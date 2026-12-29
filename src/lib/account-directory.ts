import type { JournalAccount } from "@/types/journal";
import { isPracticeAccount, isRetiredLifecycle } from "./prop-hub";
import { statusLabel } from "./account-overview";

export type AccountVisibility = {
  hiddenIds: ReadonlySet<string>;
  onHidden: (id: string, hide: boolean) => void;
  storageError: boolean;
};

type Kind = Pick<JournalAccount, "accountType" | "lifecycleStatus">;
export function category(a: Kind) {
  if (a.lifecycleStatus === "BREACHED") return "Breached";
  if (a.lifecycleStatus === "ARCHIVED") return "Arsip";
  if (isPracticeAccount(a)) return "Sim";
  if (a.accountType === "personal") return "Personal";
  if (a.accountType === "prop_funded" || a.lifecycleStatus === "FUNDED_ACTIVE")
    return "Funded";
  return "Evals";
}

export function hiddenAccounts(
  accounts: (Kind & { id: string })[],
  raw: string | null,
) {
  let ids: unknown;
  try {
    ids = JSON.parse(raw ?? "[]");
  } catch {
    ids = [];
  }
  const requested = new Set(Array.isArray(ids) ? ids : []);
  return new Set(
    accounts
      .filter(
        (a) => requested.has(a.id) && isRetiredLifecycle(a.lifecycleStatus),
      )
      .map((a) => a.id),
  );
}

const categories = [
  "All",
  "Sim",
  "Evals",
  "Funded",
  "Breached",
  "Personal",
  "Arsip",
] as const;
export type Category = (typeof categories)[number];

export function accountDirectory(
  accounts: JournalAccount[],
  hidden: ReadonlySet<string>,
  showHidden: boolean,
  filter: Category,
  query: string,
) {
  const visible = accounts.filter((a) => showHidden || !hidden.has(a.id));
  const tabs = categories
    .filter(
      (key) =>
        (key !== "Personal" && key !== "Arsip") ||
        accounts.some((a) => category(a) === key),
    )
    .map((key) => ({
      key,
      count:
        key === "All"
          ? visible.length
          : visible.filter((a) => category(a) === key).length,
    }));
  const needle = query.toLowerCase().trim();
  const firms = new Map<string, JournalAccount[]>();
  for (const a of visible) {
    const group = category(a);
    if (filter !== "All" && group !== filter) continue;
    const firm =
      a.firmName?.trim() ||
      (isPracticeAccount(a)
        ? "Simulasi"
        : a.accountType === "personal"
          ? "Personal"
          : "Tanpa firm");
    if (
      ![a.name, firm, group, statusLabel(a), a.defaultSymbol]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    )
      continue;
    const list = firms.get(firm) ?? [];
    list.push(a);
    firms.set(firm, list);
  }
  const retired = (a: JournalAccount) =>
    Number(isRetiredLifecycle(a.lifecycleStatus));
  for (const list of firms.values())
    list.sort((a, b) => retired(a) - retired(b));
  return {
    tabs,
    firms: [...firms].sort((a, b) => retired(a[1][0]) - retired(b[1][0])),
  };
}
