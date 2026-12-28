import { eq } from "drizzle-orm";
import { db, tags, tradeTags, trades } from "@/db";
import { planTagSelection } from "./trade-tags";

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Trade = typeof trades.$inferSelect;

// A failed tag assignment must not leave a partial trade or erase old tag links.
export function saveTaggedTrade(
  userId: string,
  selection: unknown,
  write: (tx: Transaction) => Promise<Trade>,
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
    if (editing)
      await tx.delete(tradeTags).where(eq(tradeTags.tradeId, trade.id));
    const tagIds = plan.existing.concat(added.map((t) => t.id));
    if (tagIds.length)
      await tx
        .insert(tradeTags)
        .values(tagIds.map((tagId) => ({ tradeId: trade.id, tagId })));
    return trade;
  });
}
