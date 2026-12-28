import { describe, expect, it } from "vitest";
import { journalScopes, accountLabel } from "../journal-scope";
import { ictPlaybooks, playbookKey } from "../ict-playbooks";
const live = {
  id: "new",
  accountType: "prop_eval",
  name: "Same",
  firmName: null,
  lifecycleStatus: "EVAL_ACTIVE",
};
const old = { ...live, id: "old", lifecycleStatus: "BREACHED" };
const archive = { ...old, id: "previous", lifecycleStatus: "ARCHIVED" };
const paper = { ...live, id: "sim", accountType: "demo" };
const row = (accountId: string, entryTime = "2026-12-14T15:45:00Z") => ({
  accountId,
  entryTime,
});
describe("journal scopes", () => {
  it("shows the latest historical account when the replacement is empty", () => {
    const s = journalScopes(
      [live, paper, archive, old],
      [row("old"), row("previous", "2026-09-01T12:00:00Z"), row("sim")],
    );
    expect(s.initialId).toBe("old");
    expect(s.active).toEqual([live, paper]);
    expect(s.pools.get("old")).toEqual([old]);
    expect(accountLabel(old)).not.toBe(accountLabel(live));
  });
  it("isolates practice from both active and historical main totals", () => {
    const s = journalScopes([live, paper, old], [row("new"), row("old")]);
    expect(s.initialId).toBe("new");
    expect(s.pools.get("ALL")).toEqual([live]);
    expect(s.pools.get("ALL_MAIN")).toEqual([live, old]);
    expect(s.pools.get("PRACTICE")).toEqual([paper]);
    expect(s.pools.get("ALL_WITH_SIM")).toHaveLength(3);
  });
  it("does not turn a retired account into a write destination", () => {
    const s = journalScopes([archive], [row("previous")]);
    expect(s.active).toEqual([]);
    expect(s.initialId).toBe("previous");
    expect(journalScopes([], []).options).toEqual([]);
  });
  it("keeps a practice-only journal usable", () => {
    const s = journalScopes([paper], []);
    expect(s.initialId).toBe(paper.id);
    expect(s.pools.has("ALL_MAIN")).toBe(false);
  });
});
it("offers unique ICT setups with entry and exit checks", () => {
  const keys = ictPlaybooks.map((p) => playbookKey(p.name));
  expect(keys.length).toBeGreaterThanOrEqual(10);
  expect(new Set(keys).size).toBe(keys.length);
  expect(playbookKey(" ICT   Breaker Block ")).toBe("ict breaker block");
  for (const p of ictPlaybooks) {
    expect(p.checklistRules.length).toBeGreaterThanOrEqual(4);
    expect(p.checklistRules.join(" ")).toMatch(/entry/i);
    expect(p.checklistRules.join(" ")).toMatch(/exit/i);
  }
});
