import { eq } from "drizzle-orm";
import { db, tags, tradeTags, trades } from "@/db";
import { planTagSelection } from "./trade-tags";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Trade = typeof trades.$inferSelect;

// A failed tag assignment must not leave a partial trade or erase old tag links.
export function saveTaggedTrade<T extends Trade | Trade[]>(
  userId: string,
  selection: unknown,
  write: (tx: Transaction) => Promise<T>,
  editing = false,
) {
  return db.transaction(async (tx) => {
    const ids = Array.isArray(selection) ? selection : [];
    const saved = ids.length
      ? await tx.select().from(tags).where(eq(tags.userId, userId))
      : [];
    const plan = planTagSelection(saved, ids);
    if (!plan) return null;
    const trade = await write(tx);
    if (editing && !Array.isArray(selection)) return trade;
    const added = plan.missing.length
      ? await tx
          .insert(tags)
          .values(plan.missing.map((t) => ({ ...t, userId })))
          .returning({ id: tags.id })
      : [];
    if (editing && !Array.isArray(trade))
      await tx.delete(tradeTags).where(eq(tradeTags.tradeId, trade.id));
    const tagIds = plan.existing.concat(added.map((t) => t.id));
    const records = Array.isArray(trade) ? trade : [trade];
    if (tagIds.length)
      await tx
        .insert(tradeTags)
        .values(
          records.flatMap(({ id }) =>
            tagIds.map((tagId) => ({ tradeId: id, tagId })),
          ),
        );
    return trade;
  });
}
