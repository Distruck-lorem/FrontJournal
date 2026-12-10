import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db, economicEvents, economicSyncState } from "@/db";
import { requireUser } from "@/lib/auth/server";
import {
  buildNewsExternalKey,
  parseForexFactoryUsdEvents,
  type ForexFactoryRawEvent,
} from "@/lib/economic-news";

const SYNC_ID = "forexfactory_usd";
const AUTO_SYNC_INTERVAL_MS = 60 * 60 * 1000; // 60 minutes (well under FF 2 req / 5 min limit)
const MANUAL_SYNC_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes cooldown for manual refresh

const FF_ENDPOINTS = [
  "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
  "https://nfs.faireconomy.media/ff_calendar_nextweek.json",
];

async function fetchJsonFeed(url: string): Promise<ForexFactoryRawEvent[]> {
  const res = await fetch(url, {
    headers: {
      Accept: "application/json",
      "User-Agent": "FrontJournal-TradingJournal/1.0",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const text = await res.text();
  // Rate-limited responses return HTML instead of JSON
  if (!text.trim().startsWith("[")) {
    throw new Error("Rate limited or non-JSON response from ForexFactory");
  }
  return JSON.parse(text) as ForexFactoryRawEvent[];
}

async function syncForexFactoryUsd(): Promise<{
  synced: boolean;
  insertedCount: number;
  warning: string | null;
}> {
  const combinedRaw: ForexFactoryRawEvent[] = [];
  let warning: string | null = null;

  for (const url of FF_ENDPOINTS) {
    try {
      const batch = await fetchJsonFeed(url);
      combinedRaw.push(...batch);
    } catch (err) {
      warning =
        err instanceof Error
          ? `Sebagian feed ForexFactory tertunda (${err.message}); menampilkan cache database.`
          : "Feed ForexFactory sedang dibatasi sementara; menampilkan cache database.";
      break; // Stop immediately on rate limit / error so we don't hit Cloudflare again
    }
  }

  const parsed = parseForexFactoryUsdEvents(combinedRaw);
  let insertedCount = 0;

  for (const ev of parsed) {
    const rows = await db
      .insert(economicEvents)
      .values({
        externalKey: ev.externalKey,
        title: ev.title,
        country: ev.country,
        impact: ev.impact,
        eventTime: new Date(ev.eventTime),
        forecast: ev.forecast,
        previous: ev.previous,
        source: "forexfactory",
      })
      .onConflictDoNothing()
      .returning({ id: economicEvents.id });
    if (rows.length > 0) insertedCount++;
  }

  await db
    .insert(economicSyncState)
    .values({
      id: SYNC_ID,
      lastSyncedAt: new Date(),
      lastStatus: warning ? "partial" : "ok",
      eventCount: String(parsed.length),
    })
    .onConflictDoUpdate({
      target: economicSyncState.id,
      set: {
        lastSyncedAt: new Date(),
        lastStatus: warning ? "partial" : "ok",
        eventCount: String(parsed.length),
      },
    });

  return { synced: true, insertedCount, warning };
}

async function listEventsPayload(syncWarning: string | null = null) {
  const [rows, [syncRow]] = await Promise.all([
    db
      .select()
      .from(economicEvents)
      .orderBy(desc(economicEvents.eventTime))
      .limit(500),
    db
      .select()
      .from(economicSyncState)
      .where(eq(economicSyncState.id, SYNC_ID)),
  ]);

  return {
    events: rows
      .map((r) => ({
        id: r.id,
        externalKey: r.externalKey,
        title: r.title,
        country: r.country,
        impact: r.impact === "High" ? "High" : "Medium",
        eventTime: r.eventTime.toISOString(),
        forecast: r.forecast,
        previous: r.previous,
        source: r.source,
      }))
      .sort(
        (a, b) =>
          new Date(a.eventTime).getTime() - new Date(b.eventTime).getTime()
      ),
    lastSyncedAt: syncRow?.lastSyncedAt?.toISOString() ?? null,
    lastStatus: syncRow?.lastStatus ?? "never",
    syncWarning,
  };
}

export async function GET() {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [syncRow] = await db
    .select()
    .from(economicSyncState)
    .where(eq(economicSyncState.id, SYNC_ID));

  const nowMs = Date.now();
  const shouldSync =
    !syncRow ||
    nowMs - syncRow.lastSyncedAt.getTime() >= AUTO_SYNC_INTERVAL_MS;

  let warning: string | null = null;
  if (shouldSync) {
    const res = await syncForexFactoryUsd();
    warning = res.warning;
  }

  const payload = await listEventsPayload(warning);
  return NextResponse.json(payload);
}

export async function POST(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const action = String(body.action || "sync");

  if (action === "sync") {
    const [syncRow] = await db
      .select()
      .from(economicSyncState)
      .where(eq(economicSyncState.id, SYNC_ID));

    if (
      syncRow &&
      Date.now() - syncRow.lastSyncedAt.getTime() < MANUAL_SYNC_COOLDOWN_MS
    ) {
      const waitSec = Math.ceil(
        (MANUAL_SYNC_COOLDOWN_MS - (Date.now() - syncRow.lastSyncedAt.getTime())) /
          1000
      );
      const payload = await listEventsPayload(
        `Sync baru saja dilakukan. Coba lagi dalam ${waitSec} detik agar aman dari rate-limit ForexFactory.`
      );
      return NextResponse.json(payload);
    }

    const res = await syncForexFactoryUsd();
    const payload = await listEventsPayload(res.warning);
    return NextResponse.json({ ...payload, insertedCount: res.insertedCount });
  }

  if (action === "add_manual") {
    const title = String(body.title || "").trim();
    const impact = body.impact === "Medium" ? "Medium" : "High";
    const eventTime = body.eventTime ? new Date(body.eventTime) : null;

    if (!title || !eventTime || Number.isNaN(eventTime.getTime())) {
      return NextResponse.json(
        { error: "Judul berita dan waktu rilis valid wajib diisi." },
        { status: 400 }
      );
    }

    const externalKey = `manual_${buildNewsExternalKey(
      "USD",
      eventTime.toISOString(),
      title
    )}`;

    await db
      .insert(economicEvents)
      .values({
        externalKey,
        title,
        country: "USD",
        impact,
        eventTime,
        forecast: body.forecast ? String(body.forecast).trim() : null,
        previous: body.previous ? String(body.previous).trim() : null,
        source: "manual",
      })
      .onConflictDoNothing();

    const payload = await listEventsPayload();
    return NextResponse.json(payload);
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

export async function DELETE(request: Request) {
  const user = await requireUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing event id" }, { status: 400 });
  }

  await db.delete(economicEvents).where(eq(economicEvents.id, id));
  const payload = await listEventsPayload();
  return NextResponse.json(payload);
}
