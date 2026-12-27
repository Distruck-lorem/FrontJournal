import { DEFAULT_CUSTOM_RULES } from "../account-rules";
import type { JournalSource } from "./review";

// Fixed example week, in December (UTC-5). No journal writes or authentication needed.
export const demoDate = "2026-12-11T22:00:00Z";
const samples = [
  [7, "09:35", "09:48", 180, "LONG", "b"],
  [8, "09:39", "09:46", -90, "SHORT", "b"],
  [8, "09:49", "09:54", -60, "SHORT", "p"],
  [9, "10:06", "10:24", 240, "LONG", "b"],
  [9, "13:30", "13:42", -120, "LONG", "p"],
  [10, "10:10", "10:27", 150, "SHORT", "p"],
  [11, "09:45", "09:50", -80, "LONG", "b"],
  [11, "09:54", "10:03", -70, "LONG", "p"],
] as const;
export const demoSource: JournalSource = {
  accounts: [
    {
      id: "demo",
      name: "Demo MNQ",
      initialBalance: 50000,
      rules: {
        ...DEFAULT_CUSTOM_RULES,
        maxDrawdownEnabled: true,
        maxDrawdownUsd: 2000,
      },
    },
  ],
  tags: [],
  playbooks: [
    { id: "b", name: "Breakout" },
    { id: "p", name: "Pullback" },
  ],
  trades: samples.map(([day, start, end, netPnl, direction, playbookId], i) => {
    const stamp = (time: string) =>
      "2026-12-" + String(day).padStart(2, "0") + "T" + time + ":00-05:00";
    return {
      id: "example-" + i,
      accountId: "demo",
      direction,
      playbookId,
      entryTime: stamp(start),
      exitTime: stamp(end),
      netPnl,
      grossPnl: netPnl + 2,
      commissions: 2,
      contracts: 2,
      status: netPnl > 0 ? "WIN" : "LOSS",
      nySession: start === "13:30" ? "NY_PM" : "NY_AM",
      symbol: "MNQ",
      initialRiskUsd: null,
      rMultiple: null,
      followedPlan: true,
      tagIds: [],
    };
  }),
};
