import { and, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { db, trades, tradeScreenshots, tradeTags } from "@/db";
import { requireUser } from "@/lib/auth/server";
import { mergedReview, mergeRequest } from "@/lib/merge-trades";
import { tradeBatch } from "@/lib/trade-batch";
import { z } from "zod";

const error = (message: string, status: number) =>
  Response.json({ error: message }, { status });
export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) return error("Unauthorized", 401);
  const parsed = mergeRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Pilihan pasangan tidak valid.", 400);
  const { pairs } = parsed.data;
  const ids = pairs.flatMap((p) => [p.manualId, p.csvId]);
  const destinations = new Map(pairs.map((p) => [p.manualId, p.csvId]));
  const manualIds = [...destinations.keys()];
  const owned = eq(trades.userId, user.id);
  const merged = await db.transaction(async (tx) => {
    // Lock the full manual batches in a stable order, even for partial merges.
    const originals = await tx
      .select({
        externalHash: trades.externalHash,
        importGroupId: trades.importGroupId,
        importOrder: trades.importOrder,
      })
      .from(trades)
      .where(and(owned, inArray(trades.id, manualIds)));
    const batches = new Set(
      originals
        .map(tradeBatch)
        .flatMap((b) =>
          b?.kind === "manual" && z.uuid().safeParse(b.id).success
            ? [b.id]
            : [],
        ),
    );
    const rows = await tx
      .select()
      .from(trades)
      .where(
        and(
          owned,
          or(
            inArray(trades.id, ids),
            ...[...batches].map((id) =>
              like(trades.externalHash, "multi:" + id + ":%"),
            ),
          ),
        ),
      )
      .orderBy(trades.id)
      .for("update");
    const byId = new Map(rows.map((t) => [t.id, t]));
    const groups = new Map<string, { id: string; accountId: string }>();
    const updates = [];
    for (const { manualId, csvId } of pairs) {
      const manual = byId.get(manualId),
        csv = byId.get(csvId);
      if (!manual || !csv) return false;
      const review = mergedReview(manual, csv);
      if (!review) return false;
      const batch = tradeBatch(manual);
      if (batch?.kind === "manual") {
        if (!batches.has(batch.id)) return false;
        if (!groups.has(batch.id))
          groups.set(batch.id, {
            id: crypto.randomUUID(),
            accountId: manual.accountId,
          });
        if (groups.get(batch.id)?.accountId !== manual.accountId) return false;
      }
      updates.push({
        csvId,
        fields: {
          ...review,
          importGroupId:
            batch?.kind === "manual"
              ? groups.get(batch.id)!.id
              : (manual.importGroupId ?? csv.importGroupId),
          importOrder: batch?.order ?? csv.importOrder,
        },
      });
    }
    // Manual group membership used to live in the hash. Give remaining
    // siblings explicit membership without changing their net-only hashes.
    for (const [id, group] of groups) {
      await tx
        .update(trades)
        .set({
          importGroupId: group.id,
          importOrder: sql`split_part(${trades.externalHash}, ':', 3)::integer`,
        })
        .where(
          and(
            owned,
            eq(trades.accountId, group.accountId),
            isNull(trades.importGroupId),
            isNull(trades.importOrder),
            like(trades.externalHash, "multi:" + id + ":%"),
          ),
        );
    }
    for (const { csvId, fields } of updates) {
      await tx
        .update(trades)
        .set(fields)
        .where(and(owned, eq(trades.id, csvId)));
    }
    const links = await tx
      .select()
      .from(tradeTags)
      .where(inArray(tradeTags.tradeId, manualIds));
    if (links.length)
      await tx
        .insert(tradeTags)
        .values(
          links.map((t) => ({
            tradeId: destinations.get(t.tradeId)!,
            tagId: t.tagId,
          })),
        )
        .onConflictDoNothing();

    // Move both chart and Takeaway references; no storage objects are removed.
    const cases = pairs.map(
      (p) => sql`when ${p.manualId}::uuid then ${p.csvId}::uuid`,
    );
    await tx
      .update(tradeScreenshots)
      .set({
        tradeId: sql`case ${tradeScreenshots.tradeId} ${sql.join(cases, sql` `)} end`,
      })
      .where(
        and(
          eq(tradeScreenshots.userId, user.id),
          inArray(tradeScreenshots.tradeId, manualIds),
        ),
      );
    await tx.delete(trades).where(and(owned, inArray(trades.id, manualIds)));
    return true;
  });
  return merged
    ? Response.json({ count: pairs.length })
    : error(
        "Pasangan berubah, tidak cocok, atau catatan gabungan terlalu panjang. Muat ulang dan periksa lagi.",
        409,
      );
}
