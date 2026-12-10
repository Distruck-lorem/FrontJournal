import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, trades, tradeScreenshots } from "@/db";
import { requireUser } from "@/lib/auth/server";
import {
  deleteScreenshotObject,
  getScreenshotPresignedUrl,
  isObjectStorageConfigured,
  uploadScreenshotObject,
} from "@/lib/storage";

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isObjectStorageConfigured()) {
    return NextResponse.json(
      { error: "Neon Object Storage belum terkonfigurasi di environment" },
      { status: 503 }
    );
  }

  const formData = await request.formData();
  const file = formData.get("file");
  const tradeId = String(formData.get("tradeId") || "");
  const stage = String(formData.get("stage") || "ENTRY");
  const caption = String(formData.get("caption") || "");

  if (!(file instanceof File) || !tradeId) {
    return NextResponse.json(
      { error: "File gambar dan tradeId wajib diisi" },
      { status: 400 }
    );
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Format gambar harus PNG, JPG, WEBP, atau GIF" },
      { status: 400 }
    );
  }

  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Ukuran gambar maksimal 8 MB" },
      { status: 400 }
    );
  }

  const [trade] = await db
    .select({ id: trades.id })
    .from(trades)
    .where(and(eq(trades.id, tradeId), eq(trades.userId, user.id)));

  if (!trade) {
    return NextResponse.json(
      { error: "Transaksi tidak ditemukan" },
      { status: 404 }
    );
  }

  const ext = file.type.split("/")[1] || "png";
  const storageKey = `${user.id}/${trade.id}/${stage.toLowerCase()}-${crypto.randomUUID()}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  await uploadScreenshotObject(storageKey, bytes, file.type);

  const [saved] = await db
    .insert(tradeScreenshots)
    .values({
      userId: user.id,
      tradeId: trade.id,
      storageKey,
      stage,
      caption: caption || null,
    })
    .returning();

  const url = await getScreenshotPresignedUrl(storageKey);

  return NextResponse.json({
    screenshot: {
      ...saved,
      url,
    },
  });
}

export async function DELETE(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing screenshot id" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(tradeScreenshots)
    .where(
      and(eq(tradeScreenshots.id, id), eq(tradeScreenshots.userId, user.id))
    );

  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await deleteScreenshotObject(existing.storageKey);
  await db
    .delete(tradeScreenshots)
    .where(and(eq(tradeScreenshots.id, id), eq(tradeScreenshots.userId, user.id)));

  return NextResponse.json({ ok: true });
}
