import { and, eq, inArray } from "drizzle-orm";
import { db, playbooks, tags, trades, tradeTags, tradingAccounts } from "@/db";
import { DEFAULT_CUSTOM_RULES } from "@/lib/account-rules";

const DEFAULT_PLAYBOOKS = [
  {
    name: "NY Open 15m ORB + FVG",
    description:
      "Breakout range 15 menit pembukaan NYSE (09:30–09:45 ET) disertai displacement dan retest Fair Value Gap.",
    checklistRules: [
      "Tunggu range 09:30–09:45 ET selesai terbentuk",
      "Candle breakout memiliki displacement kuat (body tebal)",
      "Entry limit pada retest FVG 1m/5m searah bias 1H",
      "Tidak ada rilis news high-impact dalam 5 menit ke depan",
    ],
    targetRrr: "2.50",
  },
  {
    name: "ICT 10am Silver Bullet",
    description:
      "Setup khusus pukul 10:00–11:00 ET memanfaatkan liquidity sweep sesi pagi & Market Structure Shift.",
    checklistRules: [
      "Waktu berada di window 10:00–11:00 ET (21:00/22:00 WIB)",
      "Terjadi sweep pada High/Low Pre-Market atau London",
      "Konfirmasi MSS + FVG bersih pada timeframe 1m/3m",
      "Target jelas pada opposing liquidity pool minimal 2R",
    ],
    targetRrr: "2.00",
  },
  {
    name: "SMT Divergence Reversal (NQ vs ES)",
    description:
      "Pembalikan arah saat NQ membuat High/Low baru namun ES gagal mengonfirmasi (atau sebaliknya) di level kunci HTF.",
    checklistRules: [
      "Harga menyentuh PDH/PDL atau HTF Order Block / FVG",
      "Terlihat SMT Divergence jelas antara NQ dan ES",
      "Tunggu penutupan candle displacement berlawanan",
      "Stop loss ketat di balik swing ekstrem sweep",
    ],
    targetRrr: "3.00",
  },
];

const DEFAULT_TAGS = [
  // Psychology
  { category: "psychology", label: "Tenang & Fokus", color: "#10b981" },
  { category: "psychology", label: "Sabar Menunggu Setup", color: "#06b6d4" },
  { category: "psychology", label: "Ragu-ragu / Hesitation", color: "#f59e0b" },
  // Mistakes
  { category: "mistake", label: "FOMO Chase", color: "#ef4444" },
  { category: "mistake", label: "Revenge Trade", color: "#dc2626" },
  { category: "mistake", label: "Geser Stop Loss", color: "#f97316" },
  { category: "mistake", label: "Early Exit", color: "#eab308" },
  { category: "mistake", label: "Over-leverage", color: "#be123c" },
  // Confluences
  { category: "confluence", label: "SMT Divergence (NQ/ES)", color: "#8b5cf6" },
  { category: "confluence", label: "HTF FVG / OB", color: "#3b82f6" },
  { category: "confluence", label: "VWAP Align", color: "#14b8a6" },
  { category: "confluence", label: "Liquidity Sweep", color: "#6366f1" },
];

// In-memory lock per user to prevent concurrent double-seeding in React StrictMode / parallel requests
const seedingLocks = new Map<string, Promise<void>>();

