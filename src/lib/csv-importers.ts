import Papa from "papaparse";
import { isAccountFills, parseAccountFills, type FillZone } from "./account-fills";
import {
  calculateTradeMetrics,
  classifyNySession,
  round2,
  type TradeDirection,
} from "./futures-math";
import { normalizeFuturesSymbol } from "./futures-specs";

export type BrokerPreset =
  | "AUTO"
  | "ACCOUNT_FILLS"
  | "TRADOVATE"
  | "NINJATRADER"
  | "TRADINGVIEW"
  | "MT5"
  | "CUSTOM";

export interface CustomColumnMapping {
  symbolCol: string;
  directionCol?: string;
  contractsCol: string;
  entryPriceCol: string;
  exitPriceCol: string;
  entryTimeCol: string;
  exitTimeCol?: string;
  commissionCol?: string;
  pnlCol?: string;
}

export interface ParsedImportTrade {
  symbol: string;
  direction: TradeDirection;
  contracts: number;
  entryPrice: number;
  exitPrice: number;
  entryTime: string; // ISO string
  exitTime: string | null;
  nySession: string;
  pointsCaptured: number;
  ticksCaptured: number;
  grossPnl: number;
  commissions: number;
  netPnl: number;
  status: "WIN" | "LOSS" | "BREAKEVEN";
  externalHash: string;
}

export interface CsvImportResult {
  detectedPreset: BrokerPreset;
  headers: string[];
  trades: ParsedImportTrade[];
  skippedRows: number;
  errors: string[];
}

function parseCleanNumber(raw: unknown): number {
  if (typeof raw === "number") return raw;
  if (raw == null) return Number.NaN;
  const str = String(raw).trim();
  if (!str) return Number.NaN;
  // Handle accounting parentheses like $(125.50) or ($45.00) -> -125.50
  const isParenNeg = /^\(?\$?\s*\(.*\)\s*$/.test(str) || (str.startsWith("(") && str.endsWith(")"));
  const cleaned = str.replace(/[$,()\s]/g, "");
  const val = Number.parseFloat(cleaned);
  if (Number.isNaN(val)) return Number.NaN;
  return isParenNeg && val > 0 ? -val : val;
}

function parseFlexibleDate(raw: unknown): Date | null {
  if (!raw) return null;
  const s = String(raw).trim();
  if (!s) return null;
  // MT5 uses 2026.12.09 14:35:10 -> replace dots in date part with dashes
  const normalized = s.replace(/^(\d{4})\.(\d{2})\.(\d{2})/, "$1-$2-$3");
  const d = new Date(normalized);
  if (!Number.isNaN(d.getTime())) return d;
  return null;
}

function buildDeterministicHash(parts: Array<string | number>): string {
  const str = parts.join("|");
  // FNV-1a 64-bit style hex hash in pure JS (works in browser & Node identically)
  let h1 = 0x811c9dc5;
  let h2 = 0xc9dc5118;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c;
    h2 = Math.imul(h2, 0x0100019d);
  }
  return `imp_${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0)
    .toString(16)
    .padStart(8, "0")}`;
}

export function detectBrokerPreset(headers: string[]): BrokerPreset {
  if (isAccountFills(headers)) return "ACCOUNT_FILLS";
  const lower = headers.map((h) => h.trim().toLowerCase());
  // Tradovate Performance CSV has buyFillId / boughtTimestamp / buyPrice / sellPrice
  if (
    lower.includes("boughtprice") ||
    lower.includes("buyprice") ||
    lower.includes("boughttimestamp")
  ) {
    return "TRADOVATE";
  }
  // NinjaTrader 8 Trade Performance CSV has Instrument, Market pos., Qty, Entry price, Exit price, Entry time
  if (
    lower.includes("instrument") &&
    (lower.includes("market pos.") || lower.includes("market pos"))
  ) {
    return "NINJATRADER";
  }
  // MT5 Positions CSV has Position / Symbol / Type / Volume / Commission / Profit
  if (lower.includes("volume") && lower.includes("profit") && lower.includes("type")) {
    return "MT5";
  }
  // TradingView Account History / Trade export
  if (
    lower.includes("symbol") &&
    lower.includes("side") &&
    (lower.includes("entry price") || lower.includes("fill price"))
  ) {
    return "TRADINGVIEW";
  }
  return "CUSTOM";
}

