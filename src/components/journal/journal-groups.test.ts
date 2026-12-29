import { describe, expect, it } from "vitest";
import { journalGroups } from "./journal-groups";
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
  it("does not count an open position as realized", () => {
    expect(journalGroups([{ ...a, status: "OPEN" }])[0].net).toBe(0);
  });
});
