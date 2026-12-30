import { and, eq, inArray } from "drizzle-orm";
import { db, trades, tradeScreenshots, tradingAccounts } from "@/db";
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
import { removeUnusedScreenshot } from "@/lib/remove-unused-screenshot";

class Conflict extends Error {}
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
  if (!parsed.success)
    return error("Periksa jumlah entry dan data CSV yang dipilih.");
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
  try {
    for (const [i, file] of files.entries()) {
      const storageKey = `${user.id}/groups/${importGroupId}/${i}.${file.type.split("/")[1]}`;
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
      } else {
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
          throw new Conflict(
            "Pilih trade CSV yang belum digabung dari satu akun.",
          );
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
    return Response.json({ importGroupId, count: ids.length });
  } catch (e) {
    await Promise.allSettled(
      photos.map((photo) => removeUnusedScreenshot(photo.storageKey)),
    );
    if (e instanceof Conflict) return error(e.message, 409);
    return error("Grup gagal disimpan. Cek koneksi dan coba lagi.", 500);
  }
}