export function parseBrokerCsv(
  csvText: string,
  preset: BrokerPreset = "AUTO",
  customMapping?: CustomColumnMapping,
  defaultFeePerSide?: number,
  fills?: { zone: FillZone; accountId: string },
): CsvImportResult {
  const parsed = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
  });

  const headers = parsed.meta.fields ?? [];
  const activePreset =
    preset === "AUTO" ? detectBrokerPreset(headers) : preset;

  if (activePreset === "ACCOUNT_FILLS") {
    return parseAccountFills(parsed, fills?.zone ?? "WIB", (parts) =>
      "fills_" + buildDeterministicHash([fills?.accountId ?? "", ...parts]),
    );
  }

  const trades: ParsedImportTrade[] = [];
  const errors: string[] = [];
  let skippedRows = 0;

  parsed.data.forEach((row, rowIdx) => {
    try {
      let rawSymbol = "";
      let direction: TradeDirection = "LONG";
      let contracts = 0;
      let entryPrice = Number.NaN;
      let exitPrice = Number.NaN;
      let entryDate: Date | null = null;
      let exitDate: Date | null = null;
      let commissionsOverride: number | null = null;

      if (activePreset === "TRADOVATE") {
        // Tradovate Performance CSV includes buyPrice, sellPrice, boughtTimestamp, soldTimestamp, qty
        rawSymbol = row.symbol || row.Symbol || row.Contract || "MNQ";
        contracts = parseCleanNumber(row.qty ?? row.Qty ?? 1);
        const buyPrice = parseCleanNumber(row.buyPrice ?? row.boughtPrice);
        const sellPrice = parseCleanNumber(row.sellPrice ?? row.soldPrice);
        const boughtTs = parseFlexibleDate(row.boughtTimestamp ?? row.buyTimestamp);
        const soldTs = parseFlexibleDate(row.soldTimestamp ?? row.sellTimestamp);

        if (boughtTs && soldTs) {
          if (boughtTs.getTime() <= soldTs.getTime()) {
            direction = "LONG";
            entryPrice = buyPrice;
            exitPrice = sellPrice;
            entryDate = boughtTs;
            exitDate = soldTs;
          } else {
            direction = "SHORT";
            entryPrice = sellPrice;
            exitPrice = buyPrice;
            entryDate = soldTs;
            exitDate = boughtTs;
          }
        } else {
          direction = "LONG";
          entryPrice = buyPrice;
          exitPrice = sellPrice;
          entryDate = boughtTs || soldTs || new Date();
          exitDate = soldTs;
        }
        const feeVal = parseCleanNumber(row.fees ?? row.commission ?? row.Fees);
        if (!Number.isNaN(feeVal)) commissionsOverride = Math.abs(feeVal);
      } else if (activePreset === "NINJATRADER") {
        rawSymbol = row.Instrument || "MNQ";
        const pos = (row["Market pos."] || row["Market pos"] || "Long")
          .trim()
          .toUpperCase();
        direction = pos.startsWith("S") ? "SHORT" : "LONG";
        contracts = parseCleanNumber(row.Qty ?? row.Quantity ?? 1);
        entryPrice = parseCleanNumber(row["Entry price"]);
        exitPrice = parseCleanNumber(row["Exit price"]);
        entryDate = parseFlexibleDate(row["Entry time"]);
        exitDate = parseFlexibleDate(row["Exit time"]);
        const comm = parseCleanNumber(row.Commission);
        if (!Number.isNaN(comm)) commissionsOverride = Math.abs(comm);
      } else if (activePreset === "MT5") {
        rawSymbol = row.Symbol || "NAS100";
        const side = (row.Type || "buy").trim().toLowerCase();
        if (!side.includes("buy") && !side.includes("sell")) {
          skippedRows++;
          return;
        }
        direction = side.includes("sell") ? "SHORT" : "LONG";
        contracts = parseCleanNumber(row.Volume ?? 1);
        // MT5 often has two "Price" columns; PapaParse renames duplicate header to Price_1
        entryPrice = parseCleanNumber(row.Price ?? row["Open Price"]);
        exitPrice = parseCleanNumber(
          row.Price_1 ?? row["Close Price"] ?? row["Exit Price"]
        );
        entryDate = parseFlexibleDate(row.Time ?? row["Open Time"]);
        exitDate = parseFlexibleDate(row.Time_1 ?? row["Close Time"]);
        const comm = parseCleanNumber(row.Commission);
        const swap = parseCleanNumber(row.Swap);
        const totalFee =
          (Number.isNaN(comm) ? 0 : Math.abs(comm)) +
          (Number.isNaN(swap) ? 0 : Math.abs(swap));
        commissionsOverride = round2(totalFee);
      } else if (activePreset === "TRADINGVIEW") {
        rawSymbol = row.Symbol || "MNQ";
        const side = (row.Side || "Long").trim().toUpperCase();
        direction = side.includes("SHORT") || side.includes("SELL") ? "SHORT" : "LONG";
        contracts = parseCleanNumber(row.Qty ?? row.Contracts ?? 1);
        entryPrice = parseCleanNumber(row["Entry Price"] ?? row["Fill Price"]);
        exitPrice = parseCleanNumber(row["Exit Price"] ?? row["Close Price"]);
        entryDate = parseFlexibleDate(row["Entry Time"] ?? row.Time);
        exitDate = parseFlexibleDate(row["Exit Time"] ?? row["Closing Time"]);
        const comm = parseCleanNumber(row.Commission ?? row.Fee);
        if (!Number.isNaN(comm)) commissionsOverride = Math.abs(comm);
      } else if (customMapping) {
        rawSymbol = row[customMapping.symbolCol] || "MNQ";
        if (customMapping.directionCol && row[customMapping.directionCol]) {
          const d = row[customMapping.directionCol].trim().toUpperCase();
          direction = d.startsWith("S") || d.includes("SELL") ? "SHORT" : "LONG";
        }
        contracts = parseCleanNumber(row[customMapping.contractsCol]);
        entryPrice = parseCleanNumber(row[customMapping.entryPriceCol]);
        exitPrice = parseCleanNumber(row[customMapping.exitPriceCol]);
        entryDate = parseFlexibleDate(row[customMapping.entryTimeCol]);
        exitDate = customMapping.exitTimeCol
          ? parseFlexibleDate(row[customMapping.exitTimeCol])
          : null;
        if (customMapping.commissionCol) {
          const c = parseCleanNumber(row[customMapping.commissionCol]);
          if (!Number.isNaN(c)) commissionsOverride = Math.abs(c);
        }
      } else {
        skippedRows++;
        return;
      }

      if (
        Number.isNaN(contracts) ||
        contracts <= 0 ||
        Number.isNaN(entryPrice) ||
        Number.isNaN(exitPrice) ||
        !entryDate
      ) {
        skippedRows++;
        return;
      }

      const normSymbol = normalizeFuturesSymbol(rawSymbol);
      const calc = calculateTradeMetrics({
        symbol: normSymbol,
        direction,
        contracts,
        entryPrice,
        exitPrice,
        commissionsOverride,
        feePerSide: defaultFeePerSide ?? null,
      });

      const entryIso = entryDate.toISOString();
      const exitIso = exitDate ? exitDate.toISOString() : null;
      const externalHash = buildDeterministicHash([
        normSymbol,
        direction,
        contracts,
        entryPrice,
        exitPrice,
        entryIso,
        rowIdx,
      ]);

      trades.push({
        symbol: normSymbol,
        direction,
        contracts,
        entryPrice,
        exitPrice,
        entryTime: entryIso,
        exitTime: exitIso,
        nySession: classifyNySession(entryDate),
        pointsCaptured: calc.pointsCaptured,
        ticksCaptured: calc.ticksCaptured,
        grossPnl: calc.grossPnl,
        commissions: calc.commissions,
        netPnl: calc.netPnl,
        status: calc.status === "OPEN" ? "BREAKEVEN" : calc.status,
        externalHash,
      });
    } catch (err) {
      errors.push(
        `Baris ${rowIdx + 1}: ${err instanceof Error ? err.message : "Format tidak valid"}`
      );
      skippedRows++;
    }
  });

  return {
    detectedPreset: activePreset,
    headers,
    trades,
    skippedRows,
    errors,
  };
}
