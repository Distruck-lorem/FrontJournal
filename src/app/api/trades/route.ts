import { saveTaggedTrade } from "@/lib/save-tagged-trade";
import { takeawaySchema } from "@/lib/takeaway-schema";
import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, trades, tradingAccounts } from "@/db";
import { requireUser } from "@/lib/auth/server";
import {
  calculateTradeMetrics,
  classifyNySession,
  type TradeDirection,
} from "@/lib/futures-math";

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const takeaway = takeawaySchema.safeParse(body);
  if (!takeaway.success) {
    return NextResponse.json({ error: "Catatan takeaway tidak valid." }, { status: 400 });
  }
  const accountId = String(body.accountId || "");
  const [account] = await db
    .select()
    .from(tradingAccounts)
    .where(
      and(eq(tradingAccounts.id, accountId), eq(tradingAccounts.userId, user.id))
    );

  if (!account) {
    return NextResponse.json(
      { error: "Akun trading tidak ditemukan" },
      { status: 404 }
    );
  }

  const direction: TradeDirection =
    body.direction === "SHORT" ? "SHORT" : "LONG";
  const contracts = Number(body.contracts) || 1;
  const entryPrice = Number(body.entryPrice);
  const exitPrice =
    body.exitPrice !== "" && body.exitPrice != null
      ? Number(body.exitPrice)
      : null;
  const stopLoss =
    body.stopLoss !== "" && body.stopLoss != null
      ? Number(body.stopLoss)
      : null;
  const takeProfit =
    body.takeProfit !== "" && body.takeProfit != null
      ? Number(body.takeProfit)
      : null;
  const commissionsOverride =
    body.commissions !== "" && body.commissions != null
      ? Number(body.commissions)
      : null;

  const entryTime = body.entryTime ? new Date(body.entryTime) : new Date();
  const exitTime = body.exitTime ? new Date(body.exitTime) : null;

  const calc = calculateTradeMetrics({
    symbol: String(body.symbol || account.defaultSymbol || "MNQ"),
    direction,
    contracts,
    entryPrice,
    exitPrice,
    stopLoss,
    commissionsOverride,
    feePerSide: Number(account.defaultFeePerSide),
  });

  const nySession = body.nySession || classifyNySession(entryTime);

  const created = await saveTaggedTrade(user.id, body.tagIds, async (tx) => {
    const [created] = await tx
      .insert(trades)
      .values({
        userId: user.id,
        accountId: account.id,
        playbookId: body.playbookId || null,
        symbol: calc.normalizedSymbol,
        direction,
        status: calc.status,
        entryTime,
        exitTime,
        nySession,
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
        setupGrade: body.setupGrade || "A",
        checkedRules: Array.isArray(body.checkedRules) ? body.checkedRules : [],
        followedPlan:
          typeof body.followedPlan === "boolean" ? body.followedPlan : true,
        emotionState: body.emotionState || "Calm",
        notes: body.notes || null,
        ...takeaway.data,
      })
      .returning();
    return created;
  });
  if (!created) {
    return NextResponse.json(
      { error: "Tag tidak tersedia. Muat ulang daftar tag lalu coba lagi." },
      { status: 400 }
    );
  }

  return NextResponse.json({ trade: created });
}
