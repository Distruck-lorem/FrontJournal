import { round2 } from "./futures-math";

export type NewsImpact = "High" | "Medium";

export interface EconomicNewsItem {
  id: string;
  externalKey: string;
  title: string;
  country: string;
  impact: NewsImpact;
  eventTime: string; // ISO string
  forecast: string | null;
  previous: string | null;
  source: string;
}

export interface ForexFactoryRawEvent {
  title?: string;
  country?: string;
  date?: string;
  impact?: string;
  forecast?: string;
  previous?: string;
}

export function buildNewsExternalKey(
  country: string,
  eventIso: string,
  title: string
): string {
  const slug = title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60);
  const minuteIso = new Date(eventIso).toISOString().slice(0, 16);
  return `ff_${country.toUpperCase()}_${minuteIso}_${slug}`;
}

/**
 * Filters raw ForexFactory (Fair Economy) JSON feed strictly to USD High (Red) & Medium (Orange) folders.
 */
export function parseForexFactoryUsdEvents(
  rawList: ForexFactoryRawEvent[]
): Array<Omit<EconomicNewsItem, "id">> {
  if (!Array.isArray(rawList)) return [];

  const seen = new Set<string>();
  const results: Array<Omit<EconomicNewsItem, "id">> = [];

  for (const item of rawList) {
    const country = String(item.country || "").trim().toUpperCase();
    const impactRaw = String(item.impact || "").trim();
    const title = String(item.title || "").trim();
    const dateRaw = String(item.date || "").trim();

    if (country !== "USD") continue;
    if (impactRaw !== "High" && impactRaw !== "Medium") continue;
    if (!title || !dateRaw) continue;

    const dt = new Date(dateRaw);
    if (Number.isNaN(dt.getTime())) continue;

    const eventIso = dt.toISOString();
    const externalKey = buildNewsExternalKey(country, eventIso, title);
    if (seen.has(externalKey)) continue;
    seen.add(externalKey);

    results.push({
      externalKey,
      title,
      country: "USD",
      impact: impactRaw,
      eventTime: eventIso,
      forecast: item.forecast?.trim() || null,
      previous: item.previous?.trim() || null,
      source: "forexfactory",
    });
  }

  return results.sort(
    (a, b) => new Date(a.eventTime).getTime() - new Date(b.eventTime).getTime()
  );
}

export interface TradeNewsMatch {
  event: EconomicNewsItem;
  offsetMinutes: number; // negative = entered before news, positive = entered after news
  badgeText: string;
}

/**
 * Finds the highest-priority USD Red/Orange news event within ±windowMinutes of a trade's entryTime.
 * Prefers High (Red) over Medium (Orange), then smallest absolute time distance.
 */
export function findNearestNewsForTrade(
  entryTime: string | Date,
  events: EconomicNewsItem[],
  windowMinutes = 15
): TradeNewsMatch | null {
  if (!events.length || windowMinutes <= 0) return null;
  const entryMs =
    typeof entryTime === "string"
      ? new Date(entryTime).getTime()
      : entryTime.getTime();
  if (Number.isNaN(entryMs)) return null;

  const maxDiffMs = windowMinutes * 60 * 1000;
  let best: { event: EconomicNewsItem; diffMs: number } | null = null;

  for (const ev of events) {
    const evMs = new Date(ev.eventTime).getTime();
    if (Number.isNaN(evMs)) continue;
    const diffMs = entryMs - evMs;
    if (Math.abs(diffMs) > maxDiffMs) continue;

    if (!best) {
      best = { event: ev, diffMs };
      continue;
    }

    // Prioritize High (Red) over Medium (Orange)
    if (ev.impact === "High" && best.event.impact !== "High") {
      best = { event: ev, diffMs };
    } else if (
      ev.impact === best.event.impact &&
      Math.abs(diffMs) < Math.abs(best.diffMs)
    ) {
      best = { event: ev, diffMs };
    }
  }

  if (!best) return null;

  const offsetMinutes = Math.round(best.diffMs / 60_000);
  const offsetLabel =
    offsetMinutes === 0
      ? "tepat rilis"
      : offsetMinutes > 0
      ? `+${offsetMinutes}m`
      : `${offsetMinutes}m`;

  return {
    event: best.event,
    offsetMinutes,
    badgeText: `${best.event.title} (${offsetLabel})`,
  };
}

export interface NewsBucketMetrics {
  trades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPnl: number;
  avgPnl: number;
}

export interface NewsLeakageSummary {
  windowMinutes: number;
  redNews: NewsBucketMetrics;
  orangeNews: NewsBucketMetrics;
  allNews: NewsBucketMetrics;
  cleanMarket: NewsBucketMetrics;
  tradeMatches: Record<string, TradeNewsMatch>;
}

