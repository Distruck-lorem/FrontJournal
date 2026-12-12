import { round2, type TradeDirection } from "./futures-math";
import {
  getInstrumentSpec,
  normalizeFuturesSymbol,
  type FuturesSymbol,
} from "./futures-specs";
import { sanitizePriceInput } from "./price-input";

export interface QuickTradePasteResult {
  rawSymbol: string;
  symbol: FuturesSymbol;
  direction: TradeDirection;
  contracts: number;
  entryPrice: number;
  exitPrice: number;
  entryTime: Date;
  exitTime: Date | null;
  durationLabel: string | null;
  etTimeLabel: string;
  reportedPnl: number | null;
}

/**
 * Converts a wall-clock date/time in America/New_York (ET) into an exact UTC Date,
 * accurately accounting for EST (UTC-5) and EDT (UTC-4) Daylight Saving Time.
 */
export function easternWallTimeToDate(
  year: number,
  month: number, // 1..12
  day: number,
  hour24: number,
  minute: number,
  second = 0
): Date {
  const targetUtcMs = Date.UTC(year, month - 1, day, hour24, minute, second, 0);
  let guessMs = targetUtcMs;

  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  // Two iterations guarantee exact convergence across DST transitions
  for (let i = 0; i < 2; i++) {
    const parts = formatter.formatToParts(new Date(guessMs));
    const get = (type: string) =>
      Number.parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);
    const nyYear = get("year");
    const nyMonth = get("month");
    const nyDay = get("day");
    let nyHour = get("hour");
    if (nyHour === 24) nyHour = 0;
    const nyMin = get("minute");
    const nySec = get("second");

    const renderedAsUtcMs = Date.UTC(
      nyYear,
      nyMonth - 1,
      nyDay,
      nyHour,
      nyMin,
      nySec,
      0
    );
    const diffMs = renderedAsUtcMs - targetUtcMs;
    guessMs -= diffMs;
  }

  return new Date(guessMs);
}

function getCurrentNyYmd(referenceNow: Date): {
  year: number;
  month: number;
  day: number;
} {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referenceNow);
  const get = (type: string) =>
    Number.parseInt(parts.find((p) => p.type === type)?.value ?? "1", 10);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function parseReportedPnl(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;
  const isNeg =
    trimmed.includes("-") ||
    (trimmed.startsWith("(") && trimmed.endsWith(")"));
  const clean = sanitizePriceInput(trimmed);
  const num = Number.parseFloat(clean);
  if (Number.isNaN(num)) return null;
  return isNeg ? -Math.abs(num) : Math.abs(num);
}

function parseDurationSeconds(raw?: string | null): number | null {
  if (!raw) return null;
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  let totalSec = 0;
  let matched = false;
  const regex = /(\d+)\s*([dhms])/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(s)) !== null) {
    matched = true;
    const val = Number.parseInt(m[1], 10);
    const unit = m[2];
    if (unit === "d") totalSec += val * 86400;
    else if (unit === "h") totalSec += val * 3600;
    else if (unit === "m") totalSec += val * 60;
    else if (unit === "s") totalSec += val;
  }
  return matched ? totalSec : null;
}

/**
 * Parses a pasted broker execution line (both glued HTML-table rows and spaced/tabbed rows)
 * with Eastern Time (ET) or Local timestamps, plus optional trailing duration (e.g. "1m", "45s", "1h 5m").
 *
 * Examples supported:
 * - "9:31 PMMNQZ6Short226,572.2526,544.50+$111.00"
 * - "8:07 AMMNQZ6Short1026,436.7526,429.25+$150.001m"
 * - "10:05 AM NQZ6 Long 1 26,510.00 26,525.50 +$310.00 4m 30s"
 * - "2026-12-09 9:31 PM MNQZ6 Short 2 26,572.25 26,544.50 ($111.00)"
 */