async function deduplicateUserTagsAndPlaybooks(userId: string) {
  // 1. Deduplicate tags by (category, lowercase label), preserving trade_tags links
  const userTags = await db
    .select()
    .from(tags)
    .where(eq(tags.userId, userId))
    .orderBy(tags.createdAt);

  const canonicalTagByKey = new Map<string, string>();
  const duplicateTagRemap: Array<{ dupId: string; keepId: string }> = [];

  for (const t of userTags) {
    const key = `${t.category.trim().toLowerCase()}::${t.label.trim().toLowerCase()}`;
    const existingKeep = canonicalTagByKey.get(key);
    if (!existingKeep) {
      canonicalTagByKey.set(key, t.id);
    } else {
      duplicateTagRemap.push({ dupId: t.id, keepId: existingKeep });
    }
  }

  if (duplicateTagRemap.length > 0) {
    for (const { dupId, keepId } of duplicateTagRemap) {
      const linked = await db
        .select()
        .from(tradeTags)
        .where(eq(tradeTags.tagId, dupId));
      if (linked.length > 0) {
        await db
          .insert(tradeTags)
          .values(linked.map((l) => ({ tradeId: l.tradeId, tagId: keepId })))
          .onConflictDoNothing();
      }
    }
    const dupIds = duplicateTagRemap.map((d) => d.dupId);
    await db
      .delete(tags)
      .where(and(eq(tags.userId, userId), inArray(tags.id, dupIds)));
  }

  // 2. Deduplicate playbooks by lowercase name, preserving trades.playbookId links
  const userPlaybooks = await db
    .select()
    .from(playbooks)
    .where(eq(playbooks.userId, userId))
    .orderBy(playbooks.createdAt);

  const canonicalPbByKey = new Map<string, string>();
  const duplicatePbRemap: Array<{ dupId: string; keepId: string }> = [];

  for (const pb of userPlaybooks) {
    const key = pb.name.trim().toLowerCase();
    const existingKeep = canonicalPbByKey.get(key);
    if (!existingKeep) {
      canonicalPbByKey.set(key, pb.id);
    } else {
      duplicatePbRemap.push({ dupId: pb.id, keepId: existingKeep });
    }
  }

  if (duplicatePbRemap.length > 0) {
    for (const { dupId, keepId } of duplicatePbRemap) {
      await db
        .update(trades)
        .set({ playbookId: keepId })
        .where(and(eq(trades.userId, userId), eq(trades.playbookId, dupId)));
    }
    const dupIds = duplicatePbRemap.map((d) => d.dupId);
    await db
      .delete(playbooks)
      .where(and(eq(playbooks.userId, userId), inArray(playbooks.id, dupIds)));
  }
}

async function runSeedForUser(userId: string) {
  const [existingAccounts, existingPlaybooks, existingTags] = await Promise.all([
    db
      .select({ id: tradingAccounts.id })
      .from(tradingAccounts)
      .where(eq(tradingAccounts.userId, userId))
      .limit(1),
    db
      .select({ id: playbooks.id })
      .from(playbooks)
      .where(eq(playbooks.userId, userId))
      .limit(1),
    db
      .select({ id: tags.id })
      .from(tags)
      .where(eq(tags.userId, userId))
      .limit(1),
  ]);

  if (existingAccounts.length === 0) {
    await db.insert(tradingAccounts).values({
      userId,
      name: "Akun Trading Utama (Custom)",
      accountType: "personal",
      initialBalance: "50000.00",
      dailyLossLimit: null,
      maxDrawdownLimit: null,
      profitTarget: null,
      rules: { ...DEFAULT_CUSTOM_RULES },
      defaultSymbol: "MNQ",
      defaultFeePerSide: "0.62",
    });
  }

  if (existingPlaybooks.length === 0) {
    await db
      .insert(playbooks)
      .values(DEFAULT_PLAYBOOKS.map((pb) => ({ ...pb, userId })));
  }

  if (existingTags.length === 0) {
    await db
      .insert(tags)
      .values(DEFAULT_TAGS.map((tg) => ({ ...tg, userId })));
  }

  // Always ensure any previously duplicated tags/playbooks are cleanly merged
  await deduplicateUserTagsAndPlaybooks(userId);
}

export async function ensureUserWorkspaceSeeded(userId: string) {
  const active = seedingLocks.get(userId);
  if (active) {
    await active;
    return;
  }

  const job = runSeedForUser(userId).finally(() => {
    seedingLocks.delete(userId);
  });
  seedingLocks.set(userId, job);
  await job;
}
