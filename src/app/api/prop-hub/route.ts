import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db, propFirmTransactions, tradingAccounts } from "@/db";
import { requireUser } from "@/lib/auth/server";
import type { PropTxStatus, PropTxType } from "@/lib/prop-hub";

const VALID_TX_TYPES: PropTxType[] = [
  "EVAL_FEE",
  "RESET_FEE",
  "ACTIVATION_FEE",
  "SUBSCRIPTION",
  "OTHER_EXPENSE",
  "PAYOUT",
];

const VALID_TX_STATUSES: PropTxStatus[] = [
  "COMPLETED",
  "REQUESTED",
  "APPROVED",
  "PAID",
  "DENIED",
];

function serializeTx(row: typeof propFirmTransactions.$inferSelect) {
  return {
    id: row.id,
    accountId: row.accountId,
    firmName: row.firmName,
    txType: row.txType as PropTxType,
    amountUsd: Number(row.amountUsd),
    status: row.status as PropTxStatus,
    txDate: row.txDate.toISOString(),
    notes: row.notes,
  };
}

export async function GET() {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select()
    .from(propFirmTransactions)
    .where(eq(propFirmTransactions.userId, user.id))
    .orderBy(desc(propFirmTransactions.txDate), desc(propFirmTransactions.createdAt));

  return NextResponse.json({
    transactions: rows.map(serializeTx),
  });
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const txType = String(body.txType || "").toUpperCase() as PropTxType;
  if (!VALID_TX_TYPES.includes(txType)) {
    return NextResponse.json(
      { error: "Tipe transaksi tidak valid." },
      { status: 400 }
    );
  }

  const amount = Number(body.amountUsd);
  if (!Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json(
      { error: "Nominal USD harus lebih dari 0." },
      { status: 400 }
    );
  }

  const defaultStatus: PropTxStatus = txType === "PAYOUT" ? "PAID" : "COMPLETED";
  const rawStatus = String(body.status || defaultStatus).toUpperCase() as PropTxStatus;
  const status = VALID_TX_STATUSES.includes(rawStatus) ? rawStatus : defaultStatus;

  let accountId: string | null =
    body.accountId && String(body.accountId).trim()
      ? String(body.accountId).trim()
      : null;

  let firmName = String(body.firmName || "").trim();

  if (accountId) {
    const [acc] = await db
      .select()
      .from(tradingAccounts)
      .where(
        and(eq(tradingAccounts.id, accountId), eq(tradingAccounts.userId, user.id))
      );
    if (!acc) {
      accountId = null;
    } else if (!firmName) {
      firmName = acc.firmName?.trim() || acc.name;
    }
  }

  if (!firmName) {
    firmName = "Custom";
  }

  const parsedDate = body.txDate ? new Date(String(body.txDate)) : new Date();
  const txDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

  const [created] = await db
    .insert(propFirmTransactions)
    .values({
      userId: user.id,
      accountId,
      firmName,
      txType,
      amountUsd: amount.toFixed(2),
      status,
      txDate,
      notes: body.notes ? String(body.notes).trim() : null,
    })
    .returning();

  return NextResponse.json({ transaction: serializeTx(created) });
}

export async function PATCH(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id) {
    return NextResponse.json({ error: "Missing transaction id" }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(propFirmTransactions)
    .where(
      and(
        eq(propFirmTransactions.id, id),
        eq(propFirmTransactions.userId, user.id)
      )
    );

  if (!existing) {
    return NextResponse.json(
      { error: "Transaction not found" },
      { status: 404 }
    );
  }

  const nextType =
    body.txType && VALID_TX_TYPES.includes(String(body.txType) as PropTxType)
      ? String(body.txType)
      : existing.txType;

  const nextStatus =
    body.status && VALID_TX_STATUSES.includes(String(body.status) as PropTxStatus)
      ? String(body.status)
      : existing.status;

  const nextAmount =
    body.amountUsd !== undefined &&
    Number.isFinite(Number(body.amountUsd)) &&
    Number(body.amountUsd) > 0
      ? Number(body.amountUsd).toFixed(2)
      : existing.amountUsd;

  let nextDate = existing.txDate;
  if (body.txDate) {
    const parsed = new Date(String(body.txDate));
    if (!Number.isNaN(parsed.getTime())) nextDate = parsed;
  }

  const [updated] = await db
    .update(propFirmTransactions)
    .set({
      txType: nextType,
      status: nextStatus,
      amountUsd: nextAmount,
      firmName:
        body.firmName !== undefined
          ? String(body.firmName).trim() || existing.firmName
          : existing.firmName,
      accountId:
        body.accountId !== undefined
          ? body.accountId
            ? String(body.accountId)
            : null
          : existing.accountId,
      txDate: nextDate,
      notes:
        body.notes !== undefined
          ? body.notes
            ? String(body.notes).trim()
            : null
          : existing.notes,
    })
    .where(
      and(
        eq(propFirmTransactions.id, id),
        eq(propFirmTransactions.userId, user.id)
      )
    )
    .returning();

  return NextResponse.json({ transaction: serializeTx(updated) });
}

export async function DELETE(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing transaction id" }, { status: 400 });
  }

  await db
    .delete(propFirmTransactions)
    .where(
      and(
        eq(propFirmTransactions.id, id),
        eq(propFirmTransactions.userId, user.id)
      )
    );

  return NextResponse.json({ ok: true });
}
