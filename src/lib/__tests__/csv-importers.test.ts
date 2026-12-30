import { describe, expect, it } from "vitest";
import { parseBrokerCsv } from "../csv-importers";
import { newFills } from "../account-fills";
import {
  canGroupImport,
  importGroupSchema,
  sharedNotes,
} from "../import-group";
import { isNetRecord } from "../net-trade-record";
import type { JournalTrade } from "@/types/journal";

describe("Account Fills", () => {
  const csv = (...rows: string[]) =>
    [
      '"Time","Market","Side","Quantity","Price","Fees","Net P&L"',
      ...rows.map((row) => '"Dec 30, 2026, ' + row.replace("|", '",')),
    ].join("\r\n");
  const buy = "06:02 PM|MNQH7,Buy,2,20000,$1.24,'-$1.24";
  const sell = "06:04 PM|MNQH7,Sell,2,20010,$1.24,'+$38.76";
  it("keeps mixed CSV entries editable and detectable on reimport", () => {
    const { trades } = parseBrokerCsv(
      csv(
        buy,
        sell,
        "06:06 PM|MNQH7,Sell,5,20010,$3.10,'-$3.10",
        "06:07 PM|MNQH7,Buy,5,20020,$3.10,'-$103.10",
      ),
    );
    const accountId = crypto.randomUUID();
    const payload = {
      accountId,
      mode: "new",
      stages: ["ENTRY"],
      notes: " Setup ",
      trades,
    };
    const group = importGroupSchema.parse(payload);
    expect(group.notes).toBe("Setup");
    expect(trades.map((t) => t.netPnl)).toEqual([37.52, -106.2]);
    expect(trades.every(canGroupImport)).toBe(true);
    const history = trades.map((t) => ({
      ...t,
      accountId,
      importGroupId: "group",
    })) as JournalTrade[];
    expect(history.some(canGroupImport)).toBe(false);
    expect(isNetRecord(history[0].externalHash ?? null)).toBe(false);
    expect(newFills(trades, history, accountId)).toEqual([]);
    expect(
      importGroupSchema.safeParse({
        ...payload,
        trades: [trades[0], trades[0]],
      }).success,
    ).toBe(false);
  });
  it("accepts 2–20 distinct existing IDs and preserves older notes", () => {
    const parse = (ids: string[]) =>
      importGroupSchema.safeParse({
        accountId: crypto.randomUUID(),
        mode: "existing",
        notes: "",
        stages: [],
        ids,
      }).success;
    const ids = Array.from({ length: 21 }, () => crypto.randomUUID());
    expect(parse(ids.slice(0, 2))).toBe(true);
    expect(parse(ids.slice(0, 20))).toBe(true);
    expect(parse(ids.slice(0, 1))).toBe(false);
    expect(parse([ids[0], ids[0]])).toBe(false);
    expect(parse(ids)).toBe(false);
    expect(canGroupImport({ externalHash: "multi:batch:01" })).toBe(false);
    expect(canGroupImport({ externalHash: "imp_0123456789abcdef" })).toBe(true);
    expect(sharedNotes("old", "reason")).toBe("reason\n\nold");
    expect(sharedNotes("old", "")).toBe("old");
    expect(sharedNotes("old", "old")).toBe("old");
  });
  it("reverses same-minute ties, combines partial fills and counts each fee once", () => {
    const file = csv(
      "06:04 PM|MNQH7,Buy,5,20005,$3.10,'+$44.90",
      "06:04 PM|MNQH7,Sell,4,20010,$2.48,'-$2.48",
      "06:04 PM|MNQH7,Sell,1,20009,$0.62,'-$0.62",
      sell,
      buy,
    );
    const data = parseBrokerCsv(file, "AUTO", undefined, 99);
    expect(data.errors).toEqual([]);
    expect(data.detectedPreset).toBe("ACCOUNT_FILLS");
    expect(data.trades).toHaveLength(2);
    expect(data.trades[0]).toMatchObject({
      direction: "LONG",
      netPnl: 37.52,
      entryTime: "2026-12-30T11:02:00.000Z",
    });
    expect(data.trades[1]).toMatchObject({
      direction: "SHORT",
      contracts: 5,
      entryPrice: 20009.8,
      commissions: 6.2,
      netPnl: 41.8,
    });
  });
  it("keeps independent expiries separate and averages partial exits", () => {
    const data = parseBrokerCsv(
      csv(
        buy,
        "06:03 PM|MNQM7,Sell,2,20000,$1.24,'-$1.24",
        "06:04 PM|MNQH7,Sell,1,20005,$0.62,'+$9.38",
        "06:05 PM|MNQH7,Sell,1,20010,$0.62,'+$19.38",
      ),
    );
    expect(data.skippedRows).toBe(1);
    expect(data.errors[0]).toContain("MNQM7");
    expect(data.trades[0]).toMatchObject({ exitPrice: 20007.5, netPnl: 27.52 });
  });
  it("splits a reversal fee between the closed and new position", () => {
    const data = parseBrokerCsv(
      csv(
        buy,
        "06:03 PM|MNQH7,Sell,3,20010,$1.86,'+$38.14",
        "06:04 PM|MNQH7,Buy,1,20005,$0.62,'+$9.38",
      ),
    );
    expect(data.trades.map((t) => t.netPnl)).toEqual([37.52, 8.76]);
  });
  it("recognizes the same trade across reordered exports and an earlier converted CSV on one account only", () => {
    const from = (s: string, accountId = "a") =>
      parseBrokerCsv(s, "AUTO", undefined, undefined, { zone: "ET", accountId })
        .trades;
    const [t] = from(csv(buy, sell));
    expect(t.entryTime).toBe("2026-12-30T23:02:00.000Z");
    expect(from(csv(sell, buy))[0].externalHash).toBe(t.externalHash);
    expect(from(csv(buy, sell), "b")[0].externalHash).not.toBe(t.externalHash);
    for (const externalHash of [t.externalHash, "imp_previous"]) {
      const old = { ...t, externalHash, accountId: "a" } as JournalTrade;
      expect(newFills([t], [old], "a")).toEqual([]);
      expect(newFills([t], [old], "b")).toEqual([t]);
    }
  });
  it("rejects unknown contracts, missing entries, malformed values and mismatched P&L", () => {
    for (const file of [
      csv(sell),
      csv(buy, sell).replaceAll("MNQH7", "ZZ7"),
      csv(buy, sell.replace("38.76", "38.77")),
      csv(buy.replace("2,20000", "no,20000"), sell),
    ]) {
      const data = parseBrokerCsv(file);
      expect(data.errors.length).toBeGreaterThan(0);
      expect(data.trades).toEqual([]);
    }
  });
});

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
