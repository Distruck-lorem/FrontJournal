import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, trades, tradeScreenshots } from "@/db";
import { requireUser } from "@/lib/auth/server";
import { MAX_BULK_DELETE } from "@/lib/trade-batch";
import { removeUnusedScreenshots } from "@/lib/remove-unused-screenshot";

const selection = z.object({
  ids: z
    .array(z.uuid())
    .min(1)
    .max(MAX_BULK_DELETE)
    .refine((ids) => new Set(ids).size === ids.length),
});

export async function DELETE(request: Request) {
  const user = await requireUser();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = selection.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return Response.json(
      { error: "Pilihan trade tidak valid." },
      { status: 400 },
    );
  const { ids } = parsed.data;
  const target = and(eq(trades.userId, user.id), inArray(trades.id, ids));
  const files = await db.transaction(async (tx) => {
    const owned = await tx
      .select({ id: trades.id })
      .from(trades)
      .where(target)
      .orderBy(trades.id)
      .for("update");
    if (owned.length !== ids.length) return null;
    const photos = await tx
      .select({ key: tradeScreenshots.storageKey })
      .from(tradeScreenshots)
      .where(
        and(
          eq(tradeScreenshots.userId, user.id),
          inArray(tradeScreenshots.tradeId, ids),
        ),
      );
    await tx.delete(trades).where(target);
    return photos.map((photo) => photo.key);
  });
  if (!files)
    return Response.json(
      { error: "Pilihan berubah. Muat ulang jurnal dan pilih lagi." },
      { status: 409 },
    );
  await removeUnusedScreenshots(files).catch(() =>
    console.warn("Screenshot cleanup incomplete"),
  );
  return Response.json({ count: ids.length });
}
