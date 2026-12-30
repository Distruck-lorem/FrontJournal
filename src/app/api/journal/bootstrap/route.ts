import { NextResponse } from "next/server";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  db,
  playbooks,
  tags,
  trades,
  tradeScreenshots,
  tradeTags,
  tradingAccounts,
} from "@/db";
import { requireUser } from "@/lib/auth/server";
import { ensureUserWorkspaceSeeded } from "@/lib/seed-defaults";
import { getScreenshotPresignedUrl } from "@/lib/storage";
import { normalizeAccountRules } from "@/lib/account-rules";
import { isNetRecord } from "@/lib/net-trade-record";
import { splitAttachments } from "@/lib/takeaways";

export async function GET(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureUserWorkspaceSeeded(user.id);

  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("accountId");

  const [userAccounts, userPlaybooks, userTags] = await Promise.all([
    db
      .select()
      .from(tradingAccounts)
      .where(eq(tradingAccounts.userId, user.id))
      .orderBy(tradingAccounts.createdAt),
    db
      .select()
      .from(playbooks)
      .where(eq(playbooks.userId, user.id))
      .orderBy(playbooks.createdAt),
    db
      .select()
      .from(tags)
      .where(eq(tags.userId, user.id))
      .orderBy(tags.category, tags.label),
  ]);

  const activeAccountId =
    accountId && accountId !== "ALL" ? accountId : null;

  const tradeWhere = activeAccountId
    ? and(eq(trades.userId, user.id), eq(trades.accountId, activeAccountId))
    : eq(trades.userId, user.id);

  const userTrades = await db
    .select()
    .from(trades)
    .where(tradeWhere)
    .orderBy(desc(trades.entryTime), trades.createdAt, trades.externalHash);

  const tradeIds = userTrades.map((t) => t.id);

  let tagLinks: Array<{ tradeId: string; tagId: string }> = [];
  let screenshotRows: Array<typeof tradeScreenshots.$inferSelect> = [];

  if (tradeIds.length > 0) {
    [tagLinks, screenshotRows] = await Promise.all([
      db
        .select()
        .from(tradeTags)
        .where(inArray(tradeTags.tradeId, tradeIds)),
      db
        .select()
        .from(tradeScreenshots)
        .where(and(eq(tradeScreenshots.userId, user.id), inArray(tradeScreenshots.tradeId, tradeIds)))
        .orderBy(tradeScreenshots.createdAt, tradeScreenshots.id),
    ]);
  }

  // Each entry in a CSV group can reference the same screenshot.
  const urls = new Map<string, Promise<string | null>>();
  const screenshotsWithUrls = await Promise.all(
    screenshotRows.map(async (s) => {
      const url = urls.get(s.storageKey) ?? getScreenshotPresignedUrl(s.storageKey);
      urls.set(s.storageKey, url);
      return { ...s, url: await url };
    })
  );

  const tagMap = new Map<string, string[]>();
  for (const link of tagLinks) {
    const arr = tagMap.get(link.tradeId) ?? [];
    arr.push(link.tagId);
    tagMap.set(link.tradeId, arr);
  }

  const screenMap = new Map<
    string,
    Array<(typeof screenshotsWithUrls)[number]>
  >();
  for (const sc of screenshotsWithUrls) {
    const arr = screenMap.get(sc.tradeId) ?? [];
    arr.push(sc);
    screenMap.set(sc.tradeId, arr);
  }

  const enrichedTrades = userTrades.map((t) => ({
    ...t,
    contracts: Number(t.contracts),
    entryPrice: isNetRecord(t.externalHash) ? null : Number(t.entryPrice),
    exitPrice: t.exitPrice != null ? Number(t.exitPrice) : null,
    stopLoss: t.stopLoss != null ? Number(t.stopLoss) : null,
    takeProfit: t.takeProfit != null ? Number(t.takeProfit) : null,
    pointsCaptured: Number(t.pointsCaptured),
    ticksCaptured: Number(t.ticksCaptured),
    grossPnl: Number(t.grossPnl),
    commissions: Number(t.commissions),
    netPnl: Number(t.netPnl),
    initialRiskUsd: t.initialRiskUsd != null ? Number(t.initialRiskUsd) : null,
    rMultiple: t.rMultiple != null ? Number(t.rMultiple) : null,
    tagIds: tagMap.get(t.id) ?? [],
    ...splitAttachments(screenMap.get(t.id) ?? []),
  }));

  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
    },
    accounts: userAccounts.map((a) => {
      const dailyLossLimit =
        a.dailyLossLimit != null ? Number(a.dailyLossLimit) : null;
      const maxDrawdownLimit =
        a.maxDrawdownLimit != null ? Number(a.maxDrawdownLimit) : null;
      const profitTarget =
        a.profitTarget != null ? Number(a.profitTarget) : null;
      return {
        ...a,
        firmName: a.firmName ?? null,
        lifecycleStatus:
          a.lifecycleStatus ??
          (a.accountType === "prop_funded" ? "FUNDED_ACTIVE" : "EVAL_ACTIVE"),
        initialBalance: Number(a.initialBalance),
        dailyLossLimit,
        maxDrawdownLimit,
        profitTarget,
        rules: normalizeAccountRules(a.rules, {
          profitTarget,
          maxDrawdownLimit,
          dailyLossLimit,
        }),
        defaultFeePerSide: Number(a.defaultFeePerSide),
      };
    }),
    playbooks: userPlaybooks.map((p) => ({
      ...p,
      targetRrr: p.targetRrr != null ? Number(p.targetRrr) : 2,
    })),
    tags: userTags,
    trades: enrichedTrades,
  });
}

