import type { ParseResult } from "papaparse";
import type { CsvImportResult, ParsedImportTrade } from "./csv-importers";
import { getInstrumentSpec } from "./futures-specs";
import { classifyNySession, round2, round4 } from "./futures-math";
import { easternWallTimeToDate } from "./quick-trade-paste";
import type { JournalTrade } from "@/types/journal";

export const fillZones = {
  WIB: "Asia/Jakarta",
  WITA: "Asia/Makassar",
  WIT: "Asia/Jayapura",
  ET: "America/New_York",
  UTC: "UTC",
};
export type FillZone = keyof typeof fillZones;

const fields = [
  "time",
  "market",
  "side",
  "quantity",
  "price",
  "fees",
  "net p&l",
];
const normalize = (s: string) => s.trim().toLowerCase();
export function isAccountFills(headers: string[]) {
  const keys = headers.map(normalize);
  return fields.every((field) => keys.includes(field));
}

function dateOf(raw: string, zone: FillZone) {
  const match =
    /^([a-z]{3}) (\d{1,2}), (\d{4}),? (\d{1,2}):(\d{2})(?::(\d{2}))? (AM|PM)$/i.exec(
      raw,
    );
  if (!match) return null;
  const month =
    "jan feb mar apr may jun jul aug sep oct nov dec"
      .split(" ")
      .indexOf(match[1].toLowerCase()) + 1;
  const day = Number(match[2]),
    year = Number(match[3]),
    hour = Number(match[4]);
  const minute = Number(match[5]),
    second = Number(match[6] ?? 0);
  if (
    !month ||
    !day ||
    year < 1900 ||
    day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
    hour < 1 ||
    hour > 12 ||
    minute > 59 ||
    second > 59
  )
    return null;
  const h = (hour % 12) + (match[7].toUpperCase() === "PM" ? 12 : 0);
  if (zone === "ET")
    return easternWallTimeToDate(year, month, day, h, minute, second);
  const offset = { WIB: 7, WITA: 8, WIT: 9, UTC: 0 }[zone];
  return new Date(Date.UTC(year, month - 1, day, h - offset, minute, second));
}

function cents(raw: string) {
  const value = raw.replace(/^'/, "");
  if (!/^[+-]?\$?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value))
    return NaN;
  return Math.round(Number(value.replace(/[$,]/g, "")) * 100);
}

type Position = {
  time: Date;
  side: number;
  contracts: number;
  remaining: number;
  entries: number;
  exits: number;
  fees: number;
  gross: number;
  rows: number;
};

