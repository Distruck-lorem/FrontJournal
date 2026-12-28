import type { JournalTrade } from "@/types/journal";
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

export function homeStats(trades: Trade[], period: Days, today: number) {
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
  const volumes = new Map<number, number>();
  for (const t of closed) {
    const day = nyDay(new Date(t.time));
    if (day < before || (period !== "all" && day > today)) continue;
    const b = day < start ? prev : now;
    b.count++;
    const net = Number(t.netPnl) || 0;
    b.net += net;
    if (t.status === "BREAKEVEN") b.even++;
    else if (net > 0) {
      b.wins++;
      b.profit += net;
    } else {
      b.losses++;
      b.loss += Math.abs(net);
    }
    if (b === now) {
      history[0].push(round2(b.net));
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
  return { count: 0, net: 0, wins: 0, losses: 0, even: 0, profit: 0, loss: 0 };
}
type Bucket = ReturnType<typeof bucket>;
const rate = (b: Bucket) => round2((100 * b.wins) / (b.wins + b.losses));
const factor = (b: Bucket) => round2(b.profit / b.loss);
function metrics(b: Bucket) {
  return {
    ...b,
    values: [
      round2(b.net),
      b.wins + b.losses ? rate(b) : null,
      b.loss ? factor(b) : b.profit ? Infinity : null,
      b.count,
    ],
  };
}