// POST /api/journal/bootstrap -> Seed realistic sample NASDAQ Futures trades for demo exploration
export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const accountId = body.accountId as string | undefined;

  const [account] = accountId
    ? await db
        .select()
        .from(tradingAccounts)
        .where(
          and(
            eq(tradingAccounts.id, accountId),
            eq(tradingAccounts.userId, user.id)
          )
        )
    : await db
        .select()
        .from(tradingAccounts)
        .where(eq(tradingAccounts.userId, user.id))
        .limit(1);

  if (!account) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const userPlaybooks = await db
    .select()
    .from(playbooks)
    .where(eq(playbooks.userId, user.id));
  const userTags = await db
    .select()
    .from(tags)
    .where(eq(tags.userId, user.id));

  const orbPlaybook = userPlaybooks[0]?.id ?? null;
  const sbPlaybook = userPlaybooks[1]?.id ?? orbPlaybook;
  const smtPlaybook = userPlaybooks[2]?.id ?? orbPlaybook;

  const fomoTag = userTags.find((t) => t.label.includes("FOMO"))?.id;
  const calmTag = userTags.find((t) => t.label.includes("Tenang"))?.id;
  const smtTag = userTags.find((t) => t.label.includes("SMT"))?.id;

  const sampleDefs = [
    {
      symbol: "MNQ",
      direction: "LONG",
      status: "WIN",
      entryTime: new Date("2026-12-02T14:40:00Z"), // 09:40 ET
      exitTime: new Date("2026-12-02T15:05:00Z"),
      nySession: "NY_AM",
      contracts: "5",
      entryPrice: "21210.50",
      exitPrice: "21242.50",
      stopLoss: "21195.50",
      takeProfit: "21245.00",
      pointsCaptured: "32.0000",
      ticksCaptured: "128.00",
      grossPnl: "320.00",
      commissions: "6.20",
      netPnl: "313.80",
      initialRiskUsd: "156.20",
      rMultiple: "2.01",
      playbookId: orbPlaybook,
      setupGrade: "A+",
      followedPlan: true,
      emotionState: "Calm",
      notes: "ORB 15m breakout bersih di atas VWAP, retest 1m FVG akurat.",
      externalHash: "sample_nq_1",
      tagId: calmTag,
    },
    {
      symbol: "MNQ",
      direction: "SHORT",
      status: "WIN",
      entryTime: new Date("2026-12-03T15:12:00Z"), // 10:12 ET Silver Bullet
      exitTime: new Date("2026-12-03T15:38:00Z"),
      nySession: "NY_AM",
      contracts: "4",
      entryPrice: "21380.00",
      exitPrice: "21345.00",
      stopLoss: "21395.00",
      takeProfit: "21345.00",
      pointsCaptured: "35.0000",
      ticksCaptured: "140.00",
      grossPnl: "280.00",
      commissions: "4.96",
      netPnl: "275.04",
      initialRiskUsd: "124.96",
      rMultiple: "2.20",
      playbookId: sbPlaybook,
      setupGrade: "A+",
      followedPlan: true,
      emotionState: "Focused",
      notes: "10am Silver Bullet sweep high London + SMT dengan ES.",
      externalHash: "sample_nq_2",
      tagId: smtTag,
    },
    {
      symbol: "MNQ",
      direction: "LONG",
      status: "LOSS",
      entryTime: new Date("2026-12-04T17:20:00Z"), // 12:20 ET NY Lunch chop!
      exitTime: new Date("2026-12-04T17:35:00Z"),
      nySession: "NY_LUNCH",
      contracts: "6",
      entryPrice: "21410.00",
      exitPrice: "21390.00",
      stopLoss: "21392.00",
      takeProfit: "21450.00",
      pointsCaptured: "-20.0000",
      ticksCaptured: "-80.00",
      grossPnl: "-240.00",
      commissions: "7.44",
      netPnl: "-247.44",
      initialRiskUsd: "223.44",
      rMultiple: "-1.11",
      playbookId: null,
      setupGrade: "C",
      followedPlan: false,
      emotionState: "FOMO",
      notes: "Entry saat jam makan siang NY (choppy), melanggar aturan jam trading.",
      externalHash: "sample_nq_3",
      tagId: fomoTag,
    },
    {
      symbol: "NQ",
      direction: "LONG",
      status: "WIN",
      entryTime: new Date("2026-12-07T14:50:00Z"), // 09:50 ET
      exitTime: new Date("2026-12-07T15:18:00Z"),
      nySession: "NY_AM",
      contracts: "1",
      entryPrice: "21465.25",
      exitPrice: "21492.75",
      stopLoss: "21453.25",
      takeProfit: "21495.00",
      pointsCaptured: "27.5000",
      ticksCaptured: "110.00",
      grossPnl: "550.00",
      commissions: "4.20",
      netPnl: "545.80",
      initialRiskUsd: "244.20",
      rMultiple: "2.24",
      playbookId: smtPlaybook,
      setupGrade: "A+",
      followedPlan: true,
      emotionState: "Calm",
      notes: "1 kontrak penuh NQ setelah PDL sweep & SMT bullish divergence.",
      externalHash: "sample_nq_4",
      tagId: smtTag,
    },
    {
      symbol: "MNQ",
      direction: "SHORT",
      status: "LOSS",
      entryTime: new Date("2026-12-08T13:32:00Z"), // 08:32 ET Pre-market news
      exitTime: new Date("2026-12-08T13:39:00Z"),
      nySession: "NY_PRE",
      contracts: "4",
      entryPrice: "21520.00",
      exitPrice: "21536.00",
      stopLoss: "21536.00",
      takeProfit: "21480.00",
      pointsCaptured: "-16.0000",
      ticksCaptured: "-64.00",
      grossPnl: "-128.00",
      commissions: "4.96",
      netPnl: "-132.96",
      initialRiskUsd: "132.96",
      rMultiple: "-1.00",
      playbookId: sbPlaybook,
      setupGrade: "B",
      followedPlan: true,
      emotionState: "Calm",
      notes: "Stop loss tersentuh rapi sesuai rencana (-1R), tidak revenge trade.",
      externalHash: "sample_nq_5",
      tagId: calmTag,
    },
    {
      symbol: "MNQ",
      direction: "LONG",
      status: "WIN",
      entryTime: new Date("2026-12-09T19:15:00Z"), // 14:15 ET NY PM
      exitTime: new Date("2026-12-09T19:50:00Z"),
      nySession: "NY_PM",
      contracts: "5",
      entryPrice: "21505.00",
      exitPrice: "21541.00",
      stopLoss: "21490.00",
      takeProfit: "21540.00",
      pointsCaptured: "36.0000",
      ticksCaptured: "144.00",
      grossPnl: "360.00",
      commissions: "6.20",
      netPnl: "353.80",
      initialRiskUsd: "156.20",
      rMultiple: "2.27",
      playbookId: orbPlaybook,
      setupGrade: "A",
      followedPlan: true,
      emotionState: "Focused",
      notes: "Continuation sesi PM menuju HOD.",
      externalHash: "sample_nq_6",
      tagId: calmTag,
    },
  ];

  let inserted = 0;
  for (const item of sampleDefs) {
    const { tagId, ...tradeValues } = item;
    const rows = await db
      .insert(trades)
      .values({
        ...tradeValues,
        userId: user.id,
        accountId: account.id,
      })
      .onConflictDoNothing()
      .returning({ id: trades.id });

    if (rows[0] && tagId) {
      inserted++;
      await db
        .insert(tradeTags)
        .values({ tradeId: rows[0].id, tagId })
        .onConflictDoNothing();
    } else if (rows[0]) {
      inserted++;
    }
  }

  return NextResponse.json({ inserted });
}
