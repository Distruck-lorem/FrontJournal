import type { JournalAccount, JournalTrade } from "@/types/journal";
import { formatUsd } from "../formatters";

type Trade = Pick<
  JournalTrade,
  | "id"
  | "accountId"
  | "symbol"
  | "direction"
  | "status"
  | "entryTime"
  | "netPnl"
>;
type Account = Pick<JournalAccount, "id" | "accountType">;
const date = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "America/New_York",
});
const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/New_York",
});

export function videoSources(trades: Trade[]) {
  const closed = trades
    .filter(
      (t) =>
        t.status !== "OPEN" &&
        Number.isFinite(t.netPnl) &&
        Number.isFinite(Date.parse(t.entryTime)),
    )
    .sort((a, b) => Date.parse(b.entryTime) - Date.parse(a.entryTime));
  const days = new Map<string, Trade[]>();
  const options = closed.map((t) => {
    const entry = new Date(t.entryTime);
    const day = date.format(entry);
    if (!days.has(day)) days.set(day, []);
    days.get(day)!.push(t);
    return {
      id: t.id,
      label:
        day +
        " · " +
        time.format(entry) +
        " · " +
        t.symbol +
        " " +
        t.direction +
        " · " +
        formatUsd(t.netPnl, true),
    };
  });
  return { closed, days, options };
}

export function videoRecap(rows: Trade[], accounts: Account[]) {
  if (!rows.length) return null;
  const labels: Record<string, string> = {
    prop_eval: "EVAL",
    prop_funded: "FUNDED",
    personal: "PERSONAL",
    demo: "DEMO",
    hindsight: "REPLAY",
  };
  const kinds = new Set(
    rows.map(
      (t) =>
        labels[accounts.find((a) => a.id === t.accountId)?.accountType ?? ""] ??
        "JOURNAL",
    ),
  );
  const kind =
    kinds.size === 1
      ? [...kinds][0]
      : "MIXED" +
        (kinds.has("EVAL") ? " / EVAL" : "") +
        (kinds.has("DEMO") || kinds.has("REPLAY") ? " / SIM" : "");
  let cents = 0,
    wins = 0,
    decisive = 0;
  const curve = [0];
  for (const t of rows.slice().reverse()) {
    cents += Math.round(t.netPnl * 100);
    curve.push(cents);
    if (t.status !== "BREAKEVEN") {
      decisive++;
      if (t.netPnl > 0) wins++;
    }
  }
  const start = date.format(new Date(rows[rows.length - 1].entryTime)),
    end = date.format(new Date(rows[0].entryTime));
  return {
    cents,
    amount: formatUsd(cents / 100, true),
    kind,
    curve,
    period: (start === end ? start : start + " – " + end) + "  ·  NY",
    detail:
      rows.length === 1
        ? rows[0].symbol + "  /  " + rows[0].direction
        : rows.length +
          " TRADES   /   " +
          (decisive ? Math.round((100 * wins) / decisive) : 0) +
          "% WIN RATE",
  };
}
export type Recap = NonNullable<ReturnType<typeof videoRecap>>;

// Use playback time so preview, replay and export agree even at different frame rates.
export function animatedResult(recap: Recap, seconds: number, duration = 2) {
  const t = Math.max(0, Math.min(1, (seconds - 0.2) / duration));
  const progress = t * t * (3 - 2 * t);
  const cents =
    Math.round(Math.abs(recap.cents) * progress) * Math.sign(recap.cents);
  return {
    progress,
    amount: t === 1 ? recap.amount : formatUsd(cents / 100, true),
  };
}
