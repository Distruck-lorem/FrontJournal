import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, propFirmTransactions, tradingAccounts } from "@/db";
import { requireUser } from "@/lib/auth/server";
import {
  buildDefaultFundedRules,
  normalizeAccountRules,
  suggestFundedAccountName,
  type AccountRulesConfig,
} from "@/lib/account-rules";

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const sourceAccountId = String(body.sourceAccountId || "").trim();
  if (!sourceAccountId) {
    return NextResponse.json(
      { error: "ID akun Eval sumber wajib diisi." },
      { status: 400 }
    );
  }

  const [source] = await db
    .select()
    .from(tradingAccounts)
    .where(
      and(
        eq(tradingAccounts.id, sourceAccountId),
        eq(tradingAccounts.userId, user.id)
      )
    );

  if (!source) {
    return NextResponse.json(
      { error: "Akun Eval tidak ditemukan." },
      { status: 404 }
    );
  }

  const fundedName =
    String(body.fundedName || "").trim() ||
    suggestFundedAccountName(source.name);

  const firmName =
    body.firmName !== undefined
      ? String(body.firmName || "").trim() || null
      : source.firmName;

  const parsedBalance = Number(body.initialBalance);
  const initialBalance =
    Number.isFinite(parsedBalance) && parsedBalance > 0
      ? parsedBalance
      : Number(source.initialBalance) || 50000;

  const baseFundedRules = buildDefaultFundedRules(source.rules);
  const normalizedRules: AccountRulesConfig = body.rules
    ? normalizeAccountRules({
        ...baseFundedRules,
        ...body.rules,
        profitTargetEnabled: Boolean(body.rules.profitTargetEnabled ?? false),
      })
    : baseFundedRules;

  const rawActivationFee = Number(body.activationFeeUsd ?? 0);
  const activationFeeUsd =
    Number.isFinite(rawActivationFee) && rawActivationFee > 0
      ? rawActivationFee
      : 0;

  const parsedTxDate = body.activationFeeDate
    ? new Date(String(body.activationFeeDate))
    : new Date();
  const activationFeeDate = Number.isNaN(parsedTxDate.getTime())
    ? new Date()
    : parsedTxDate;

  const activationFeeNotes =
    String(body.activationFeeNotes || "").trim() ||
    `Biaya aktivasi Funded dari Eval "${source.name}"`;

  const result = await db.transaction(async (tx) => {
    const [updatedSource] = await tx
      .update(tradingAccounts)
      .set({
        lifecycleStatus: "EVAL_PASSED",
      })
      .where(
        and(
          eq(tradingAccounts.id, source.id),
          eq(tradingAccounts.userId, user.id)
        )
      )
      .returning();

    const [fundedAccount] = await tx
      .insert(tradingAccounts)
      .values({
        userId: user.id,
        name: fundedName,
        firmName,
        accountType: "prop_funded",
        lifecycleStatus: "FUNDED_ACTIVE",
        initialBalance: initialBalance.toFixed(2),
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
        defaultSymbol: source.defaultSymbol || "MNQ",
        defaultFeePerSide: source.defaultFeePerSide || "0.62",
      })
      .returning();

    let activationTransaction = null;
    if (activationFeeUsd > 0) {
      const [createdTx] = await tx
        .insert(propFirmTransactions)
        .values({
          userId: user.id,
          accountId: fundedAccount.id,
          firmName: firmName || fundedName,
          txType: "ACTIVATION_FEE",
          amountUsd: activationFeeUsd.toFixed(2),
          status: "COMPLETED",
          txDate: activationFeeDate,
          notes: activationFeeNotes,
        })
        .returning();
      activationTransaction = createdTx;
    }

    return {
      sourceAccount: updatedSource,
      fundedAccount,
      activationTransaction,
    };
  });

  return NextResponse.json(result);
}
