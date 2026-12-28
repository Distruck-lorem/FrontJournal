import type { JournalTrade } from "@/types/journal";

export function takeawayText(trade: JournalTrade) {
  return trade.takeawayNote?.trim() || trade.notes?.trim() || "";
}

// Only group trades from the same submission while they share the same lesson.
// A later edit can unmark one trade or give it a lesson of its own.
export function groupTakeaways(trades: JournalTrade[]) {
  const groups = new Map<string, JournalTrade[]>();
  const marked = trades
    .filter((t) => t.importantTakeaway)
    .sort((a, b) => Date.parse(b.entryTime) - Date.parse(a.entryTime));
  for (const trade of marked) {
    const batch = trade.externalHash?.match(/^multi:([^:]+):\d+$/)?.[1];
    const key = batch
      ? JSON.stringify([batch, trade.accountId, takeawayText(trade)])
      : trade.id;
    const list = groups.get(key);
    if (list) list.push(trade);
    else groups.set(key, [trade]);
  }
  return Array.from(groups.values());
}
