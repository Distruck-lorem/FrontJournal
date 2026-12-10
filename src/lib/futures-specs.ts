export type FuturesSymbol = "MNQ" | "NQ" | "MES" | "ES" | "NAS100" | "MYM" | "YM";

export interface InstrumentSpec {
  symbol: FuturesSymbol;
  name: string;
  exchange: string;
  tickSize: number;
  tickValue: number;
  pointValue: number;
  defaultFeePerSide: number; // USD per contract per side (half-turn)
}

export const INSTRUMENT_SPECS: Record<FuturesSymbol, InstrumentSpec> = {
  MNQ: {
    symbol: "MNQ",
    name: "Micro E-mini Nasdaq-100",
    exchange: "CME",
    tickSize: 0.25,
    tickValue: 0.5,
    pointValue: 2.0,
    defaultFeePerSide: 0.62,
  },
  NQ: {
    symbol: "NQ",
    name: "E-mini Nasdaq-100",
    exchange: "CME",
    tickSize: 0.25,
    tickValue: 5.0,
    pointValue: 20.0,
    defaultFeePerSide: 2.1,
  },
  MES: {
    symbol: "MES",
    name: "Micro E-mini S&P 500",
    exchange: "CME",
    tickSize: 0.25,
    tickValue: 1.25,
    pointValue: 5.0,
    defaultFeePerSide: 0.62,
  },
  ES: {
    symbol: "ES",
    name: "E-mini S&P 500",
    exchange: "CME",
    tickSize: 0.25,
    tickValue: 12.5,
    pointValue: 50.0,
    defaultFeePerSide: 2.1,
  },
  NAS100: {
    symbol: "NAS100",
    name: "NASDAQ 100 Index CFD (1 Lot = $1/pt)",
    exchange: "CFD / MT5",
    tickSize: 0.1,
    tickValue: 0.1,
    pointValue: 1.0,
    defaultFeePerSide: 0.0,
  },
  MYM: {
    symbol: "MYM",
    name: "Micro E-mini Dow",
    exchange: "CBOT",
    tickSize: 1.0,
    tickValue: 0.5,
    pointValue: 0.5,
    defaultFeePerSide: 0.62,
  },
  YM: {
    symbol: "YM",
    name: "E-mini Dow",
    exchange: "CBOT",
    tickSize: 1.0,
    tickValue: 5.0,
    pointValue: 5.0,
    defaultFeePerSide: 2.1,
  },
};

/**
 * Normalizes contract codes from broker exports (e.g. "MNQZ6", "NQH27", "MNQ 12-26", "US100.cash")
 * to our canonical FuturesSymbol.
 */
export function normalizeFuturesSymbol(raw: string): FuturesSymbol {
  const cleaned = raw.trim().toUpperCase();
  if (cleaned.startsWith("MNQ")) return "MNQ";
  if (cleaned.startsWith("NQ")) return "NQ";
  if (cleaned.startsWith("MES")) return "MES";
  if (cleaned.startsWith("ES")) return "ES";
  if (cleaned.startsWith("MYM")) return "MYM";
  if (cleaned.startsWith("YM")) return "YM";
  if (
    cleaned.includes("NAS100") ||
    cleaned.includes("US100") ||
    cleaned.includes("USTEC") ||
    cleaned.includes("NDX")
  ) {
    return "NAS100";
  }
  return "MNQ";
}

export function getInstrumentSpec(symbol: string): InstrumentSpec {
  const norm = normalizeFuturesSymbol(symbol);
  return INSTRUMENT_SPECS[norm];
}
