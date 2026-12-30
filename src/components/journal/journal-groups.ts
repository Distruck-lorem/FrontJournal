import type { JournalTrade } from "@/types/journal";

type Row = Pick<
  JournalTrade,
  | "id"
  | "accountId"
  | "externalHash"
  | "importGroupId"
  | "importOrder"
  | "netPnl"
  | "status"
>;

export function groupMarket(
  entries: Pick<JournalTrade, "symbol" | "direction">[],
) {
  const first = entries[0];
  if (!first || entries.some((t) => t.symbol !== first.symbol))
    return "Multi Trade";
  const side = entries.some((t) => t.direction !== first.direction)
    ? "LONG + SHORT"
    : first.direction;
  return first.symbol + " · " + side;
}

function submission(t: Row) {
  if (t.importGroupId)
    return {
      key: JSON.stringify([t.accountId, "csv", t.importGroupId]),
      order: t.importOrder ?? 0,
    };
  const match = t.externalHash?.match(/^multi:([^:]+):(\d+)$/);
  return match
    ? { key: JSON.stringify([t.accountId, match[1]]), order: Number(match[2]) }
    : { key: t.id, order: 0 };
}

// Only the presentation is grouped. Preserve the original rows and their actions.
export function journalGroups<T extends Row>(rows: T[], all: T[] = rows) {
  const totals = new Map<string, number>();
  for (const row of all) {
    const { key } = submission(row);
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const { key } = submission(row);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(row);
  }
  return [...groups].map(([key, entries]) => {
    return { key, ...summarizeEntries(entries, totals.get(key)) };
  });
}

// Both the journal and a takeaway can show a subset of a Multi Trade.
export function summarizeEntries<T extends Row>(
  rows: T[],
  count = rows.length,
) {
  const entries = [...rows].sort(
    (a, b) => submission(a).order - submission(b).order,
  );
  const closed = entries.filter((t) => t.status !== "OPEN");
  return {
    entries,
    numbers: entries.map((t, i) => submission(t).order || i + 1),
    isOpen: closed.length === 0,
    count,
    first: entries[0],
    net: closed.reduce((sum, t) => sum + Math.round(100 * t.netPnl), 0) / 100,
    open: entries.length - closed.length,
    breakevens: closed.filter((t) => t.status === "BREAKEVEN").length,
    wins: closed.filter((t) => t.status === "WIN").length,
    losses: closed.filter((t) => t.status === "LOSS").length,
    label:
      entries.length === count
        ? entries.length + " entry"
        : entries.length + " dari " + count + " entry",
  };
}
export type JournalGroup = ReturnType<
  typeof journalGroups<JournalTrade>
>[number];
