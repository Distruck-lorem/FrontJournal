import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, tags } from "@/db";
import { requireUser } from "@/lib/auth/server";

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const category = String(body.category || "psychology").trim();
  const label = String(body.label || "Tag Baru").trim();

  const existingTags = await db
    .select()
    .from(tags)
    .where(and(eq(tags.userId, user.id), eq(tags.category, category)));
  const duplicate = existingTags.find(
    (t) => t.label.trim().toLowerCase() === label.toLowerCase()
  );
  if (duplicate) {
    return NextResponse.json({ tag: duplicate });
  }

  const [created] = await db
    .insert(tags)
    .values({
      userId: user.id,
      category,
      label,
      color: String(body.color || "#10b981"),
    })
    .returning();

  return NextResponse.json({ tag: created });
}

export async function DELETE(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing tag id" }, { status: 400 });
  }

  await db
    .delete(tags)
    .where(and(eq(tags.id, id), eq(tags.userId, user.id)));

  return NextResponse.json({ ok: true });
}
