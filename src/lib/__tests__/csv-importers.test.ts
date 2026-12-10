import { describe, expect, it } from "vitest";
import { parseBrokerCsv } from "../csv-importers";

describe("Broker CSV Importers", () => {
  it("auto-detects and parses Tradovate Performance CSV (Long & Short)", () => {
    const csv = [
      "symbol,qty,buyPrice,sellPrice,boughtTimestamp,soldTimestamp,fees",
      "MNQZ6,4,21400.00,21420.00,2026-12-09T14:35:00Z,2026-12-09T14:52:00Z,4.96",
      "NQZ6,1,21510.00,21530.00,2026-12-09T15:20:00Z,2026-12-09T15:05:00Z,4.20",
    ].join("\n");

    const res = parseBrokerCsv(csv, "AUTO");
    expect(res.detectedPreset).toBe("TRADOVATE");
    expect(res.trades).toHaveLength(2);

    // Row 1: bought before sold -> LONG MNQ +20 pts * 4 * $2 = $160 - 4.96 = 155.04
    expect(res.trades[0].symbol).toBe("MNQ");
    expect(res.trades[0].direction).toBe("LONG");
    expect(res.trades[0].netPnl).toBe(155.04);

    // Row 2: soldTimestamp (15:05) < boughtTimestamp (15:20) -> SHORT NQ from 21530 to 21510 = +20 pts * 1 * $20 = $400 - 4.20 = 395.80
    expect(res.trades[1].symbol).toBe("NQ");
    expect(res.trades[1].direction).toBe("SHORT");
    expect(res.trades[1].netPnl).toBe(395.8);
    expect(res.trades[0].externalHash).not.toBe(res.trades[1].externalHash);
  });

  it("auto-detects and parses NinjaTrader 8 Trade Performance CSV", () => {
    const csv = [
      "Instrument,Market pos.,Qty,Entry price,Exit price,Entry time,Exit time,Commission",
      "MNQ 12-26,Long,3,21300.50,21310.50,2026-12-08 14:40:00Z,2026-12-08 14:55:00Z,$3.72",
    ].join("\n");

    const res = parseBrokerCsv(csv, "AUTO");
    expect(res.detectedPreset).toBe("NINJATRADER");
    expect(res.trades).toHaveLength(1);
    expect(res.trades[0].symbol).toBe("MNQ");
    expect(res.trades[0].pointsCaptured).toBe(10);
    expect(res.trades[0].netPnl).toBe(56.28); // 10 * 3 * 2 - 3.72
  });

  it("produces deterministic externalHash for duplicate import prevention", () => {
    const csv = [
      "Symbol,Side,Qty,Entry Price,Exit Price,Entry Time,Exit Time,Commission",
      "MNQ1!,Short,2,21600.00,21580.00,2026-12-09T14:35:00Z,2026-12-09T15:00:00Z,2.48",
    ].join("\n");

    const first = parseBrokerCsv(csv, "AUTO");
    const second = parseBrokerCsv(csv, "AUTO");
    expect(first.detectedPreset).toBe("TRADINGVIEW");
    expect(first.trades[0].externalHash).toBe(second.trades[0].externalHash);
  });
});
