import type { TradeDirection } from "./futures-math";
import { parseFlexibleTradeTime } from "./price-input";

export const MAX_MULTI_TRADES = 20;
export const MAX_NET_CENTS = 99_999_999_999_999;
export type ResultRow = {
  amount: string;
  time: string;
  direction: TradeDirection;
  contracts: string;
};

export function parseContracts(raw: string) {
  const text = raw.trim().replace(",", ".");
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(text)) return null;
  const contracts = Number(text);
  return contracts > 0 ? contracts : null;
}

export function blankResult({
  direction,
  contracts,
}: Pick<ResultRow, "direction" | "contracts">): ResultRow {
  return { amount: "", time: "", direction, contracts };
}

export function pasteAmounts(
  rows: ResultRow[],
  index: number,
  amounts: string[],
) {
  const next = rows.slice();
  for (const [i, amount] of amounts.entries()) {
    const at = index + i;
    next[at] = { ...(rows[at] ?? blankResult(next[at - 1])), amount };
  }
  return next;
}

// Parse signed dollar amounts as integer cents. Never strip a minus sign or
// silently round extra decimal places into a different broker result.
export function parseNetCents(raw: string): number | null {
  const text = raw
    .trim()
    .replace("−", "-")
    .replace(/^\$([+-])/, "$1$");
  const match = /^([+-]?)\$?(\d{1,12})(?:[.,](\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const cents =
    Number(match[2]) * 100 + Number((match[3] ?? "").padEnd(2, "0"));
  return match[1] === "-" && cents ? -cents : cents;
}

export function splitResults(raw: string): string[] | null {
  const parts = raw
    .trim()
    .replaceAll("−", "-")
    .replace(/,(?=\s|[+-])/g, " ")
    .replace(/(\d)(?=[+-])/g, "$1 ")
    .split(/[\s;]+/);
  return parts.length >= 2 &&
    parts.every((part) => parseNetCents(part) !== null)
    ? parts
    : null;
}

export function netStatus(cents: number) {
  return cents > 0 ? "WIN" : cents < 0 ? "LOSS" : "BREAKEVEN";
}

export function resultTime(
  time: string,
  base: Date | null,
  zone: "ET" | "LOCAL",
) {
  if (!base || !time.trim()) return base;
  if (!/^(?:[01]?\d|2[0-3]):[0-5]\d$/.test(time.trim())) return null;
  return parseFlexibleTradeTime(time, base, zone);
}

export function summarizeResults(rows: Pick<ResultRow, "amount" | "time">[]) {
  const cents = rows.map((row) => parseNetCents(row.amount));
  return {
    cents,
    complete: cents.every((value) => value !== null),
    total: cents.reduce<number>((sum, value) => sum + (value ?? 0), 0) / 100,
    wins: cents.filter((value) => value !== null && value > 0).length,
    losses: cents.filter((value) => value !== null && value < 0).length,
    flat: cents.filter((value) => value === 0).length,
  };
}