function finalizeBucket(items: Array<{ netPnl: number; status: string }>): NewsBucketMetrics {
  let wins = 0;
  let losses = 0;
  let netPnl = 0;
  for (const t of items) {
    netPnl += t.netPnl;
    if (t.status === "BREAKEVEN") continue;
    if (t.netPnl > 0) wins++;
    else losses++;
  }
  const decisive = wins + losses;
  return {
    trades: items.length,
    wins,
    losses,
    winRate: decisive > 0 ? round2((wins / decisive) * 100) : 0,
    netPnl: round2(netPnl),
    avgPnl: items.length > 0 ? round2(netPnl / items.length) : 0,
  };
}

export function computeNewsLeakageSummary(
  trades: Array<{
    id: string;
    entryTime: string | Date;
    status: string;
    netPnl: number;
  }>,
  events: EconomicNewsItem[],
  windowMinutes = 15
): NewsLeakageSummary {
  const closed = trades.filter((t) => t.status !== "OPEN");
  const redItems: Array<{ netPnl: number; status: string }> = [];
  const orangeItems: Array<{ netPnl: number; status: string }> = [];
  const allNewsItems: Array<{ netPnl: number; status: string }> = [];
  const cleanItems: Array<{ netPnl: number; status: string }> = [];
  const tradeMatches: Record<string, TradeNewsMatch> = {};

  for (const t of trades) {
    const match = findNearestNewsForTrade(t.entryTime, events, windowMinutes);
    if (match) {
      tradeMatches[t.id] = match;
    }
  }

  for (const t of closed) {
    const match = tradeMatches[t.id];
    if (match) {
      allNewsItems.push(t);
      if (match.event.impact === "High") redItems.push(t);
      else orangeItems.push(t);
    } else {
      cleanItems.push(t);
    }
  }

  return {
    windowMinutes,
    redNews: finalizeBucket(redItems),
    orangeNews: finalizeBucket(orangeItems),
    allNews: finalizeBucket(allNewsItems),
    cleanMarket: finalizeBucket(cleanItems),
    tradeMatches,
  };
}

export interface WeeklyNewsDigest {
  weekKey: string; // e.g. "2026-W50"
  weekEvents: EconomicNewsItem[];
  upcomingEvents: EconomicNewsItem[];
  nextEvent: EconomicNewsItem | null;
  redCount: number;
  orangeCount: number;
  eventsByNyDate: Record<string, EconomicNewsItem[]>;
}

export function toNyDateKey(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "1970-01-01";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Computes the Weekly USD News Digest (current week Mon–Sun in NY timezone, plus all indexed by NY date).
 */
export function buildWeeklyNewsDigest(
  events: EconomicNewsItem[],
  referenceNow: Date = new Date()
): WeeklyNewsDigest {
  const sorted = [...events].sort(
    (a, b) => new Date(a.eventTime).getTime() - new Date(b.eventTime).getTime()
  );

  const eventsByNyDate: Record<string, EconomicNewsItem[]> = {};
  for (const ev of sorted) {
    const key = toNyDateKey(ev.eventTime);
    if (!eventsByNyDate[key]) eventsByNyDate[key] = [];
    eventsByNyDate[key].push(ev);
  }

  // Compute Monday..Sunday of current week around referenceNow
  const nowMs = referenceNow.getTime();
  const dayOfWeek = referenceNow.getDay(); // 0=Sun..6=Sat
  const diffToMon = (dayOfWeek + 6) % 7;
  const mondayStart = new Date(referenceNow);
  mondayStart.setHours(0, 0, 0, 0);
  mondayStart.setDate(mondayStart.getDate() - diffToMon);

  const sundayEnd = new Date(mondayStart);
  sundayEnd.setDate(sundayEnd.getDate() + 7);

  const weekKey = `${mondayStart.getFullYear()}-${String(
    mondayStart.getMonth() + 1
  ).padStart(2, "0")}-${String(mondayStart.getDate()).padStart(2, "0")}`;

  let weekEvents = sorted.filter((ev) => {
    const t = new Date(ev.eventTime).getTime();
    return t >= mondayStart.getTime() - 12 * 3600_000 && t <= sundayEnd.getTime() + 12 * 3600_000;
  });

  // If no events left this week (e.g. weekend), show upcoming next-week events
  const upcomingEvents = sorted.filter(
    (ev) => new Date(ev.eventTime).getTime() >= nowMs - 15 * 60_000
  );
  if (weekEvents.length === 0 && upcomingEvents.length > 0) {
    weekEvents = upcomingEvents.slice(0, 20);
  }

  const redCount = weekEvents.filter((e) => e.impact === "High").length;
  const orangeCount = weekEvents.filter((e) => e.impact === "Medium").length;
  const nextEvent = upcomingEvents[0] ?? null;

  return {
    weekKey,
    weekEvents,
    upcomingEvents,
    nextEvent,
    redCount,
    orangeCount,
    eventsByNyDate,
  };
}
