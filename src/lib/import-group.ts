import { z } from "zod";
import { MAX_MULTI_TRADES } from "./multi-trade";
import { INSTRUMENT_SPECS } from "./futures-specs";
import { takeawaySchema } from "./takeaway-schema";

export const emotions = {
  Calm: "Tenang & Objektif",
  Focused: "Sangat Fokus (Flow)",
  Hesitant: "Ragu-ragu / Takut",
  FOMO: "FOMO / Mengejar Harga",
  Revenge: "Emosi / Revenge",
};
export const groupReviewSchema = takeawaySchema
  .extend({
    playbookId: z.uuid().nullable().optional(),
    emotionState: z
      .enum(["Calm", "Focused", "Hesitant", "FOMO", "Revenge"])
      .optional(),
    addTags: z.array(z.string().max(512)).max(200).optional(),
    removeTags: z.array(z.uuid()).max(200).optional(),
    removePhotos: z.array(z.uuid()).max(2000).optional(),
  })
  .strict();
export type GroupReview = z.infer<typeof groupReviewSchema>;

const imported = /^(?:imp_[0-9a-f]{16}|fills_imp_[0-9a-f]{16}_\d+)$/;
export function canGroupImport(row: {
  externalHash?: string | null;
  importGroupId?: string | null;
  importOrder?: number | null;
}) {
  return (
    !row.importGroupId &&
    (imported.test(row.externalHash ?? "") ||
      (row.importOrder === 0 &&
        /^multi:[^:]+:\d+$/.test(row.externalHash ?? "")))
  );
}

const trade = z
  .object({
    externalHash: z.string().regex(imported),
    symbol: z.string().refine((s) => Object.hasOwn(INSTRUMENT_SPECS, s)),
    direction: z.enum(["LONG", "SHORT"]),
    status: z.enum(["WIN", "LOSS", "BREAKEVEN"]),
    contracts: z.number().positive().lt(1e8),
    entryTime: z.iso.datetime(),
    exitTime: z.iso.datetime().nullable(),
    entryPrice: z.number().positive(),
    exitPrice: z.number().positive(),
    pointsCaptured: z.number(),
    ticksCaptured: z.number(),
    grossPnl: z.number(),
    netPnl: z.number(),
    commissions: z.number().nonnegative(),
  })
  .refine(
    (t) =>
      Math.round((t.grossPnl - t.commissions) * 100) ===
      Math.round(t.netPnl * 100),
  );

const common = {
  accountId: z.uuid(),
  notes: z.string().trim().max(20000),
  stages: z.array(z.enum(["ENTRY", "EXIT", "HTF_BIAS", "REVIEW"])).max(12),
};

export const importGroupSchema = z
  .discriminatedUnion("mode", [
    z.object({
      ...common,
      mode: z.literal("new"),
      trades: z.array(trade).min(2).max(MAX_MULTI_TRADES),
    }),
    z.object({
      ...common,
      mode: z.literal("existing"),
      ids: z.array(z.uuid()).min(2).max(MAX_MULTI_TRADES),
    }),
    z
      .object({
        ...common,
        mode: z.enum(["edit", "split"]),
        review: groupReviewSchema.optional(),
        stages: z
          .array(z.enum(["ENTRY", "EXIT", "HTF_BIAS", "REVIEW", "TAKEAWAY"]))
          .max(12),
        ids: z.array(z.uuid()).min(1).max(MAX_MULTI_TRADES),
        batch: z.object({ kind: z.enum(["csv", "manual"]), id: z.uuid() }),
        changeNotes: z.boolean(),
        remove: z.array(z.uuid()).max(2000),
      })
      .refine((g) =>
        g.mode === "edit"
          ? g.review?.importantTakeaway === true ||
            (!g.stages.includes("TAKEAWAY") &&
              !g.review?.removePhotos?.length &&
              g.review?.takeawayNote === undefined)
          : !g.review && !g.changeNotes && !g.remove.length && !g.stages.length,
      ),
  ])
  .refine((group) => {
    const keys =
      group.mode === "new"
        ? group.trades.map((t) => t.externalHash)
        : group.ids;
    return new Set(keys).size === keys.length;
  });

export function sharedNotes(previous: string | null, reason: string) {
  if (!reason || reason === previous?.trim()) return previous;
  return previous?.trim() ? reason + "\n\n" + previous : reason;
}
