import type { JournalAccount, JournalTrade } from "@/types/journal";
import {
  isRetiredLifecycle,
  isPracticeAccount,
  getAccountBadgeMeta,
} from "./prop-hub";
import { round2 } from "./futures-math";

export function accountGroup(
  a: Pick<JournalAccount, "lifecycleStatus" | "accountType">,
) {
  if (isRetiredLifecycle(a.lifecycleStatus)) return "Riwayat";
  return isPracticeAccount(a) ? "Latihan" : "Aktif";
}

export function statusLabel(a: JournalAccount) {
  if (a.lifecycleStatus === "ARCHIVED") return "Arsip";
  if (a.lifecycleStatus === "BREACHED") return "Breached";
  if (a.accountType === "personal") return "Personal";
  return getAccountBadgeMeta(a).shortLabel;
}

export function accountStats(
  trades: Pick<JournalTrade, "accountId" | "status" | "netPnl" | "entryTime">[],
) {
  const groups = new Map<
    string,
    {
      closed: number;
      open: number;
      net: number;
      wins: number;
      decisive: number;
      last: string;
    }
  >();
  for (const t of trades) {
    const s = groups.get(t.accountId) ?? {
      closed: 0,
      open: 0,
      net: 0,
      wins: 0,
      decisive: 0,
      last: "",
    };
    if (t.status === "OPEN") s.open++;
    else {
      s.closed++;
      s.net = round2(s.net + t.netPnl);
      if (t.status !== "BREAKEVEN") s.decisive++;
      if (t.netPnl > 0 && t.status !== "BREAKEVEN") s.wins++;
    }
    if (!s.last || Date.parse(t.entryTime) > Date.parse(s.last))
      s.last = t.entryTime;
    groups.set(t.accountId, s);
  }
  return groups;
}
