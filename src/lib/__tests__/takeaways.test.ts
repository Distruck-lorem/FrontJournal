import { describe, expect, it } from "vitest";
import { demoSource } from "../ai/demo";
import {
  groupPhotos,
  groupTakeaways,
  splitAttachments,
  takeawayText,
} from "../takeaways";
import { takeawaySchema } from "../takeaway-schema";
import type { JournalTrade } from "@/types/journal";

function trade(i: number, patch: Partial<JournalTrade> = {}) {
  return {
    ...demoSource.trades[i],
    importantTakeaway: true,
    takeawayNote: "lesson",
    notes: "setup",
    ...patch,
  } as JournalTrade;
}
describe("Important Takeaways", () => {
  it("keeps photos out of calendar and AI chart lists, preserving legacy stages", () => {
    const chart = { stage: "ENTRY" };
    const photo = { stage: "TAKEAWAY" };
    const legacy = { stage: "other" };
    expect(splitAttachments([chart, photo, legacy])).toEqual({
      screenshots: [chart, legacy],
      takeawayPhotos: [photo],
    });
    expect(splitAttachments([photo]).screenshots).toHaveLength(0);
  });
  it("shows shared photos once, keeps individual photos, and skips disabled entries", () => {
    const photo = {
      stage: "TAKEAWAY",
      id: "a",
      tradeId: "one",
      storageKey: "one/takeaway-1/same.png",
      caption: null,
      url: null,
    };
    const second = {
      ...photo,
      id: "b",
      tradeId: "two",
      storageKey: "two/takeaway-2/same.png",
    };
    const other = {
      ...second,
      id: "c",
      storageKey: "two/takeaway-3/other.png",
    };
    const one = trade(0, { takeawayPhotos: [photo] });
    const two = trade(1, { takeawayPhotos: [second, other] });
    expect(groupPhotos([one, two])).toEqual([photo, other]);
    expect(groupPhotos([one, { ...two, importantTakeaway: false }])).toEqual([
      photo,
    ]);
    expect(groupPhotos([trade(0)])).toEqual([]);
  });
  it("excludes disabled and legacy trades and sorts by newest without mutating history", () => {
    const history = [
      trade(0),
      trade(1, { importantTakeaway: false }),
      trade(2),
      trade(3, { importantTakeaway: undefined }),
    ];
    expect(groupTakeaways(history)).toEqual([[history[2]], [history[0]]]);
    expect(history[0].id).toBe(trade(0).id);
  });
  it("falls back to the original notes only when the takeaway is empty", () => {
    expect(takeawayText(trade(0))).toBe("lesson");
    expect(takeawayText(trade(0, { takeawayNote: "  " }))).toBe("setup");
    expect(takeawayText(trade(0, { takeawayNote: null, notes: null }))).toBe(
      "",
    );
  });
  it("groups only a shared lesson from the same Multi Trade and account", () => {
    const first = trade(0, { externalHash: "multi:batch:01" });
    const next = trade(1, { externalHash: "multi:batch:02" });
    expect(groupTakeaways([first, next])).toEqual([[next, first]]);
    for (const change of [
      { takeawayNote: "different" },
      { externalHash: "multi:other:02" },
      { accountId: "other" },
    ]) {
      expect(groupTakeaways([first, { ...next, ...change }])).toHaveLength(2);
    }
    expect(
      groupTakeaways([first, { ...next, importantTakeaway: false }]),
    ).toEqual([[first]]);
  });
  it("preserves omitted fields in edits and rejects invalid data", () => {
    expect(takeawaySchema.parse({ notes: "setup" })).toEqual({});
    expect(takeawaySchema.parse({ importantTakeaway: false })).toEqual({
      importantTakeaway: false,
    });
    expect(
      takeawaySchema.safeParse({ importantTakeaway: "true" }).success,
    ).toBe(false);
    expect(
      takeawaySchema.safeParse({ takeawayNote: "a".repeat(4001) }).success,
    ).toBe(false);
  });
});
