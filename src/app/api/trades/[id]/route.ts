import { saveTaggedTrade } from "@/lib/save-tagged-trade";
import { takeawaySchema } from "@/lib/takeaway-schema";
import { centsSchema, isNetRecord, netFields } from "@/lib/net-trade-record";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import {
  db,
  trades,
  tradeScreenshots,
  tradingAccounts,
} from "@/db";
import { requireUser } from "@/lib/auth/server";
import {
  calculateTradeMetrics,
  classifyNySession,
  type TradeDirection,
} from "@/lib/futures-math";
import { removeUnusedScreenshot } from "@/lib/remove-unused-screenshot";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const [existing] = await db
    .select()
    .from(trades)
    .where(and(eq(trades.id, id), eq(trades.userId, user.id)));

  if (!existing) {
    return NextResponse.json({ error: "Trade not found" }, { status: 404 });
  }

  const body = await request.json();
  const takeaway = takeawaySchema.safeParse(body);
  if (!takeaway.success) {
    return NextResponse.json({ error: "Catatan takeaway tidak valid." }, { status: 400 });
  }
  // Bookmarking an old execution should never recalculate its fees or prices.
  if (Object.keys(takeaway.data).length && Object.keys(body).every(key => Object.hasOwn(takeaway.data, key))) {
    const [trade] = await db.update(trades).set(takeaway.data)
      .where(and(eq(trades.id, id), eq(trades.userId, user.id))).returning();
    return NextResponse.json({ trade });
  }
  const targetAccountId = body.accountId
    ? String(body.accountId)
    : existing.accountId;
  const [account] = await db
    .select()
    .from(tradingAccounts)
    .where(
      and(
        eq(tradingAccounts.id, targetAccountId),
        eq(tradingAccounts.userId, user.id)
      )
    );

  if (!account) {
    return NextResponse.json(
      { error: "Akun trading tidak ditemukan" },
      { status: 404 }
    );
  }

  const direction: TradeDirection =
    (body.direction ?? existing.direction) === "SHORT" ? "SHORT" : "LONG";
  const contracts = Number(body.contracts ?? existing.contracts) || 1;
  const entryPrice = Number(body.entryPrice ?? existing.entryPrice);
  const exitPrice =
    body.exitPrice === "" || body.exitPrice === null
      ? null
      : body.exitPrice !== undefined
      ? Number(body.exitPrice)
      : existing.exitPrice != null
      ? Number(existing.exitPrice)
      : null;
  const stopLoss =
    body.stopLoss === "" || body.stopLoss === null
      ? null
      : body.stopLoss !== undefined
      ? Number(body.stopLoss)
      : existing.stopLoss != null
      ? Number(existing.stopLoss)
      : null;
  const takeProfit =
    body.takeProfit === "" || body.takeProfit === null
      ? null
      : body.takeProfit !== undefined
      ? Number(body.takeProfit)
      : existing.takeProfit != null
      ? Number(existing.takeProfit)
      : null;
  const commissionsOverride =
    body.commissions !== "" && body.commissions != null
      ? Number(body.commissions)
      : null;

  const entryTime = body.entryTime
    ? new Date(body.entryTime)
    : existing.entryTime;
  const exitTime =
    body.exitTime === "" || body.exitTime === null
      ? null
      : body.exitTime
      ? new Date(body.exitTime)
      : existing.exitTime;

  const manual = isNetRecord(existing.externalHash);
  const cents = centsSchema.safeParse(
    body.netCents === undefined ? Math.round(Number(existing.netPnl) * 100) : body.netCents
  );
  if (manual && (!cents.success || !Number.isFinite(entryTime.getTime()) ||
    !Number.isFinite(contracts) || contracts <= 0 || contracts >= 1e8)) {
    return NextResponse.json({ error: "P&L, kontrak atau waktu tidak valid." }, { status: 400 });
  }
  const calc = calculateTradeMetrics({
    symbol: String(body.symbol ?? existing.symbol),
    direction,
    contracts,
    entryPrice,
    exitPrice,
    stopLoss,
    commissionsOverride,
    feePerSide: account ? Number(account.defaultFeePerSide) : undefined,
  });

  const updated = await saveTaggedTrade(user.id, body.tagIds, async (tx) => {
    const [updated] = await tx
      .update(trades)
      .set({
        accountId: account.id,
        playbookId:
          body.playbookId !== undefined
            ? body.playbookId || null
            : existing.playbookId,
        symbol: calc.normalizedSymbol,
        direction,
        status: calc.status,
        entryTime,
        exitTime,
        nySession: body.nySession || classifyNySession(entryTime),
        contracts: String(contracts),
        entryPrice: String(entryPrice),
        exitPrice: exitPrice != null ? String(exitPrice) : null,
        stopLoss: stopLoss != null ? String(stopLoss) : null,
        takeProfit: takeProfit != null ? String(takeProfit) : null,
        pointsCaptured: String(calc.pointsCaptured),
        ticksCaptured: String(calc.ticksCaptured),
        grossPnl: String(calc.grossPnl),
        commissions: String(calc.commissions),
        netPnl: String(calc.netPnl),
        initialRiskUsd:
          calc.initialRiskUsd != null ? String(calc.initialRiskUsd) : null,
        rMultiple: calc.rMultiple != null ? String(calc.rMultiple) : null,
        ...(manual && cents.success ? netFields(cents.data) : {}),
        setupGrade: body.setupGrade ?? existing.setupGrade,
        checkedRules: Array.isArray(body.checkedRules)
          ? body.checkedRules
          : existing.checkedRules,
        followedPlan:
          typeof body.followedPlan === "boolean"
            ? body.followedPlan
            : existing.followedPlan,
        emotionState: body.emotionState ?? existing.emotionState,
        notes: body.notes !== undefined ? body.notes : existing.notes,
        ...takeaway.data,
      })
      .where(and(eq(trades.id, id), eq(trades.userId, user.id)))
      .returning();
    return updated;
  }, true);
  if (!updated) {
    return NextResponse.json(
      { error: "Tag tidak tersedia. Muat ulang daftar tag lalu coba lagi." },
      { status: 400 }
    );
  }

  return NextResponse.json({ trade: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const screens = await db
    .select()
    .from(tradeScreenshots)
    .where(
      and(eq(tradeScreenshots.tradeId, id), eq(tradeScreenshots.userId, user.id))
    );

  await db
    .delete(trades)
    .where(and(eq(trades.id, id), eq(trades.userId, user.id)));

  await Promise.all(screens.map((s) => removeUnusedScreenshot(s.storageKey)));
  return NextResponse.json({ ok: true });
}
