import { round4, type TradeDirection } from "./futures-math";
import { easternWallTimeToDate } from "./quick-trade-paste";

/**
 * Sanitizes pasted or typed price strings into a clean decimal numeric string.
 * Examples:
 * - "26,724.25"      -> "26724.25"
 * - "$26,724.25"     -> "26724.25"
 * - "26.724,25"      -> "26724.25"
 * - "26724,25"       -> "26724.25"
 * - "26,724"         -> "26724"
 * - "NQ 26,724.25"   -> "26724.25"
 */
export function sanitizePriceInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Extract first number-like token (handles prefixes like "$", "NQ ", etc.)
  const match = trimmed.match(/[\d][\d\s.,]*/);
  if (!match) return "";

  let token = match[0].replace(/\s+/g, "");

  const hasDot = token.includes(".");
  const hasComma = token.includes(",");

  if (hasDot && hasComma) {
    // Whichever appears last is the decimal separator
    const lastDot = token.lastIndexOf(".");
    const lastComma = token.lastIndexOf(",");
    if (lastDot > lastComma) {
      // US format: 26,724.25 -> remove commas
      token = token.replace(/,/g, "");
    } else {
      // EU/ID format: 26.724,25 -> remove dots, comma -> dot
      token = token.replace(/\./g, "").replace(",", ".");
    }
  } else if (hasComma && !hasDot) {
    const parts = token.split(",");
    if (parts.length > 2) {
      // Multiple commas like 1,234,567 -> thousands separators
      token = parts.join("");
    } else if (parts.length === 2) {
      // Single comma: if exactly 3 digits after comma and >=1 digit before (e.g. "26,724"), treat as thousands separator;
      // otherwise treat as decimal separator (e.g. "26724,25" -> "26724.25")
      if (parts[1].length === 3 && parts[0].length >= 1) {
        token = parts[0] + parts[1];
      } else {
        token = `${parts[0]}.${parts[1]}`;
      }
    }
  } else if (hasDot && !hasComma) {
    const parts = token.split(".");
    if (parts.length > 2) {
      // Multiple dots like 1.234.567 -> thousands separators
      token = parts.join("");
    }
  }

  // Keep only digits and at most one decimal dot
  const cleaned = token.replace(/[^0-9.]/g, "");
  const firstDot = cleaned.indexOf(".");
  if (firstDot === -1) return cleaned;
  return (
    cleaned.slice(0, firstDot + 1) +
    cleaned.slice(firstDot + 1).replace(/\./g, "")
  );
}

/**
 * Formats a Date into a concise human-typable local string: "DD/MM/YYYY HH:mm"
 */
