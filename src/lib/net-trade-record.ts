import { MAX_NET_CENTS, MAX_MULTI_TRADES, netStatus } from "./multi-trade";
import { z } from "zod";

export const centsSchema = z.int().min(-MAX_NET_CENTS).max(MAX_NET_CENTS);
const directionSchema = z.enum(["LONG", "SHORT"]);
export const batchFields = {
  // Older open tabs sent one direction at the batch level.
  direction: directionSchema.optional(),
  results: z
    .array(
      z.object({
        cents: centsSchema,
        entryTime: z.iso.datetime(),
        direction: directionSchema.optional(),
      }),
    )
    .min(2)
    .max(MAX_MULTI_TRADES),
};
export function resolveDirections<
  T extends z.infer<typeof batchFields.results>[number],
>(results: T[], fallback?: z.infer<typeof directionSchema>) {
  const rows = [];
  for (const row of results) {
    const direction = row.direction ?? fallback;
    if (!direction) return null;
    rows.push({ ...row, direction });
  }
  return rows;
}
export const isNetRecord = (hash: string | null) =>
  hash?.startsWith("multi:") === true;

// The legacy table requires an entry price and gross. The external key marks
// net-only records so the journal returns null for the unavailable price.
// No separate fee is booked against an already net broker result.
export function netFields(cents: number) {
  const amount = (cents / 100).toFixed(2);
  return {
    entryPrice: "0",
    exitPrice: null,
    stopLoss: null,
    takeProfit: null,
    pointsCaptured: "0",
    ticksCaptured: "0",
    commissions: "0",
    grossPnl: amount,
    netPnl: amount,
    status: netStatus(cents),
    initialRiskUsd: null,
    rMultiple: null,
  };
}
