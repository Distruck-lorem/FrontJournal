import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { TAKEAWAY_STAGE } from "@/lib/takeaways";
import { and, eq } from "drizzle-orm";
import { db, trades, tradeScreenshots } from "@/db";
import { requireUser } from "@/lib/auth/server";
import { z } from "zod";
import {
  downloadScreenshotObject,
  getScreenshotPresignedUrl,
  isObjectStorageConfigured,
  uploadScreenshotObject,
} from "@/lib/storage";
import { removeUnusedScreenshot } from "@/lib/remove-unused-screenshot";

const ALLOWED_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

// Read one owned screenshot through the app so the canvas does not depend on
// storage CORS or an expiring signed URL. No client supplied storage paths.
export async function GET(request: Request) {
  const user = await requireUser();
  if (!user) return new Response(null, { status: 401 });
  const params = new URL(request.url).searchParams;
  const id = z.uuid().safeParse(params.get("id"));
  const tradeId = z.uuid().safeParse(params.get("tradeId"));
  if (!id.success || !tradeId.success)
    return new Response(null, { status: 400 });
  const [row] = await db
    .select({ key: tradeScreenshots.storageKey })
    .from(tradeScreenshots)
    .innerJoin(trades, eq(trades.id, tradeScreenshots.tradeId))
    .where(
      and(
        eq(tradeScreenshots.id, id.data),
        eq(trades.id, tradeId.data),
        eq(trades.userId, user.id),
        eq(tradeScreenshots.userId, user.id),
      ),
    );
  if (!row) return new Response(null, { status: 404 });
  try {
    const file = await downloadScreenshotObject(row.key);
    if (!ALLOWED_TYPES.has(file.type))
      return new Response(null, { status: 415 });
    if (file.size > MAX_SIZE_BYTES) return new Response(null, { status: 413 });
    return new Response(file.stream(), {
      headers: {
        "Content-Type": file.type,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isObjectStorageConfigured()) {
    return NextResponse.json(
      { error: "Neon Object Storage belum terkonfigurasi di environment" },
      { status: 503 },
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
      { status: 400 },
    );
  }

  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json(
      { error: "Format gambar harus PNG, JPG, WEBP, atau GIF" },
      { status: 400 },
    );
  }

  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json(
      { error: "Ukuran gambar maksimal 8 MB" },
      { status: 400 },
    );
  }

  const [trade] = await db
    .select({ id: trades.id })
    .from(trades)
    .where(and(eq(trades.id, tradeId), eq(trades.userId, user.id)));

  if (!trade) {
    return NextResponse.json(
      { error: "Transaksi tidak ditemukan" },
      { status: 404 },
    );
  }

  const ext = file.type.split("/")[1] || "png";
  const bytes = new Uint8Array(await file.arrayBuffer());
  const path = `${user.id}/${trade.id}/${stage.toLowerCase()}-${crypto.randomUUID()}`;
  const storageKey = stage === TAKEAWAY_STAGE
    ? `${path}/${createHash("sha256").update(bytes).digest("hex")}.${ext}`
    : `${path}.${ext}`;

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
    return NextResponse.json(
      { error: "Missing screenshot id" },
      { status: 400 },
    );
  }

  const [existing] = await db
    .select()
    .from(tradeScreenshots)
    .where(
      and(eq(tradeScreenshots.id, id), eq(tradeScreenshots.userId, user.id)),
    );

  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  await db
    .delete(tradeScreenshots)
    .where(
      and(eq(tradeScreenshots.id, id), eq(tradeScreenshots.userId, user.id)),
    );

  await removeUnusedScreenshot(existing.storageKey);
  return NextResponse.json({ ok: true });
}