export function formatTypableDateTime(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

/**
 * Formats a Date into a concise human-typable Eastern Time (America/New_York) string: "DD/MM/YYYY HH:mm"
 */
export function formatTypableEtDateTime(iso?: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "00";
  const hh = get("hour") === "24" ? "00" : get("hour");
  return `${get("day")}/${get("month")}/${get("year")} ${hh}:${get("minute")}`;
}

function buildZonedDate(
  year: number,
  month: number,
  day: number,
  hh: number,
  mm: number,
  ss: number,
  tzMode: "ET" | "LOCAL"
): Date {
  if (tzMode === "ET") {
    return easternWallTimeToDate(year, month, day, hh, mm, ss);
  }
  return new Date(year, month - 1, day, hh, mm, ss, 0);
}

function getReferenceYmd(
  referenceNow: Date,
  tzMode: "ET" | "LOCAL"
): { year: number; month: number; day: number } {
  if (tzMode === "ET") {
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
  return {
    year: referenceNow.getFullYear(),
    month: referenceNow.getMonth() + 1,
    day: referenceNow.getDate(),
  };
}

/**
 * Parses a user-typed date/time string without requiring a calendar date picker.
 * Supports tzMode = "ET" (America/New_York) or "LOCAL" (browser timezone).
 * Supported formats:
 * - "HH:mm" or "HH:mm AM/PM" (assumes today in selected timezone)
 * - "DD/MM/YYYY HH:mm" or "DD-MM-YYYY HH:mm"
 * - "DD/MM HH:mm" (assumes current year)
 * - "YYYY-MM-DD HH:mm" or ISO string
 */
export function parseFlexibleTradeTime(
  raw: string,
  referenceNow: Date = new Date(),
  tzMode: "ET" | "LOCAL" = "ET"
): Date | null {
  const s = raw.trim();
  if (!s) return null;

  const refYmd = getReferenceYmd(referenceNow, tzMode);

  // 1. Time only: "21:35", "9:31 AM", "9:31 PM", "09:31:10"
  const timeOnly = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (timeOnly) {
    let hh = Number(timeOnly[1]);
    const mm = Number(timeOnly[2]);
    const ss = timeOnly[3] ? Number(timeOnly[3]) : 0;
    const ampm = timeOnly[4]?.toUpperCase();
    if (ampm === "PM" && hh < 12) hh += 12;
    if (ampm === "AM" && hh === 12) hh = 0;
    if (hh > 23 || mm > 59 || ss > 59) return null;
    return buildZonedDate(refYmd.year, refYmd.month, refYmd.day, hh, mm, ss, tzMode);
  }

  // 2. DD/MM/YYYY HH:mm or DD-MM-YYYY HH:mm (with optional seconds / AM/PM)
  const dmy = s.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:[\sT,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i
  );
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    let hh = dmy[4] != null ? Number(dmy[4]) : 0;
    const mm = dmy[5] != null ? Number(dmy[5]) : 0;
    const ss = dmy[6] != null ? Number(dmy[6]) : 0;
    const ampm = dmy[7]?.toUpperCase();
    if (ampm === "PM" && hh < 12) hh += 12;
    if (ampm === "AM" && hh === 12) hh = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hh > 23 || mm > 59) {
      return null;
    }
    return buildZonedDate(year, month, day, hh, mm, ss, tzMode);
  }

  // 3. DD/MM HH:mm (current year)
  const dm = s.match(/^(\d{1,2})[/-](\d{1,2})[\s,]+(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (dm) {
    const day = Number(dm[1]);
    const month = Number(dm[2]);
    let hh = Number(dm[3]);
    const mm = Number(dm[4]);
    const ampm = dm[5]?.toUpperCase();
    if (ampm === "PM" && hh < 12) hh += 12;
    if (ampm === "AM" && hh === 12) hh = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hh > 23 || mm > 59) {
      return null;
    }
    return buildZonedDate(refYmd.year, month, day, hh, mm, 0, tzMode);
  }

  // 4. YYYY-MM-DD HH:mm or YYYY/MM/DD HH:mm
  const ymd = s.match(
    /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i
  );
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    let hh = ymd[4] != null ? Number(ymd[4]) : 0;
    const mm = ymd[5] != null ? Number(ymd[5]) : 0;
    const ss = ymd[6] != null ? Number(ymd[6]) : 0;
    const ampm = ymd[7]?.toUpperCase();
    if (ampm === "PM" && hh < 12) hh += 12;
    if (ampm === "AM" && hh === 12) hh = 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hh > 23 || mm > 59) {
      return null;
    }
    return buildZonedDate(year, month, day, hh, mm, ss, tzMode);
  }

  // 5. Fallback native Date parse (e.g. full ISO timestamp)
  const parsed = new Date(s);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export type LevelInputMode = "PRICE" | "POINTS" | "TICKS";

/**
 * Resolves a Stop Loss or Take Profit price from either direct price, points offset, or ticks offset.
 */
export function resolveTargetLevelPrice(params: {
  mode: LevelInputMode;
  rawValue: string;
  entryPrice: number;
  direction: TradeDirection;
  tickSize: number;
  kind: "SL" | "TP";
}): {
  price: number | null;
  points: number | null;
  ticks: number | null;
} {
  const num = Number.parseFloat(sanitizePriceInput(params.rawValue));
  if (Number.isNaN(num) || num <= 0) {
    return { price: null, points: null, ticks: null };
  }

  const hasEntry = !Number.isNaN(params.entryPrice) && params.entryPrice > 0;
  const dirMult = params.direction === "LONG" ? 1 : -1;
  // For LONG: SL is below entry (-1), TP is above entry (+1)
  // For SHORT: SL is above entry (+1), TP is below entry (-1)
  const sign = params.kind === "TP" ? dirMult : -dirMult;

  if (params.mode === "PRICE") {
    const pts = hasEntry ? round4(Math.abs(num - params.entryPrice)) : null;
    const tks =
      pts != null && params.tickSize > 0
        ? Math.round((pts / params.tickSize) * 100) / 100
        : null;
    return { price: round4(num), points: pts, ticks: tks };
  }

  if (!hasEntry) {
    const pts =
      params.mode === "POINTS" ? round4(num) : round4(num * params.tickSize);
    const tks =
      params.mode === "TICKS"
        ? round4(num)
        : params.tickSize > 0
        ? Math.round((pts / params.tickSize) * 100) / 100
        : null;
    return { price: null, points: pts, ticks: tks };
  }

  const points =
    params.mode === "POINTS" ? round4(num) : round4(num * params.tickSize);
  const ticks =
    params.mode === "TICKS"
      ? round4(num)
      : params.tickSize > 0
      ? Math.round((points / params.tickSize) * 100) / 100
      : null;
  const price = round4(params.entryPrice + points * sign);

  return { price, points, ticks };
}
