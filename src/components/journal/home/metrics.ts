import type { JournalTrade, JournalAccount } from "@/types/journal";
import type { PropFirmTransactionItem } from "@/lib/prop-hub";
import { round2 } from "@/lib/futures-math";
export type Days = 7 | 30 | 90 | "all";
type Trade = Pick<JournalTrade, "entryTime" | "netPnl" | "status">;
const ny = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function nyDay(date: Date) {
  // Calendar days in New York stay consecutive even across DST boundaries.
  const fields = Object.fromEntries(
    ny.formatToParts(date).map((part) => [part.type, Number(part.value)]),
  );
  return Date.UTC(fields.year, fields.month - 1, fields.day) / 86400000;
}

type Payout = Pick<
  PropFirmTransactionItem,
  "txType" | "status" | "amountUsd" | "accountId" | "txDate"
>;
type Account = Pick<JournalAccount, "id" | "accountType">;

// Promotion creates a separate funded account. The original evaluation
// remains an evaluation even after it passes, breaches or is archived.
export function dashboardStats(
  trades: (Trade & { accountId: string })[],
  accounts: Account[],
  selected: Account[],
  transactions: Payout[],
  scope: string,
  period: Days,
  today: number,
) {
  const eligible = selected.filter((a) => a.accountType !== "prop_eval");
  const ids = new Set(eligible.map((a) => a.id));
  const real = new Set(
    accounts
      .filter(
        (a) => !["prop_eval", "demo", "hindsight"].includes(a.accountType),
      )
      .map((a) => a.id),
  );
  const includeUnlinked = ["ALL", "ALL_MAIN", "ALL_WITH_SIM"].includes(scope);
  const payouts = transactions
    .filter(
      (t) =>
        t.txType === "PAYOUT" &&
        t.status === "PAID" &&
        (t.accountId === null || real.has(t.accountId)) &&
        Number.isFinite(t.amountUsd) &&
        t.amountUsd > 0 &&
        Number.isFinite(Date.parse(t.txDate)),
    )
    .map((t) => ({
      ...t,
      day: nyDay(new Date(t.txDate)),
      cents: Math.round(t.amountUsd * 100),
    }))
    .filter((t) => t.day <= today);
  const stats = homeStats(
    trades.filter((t) => ids.has(t.accountId)),
    period,
    today,
    payouts.filter((t) =>
      t.accountId === null ? includeUnlinked : ids.has(t.accountId),
    ),
  );
  return {
    ...stats,
    goalSaved: payouts.reduce((sum, t) => sum + t.cents, 0) / 100,
    evalOnly: selected.length > 0 && eligible.length === 0,
  };
}

export function homeStats(
  trades: Trade[],
  period: Days,
  today: number,
  payouts: { day: number; cents: number }[] = [],
) {
  const closed = trades
    .filter((t) => t.status !== "OPEN")
    .map(({ status, netPnl, entryTime }) => ({
      status,
      netPnl,
      time: Date.parse(entryTime),
    }))
    .filter((t) => Number.isFinite(t.time))
    .sort((a, b) => a.time - b.time);
  const start = period === "all" ? -Infinity : today - period + 1;
  const before = period === "all" ? -Infinity : start - period;
  const now = bucket(),
    prev = bucket();
  const history: number[][] = [[], [], [], []];
  for (const p of [...payouts].sort((a, b) => a.day - b.day)) {
    if (p.day < before || p.day > today) continue;
    const b = p.day < start ? prev : now;
    b.payoutCents += p.cents;
    b.payoutCount++;
    if (b === now) history[0].push(b.payoutCents / 100);
  }
  if (history[0].length) history[0].unshift(0);
  const volumes = new Map<number, number>();
  for (const t of closed) {
    const day = nyDay(new Date(t.time));
    if (day < before || (period !== "all" && day > today)) continue;
    const b = day < start ? prev : now;
    b.count++;
    const net = Number(t.netPnl) || 0;
    if (t.status === "BREAKEVEN") b.even++;
    else if (net > 0) {
      b.wins++;
      b.profit += net;
    } else {
      b.losses++;
      b.loss += Math.abs(net);
    }
    if (b === now) {
      if (b.wins + b.losses) history[1].push(rate(b));
      if (b.loss) history[2].push(factor(b));
      volumes.set(day, (volumes.get(day) ?? 0) + 1);
    }
  }
  history[3] = Array.from(volumes.values());
  const series = history.map((values, i) => {
    const n = i === 3 ? 17 : 28;
    if (values.length <= n) return values;
    if (i !== 3)
      return Array.from(
        { length: n },
        (_, j) => values[Math.round((j * (values.length - 1)) / (n - 1))],
      );
    const bins = Array<number>(n).fill(0);
    values.forEach((v, j) => (bins[Math.floor((j * n) / values.length)] += v));
    return bins;
  });
  return { current: metrics(now), previous: metrics(prev), series };
}
function bucket() {
  return {
    count: 0,
    payoutCents: 0,
    payoutCount: 0,
    wins: 0,
    losses: 0,
    even: 0,
    profit: 0,
    loss: 0,
  };
}
type Bucket = ReturnType<typeof bucket>;
const rate = (b: Bucket) => round2((100 * b.wins) / (b.wins + b.losses));
const factor = (b: Bucket) => round2(b.profit / b.loss);
function metrics(b: Bucket) {
  return {
    ...b,
    values: [
      b.payoutCents / 100,
      b.wins + b.losses ? rate(b) : null,
      b.loss ? factor(b) : b.profit ? Infinity : null,
      b.count,
    ],
  };
}
