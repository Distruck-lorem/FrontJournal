import { describe, expect, it } from "vitest";
import { classifyNySession } from "../futures-math";
import {
  formatTypableEtDateTime,
  parseFlexibleTradeTime,
  resolveTargetLevelPrice,
  sanitizePriceInput,
} from "../price-input";

describe("Smart Price Paste, Flexible Time, and SL/TP Offset Helpers", () => {
  it("auto-sanitizes formatted pasted prices like 26,724.25 -> 26724.25", () => {
    expect(sanitizePriceInput("26,724.25")).toBe("26724.25");
    expect(sanitizePriceInput("$26,724.25")).toBe("26724.25");
    expect(sanitizePriceInput("NQ 26,724.25")).toBe("26724.25");
    expect(sanitizePriceInput("26.724,25")).toBe("26724.25");
    expect(sanitizePriceInput("26724,50")).toBe("26724.50");
    expect(sanitizePriceInput("26,724")).toBe("26724");
  });

  it("parses directly typed trade times in ET (default) and LOCAL without needing date picker clicks", () => {
    const ref = new Date(2026, 11, 10, 12, 0, 0); // Dec 10, 2026

    // Default ET mode: "10/12/2026 09:31" -> 09:31 ET -> NY_AM session!
    const etOpen = parseFlexibleTradeTime("10/12/2026 09:31", ref, "ET");
    expect(etOpen).not.toBeNull();
    expect(classifyNySession(etOpen!)).toBe("NY_AM");
    expect(formatTypableEtDateTime(etOpen!.toISOString())).toBe(
      "10/12/2026 09:31"
    );

    // LOCAL mode tests
    const t1 = parseFlexibleTradeTime("21:35", ref, "LOCAL");
    expect(t1?.getFullYear()).toBe(2026);
    expect(t1?.getMonth()).toBe(11);
    expect(t1?.getDate()).toBe(10);
    expect(t1?.getHours()).toBe(21);
    expect(t1?.getMinutes()).toBe(35);

    const t2 = parseFlexibleTradeTime("09/12/2026 20:45", ref, "LOCAL");
    expect(t2?.getDate()).toBe(9);
    expect(t2?.getMonth()).toBe(11);
    expect(t2?.getHours()).toBe(20);
    expect(t2?.getMinutes()).toBe(45);

    const t3 = parseFlexibleTradeTime("2026-12-08 14:30", ref, "LOCAL");
    expect(t3?.getDate()).toBe(8);
    expect(t3?.getHours()).toBe(14);
    expect(t3?.getMinutes()).toBe(30);
  });

  it("calculates SL and TP exact prices from Points and Ticks for LONG and SHORT", () => {
    // LONG MNQ @ 26724.25, SL = 60 ticks (15 pts), TP = 35 points (140 ticks)
    const slLong = resolveTargetLevelPrice({
      mode: "TICKS",
      rawValue: "60",
      entryPrice: 26724.25,
      direction: "LONG",
      tickSize: 0.25,
      kind: "SL",
    });
    expect(slLong.points).toBe(15);
    expect(slLong.ticks).toBe(60);
    expect(slLong.price).toBe(26709.25);

    const tpLong = resolveTargetLevelPrice({
      mode: "POINTS",
      rawValue: "35",
      entryPrice: 26724.25,
      direction: "LONG",
      tickSize: 0.25,
      kind: "TP",
    });
    expect(tpLong.points).toBe(35);
    expect(tpLong.ticks).toBe(140);
    expect(tpLong.price).toBe(26759.25);

    // SHORT MNQ @ 26724.25, SL = 20 points -> 26744.25, TP = 160 ticks (40 pts) -> 26684.25
    const slShort = resolveTargetLevelPrice({
      mode: "POINTS",
      rawValue: "20",
      entryPrice: 26724.25,
      direction: "SHORT",
      tickSize: 0.25,
      kind: "SL",
    });
    expect(slShort.price).toBe(26744.25);

    const tpShort = resolveTargetLevelPrice({
      mode: "TICKS",
      rawValue: "160",
      entryPrice: 26724.25,
      direction: "SHORT",
      tickSize: 0.25,
      kind: "TP",
    });
    expect(tpShort.price).toBe(26684.25);
  });
});
