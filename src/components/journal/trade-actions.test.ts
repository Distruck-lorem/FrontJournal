import { describe, expect, it } from "vitest";
import { groupTakeaways } from "@/lib/takeaways";
import { isNetRecord } from "@/lib/net-trade-record";
import { canGroupImport, importGroupSchema } from "@/lib/import-group";
import { tradeBatch } from "@/lib/trade-batch";
import type { JournalTrade } from "@/types/journal";
import { journalGroups } from "./journal-groups";
import { selectRange } from "./useDragSelection";

describe("Multi Trade changes", () => {
  const batch = { kind: "manual", id: crypto.randomUUID() };
  const rows = [1, 2].map(
    (i) =>
      ({
        id: crypto.randomUUID(),
        accountId: "account",
        externalHash: "multi:" + batch.id + ":0" + i,
        entryTime: "2026-12-30T12:00:00Z",
        notes: "Shared",
        importantTakeaway: true,
        status: "WIN",
        netPnl: 10,
      }) as JournalTrade,
  );
  it("separates manual journal and takeaway rows while retaining manual pricing and retry keys", () => {
    expect(journalGroups(rows)).toHaveLength(1);
    expect(groupTakeaways(rows)).toHaveLength(1);
    const detached = rows.map((t) => ({ ...t, importOrder: 0 }));
    expect(journalGroups(detached)).toHaveLength(2);
    expect(groupTakeaways(detached)).toHaveLength(2);
    expect(detached.every(canGroupImport)).toBe(true);
    expect(detached.every((t) => isNetRecord(t.externalHash ?? null))).toBe(
      true,
    );
    expect(tradeBatch(detached[0])).toBeNull();
    const joined = detached.map((t, i) => ({
      ...t,
      importOrder: 2 - i,
      importGroupId: "new",
    }));
    expect(journalGroups(joined)[0].first.id).toBe(rows[1].id);
    expect(joined.some(canGroupImport)).toBe(false);
  });
  it("rejects duplicate IDs, takeaway images and destructive edits in split requests", () => {
    const payload = {
      accountId: crypto.randomUUID(),
      mode: "split",
      ids: rows.map((t) => t.id),
      batch,
      notes: "",
      changeNotes: false,
      remove: [],
      stages: [],
    };
    const valid = (patch: object) =>
      importGroupSchema.safeParse({ ...payload, ...patch }).success;
    expect(valid({})).toBe(true);
    expect(valid({ ids: [rows[0].id, rows[0].id] })).toBe(false);
    expect(valid({ changeNotes: true })).toBe(false);
    expect(valid({ remove: [crypto.randomUUID()] })).toBe(false);
    expect(valid({ mode: "edit", stages: ["TAKEAWAY"] })).toBe(false);
    expect(valid({ mode: "edit", stages: ["ENTRY"], changeNotes: true })).toBe(
      true,
    );
  });
});

describe("drag selection", () => {
  const rows = ["a", "b", "c", "d", "e"];
  const any = () => true;
  it("selects both directions and removes only the dragged range", () => {
    expect(selectRange(rows, ["e"], 0, 2, 5, any)).toEqual([
      "e",
      "a",
      "b",
      "c",
    ]);
    expect(selectRange(rows, [], 3, 1, 5, any)).toEqual(["d", "c", "b"]);
    expect(selectRange(rows, ["a", "c", "e"], 2, 0, 5, any)).toEqual(["e"]);
  });
  it("respects the selection limit and skips incompatible accounts", () => {
    expect(selectRange(rows, [], 0, 4, 2, (id) => id !== "b")).toEqual([
      "a",
      "c",
    ]);
    expect(
      selectRange(
        rows,
        ["d"],
        0,
        2,
        4,
        (id, first) => id !== "a" && first === "d",
      ),
    ).toEqual(["d", "b", "c"]);
  });
});
