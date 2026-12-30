import { describe, expect, it } from "vitest";
import type { JournalTrade } from "@/types/journal";
import type { ParsedImportTrade } from "../csv-importers";
import { journalDuplicates, importDuplicates } from "../trade-duplicates";
import { importGroupSchema } from "../import-group";
const trade = (id: string, patch: Partial<JournalTrade> = {}) =>
  ({
    id,
    accountId: "A",
    symbol: "MNQ",
    status: "WIN",
    direction: "LONG",
    contracts: 5,
    entryTime: "2026-07-09T15:20:00.000Z",
    exitTime: "2026-07-09T15:23:00.000Z",
    entryPrice: 20000,
    exitPrice: 20010,
    netPnl: 93.8,
    externalHash: "fills_imp_" + id + "_1",
    ...patch,
  }) as JournalTrade;
const manual = (id: string) =>
  trade(id, {
    externalHash: "multi:example:" + id,
    netPnl: 93,
    entryPrice: null,
    exitPrice: null,
  });
describe("duplicate review", () => {
  it("matches an entire execution shifted across a date boundary by 12 hours", () => {
    const a = trade("a"),
      b = trade("b", {
        entryTime: "2026-07-10T03:20:00Z",
        exitTime: "2026-07-10T03:23:00Z",
      });
    expect(journalDuplicates([a, b])[0].reason).toContain("12 jam");
    expect(
      importDuplicates([b as unknown as ParsedImportTrade], [a], "A").get(
        b.externalHash!,
      )?.b,
    ).toBe(a);
    expect(journalDuplicates([a, { ...b, exitTime: a.exitTime }])).toHaveLength(
      0,
    );
    expect(journalDuplicates([a, { ...b, entryPrice: 19000 }])).toHaveLength(0);
  });
  it("pairs similar manual amounts once each and allows different contracts or direction", () => {
    const a = manual("1"),
      b = manual("2");
    expect(journalDuplicates([a, b, trade("x")])).toHaveLength(1);
    const matches = journalDuplicates([
      a,
      b,
      trade("x", { direction: "SHORT" }),
      trade("y", { contracts: 6 }),
    ]);
    expect(matches).toHaveLength(2);
    expect(matches.every((m) => m.reason.includes("berbeda"))).toBe(true);
  });
  it("ignores other accounts, instruments, open trades, unrelated days and distinct fill ordinals", () => {
    const a = manual("a");
    for (const patch of [
      { accountId: "B" },
      { symbol: "ES" },
      { status: "OPEN" as const },
      { netPnl: 96 },
      { entryTime: "2026-07-10T10:00:00Z" },
    ])
      expect(journalDuplicates([a, trade("b", patch)])).toEqual([]);
    expect(
      journalDuplicates([
        trade("c"),
        trade("c", { externalHash: "fills_imp_c_2" }),
      ]),
    ).toEqual([]);
  });
});
describe("group metadata", () => {
  const payload = {
    mode: "edit",
    accountId: crypto.randomUUID(),
    ids: [crypto.randomUUID(), crypto.randomUUID()],
    batch: { kind: "csv", id: crypto.randomUUID() },
    changeNotes: false,
    notes: "",
    remove: [],
    stages: [],
  };
  it("keeps a tag-only change separate from takeaway and playbook fields", () => {
    const review = { addTags: ["preset:psychology::percaya diri"] };
    expect(importGroupSchema.parse({ ...payload, review })).toMatchObject({
      review,
    });
    expect(
      importGroupSchema.safeParse({ ...payload, mode: "split", review })
        .success,
    ).toBe(false);
    expect(
      importGroupSchema.safeParse({
        ...payload,
        review: { emotionState: "custom" },
      }).success,
    ).toBe(false);
  });
  it("allows dedicated photos only on enabled group takeaways", () => {
    const data = { ...payload, stages: ["TAKEAWAY"] };
    expect(
      importGroupSchema.safeParse({
        ...data,
        review: { importantTakeaway: true, takeawayNote: "Test" },
      }).success,
    ).toBe(true);
    expect(
      importGroupSchema.safeParse({
        ...data,
        review: { importantTakeaway: false },
      }).success,
    ).toBe(false);
  });
});
