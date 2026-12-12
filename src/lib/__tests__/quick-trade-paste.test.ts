import { describe, expect, it } from "vitest";
import { classifyNySession } from "../futures-math";
import {
  easternWallTimeToDate,
  parseQuickTradePaste,
} from "../quick-trade-paste";

describe("Quick Trade Paste Parser (Broker Row with ET Time)", () => {
  it("parses glued broker row '9:31 PMMNQZ6Short226,572.2526,544.50+$111.00' accurately", () => {
    // Reference: Dec 10, 2026 00:07 AM ET (12:07 PM WIB) -> 9:31 PM ET was Dec 9, 2026 21:31 ET
    const refUtc = easternWallTimeToDate(2026, 12, 10, 0, 7, 0);
    const res = parseQuickTradePaste(
      "9:31 PMMNQZ6Short226,572.2526,544.50+$111.00",
      refUtc,
      "ET"
    );

    expect(res).not.toBeNull();
    expect(res!.rawSymbol).toBe("MNQZ6");
    expect(res!.symbol).toBe("MNQ");
    expect(res!.direction).toBe("SHORT");
    expect(res!.contracts).toBe(2);
    expect(res!.entryPrice).toBe(26572.25);
    expect(res!.exitPrice).toBe(26544.5);
    expect(res!.reportedPnl).toBe(111);
    expect(res!.etTimeLabel).toBe("9:31 PM ET");

    // Verify ET timestamp maps back to Dec 09, 21:31 in America/New_York
    const nyRendered = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(res!.entryTime);
    expect(nyRendered).toContain("12/09");
    expect(nyRendered).toContain("21:31");
  });

  it("handles 2-digit glued contracts and LONG NQ with mathematical PnL verification", () => {
    const refUtc = easternWallTimeToDate(2026, 12, 10, 11, 0, 0);
    // 10 contracts MNQ Long from 26,500.00 to 26,515.00 = +15 pts * 10 * $2 = +$300.00
    const res = parseQuickTradePaste(
      "10:15 AMMNQZ6Long1026,500.0026,515.00+$300.00",
      refUtc,
      "ET"
    );

    expect(res).not.toBeNull();
    expect(res!.symbol).toBe("MNQ");
    expect(res!.direction).toBe("LONG");
    expect(res!.contracts).toBe(10);
    expect(res!.entryPrice).toBe(26500);
    expect(res!.exitPrice).toBe(26515);
    expect(res!.reportedPnl).toBe(300);
  });

  it("handles spaced/tabbed rows and negative loss formats (-$ / parentheses)", () => {
    const refUtc = easternWallTimeToDate(2026, 12, 10, 15, 0, 0);
    const res = parseQuickTradePaste(
      "2026-12-09 09:42 AM\tNQZ6\tLong\t1\t26,550.00\t26,535.00\t($300.00)",
      refUtc,
      "ET"
    );

    expect(res).not.toBeNull();
    expect(res!.symbol).toBe("NQ");
    expect(res!.direction).toBe("LONG");
    expect(res!.contracts).toBe(1);
    expect(res!.entryPrice).toBe(26550);
    expect(res!.exitPrice).toBe(26535);
    expect(res!.reportedPnl).toBe(-300);
  });

  it("interprets LOCAL (WIB) pasted 9:31 PM as 09:31 AM ET (NY_AM session) when machine is in UTC+7", () => {
    const refLocal = new Date(2026, 11, 9, 22, 0, 0); // Dec 9, 2026 22:00 local
    const res = parseQuickTradePaste(
      "9:31 PMMNQZ6Short226,572.2526,544.50+$111.00",
      refLocal,
      "LOCAL"
    );

    expect(res).not.toBeNull();
    expect(res!.entryTime.getHours()).toBe(21);
    expect(res!.entryTime.getMinutes()).toBe(31);
    // On UTC+7 (Indonesia WIB), 21:31 local in winter EST (UTC-5) is 09:31 AM ET -> NY_AM
    if (refLocal.getTimezoneOffset() === -420) {
      expect(classifyNySession(res!.entryTime)).toBe("NY_AM");
      expect(res!.etTimeLabel).toBe("9:31 AM ET");
    }
  });

  it("parses glued row with trailing trade duration '8:07 AMMNQZ6Short1026,436.7526,429.25+$150.001m'", () => {
    const refUtc = easternWallTimeToDate(2026, 12, 10, 9, 0, 0);
    const res = parseQuickTradePaste(
      "8:07 AMMNQZ6Short1026,436.7526,429.25+$150.001m",
      refUtc,
      "ET"
    );

    expect(res).not.toBeNull();
    expect(res!.symbol).toBe("MNQ");
    expect(res!.direction).toBe("SHORT");
    expect(res!.contracts).toBe(10);
    expect(res!.entryPrice).toBe(26436.75);
    expect(res!.exitPrice).toBe(26429.25);
    expect(res!.reportedPnl).toBe(150);
    expect(res!.durationLabel).toBe("1m");
    expect(res!.exitTime).not.toBeNull();
    expect(res!.exitTime!.getTime() - res!.entryTime.getTime()).toBe(60_000);
    expect(classifyNySession(res!.entryTime)).toBe("NY_PRE");
  });

  it("parses glued loss row with Unicode minus (U+2212) and seconds duration '7:19 PMMNQZ6Short526,138.5026,148.75−$102.5026s'", () => {
    const refUtc = easternWallTimeToDate(2026, 12, 12, 20, 0, 0);
    const res = parseQuickTradePaste(
      "7:19 PMMNQZ6Short526,138.5026,148.75\u2212$102.5026s",
      refUtc,
      "ET"
    );

    expect(res).not.toBeNull();
    expect(res!.rawSymbol).toBe("MNQZ6");
    expect(res!.symbol).toBe("MNQ");
    expect(res!.direction).toBe("SHORT");
    expect(res!.contracts).toBe(5);
    expect(res!.entryPrice).toBe(26138.5);
    expect(res!.exitPrice).toBe(26148.75);
    expect(res!.reportedPnl).toBe(-102.5);
    expect(res!.durationLabel).toBe("26s");
    expect(res!.exitTime).not.toBeNull();
    expect(res!.exitTime!.getTime() - res!.entryTime.getTime()).toBe(26_000);
  });
});
