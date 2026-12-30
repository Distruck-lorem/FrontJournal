import { describe, it, expect } from "vitest";
import { mergeRequest, mergedReview } from "../merge-trades";
import type { trades } from "@/db";

type Trade = typeof trades.$inferSelect;
const csv = {
  accountId: "account",
  symbol: "MNQ",
  direction: "SHORT",
  status: "WIN",
  contracts: "5.00",
  entryTime: new Date("2026-12-30T02:46Z"),
  exitTime: new Date("2026-12-30T02:47Z"),
  entryPrice: "28164.50",
  exitPrice: "28151.50",
  netPnl: "123.80",
  externalHash: "fills_imp_0123456789abcdef_1",
  notes: "CSV",
  importantTakeaway: false,
  playbookId: null,
} as Trade;
const manual: Trade = {
  ...csv,
  direction: "LONG",
  entryTime: new Date("2026-12-29T15:20Z"),
  entryPrice: "0",
  exitPrice: null,
  exitTime: null,
  netPnl: "123",
  externalHash: "multi:group:02",
  notes: "Entry",
  importantTakeaway: true,
  takeawayNote: "Lesson",
  playbookId: "book",
  checkedRules: ["rule"],
  emotionState: "Focused",
  followedPlan: false,
  setupGrade: "B",
};
describe("merge manual review into CSV execution", () => {
  it("patches only review data and retains both sets of notes", () => {
    const changes = mergedReview(manual, csv);
    expect(changes).toMatchObject({
      notes: "Entry\n\nCSV",
      importantTakeaway: true,
      takeawayNote: "Lesson",
      playbookId: "book",
      checkedRules: ["rule"],
      emotionState: "Focused",
      followedPlan: false,
      setupGrade: "B",
    });
    for (const key of [
      "entryPrice",
      "exitPrice",
      "direction",
      "entryTime",
      "exitTime",
      "contracts",
      "commissions",
      "grossPnl",
      "netPnl",
      "externalHash",
      "status",
    ])
      expect(changes).not.toHaveProperty(key);
  });
  it("keeps the original fallback lesson and avoids duplicate text", () => {
    expect(
      mergedReview({ ...manual, takeawayNote: null }, csv)?.takeawayNote,
    ).toBe("Entry");
    expect(
      mergedReview(manual, {
        ...csv,
        notes: "Entry",
        takeawayNote: "Lesson",
        importantTakeaway: true,
      }),
    ).toMatchObject({ notes: "Entry", takeawayNote: "Lesson" });
  });
  it("rejects wrong sources, different accounts, changed records and group conflicts", () => {
    for (const patch of [
      { accountId: "other" },
      { symbol: "ES" },
      { status: "OPEN" },
      { netPnl: "115" },
      { exitPrice: null },
      { importGroupId: "another" },
      { externalHash: null },
    ])
      expect(mergedReview(manual, { ...csv, ...patch })).toBeNull();
    expect(mergedReview(csv, manual)).toBeNull();
    expect(mergedReview(csv, csv)).toBeNull();
    expect(
      mergedReview(
        { ...manual, importGroupId: "merged" },
        { ...csv, importGroupId: "merged" },
      ),
    ).toBeNull();
  });
  it("allows a detached manual entry to join the CSV group", () => {
    expect(
      mergedReview(
        { ...manual, importOrder: 0 },
        { ...csv, importGroupId: "existing" },
      ),
    ).not.toBeNull();
  });
  it("requires disjoint pairs even when ids are swapped", () => {
    const pair = { manualId: crypto.randomUUID(), csvId: crypto.randomUUID() };
    expect(mergeRequest.safeParse({ pairs: [pair] }).success).toBe(true);
    for (const pairs of [
      [],
      [pair, pair],
      [pair, { manualId: pair.csvId, csvId: crypto.randomUUID() }],
      [{ ...pair, csvId: pair.manualId }],
    ])
      expect(mergeRequest.safeParse({ pairs }).success).toBe(false);
  });
});
