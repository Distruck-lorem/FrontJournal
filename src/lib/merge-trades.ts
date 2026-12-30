import { z } from "zod";
import type { trades } from "@/db";
import { sharedNotes } from "./import-group";
import { isNetRecord } from "./net-trade-record";
import { canMergePair, MAX_MERGE_PAIRS } from "./trade-duplicates";
import { tradeBatch } from "./trade-batch";

type Trade = typeof trades.$inferSelect;

export const mergeRequest = z.object({
  pairs: z
    .array(z.object({ manualId: z.uuid(), csvId: z.uuid() }))
    .min(1)
    .max(MAX_MERGE_PAIRS)
    .refine(
      (pairs) =>
        new Set(pairs.flatMap((p) => [p.manualId, p.csvId])).size ===
        pairs.length * 2,
    ),
});

function execution(t: Trade) {
  return {
    ...t,
    entryTime: t.entryTime.toISOString(),
    exitTime: t.exitTime?.toISOString() ?? null,
    entryPrice: isNetRecord(t.externalHash) ? null : Number(t.entryPrice),
    exitPrice: t.exitPrice == null ? null : Number(t.exitPrice),
    contracts: Number(t.contracts),
    netPnl: Number(t.netPnl),
  };
}

// Only patch review fields on the CSV record. Keep its id, import key and
// complete execution intact so re-importing the same fills remains idempotent.
export function mergedReview(manual: Trade, csv: Trade) {
  if (!canMergePair(execution(manual), execution(csv))) return null;
  const batch = tradeBatch(manual);
  if (
    batch &&
    csv.importGroupId &&
    (batch.kind !== "csv" || batch.id !== csv.importGroupId)
  )
    return null;

  const lesson = (t: Trade) =>
    t.takeawayNote?.trim() ||
    (t.importantTakeaway ? t.notes?.trim() : "") ||
    "";
  const notes = sharedNotes(csv.notes, manual.notes?.trim() ?? "");
  const takeawayNote =
    manual.importantTakeaway &&
    !manual.takeawayNote?.trim() &&
    !lesson(csv) &&
    notes?.trim() === manual.notes?.trim()
      ? null
      : sharedNotes(lesson(csv) || null, lesson(manual));
  if ((notes?.length ?? 0) > 20000 || (takeawayNote?.length ?? 0) > 4000)
    return null;
  return {
    notes,
    takeawayNote,
    importantTakeaway: manual.importantTakeaway || csv.importantTakeaway,
    playbookId: manual.playbookId ?? csv.playbookId,
    checkedRules:
      manual.playbookId || !csv.playbookId
        ? manual.checkedRules
        : csv.checkedRules,
    setupGrade: manual.setupGrade ?? csv.setupGrade,
    emotionState: manual.emotionState ?? csv.emotionState,
    followedPlan: manual.followedPlan,
    stopLoss: manual.stopLoss ?? csv.stopLoss,
    takeProfit: manual.takeProfit ?? csv.takeProfit,
    initialRiskUsd: manual.initialRiskUsd ?? csv.initialRiskUsd,
    rMultiple: manual.rMultiple ?? csv.rMultiple,
  };
}
