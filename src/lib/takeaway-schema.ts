import { z } from "zod";

// Older clients and edits to unrelated fields must leave both values intact.
export const takeawaySchema = z.object({
  importantTakeaway: z.boolean().optional(),
  takeawayNote: z.string().max(4000).trim().nullable().optional(),
});
