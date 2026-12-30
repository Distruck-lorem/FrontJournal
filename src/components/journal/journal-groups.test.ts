import { describe, expect, it } from "vitest";
import { groupTakeaways } from "@/lib/takeaways";
import type { JournalTrade } from "@/types/journal";
import { groupMarket, journalGroups, summarizeEntries } from "./journal-groups";
const a = {
  id: "a",
  accountId: "one",
  externalHash: "multi:test:01",
  status: "LOSS" as const,
  netPnl: -67.32,
};
const b = {
  ...a,
  id: "b",
  externalHash: "multi:test:02",
  status: "WIN" as const,
  netPnl: 120.35,
};
describe("Journal presentation", () => {
  it("orders selected CSV entries without merging accounts or other groups", () => {
    const rows = [a, b].map((row, i) => ({
      ...row,
      importGroupId: "csv-group",
      importOrder: i + 1,
      externalHash: "fills_imp_abcde12345abcdef_" + i,
      importantTakeaway: true,
      takeawayNote: "Shared lesson",
      entryTime: "2026-12-30T11:02:00.000Z",
    }));
    const grouped = journalGroups([
      rows[1],
      rows[0],
      { ...rows[0], accountId: "two" },
      { ...rows[1], importGroupId: "other" },
    ]);
    expect(grouped).toHaveLength(3);
    expect(grouped[0]).toMatchObject({
      entries: rows,
      numbers: [1, 2],
      net: 53.03,
      wins: 1,
      losses: 1,
    });
    expect(groupTakeaways(rows as JournalTrade[])).toHaveLength(1);
  });
  it("labels mixed entries without splitting the setup", () => {
    const mixed = journalGroups([
      { ...a, symbol: "MNQ", direction: "LONG" as const },
      { ...b, symbol: "MNQ", direction: "SHORT" as const },
    ]);
    expect(mixed).toHaveLength(1);
    expect(groupMarket(mixed[0].entries)).toBe("MNQ · LONG + SHORT");
    expect(groupMarket([mixed[0].first])).toBe("MNQ · LONG");
  });
  it("keeps both entries in submission order in a single spread", () => {
    const input = [b, a];
    const groups = journalGroups(input);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      entries: [a, b],
      wins: 1,
      losses: 1,
      net: 53.03,
    });
    expect(input[0]).toBe(b);
  });
  it("keeps other accounts, batches and manual trades separate", () => {
    expect(
      journalGroups([
        a,
        b,
        { ...a, accountId: "two" },
        { ...a, externalHash: "multi:other:01" },
        { ...a, id: "c", externalHash: null },
        { ...a, id: "d", externalHash: null },
      ]),
    ).toHaveLength(5);
  });
  it("identifies partial matches without counting filtered entries", () => {
    expect(journalGroups([b], [a, b])[0]).toMatchObject({
      label: "1 dari 2 entry",
      net: 120.35,
      numbers: [2],
    });
  });
  it("summarizes all marked entries once in a takeaway, even with identical times and losses", () => {
    const rows = [-171, 123, -171, -456].map(
      (netPnl, i) =>
        ({
          ...a,
          id: String(i),
          externalHash: "multi:batch:0" + (i + 1),
          entryTime: "2026-12-29T15:20:00Z",
          importantTakeaway: true,
          takeawayNote: "One setup",
          status: netPnl > 0 ? "WIN" : "LOSS",
          netPnl,
        }) as JournalTrade,
    );
    const groups = groupTakeaways([...rows].reverse());
    expect(groups).toHaveLength(1);
    expect(summarizeEntries(groups[0])).toMatchObject({
      entries: rows,
      net: -675,
      wins: 1,
      losses: 3,
      numbers: [1, 2, 3, 4],
    });
    expect(groups[0][0].id).toBe("3");
    rows[1].importantTakeaway = false;
    expect(summarizeEntries(groupTakeaways(rows)[0])).toMatchObject({
      net: -798,
      wins: 0,
      losses: 3,
      numbers: [1, 3, 4],
    });
  });
  it("does not count an open position as realized", () => {
    expect(journalGroups([{ ...a, status: "OPEN" }])[0].net).toBe(0);
  });
});
