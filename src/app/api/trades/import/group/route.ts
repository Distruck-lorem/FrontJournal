import { and, eq, inArray, isNull, like, ne, sql } from "drizzle-orm";
import { TAKEAWAY_STAGE } from "@/lib/takeaways";
import {
  db,
  trades,
  tradeScreenshots,
  tradingAccounts,
  playbooks,
  tags,
  tradeTags,
} from "@/db";
import { planTagSelection } from "@/lib/trade-tags";
import type { GroupReview } from "@/lib/import-group";
import { requireUser } from "@/lib/auth/server";
import {
  canGroupImport,
  importGroupSchema,
  sharedNotes,
} from "@/lib/import-group";
import { classifyNySession } from "@/lib/futures-math";
import {
  uploadScreenshotObject,
  isObjectStorageConfigured,
} from "@/lib/storage";
import { removeUnusedScreenshots } from "@/lib/remove-unused-screenshot";

class Conflict extends Error {}
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function updateReview(
  tx: Transaction,
  userId: string,
  ids: string[],
  review: GroupReview,
) {
  const {
    playbookId,
    emotionState,
    importantTakeaway,
    takeawayNote,
    addTags = [],
    removeTags = [],
  } = review;
  if (playbookId) {
    const [book] = await tx
      .select({ id: playbooks.id })
      .from(playbooks)
      .where(and(eq(playbooks.id, playbookId), eq(playbooks.userId, userId)))
      .for("key share");
    if (!book)
      throw new Conflict("Playbook tidak tersedia. Muat ulang jurnal.");
  }
  if (
    [playbookId, emotionState, importantTakeaway, takeawayNote].some(
      (value) => value !== undefined,
    )
  ) {
    await tx
      .update(trades)
      .set({
        playbookId,
        emotionState,
        importantTakeaway,
        takeawayNote,
        checkedRules:
          playbookId === undefined
            ? undefined
            : sql`case when ${trades.playbookId} is distinct from ${playbookId}::uuid then '[]'::jsonb else ${trades.checkedRules} end`,
      })
      .where(and(eq(trades.userId, userId), inArray(trades.id, ids)));
  }
  if (!addTags.length && !removeTags.length) return;
  const available = await tx.select().from(tags).where(eq(tags.userId, userId));
  const plan = planTagSelection(available, addTags);
  if (
    !plan ||
    !planTagSelection(available, removeTags) ||
    removeTags.some((id) => plan.existing.includes(id))
  )
    throw new Conflict("Tag tidak tersedia. Muat ulang jurnal.");
  const added = plan.missing.length
    ? await tx
        .insert(tags)
        .values(plan.missing.map((t) => ({ ...t, userId })))
        .returning({ id: tags.id })
    : [];
  if (removeTags.length)
    await tx
      .delete(tradeTags)
      .where(
        and(
          inArray(tradeTags.tradeId, ids),
          inArray(tradeTags.tagId, removeTags),
        ),
      );
  const assign = plan.existing.concat(added.map((t) => t.id));
  if (assign.length)
    await tx
      .insert(tradeTags)
      .values(
        ids.flatMap((tradeId) => assign.map((tagId) => ({ tradeId, tagId }))),
      )
      .onConflictDoNothing();
}
const error = (message: string, status = 400) =>
  Response.json({ error: message }, { status });

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) return error("Unauthorized", 401);
  const form = await request.formData().catch(() => null);
  if (!form) return error("Data impor tidak terbaca.");
  let payload: unknown;
  try {
    payload = JSON.parse(String(form.get("group")));
  } catch {
    return error("Data grup tidak terbaca.");
  }
  const parsed = importGroupSchema.safeParse(payload);
  if (!parsed.success) return error("Periksa data Multi Trade yang dipilih.");
  const group = parsed.data;
  const { accountId, notes, stages } = group;
  const files = form.getAll("screenshot");
  if (
    files.length !== stages.length ||
    !files.every(
      (file): file is File =>
        file instanceof File &&
        file.size > 0 &&
        /^image\/(jpeg|png|webp|gif)$/.test(file.type),
    )
  )
    return error("Pilih screenshot PNG, JPG, WebP atau GIF.");
  if (files.reduce((total, f) => total + f.size, 0) > 4 * 1024 * 1024)
    return error("Total ukuran screenshot maksimal 4 MB.");
  if (files.length && !isObjectStorageConfigured())
    return error("Penyimpanan screenshot belum tersedia.", 503);
  const [account] = await db
    .select({ id: tradingAccounts.id })
    .from(tradingAccounts)
    .where(
      and(
        eq(tradingAccounts.id, accountId),
        eq(tradingAccounts.userId, user.id),
      ),
    );
  if (!account) return error("Akun tidak ditemukan.", 404);

  const importGroupId = crypto.randomUUID();
  const photos: { storageKey: string; stage: string }[] = [];
  const removed: string[] = [];
  try {
    for (const [i, file] of files.entries()) {
      const name = stages[i] === TAKEAWAY_STAGE ? crypto.randomUUID() : i;
      const storageKey = `${user.id}/groups/${importGroupId}/${name}.${file.type.split("/")[1]}`;
      await uploadScreenshotObject(
        storageKey,
        new Uint8Array(await file.arrayBuffer()),
        file.type,
      );
      photos.push({ storageKey, stage: stages[i] });
    }
    const ids = await db.transaction(async (tx) => {
      const result: string[] = [];
      if (group.mode === "new") {
        const sorted = [...group.trades].sort(
          (a, b) => Date.parse(a.entryTime) - Date.parse(b.entryTime),
        );
        const rows = sorted.map((t, i) => ({
          ...t,
          userId: user.id,
          accountId,
          importGroupId,
          importOrder: i + 1,
          notes: notes || null,
          entryTime: new Date(t.entryTime),
          exitTime: t.exitTime ? new Date(t.exitTime) : null,
          nySession: classifyNySession(t.entryTime),
          contracts: String(t.contracts),
          entryPrice: String(t.entryPrice),
          exitPrice: String(t.exitPrice),
          pointsCaptured: String(t.pointsCaptured),
          ticksCaptured: String(t.ticksCaptured),
          grossPnl: String(t.grossPnl),
          commissions: String(t.commissions),
          netPnl: String(t.netPnl),
        }));
        const inserted = await tx
          .insert(trades)
          .values(rows)
          .onConflictDoNothing()
          .returning({ id: trades.id });
        if (inserted.length !== rows.length)
          throw new Conflict(
            "Ada trade yang sudah diimpor. Muat ulang Buku Jurnal dan pilih Gabungkan.",
          );
        result.push(...inserted.map((t) => t.id));
      } else if (group.mode === "existing") {
        const rows = await tx
          .select()
          .from(trades)
          .where(
            and(
              eq(trades.userId, user.id),
              eq(trades.accountId, accountId),
              inArray(trades.id, group.ids),
            ),
          )
          .orderBy(trades.entryTime, trades.createdAt, trades.id)
          .for("update");
        if (rows.length !== group.ids.length || !rows.every(canGroupImport))
          throw new Conflict("Pilih trade yang belum digabung dari satu akun.");
        for (const [i, t] of rows.entries()) {
          await tx
            .update(trades)
            .set({
              importGroupId,
              importOrder: i + 1,
              notes: sharedNotes(t.notes, notes),
            })
            .where(eq(trades.id, t.id));
          result.push(t.id);
        }
      } else {
        const { batch } = group;
        const membership = and(
          eq(trades.userId, user.id),
          eq(trades.accountId, accountId),
          batch.kind === "csv"
            ? eq(trades.importGroupId, batch.id)
            : and(
                isNull(trades.importGroupId),
                isNull(trades.importOrder),
                like(trades.externalHash, "multi:" + batch.id + ":%"),
              ),
        );
        const members = await tx
          .select({ id: trades.id })
          .from(trades)
          .where(membership)
          .orderBy(trades.id)
          .for("update");
        if (
          members.length !== group.ids.length ||
          members.some((row) => !group.ids.includes(row.id))
        )
          throw new Conflict(
            "Isi grup berubah. Muat ulang jurnal sebelum melanjutkan.",
          );
        const target = and(membership, inArray(trades.id, group.ids));
        if (group.mode === "split") {
          await tx
            .update(trades)
            .set({ importGroupId: null, importOrder: 0 })
            .where(target);
        } else {
          if (group.changeNotes)
            await tx
              .update(trades)
              .set({ notes: notes || null })
              .where(target);
          if (group.review)
            await updateReview(tx, user.id, group.ids, group.review);
          for (const [takeaway, remove] of [
            [false, group.remove],
            [true, group.review?.removePhotos ?? []],
          ] as const) {
            if (!remove.length) continue;
            const deleted = await tx
              .delete(tradeScreenshots)
              .where(
                and(
                  eq(tradeScreenshots.userId, user.id),
                  inArray(tradeScreenshots.tradeId, group.ids),
                  takeaway
                    ? eq(tradeScreenshots.stage, TAKEAWAY_STAGE)
                    : ne(tradeScreenshots.stage, TAKEAWAY_STAGE),
                  inArray(tradeScreenshots.id, remove),
                ),
              )
              .returning({ key: tradeScreenshots.storageKey });
            if (deleted.length !== remove.length)
              throw new Conflict(
                "Screenshot berubah. Muat ulang jurnal sebelum mengedit.",
              );
            removed.push(...deleted.map((row) => row.key));
          }
        }
        result.push(...group.ids);
      }
      if (photos.length)
        await tx
          .insert(tradeScreenshots)
          .values(
            result.flatMap((tradeId) =>
              photos.map((photo) => ({ ...photo, tradeId, userId: user.id })),
            ),
          );
      return result;
    });
    await removeUnusedScreenshots(removed).catch(() =>
      console.warn("Screenshot cleanup incomplete"),
    );
    return Response.json({
      importGroupId: "batch" in group ? group.batch.id : importGroupId,
      count: ids.length,
    });
  } catch (e) {
    await removeUnusedScreenshots(
      photos.map((photo) => photo.storageKey),
    ).catch(() => console.warn("Screenshot cleanup incomplete"));
    if (e instanceof Conflict) return error(e.message, 409);
    return error("Grup gagal disimpan. Cek koneksi dan coba lagi.", 500);
  }
}