export function parseQuickTradePaste(
  raw: string,
  referenceNow: Date = new Date(),
  sourceTz: "LOCAL" | "ET" = "LOCAL"
): QuickTradePasteResult | null {
  // Normalize Unicode minus/dashes (e.g. U+2212 "−", en-dash "–"), full-width plus, and NBSP
  const input = raw
    .replace(/[\u2212\u2010-\u2015\uFE63\uFF0D]/g, "-")
    .replace(/\uFF0B/g, "+")
    .replace(/[\u00A0\u2009\u202F]/g, " ")
    .trim();
  if (!input) return null;

  let cursor = input;

  // 1. Optional leading date (YYYY-MM-DD or MM/DD/YYYY or DD/MM/YYYY)
  let explicitDate: { year: number; month: number; day: number } | null = null;
  const ymdMatch = cursor.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s+/);
  if (ymdMatch) {
    explicitDate = {
      year: Number(ymdMatch[1]),
      month: Number(ymdMatch[2]),
      day: Number(ymdMatch[3]),
    };
    cursor = cursor.slice(ymdMatch[0].length).trim();
  } else {
    const mdyMatch = cursor.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\s+/);
    if (mdyMatch) {
      let year = Number(mdyMatch[3]);
      if (year < 100) year += 2000;
      const a = Number(mdyMatch[1]);
      const b = Number(mdyMatch[2]);
      // Prefer US MM/DD for ET broker exports unless first number > 12
      explicitDate =
        a > 12
          ? { year, month: b, day: a }
          : { year, month: a, day: b };
      cursor = cursor.slice(mdyMatch[0].length).trim();
    }
  }

  // 2. Time in ET (e.g. "9:31 PM", "09:31:15 AM", "21:31")
  const timeMatch = cursor.match(
    /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i
  );
  let hour24 = 9;
  let minute = 30;
  let second = 0;
  let etTimeLabel = "";

  if (timeMatch) {
    let hh = Number(timeMatch[1]);
    minute = Number(timeMatch[2]);
    second = timeMatch[3] ? Number(timeMatch[3]) : 0;
    const ampm = timeMatch[4]?.toUpperCase();
    if (ampm === "PM" && hh < 12) hh += 12;
    if (ampm === "AM" && hh === 12) hh = 0;
    if (hh > 23 || minute > 59 || second > 59) return null;
    hour24 = hh;
    etTimeLabel = `${timeMatch[1]}:${timeMatch[2]}${ampm ? ` ${ampm}` : ""} ET`;
    cursor = cursor.slice(timeMatch[0].length).trim();
  } else {
    // Fallback to current NY time if omitted
    const nowNy = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(referenceNow);
    etTimeLabel = `${nowNy} ET`;
  }

  // Resolve exact Date from either LOCAL (e.g. WIB browser export) or ET (America/New_York)
  let entryTime: Date;
  if (sourceTz === "LOCAL") {
    const baseLocal = explicitDate ?? {
      year: referenceNow.getFullYear(),
      month: referenceNow.getMonth() + 1,
      day: referenceNow.getDate(),
    };
    entryTime = new Date(
      baseLocal.year,
      baseLocal.month - 1,
      baseLocal.day,
      hour24,
      minute,
      second,
      0
    );
    if (
      !explicitDate &&
      timeMatch &&
      entryTime.getTime() - referenceNow.getTime() > 2 * 60 * 60 * 1000
    ) {
      entryTime = new Date(
        baseLocal.year,
        baseLocal.month - 1,
        baseLocal.day - 1,
        hour24,
        minute,
        second,
        0
      );
    }
  } else {
    const baseYmd = explicitDate ?? getCurrentNyYmd(referenceNow);
    entryTime = easternWallTimeToDate(
      baseYmd.year,
      baseYmd.month,
      baseYmd.day,
      hour24,
      minute,
      second
    );
    if (
      !explicitDate &&
      timeMatch &&
      entryTime.getTime() - referenceNow.getTime() > 2 * 60 * 60 * 1000
    ) {
      const prevDay = new Date(
        Date.UTC(baseYmd.year, baseYmd.month - 1, baseYmd.day - 1)
      );
      entryTime = easternWallTimeToDate(
        prevDay.getUTCFullYear(),
        prevDay.getUTCMonth() + 1,
        prevDay.getUTCDate(),
        hour24,
        minute,
        second
      );
    }
  }

  // Always compute crisp ET label from the resolved exact instant
  const resolvedEtClock = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(entryTime);
  etTimeLabel = `${resolvedEtClock} ET`;

  // 3. Find Direction keyword ("Short" | "Long" | "Buy" | "Sell") and extract Symbol before it
  const dirMatch = cursor.match(/(Short|Long|Sell|Buy)/i);
  if (!dirMatch || dirMatch.index === undefined) return null;

  const rawSymbol = cursor.slice(0, dirMatch.index).trim();
  if (!rawSymbol) return null;
  const symbol = normalizeFuturesSymbol(rawSymbol);
  const dirWord = dirMatch[1].toLowerCase();
  const direction: TradeDirection =
    dirWord === "short" || dirWord === "sell" ? "SHORT" : "LONG";

  let rest = cursor.slice(dirMatch.index + dirMatch[0].length).trim();
  if (!rest) return null;

  // 4. Extract optional trailing PnL (exact 2 decimals) + optional trailing duration (e.g. "1m", "45s", "1h 5m", "<1m")
  let reportedPnl: number | null = null;
  let durationLabel: string | null = null;
  let durationSeconds: number | null = null;

  const pnlAndDurMatch = rest.match(
    /([+-]\s*\$?\s*[\d,]+\.\d{2}|\$\s*[+-]?\s*[\d,]+\.\d{2}|\(\s*\$?\s*[\d,]+\.\d{2}\s*\))\s*((?:<\s*)?(?:\d+\s*[dhms]\s*)+)?$/i
  );
  if (pnlAndDurMatch && pnlAndDurMatch.index !== undefined) {
    reportedPnl = parseReportedPnl(pnlAndDurMatch[1]);
    if (pnlAndDurMatch[2]?.trim()) {
      durationLabel = pnlAndDurMatch[2].trim();
      durationSeconds = parseDurationSeconds(durationLabel);
    }
    rest = rest.slice(0, pnlAndDurMatch.index).trim();
  } else {
    // Fallback: row has no PnL, just trailing duration after a 2-decimal exit price (e.g. "26,429.251m")
    const priceDurMatch = rest.match(
      /^([\d,\s\t|]+?\.\d{2}[\d,\s\t|]+?\.\d{2})\s*((?:<\s*)?(?:\d+\s*[dhms]\s*)+)$/i
    );
    if (priceDurMatch) {
      rest = priceDurMatch[1].trim();
      durationLabel = priceDurMatch[2].trim();
      durationSeconds = parseDurationSeconds(durationLabel);
    }
  }

  // 5. Parse contracts, entryPrice, exitPrice
  const spec = getInstrumentSpec(symbol);
  let contracts = Number.NaN;
  let entryPrice = Number.NaN;
  let exitPrice = Number.NaN;

  // Case A: whitespace/tab separated tokens
  const spacedTokens = rest.split(/[\s\t|]+/).filter(Boolean);
  if (spacedTokens.length >= 3) {
    contracts = Number.parseFloat(sanitizePriceInput(spacedTokens[0]));
    entryPrice = Number.parseFloat(sanitizePriceInput(spacedTokens[1]));
    exitPrice = Number.parseFloat(sanitizePriceInput(spacedTokens[2]));
  } else {
    // Case B: Glued string like "226,572.2526,544.50" or "1026,572.2526,544.50"
    // Split right after the first 2-decimal price: left = qty + entry, right = exit
    const gluedMatch = rest.match(/^([\d,]+\.\d{2})([\d,]+\.\d{2})$/);
    if (!gluedMatch) return null;

    const qtyAndEntry = gluedMatch[1];
    const exitStr = gluedMatch[2];
    exitPrice = Number.parseFloat(sanitizePriceInput(exitStr));
    if (Number.isNaN(exitPrice) || exitPrice <= 0) return null;

    const dirMult = direction === "SHORT" ? -1 : 1;

    interface Candidate {
      qty: number;
      entry: number;
      pnlError: number;
      priceRatioDiff: number;
    }

    const candidates: Candidate[] = [];
    // Try splitting qtyAndEntry at position k (qty = digits[0..k], entry = rest[k..])
    for (let k = 1; k < qtyAndEntry.length; k++) {
      const qtyPart = qtyAndEntry.slice(0, k);
      const entryPart = qtyAndEntry.slice(k);

      // Quantity must be pure positive integer digits (no leading zero, no comma)
      if (!/^[1-9]\d{0,3}$/.test(qtyPart)) continue;
      // Entry part must start with a digit (not a comma!)
      if (!/^\d/.test(entryPart)) continue;
      // If entryPart contains a comma, ensure valid thousands grouping (e.g. "26,572.25", not "6,572.25" vs "26,544.50")
      if (entryPart.includes(",") && !/^\d{1,3}(,\d{3})+\.\d{2}$/.test(entryPart)) {
        continue;
      }

      const qty = Number.parseInt(qtyPart, 10);
      const entry = Number.parseFloat(sanitizePriceInput(entryPart));
      if (Number.isNaN(entry) || entry <= 0) continue;

      const priceRatioDiff = Math.abs(entry - exitPrice) / exitPrice;
      // Entry and exit for an intraday futures trade must be within 25% of each other
      if (priceRatioDiff > 0.25) continue;

      const expectedGross = round2(
        (exitPrice - entry) * dirMult * qty * spec.pointValue
      );
      const pnlError =
        reportedPnl != null
          ? Math.abs(expectedGross - reportedPnl)
          : priceRatioDiff * 1000;

      candidates.push({ qty, entry, pnlError, priceRatioDiff });
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => {
      if (reportedPnl != null) {
        if (Math.abs(a.pnlError - b.pnlError) > 0.01) {
          return a.pnlError - b.pnlError;
        }
      }
      return a.priceRatioDiff - b.priceRatioDiff;
    });

    contracts = candidates[0].qty;
    entryPrice = candidates[0].entry;
  }

  if (
    Number.isNaN(contracts) ||
    contracts <= 0 ||
    Number.isNaN(entryPrice) ||
    entryPrice <= 0 ||
    Number.isNaN(exitPrice) ||
    exitPrice <= 0
  ) {
    return null;
  }

  const exitTime =
    durationSeconds != null && durationSeconds >= 0
      ? new Date(entryTime.getTime() + durationSeconds * 1000)
      : null;

  return {
    rawSymbol,
    symbol,
    direction,
    contracts,
    entryPrice,
    exitPrice,
    entryTime,
    exitTime,
    durationLabel,
    etTimeLabel,
    reportedPnl,
  };
}
