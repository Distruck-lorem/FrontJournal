import type { JournalScreenshot, JournalTrade } from "@/types/journal";
import { tradeBatch } from "./trade-batch";

export const TAKEAWAY_STAGE = "TAKEAWAY";

// Keep calendar badges, chart previews and AI chart selection chart-only.
export function splitAttachments<T extends { stage: string }>(files: T[]) {
  const screenshots: T[] = [];
  const takeawayPhotos: T[] = [];
  for (const file of files) {
    (file.stage === TAKEAWAY_STAGE ? takeawayPhotos : screenshots).push(file);
  }
  return { screenshots, takeawayPhotos };
}

export function groupPhotos(group: JournalTrade[]) {
  // Multi Trade keeps independently deletable copies with the same content filename.
  const unique = new Map<string, JournalScreenshot>();
  for (const trade of group) {
    if (!trade.importantTakeaway) continue;
    for (const photo of trade.takeawayPhotos ?? []) {
      const key = photo.storageKey.split("/").pop() || photo.id;
      if (!unique.has(key)) unique.set(key, photo);
    }
  }
  return [...unique.values()];
}

export function photoUrl(photo: JournalScreenshot) {
  return (
    photo.url ||
    `/api/screenshots?id=${encodeURIComponent(photo.id)}&tradeId=${encodeURIComponent(photo.tradeId)}`
  );
}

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
    const batch = tradeBatch(trade);
    const key = batch
      ? JSON.stringify([
          batch.kind,
          batch.id,
          trade.accountId,
          takeawayText(trade),
        ])
      : trade.id;
    const list = groups.get(key);
    if (list) list.push(trade);
    else groups.set(key, [trade]);
  }
  return Array.from(groups.values());
}
