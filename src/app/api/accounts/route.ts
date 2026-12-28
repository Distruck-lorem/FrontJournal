import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, tradingAccounts } from "@/db";
import { requireUser } from "@/lib/auth/server";
import {
  normalizeAccountRules,
  type AccountRulesConfig,
} from "@/lib/account-rules";

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const normalizedRules: AccountRulesConfig = normalizeAccountRules(
    body.rules,
    {
      profitTarget:
        body.profitTarget != null && body.profitTarget !== ""
          ? Number(body.profitTarget)
          : null,
      maxDrawdownLimit:
        body.maxDrawdownLimit != null && body.maxDrawdownLimit !== ""
          ? Number(body.maxDrawdownLimit)
          : null,
      dailyLossLimit:
        body.dailyLossLimit != null && body.dailyLossLimit !== ""
          ? Number(body.dailyLossLimit)
          : null,
    }
  );

  const accountType = String(body.accountType || "personal");
  const defaultLifecycle =
    accountType === "prop_funded" ? "FUNDED_ACTIVE" : "EVAL_ACTIVE";

  const [created] = await db
    .insert(tradingAccounts)
    .values({
      userId: user.id,
      name: String(body.name || "Akun Trading Custom").trim(),
      firmName:
        body.firmName != null && String(body.firmName).trim()
          ? String(body.firmName).trim()
          : null,
      accountType,
      lifecycleStatus: String(body.lifecycleStatus || defaultLifecycle),
      initialBalance: String(Number(body.initialBalance) || 50000),
      dailyLossLimit: normalizedRules.dailyLossEnabled
        ? String(normalizedRules.dailyLossLimitUsd)
        : null,
      maxDrawdownLimit: normalizedRules.maxDrawdownEnabled
        ? String(normalizedRules.maxDrawdownUsd)
        : null,
      profitTarget: normalizedRules.profitTargetEnabled
        ? String(normalizedRules.profitTargetUsd)
        : null,
      rules: normalizedRules,
      defaultSymbol: String(body.defaultSymbol || "MNQ"),
      defaultFeePerSide: String(
        body.defaultFeePerSide != null ? Number(body.defaultFeePerSide) : 0.62
      ),
    })
    .returning();

  return NextResponse.json({ account: created });
}

export async function PATCH(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const id = String(body.id || "");
  if (!id) {
    return NextResponse.json({ error: "Missing account id" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(tradingAccounts)
    .where(and(eq(tradingAccounts.id, id), eq(tradingAccounts.userId, user.id)));

  if (!existing) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const normalizedRules: AccountRulesConfig = normalizeAccountRules(
    body.rules ?? existing.rules,
    {
      profitTarget:
        existing.profitTarget != null ? Number(existing.profitTarget) : null,
      maxDrawdownLimit:
        existing.maxDrawdownLimit != null
          ? Number(existing.maxDrawdownLimit)
          : null,
      dailyLossLimit:
        existing.dailyLossLimit != null ? Number(existing.dailyLossLimit) : null,
    }
  );

  const [updated] = await db
    .update(tradingAccounts)
    .set({
      name:
        body.name !== undefined
          ? String(body.name).trim() || existing.name
          : existing.name,
      firmName:
        body.firmName !== undefined
          ? String(body.firmName ?? "").trim() || null
          : existing.firmName,
      accountType:
        body.accountType !== undefined
          ? String(body.accountType)
          : existing.accountType,
      lifecycleStatus:
        body.lifecycleStatus !== undefined
          ? String(body.lifecycleStatus)
          : existing.lifecycleStatus,
      initialBalance:
        body.initialBalance !== undefined
          ? String(Number(body.initialBalance) || Number(existing.initialBalance))
          : existing.initialBalance,
      defaultSymbol:
        body.defaultSymbol !== undefined
          ? String(body.defaultSymbol)
          : existing.defaultSymbol,
      defaultFeePerSide:
        body.defaultFeePerSide !== undefined
          ? String(Number(body.defaultFeePerSide))
          : existing.defaultFeePerSide,
      dailyLossLimit: normalizedRules.dailyLossEnabled
        ? String(normalizedRules.dailyLossLimitUsd)
        : null,
      maxDrawdownLimit: normalizedRules.maxDrawdownEnabled
        ? String(normalizedRules.maxDrawdownUsd)
        : null,
      profitTarget: normalizedRules.profitTargetEnabled
        ? String(normalizedRules.profitTargetUsd)
        : null,
      rules: normalizedRules,
    })
    .where(and(eq(tradingAccounts.id, id), eq(tradingAccounts.userId, user.id)))
    .returning();

  return NextResponse.json({ account: updated });
}

export async function DELETE(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing account id" }, { status: 400 });
  }

  await db
    .delete(tradingAccounts)
    .where(and(eq(tradingAccounts.id, id), eq(tradingAccounts.userId, user.id)));

  return NextResponse.json({ ok: true });
}
