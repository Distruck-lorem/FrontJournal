import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, trades, tradingAccounts } from "@/db";
import { requireUser } from "@/lib/auth/server";
import type { ParsedImportTrade } from "@/lib/csv-importers";

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const accountId = String(body.accountId || "");
  const items: ParsedImportTrade[] = Array.isArray(body.trades)
    ? body.trades
    : [];

  if (!accountId || items.length === 0) {
    return NextResponse.json(
      { error: "Pilih akun dan minimal 1 transaksi valid" },
      { status: 400 }
    );
  }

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

  let importedCount = 0;
  let skippedDuplicateCount = 0;

  for (const item of items) {
    const inserted = await db
      .insert(trades)
      .values({
        userId: user.id,
        accountId: account.id,
        symbol: item.symbol,
        direction: item.direction,
        status: item.status,
        entryTime: new Date(item.entryTime),
        exitTime: item.exitTime ? new Date(item.exitTime) : null,
        nySession: item.nySession,
        contracts: String(item.contracts),
        entryPrice: String(item.entryPrice),
        exitPrice: String(item.exitPrice),
        pointsCaptured: String(item.pointsCaptured),
        ticksCaptured: String(item.ticksCaptured),
        grossPnl: String(item.grossPnl),
        commissions: String(item.commissions),
        netPnl: String(item.netPnl),
        followedPlan: true,
        emotionState: "Calm",
        externalHash: item.externalHash,
      })
      .onConflictDoNothing()
      .returning({ id: trades.id });

    if (inserted.length > 0) {
      importedCount++;
    } else {
      skippedDuplicateCount++;
    }
  }

  return NextResponse.json({
    importedCount,
    skippedDuplicateCount,
  });
}
