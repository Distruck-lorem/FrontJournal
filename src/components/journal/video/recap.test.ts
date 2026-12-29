import { describe, expect, it } from "vitest";
import { videoRecap, videoSources } from "./recap";
const row = {
  id: "1",
  accountId: "a",
  symbol: "MNQ",
  direction: "LONG",
  status: "WIN",
  entryTime: "2026-12-11T23:45:00Z",
  netPnl: 120.37,
} as const;
const loss = {
  ...row,
  id: "2",
  entryTime: "2026-12-12T03:15:00Z",
  status: "LOSS",
  netPnl: -60.14,
} as const;
const accounts = [
  { id: "a", accountType: "prop_eval" },
  { id: "b", accountType: "demo" },
];
describe("Profit video", () => {
  it("groups by New York day, omits open trades and sums net results chronologically", () => {
    const { closed, days } = videoSources([
      row,
      loss,
      { ...row, status: "OPEN" },
      { ...row, entryTime: "invalid" },
    ]);
    expect(days.size).toBe(1);
    expect(closed).toEqual([loss, row]);
    expect(videoRecap(closed, accounts)).toMatchObject({
      kind: "EVAL",
      amount: "+$60.23",
      curve: [0, 12037, 6023],
    });
  });
  it("excludes breakeven trades from win rate as in the journal", () => {
    const even = { ...row, id: "3", netPnl: 0, status: "BREAKEVEN" as const };
    expect(videoRecap([even, loss, row], accounts)?.detail).toContain(
      "50% WIN RATE",
    );
  });
  it("preserves losses and labels mixed practice data", () => {
    expect(videoRecap([loss], accounts)?.amount).toEqual("-$60.14");
    expect(
      videoRecap([{ ...loss, accountId: "b" }, row], accounts)?.kind,
    ).toEqual("MIXED / EVAL / SIM");
    expect(videoRecap([], accounts)).toBeNull();
  });
  it("excludes account identifiers, names and notes from the render data", () => {
    const secret = {
      ...row,
      accountId: "PRIVATE_ACCOUNT",
      notes: "PRIVATE_NOTE",
    };
    expect(JSON.stringify(videoRecap([secret], accounts))).not.toContain(
      "PRIVATE",
    );
  });
});
