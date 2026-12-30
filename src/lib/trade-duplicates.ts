import type { JournalTrade } from "@/types/journal";
import type { ParsedImportTrade } from "./csv-importers";

type Row = Pick<
  JournalTrade,
  | "accountId"
  | "symbol"
  | "contracts"
  | "netPnl"
  | "entryPrice"
  | "exitPrice"
  | "entryTime"
  | "exitTime"
  | "externalHash"
  | "importGroupId"
> & { direction: string; status: string };
export const MAX_MERGE_PAIRS = 25;

export function canMergePair(manual: Row, csv: Row) {
  return (
    tradeSource(manual) === "Manual" &&
    tradeSource(csv) === "CSV" &&
    csv.entryPrice != null &&
    csv.exitPrice != null &&
    pairs([manual], [csv], false).length === 1
  );
}
const ny = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" });
const hour = 3600000;
const cents = (value: number) => Math.round(value * 100);
export function tradeSource(t: Row) {
  return t.externalHash?.startsWith("imp_") ||
    t.externalHash?.startsWith("fills_imp_")
    ? "CSV"
    : "Manual";
}
function compare(a: Row, b: Row) {
  if (a.externalHash && a.externalHash === b.externalHash) return null;
  // A partially merged Multi Trade can have several entries with the same
  // result. Do not pair an already reconciled CSV row with its own sibling.
  if (
    a.importGroupId &&
    a.importGroupId === b.importGroupId &&
    tradeSource(a) !== tradeSource(b)
  )
    return null;
  const delta = Date.parse(a.entryTime) - Date.parse(b.entryTime);
  if (!Number.isFinite(delta) || Math.abs(delta) > 24 * hour) return null;
  const diff = Math.abs(cents(a.netPnl) - cents(b.netPnl));
  const sameSide = a.direction === b.direction,
    sameSize = a.contracts === b.contracts;
  if (a.entryPrice != null && b.entryPrice != null) {
    if (
      !sameSide ||
      !sameSize ||
      a.entryPrice !== b.entryPrice ||
      a.exitPrice !== b.exitPrice ||
      diff !== 0
    )
      return null;
    if (delta % hour !== 0 || Math.abs(delta) > 14 * hour) return null;
    if (
      (a.exitTime || b.exitTime) &&
      (!a.exitTime ||
        !b.exitTime ||
        Date.parse(a.exitTime) - Date.parse(b.exitTime) !== delta)
    )
      return null;
    // Two distinct fills can have the same execution down to the minute.
    if (
      !delta &&
      a.externalHash?.startsWith("fills_") &&
      b.externalHash?.startsWith("fills_")
    )
      return null;
    return {
      score: delta ? 1 : 0,
      reason: delta
        ? "Harga, kontrak dan net sama · selisih " +
          Math.abs(delta / hour) +
          " jam"
        : "Eksekusi dan net sama",
    };
  }
  if (
    tradeSource(a) === tradeSource(b) ||
    diff > 100 ||
    Math.sign(a.netPnl) !== Math.sign(b.netPnl) ||
    ny.format(new Date(a.entryTime)) !== ny.format(new Date(b.entryTime))
  )
    return null;
  if (diff > 0 && (Math.abs(a.netPnl) < 10 || Math.abs(b.netPnl) < 10))
    return null;
  if (!sameSize && !sameSide) return null;
  return {
    score: 10 + diff + (sameSide ? 0 : 100) + (sameSize ? 0 : 100),
    reason: [
      diff ? "Selisih net $" + (diff / 100).toFixed(2) : "Net sama",
      !sameSide && "arah berbeda",
      !sameSize && "kontrak berbeda",
      "cek jam",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

// Compare an incoming file against the selected account, or existing entries
// against each other. Use each execution once, including repeated P&L amounts.
function pairs<A extends Row, B extends Row>(
  left: A[],
  right: B[],
  self: boolean,
) {
  const buckets = new Map<string, number[]>();
  const key = (t: Row, n: number) => JSON.stringify([t.accountId, t.symbol, n]);
  right.forEach((t, i) => {
    if (t.status === "OPEN") return;
    const k = key(t, Math.floor(cents(t.netPnl) / 100));
    const indices = buckets.get(k) ?? [];
    indices.push(i);
    buckets.set(k, indices);
  });
  const candidates: { a: A; b: B; score: number; reason: string }[] = [];
  left.forEach((a, i) => {
    if (a.status === "OPEN") return;
    const base = Math.floor(cents(a.netPnl) / 100);
    for (const k of [base, base - 1, base + 1]) {
      for (const j of buckets.get(key(a, k)) ?? []) {
        if (self && i >= j) continue;
        const b = right[j];
        const match = compare(a, b);
        if (match) candidates.push({ a, b, ...match });
      }
    }
  });
  const used = new Set<Row>();
  return candidates
    .sort((a, b) => a.score - b.score)
    .filter(({ a, b }) => {
      if (used.has(a) || used.has(b)) return false;
      used.add(a);
      used.add(b);
      return true;
    });
}
export function journalDuplicates(rows: JournalTrade[]) {
  return pairs(rows, rows, true);
}
export function importDuplicates(
  items: ParsedImportTrade[],
  history: JournalTrade[],
  accountId: string,
) {
  const incoming = items.map((t) => ({ ...t, accountId }));
  return new Map(
    pairs(incoming, history, false).map((pair) => [pair.a.externalHash, pair]),
  );
}
