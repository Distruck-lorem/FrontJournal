import { describe, it, expect } from "vitest";
import { accountGroup, accountStats } from "../account-overview";
describe("account manager", () => {
  it("keeps practice, active and historical accounts separate", () => {
    const prop = { accountType: "prop_eval", lifecycleStatus: "EVAL_ACTIVE" };
    expect(accountGroup(prop)).toBe("Aktif");
    expect(accountGroup({ ...prop, accountType: "demo" })).toBe("Latihan");
    expect(accountGroup({ ...prop, lifecycleStatus: "BREACHED" })).toBe(
      "Riwayat",
    );
    expect(
      accountGroup({
        ...prop,
        accountType: "hindsight",
        lifecycleStatus: "ARCHIVED",
      }),
    ).toBe("Riwayat");
  });
  it("splits by ID, leaves open PnL out and excludes breakevens from win rate", () => {
    const row = {
      accountId: "old",
      entryTime: "2026-12-12T15:00:00Z",
      netPnl: 5.25,
      status: "WIN" as const,
    };
    const stats = accountStats([
      row,
      { ...row, accountId: "other", status: "OPEN", netPnl: 77 },
      { ...row, status: "BREAKEVEN", netPnl: 0 },
      {
        ...row,
        status: "LOSS",
        netPnl: -2.01,
        entryTime: "2026-12-10T15:00:00Z",
      },
    ]);
    expect(stats.get("old")).toEqual({
      closed: 3,
      open: 0,
      net: 3.24,
      wins: 1,
      decisive: 2,
      last: row.entryTime,
    });
    expect(stats.get("other")).toMatchObject({ open: 1, net: 0, closed: 0 });
  });
});
