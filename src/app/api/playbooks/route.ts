import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, playbooks } from "@/db";
import { requireUser } from "@/lib/auth/server";

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const rules = Array.isArray(body.checklistRules)
    ? body.checklistRules.map((r: unknown) => String(r).trim()).filter(Boolean)
    : [];

  const [created] = await db
    .insert(playbooks)
    .values({
      userId: user.id,
      name: String(body.name || "Strategi Baru").trim(),
      description: body.description ? String(body.description).trim() : null,
      checklistRules: rules,
      targetRrr: String(Number(body.targetRrr) || 2),
    })
    .returning();

  return NextResponse.json({ playbook: created });
}

export async function DELETE(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing playbook id" }, { status: 400 });
  }

  await db
    .delete(playbooks)
    .where(and(eq(playbooks.id, id), eq(playbooks.userId, user.id)));

  return NextResponse.json({ ok: true });
}