// Account Fills records executions, newest first, with fees included in each
// signed Net P&L. A journal trade is one flat-to-flat position per contract.
export function parseAccountFills(
  parsed: ParseResult<Record<string, string>>,
  zone: FillZone,
  hash: (parts: (string | number)[]) => string,
): CsvImportResult {
  const headers = parsed.meta.fields ?? [];
  const trades: ParsedImportTrade[] = [];
  const result: CsvImportResult = {
    detectedPreset: "ACCOUNT_FILLS",
    headers,
    trades,
    skippedRows: 0,
    errors: [],
  };
  const fail = (message: string) => ({
    ...result,
    trades: [],
    skippedRows: parsed.data.length,
    errors: [message],
  });
  if (
    !isAccountFills(headers) ||
    parsed.errors.length ||
    (parsed.meta.renamedHeaders &&
      Object.keys(parsed.meta.renamedHeaders).length)
  )
    return fail(
      "Periksa kolom Time, Market, Side, Quantity, Price, Fees dan Net P&L di CSV Account Fills.",
    );
  const columns = fields.map((key) =>
    headers.find((h) => normalize(h) === key)!,
  );
  const fills = [];
  for (const [index, row] of parsed.data.entries()) {
    const [raw, symbol, direction, quantity, priceText, fee, pnl] = columns.map(
      (key) => row[key]?.trim() ?? "",
    );
    const time = dateOf(raw, zone);
    const market = symbol.toUpperCase();
    const side = /^buy$/i.test(direction)
      ? 1
      : /^sell$/i.test(direction)
        ? -1
        : 0;
    const qty = Number(quantity),
      price = Number(priceText);
    const fees = Math.abs(cents(fee)),
      net = cents(pnl);
    const line = index + 2;
    if (!/^(MNQ|NQ|MES|ES|MYM|YM)([FGHJKMNQUVXZ]\d{1,4})?$/.test(market))
      return fail(
        `Baris ${line} · Kontrak ${market} belum didukung untuk Account Fills.`,
      );
    if (
      !time ||
      !side ||
      !Number.isSafeInteger(qty) ||
      qty <= 0 ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isSafeInteger(fees) ||
      !Number.isSafeInteger(net)
    )
      return fail(
        `Baris ${line} · Periksa waktu, arah, jumlah, harga, biaya dan Net P&L.`,
      );
    fills.push({
      time,
      market,
      side,
      qty,
      price,
      fees,
      gross: net + fees,
      line,
    });
  }
  // Reverse ties too: a close and the next open can share the same minute.
  const first = fills[0];
  const later = fills.find((f) => +f.time !== +first.time);
  if (first && (later ? +later.time < +first.time : first.gross !== 0))
    fills.reverse();
  fills.sort((a, b) => +a.time - +b.time);
  const open = new Map<string, Position>();
  const occurrences = new Map<string, number>();
  for (const fill of fills) {
    const { market, time, side, price, line, gross } = fill;
    let { qty, fees } = fill;
    const pos = open.get(market);
    if (pos && pos.side !== side) {
      const closing = Math.min(qty, pos.remaining);
      const closeFee = Math.round((fees * closing) / qty);
      pos.remaining -= closing;
      pos.exits += price * closing;
      pos.fees += closeFee;
      pos.gross += gross;
      pos.rows++;
      if (pos.remaining) continue;
      open.delete(market);
      const spec = getInstrumentSpec(market);
      const { contracts } = pos;
      const points = (pos.exits - pos.entries) * pos.side;
      if (Math.round(points * spec.pointValue * 100) !== pos.gross)
        return fail(
          `Baris ${line} · P&L ${market} tidak cocok dengan harga eksekusi. Ekspor ulang riwayat lengkap dari posisi kosong.`,
        );
      const entryPrice = round4(pos.entries / contracts),
        exitPrice = round4(pos.exits / contracts);
      const entryTime = pos.time.toISOString(),
        exitTime = time.toISOString();
      const netPnl = (pos.gross - pos.fees) / 100;
      const direction = pos.side === 1 ? "LONG" : "SHORT";
      const base = hash([
        market,
        direction,
        entryTime,
        exitTime,
        contracts,
        entryPrice,
        exitPrice,
      ]);
      const ordinal = (occurrences.get(base) ?? 0) + 1;
      occurrences.set(base, ordinal);
      trades.push({
        symbol: spec.symbol,
        direction,
        contracts,
        entryPrice,
        exitPrice,
        entryTime,
        exitTime,
        nySession: classifyNySession(pos.time),
        pointsCaptured: round4(points / contracts),
        ticksCaptured: round2(points / contracts / spec.tickSize),
        grossPnl: pos.gross / 100,
        commissions: pos.fees / 100,
        netPnl,
        status:
          Math.abs(netPnl) <= 0.5 ? "BREAKEVEN" : netPnl > 0 ? "WIN" : "LOSS",
        externalHash: base + "_" + ordinal,
      });
      // A reversal closes the old position and opens the excess quantity.
      qty -= closing;
      fees -= closeFee;
      if (!qty) continue;
    } else if (gross !== 0) {
      return fail(
        `Baris ${line} · Entry ${market} tidak ditemukan. Sertakan riwayat sebelum posisi dibuka.`,
      );
    }
    const next = open.get(market) ?? {
      time,
      side,
      contracts: 0,
      remaining: 0,
      entries: 0,
      exits: 0,
      fees: 0,
      gross: 0,
      rows: 0,
    };
    next.entries += price * qty;
    next.contracts += qty;
    next.remaining += qty;
    next.fees += fees;
    next.rows++;
    open.set(market, next);
  }
  for (const [market, pos] of open) {
    result.skippedRows += pos.rows;
    result.errors.push(
      `${market} masih terbuka (${pos.remaining} kontrak). Posisi ini belum disertakan.`,
    );
  }
  return result;
}

// Also match the earlier, converted round-trip CSV. Consume matches one at
// a time because two real trades can share minute-level prices and times.
export function newFills(
  items: ParsedImportTrade[],
  history: JournalTrade[],
  accountId: string,
) {
  const hashes = new Set<string>();
  const matches = new Map<string, number>();
  const key = (t: ParsedImportTrade | JournalTrade) =>
    [
      t.symbol,
      t.direction,
      t.contracts,
      Date.parse(t.entryTime),
      Date.parse(t.exitTime ?? ""),
      t.entryPrice,
      t.exitPrice,
    ].join("|");
  for (const t of history) {
    if (t.accountId !== accountId) continue;
    if (t.externalHash?.startsWith("fills_")) hashes.add(t.externalHash);
    else matches.set(key(t), (matches.get(key(t)) ?? 0) + 1);
  }
  return items.filter((t) => {
    if (hashes.has(t.externalHash)) return false;
    const count = matches.get(key(t)) ?? 0;
    if (!count) return true;
    matches.set(key(t), count - 1);
    return false;
  });
}
