import type { JournalTrade } from "@/types/journal";

type Row = Pick<
  JournalTrade,
  "id" | "accountId" | "externalHash" | "netPnl" | "status"
>;

function submission(t: Row) {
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
    entries.sort((a, b) => submission(a).order - submission(b).order);
    const closed = entries.filter((t) => t.status !== "OPEN");
    const count = totals.get(key) ?? entries.length;
    return {
      key,
      entries,
      numbers: entries.map((t, i) => submission(t).order || i + 1),
      isOpen: closed.length === 0,
      count,
      first: entries[0],
      net: closed.reduce((sum, t) => sum + Math.round(100 * t.netPnl), 0) / 100,
      wins: closed.filter((t) => t.status === "WIN").length,
      losses: closed.filter((t) => t.status === "LOSS").length,
      label:
        entries.length === count
          ? entries.length + " entry"
          : entries.length + " dari " + count + " entry",
    };
  });
}
export type JournalGroup = ReturnType<
  typeof journalGroups<JournalTrade>
>[number];
