import { NextResponse } from "next/server";
import { and, asc, eq, like } from "drizzle-orm";
import { z } from "zod";
import { db, playbooks, trades, tradingAccounts } from "@/db";
import { requireUser } from "@/lib/auth/server";
import { classifyNySession } from "@/lib/futures-math";
import { INSTRUMENT_SPECS } from "@/lib/futures-specs";
import { batchFields, resolveResults, netFields } from "@/lib/net-trade-record";
import { saveTaggedTrade } from "@/lib/save-tagged-trade";
import { takeawaySchema } from "@/lib/takeaway-schema";

const schema = z.object({
  ...takeawaySchema.shape,
  requestId: z.uuid(),
  accountId: z.uuid(),
  symbol: z.string().refine((s) => Object.hasOwn(INSTRUMENT_SPECS, s)),
  ...batchFields,
  notes: z.string().max(20000),
  playbookId: z.uuid().nullable(),
  checkedRules: z.array(z.string().max(2000)).max(200),
  followedPlan: z.boolean(),
  setupGrade: z.enum(["A+", "A", "B", "C"]),
  emotionState: z.string().max(100),
  tagIds: z.array(z.string().max(512)).max(200),
});

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      {
        error:
          "Data Multi Trade tidak valid. Periksa akun, jumlah kontrak, waktu dan P&L.",
      },
      { status: 400 },
    );
  const {
    requestId,
    results: raw,
    direction,
    tagIds,
    playbookId,
    contracts,
    ...shared
  } = parsed.data;
  const results = resolveResults(raw, { direction, contracts });
  if (!results)
    return NextResponse.json(
      { error: "Isi arah posisi dan jumlah kontrak untuk setiap trade." },
      { status: 400 },
    );
  const [account] = await db
    .select({ id: tradingAccounts.id })
    .from(tradingAccounts)
    .where(
      and(
        eq(tradingAccounts.id, shared.accountId),
        eq(tradingAccounts.userId, user.id),
      ),
    );
  if (!account)
    return NextResponse.json(
      { error: "Akun tidak tersedia." },
      { status: 404 },
    );
  if (playbookId) {
    const [book] = await db
      .select({ id: playbooks.id })
      .from(playbooks)
      .where(and(eq(playbooks.id, playbookId), eq(playbooks.userId, user.id)));
    if (!book)
      return NextResponse.json(
        { error: "Playbook tidak tersedia." },
        { status: 400 },
      );
  }

  const rows = results.map(
    ({ cents, entryTime, direction, contracts }, index) => ({
      ...shared,
      direction,
      userId: user.id,
      playbookId,
      contracts: String(contracts),
      entryTime: new Date(entryTime),
      nySession: classifyNySession(entryTime),
      externalHash:
        "multi:" + requestId + ":" + String(index + 1).padStart(2, "0"),
      ...netFields(cents),
    }),
  );

  // Retries after a lost response reuse the same request ID. The unique index
  // also protects against concurrent submissions. Never insert a partial set.
  const previous = await db
    .select()
    .from(trades)
    .where(
      and(
        eq(trades.userId, user.id),
        like(trades.externalHash, "multi:" + requestId + ":%"),
      ),
    )
    .orderBy(asc(trades.externalHash));
  if (
    previous.length === rows.length &&
    previous.every(
      (t, i) =>
        t.externalHash === rows[i].externalHash &&
        t.accountId === account.id &&
        t.symbol === shared.symbol &&
        t.direction === rows[i].direction &&
        Number(t.contracts) === results[i].contracts &&
        t.entryTime.getTime() === rows[i].entryTime.getTime() &&
        Number(t.netPnl) === Number(rows[i].netPnl) &&
        t.notes === shared.notes &&
        t.importantTakeaway === (shared.importantTakeaway ?? false) &&
        t.takeawayNote === (shared.takeawayNote ?? null) &&
        t.playbookId === playbookId,
    )
  )
    return NextResponse.json({ tradeIds: previous.map((t) => t.id) });
  if (previous.length)
    return NextResponse.json(
      {
        error:
          "Data penyimpanan sebelumnya berbeda. Periksa jurnal sebelum mencatat lagi.",
      },
      { status: 409 },
    );

  const created = await saveTaggedTrade(user.id, tagIds, async (tx) =>
    tx.insert(trades).values(rows).returning(),
  );
  if (!created)
    return NextResponse.json(
      { error: "Tag tidak tersedia. Muat ulang daftar tag." },
      { status: 400 },
    );
  return NextResponse.json({ tradeIds: created.map((t) => t.id) });
}
