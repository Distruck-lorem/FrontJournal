import { z } from "zod";
import type {
  JournalAccount,
  JournalTrade,
  JournalPlaybook,
  JournalTag,
} from "@/types/journal";
import { evaluateAccountRules } from "../account-rules";
import { computeAnalyticsSummary, round2 } from "../futures-math";

export type ReviewTrade = Pick<
  JournalTrade,
  | "id"
  | "accountId"
  | "status"
  | "direction"
  | "entryTime"
  | "exitTime"
  | "symbol"
  | "nySession"
  | "netPnl"
  | "grossPnl"
  | "commissions"
  | "rMultiple"
  | "followedPlan"
  | "playbookId"
  | "tagIds"
  | "contracts"
  | "initialRiskUsd"
> &
  Partial<
    Pick<
      JournalTrade,
      "entryPrice" | "exitPrice" | "stopLoss" | "takeProfit" | "screenshots"
    >
  >;
export type ReviewAccount = Pick<
  JournalAccount,
  "id" | "name" | "initialBalance" | "rules"
>;
export type JournalSource = {
  accounts: ReviewAccount[];
  trades: ReviewTrade[];
  playbooks: Pick<JournalPlaybook, "id" | "name">[];
  tags: Pick<JournalTag, "id" | "category" | "label">[];
};
export type Scope = {
  accountId: string;
  start: string;
  end: string;
  tradeId?: string;
};
type Topic =
  | "overview"
  | "setup"
  | "session"
  | "reentry"
  | "discipline"
  | "risk"
  | "trade";
export type Fact = {
  text: string;
  ids: string[];
  topic: Topic;
  context: string;
};

// A preset starts a focused review. Free-form questions can compare across topics.
const focus: Record<string, Topic[]> = {
  "Bandingkan setup": ["setup"],
  "Bandingkan sesi": ["session"],
  "Entry setelah rugi": ["reentry"],
  "Disiplin & emosi": ["discipline"],
  "Risiko akun": ["risk"],
  "Evaluasi risikonya": ["risk", "trade"],
  "Review transaksi ini": ["trade", "overview", "discipline"],
};
export function selectFacts(question: string, facts: Fact[]) {
  const topics = Object.hasOwn(focus, question) ? focus[question] : undefined;
  const selected = topics
    ? facts.filter((f) => topics.includes(f.topic))
    : facts;
  return selected.length ? selected : facts;
}
const ny = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function nyDay(value: string | Date) {
  return ny.format(new Date(value));
}
export function dates(period: string, now = new Date()) {
  const end = nyDay(now);
  const date = new Date(end + "T00:00:00Z");
  const days =
    period === "month"
      ? 29
      : period === "week"
        ? (date.getUTCDay() + 6) % 7
        : 0;
  date.setUTCDate(date.getUTCDate() - days);
  return { start: date.toISOString().slice(0, 10), end };
}
function usd(n: number) {
  return (n < 0 ? "−" : "") + "$" + Math.abs(round2(n)).toFixed(2);
}
function label(value: string) {
  return value.replace(/[\r\n\t]/g, " ").slice(0, 42);
}
const net = (rows: ReviewTrade[]) =>
  round2(rows.reduce((n, t) => n + t.netPnl, 0));
const sum = (rows: ReviewTrade[]) => usd(net(rows));
const sign = (n: number) => (n > 0 ? "positif" : n < 0 ? "negatif" : "impas");
const result = (rows: ReviewTrade[]) =>
  rows.length ? "hasil bersih " + sign(net(rows)) : "tidak ada transaksi";
function groups(rows: ReviewTrade[], key: (t: ReviewTrade) => string) {
  const result = new Map<string, ReviewTrade[]>();
  for (const row of rows) {
    const name = key(row);
    if (!result.has(name)) result.set(name, []);
    result.get(name)!.push(row);
  }
  return Array.from(result).sort((a, b) => b[1].length - a[1].length);
}

// A re-entry requires a known exit and no other position still open at that time.
export function reentries(history: ReviewTrade[], selected: Set<string>) {
  const pairs: ReviewTrade[][] = [];
  let previous: ReviewTrade | undefined,
    latestExit = 0;
  for (const trade of history) {
    const start = Date.parse(trade.entryTime);
    if (
      previous &&
      selected.has(trade.id) &&
      selected.has(previous.id) &&
      previous.status === "LOSS" &&
      previous.exitTime
    ) {
      const exit = Date.parse(previous.exitTime);
      if (
        exit === latestExit &&
        start >= exit &&
        start - exit <= 300000 &&
        nyDay(previous.exitTime) === nyDay(trade.entryTime)
      ) {
        pairs.push([previous, trade]);
      }
    }
    latestExit = Math.max(
      latestExit,
      trade.exitTime
        ? Date.parse(trade.exitTime)
        : trade.status === "OPEN"
          ? Infinity
          : 0,
    );
    previous = trade;
  }
  return pairs;
}
export function makeReview(
  data: JournalSource,
  scope: Scope,
  now = new Date(),
) {
  const account = data.accounts.find((a) => a.id === scope.accountId);
  if (!account) return null;
  const history = data.trades
    .filter((t) => t.accountId === account.id)
    .sort((a, b) => Date.parse(a.entryTime) - Date.parse(b.entryTime));
  const rows = history.filter(
    (t) =>
      t.status !== "OPEN" &&
      (scope.tradeId
        ? t.id === scope.tradeId
        : nyDay(t.entryTime) >= scope.start && nyDay(t.entryTime) <= scope.end),
  );
  const s = computeAnalyticsSummary(rows, account.initialBalance);
  const facts: Fact[] = [];
  const add = (
    text: string,
    examples: ReviewTrade[] = [],
    topic: Topic = "overview",
    context = text,
  ) =>
    facts.push({
      text,
      topic,
      context,
      ids: [...new Set(examples.map((t) => t.id))].slice(0, 4),
    });
  const names = new Map(data.playbooks.map((p) => [p.id, label(p.name)]));
  const setup = (t: ReviewTrade) =>
    names.get(t.playbookId ?? "") || "belum dicatat";
  const range =
    scope.tradeId && rows.length
      ? nyDay(rows[0].entryTime)
      : scope.start + " s.d. " + scope.end;
  if (rows.length) {
    const wr = s.winCount + s.lossCount ? s.winRate + "%" : "belum terukur";
    const pf =
      s.lossCount && s.avgLoss !== 0 ? s.profitFactor : "belum terukur";
    add(
      range +
        " NY · " +
        s.totalTrades +
        " transaksi tertutup · net " +
        usd(s.netPnl) +
        " · " +
        s.winCount +
        " menang, " +
        s.lossCount +
        " kalah, " +
        s.breakevenCount +
        " impas · win rate " +
        wr,
      rows.length <= 4 ? rows : [],
      "overview",
      "Periode terpilih: " +
        result(rows) +
        ". " +
        (s.winCount > s.lossCount
          ? "Lebih banyak transaksi menang."
          : s.winCount < s.lossCount
            ? "Lebih banyak transaksi kalah."
            : "Jumlah menang dan kalah sama.") +
        (rows.length < 10 ? " Sampel kecil." : ""),
    );
    add(
      "Profit factor " +
        pf +
        " · expectancy " +
        usd(s.expectancy) +
        " · komisi " +
        usd(s.totalCommissions) +
        " · drawdown maksimum periode " +
        usd(s.maxDrawdown),
      [],
      "overview",
      "Expectancy " +
        sign(s.expectancy) +
        ". Profit factor " +
        (typeof pf === "number"
          ? pf > 1
            ? "di atas titik impas"
            : pf < 1
              ? "di bawah titik impas"
              : "impas"
          : pf) +
        ". " +
        (s.maxDrawdown > 0
          ? "Ada drawdown berdasarkan transaksi tertutup."
          : "Tidak ada drawdown dari realisasi periode."),
    );
    const validR = rows.filter(
      (t) => t.rMultiple != null && Number.isFinite(t.rMultiple),
    );
    add(
      validR.length
        ? "R rata-rata " +
            s.avgRMultiple +
            " dari " +
            validR.length +
            " transaksi dengan R tercatat."
        : "Tidak ada R tercatat.",
      [],
      "overview",
      validR.length
        ? "R rata-rata " +
            sign(s.avgRMultiple) +
            (validR.length < rows.length ? ", sebagian data R kosong." : ".")
        : "Tidak ada R tercatat.",
    );
    const sorted = [...rows].sort((a, b) => a.netPnl - b.netPnl);
    const describe = (t: ReviewTrade) =>
      label(t.symbol) +
      " " +
      t.direction +
      " ×" +
      t.contracts +
      " · " +
      nyDay(t.entryTime) +
      " " +
      label(t.nySession) +
      " · " +
      setup(t) +
      " · net " +
      usd(t.netPnl) +
      (t.rMultiple == null ? "" : " · " + t.rMultiple + "R") +
      (t.initialRiskUsd == null
        ? ""
        : " · risiko awal " + usd(t.initialRiskUsd));
    const tradeContext = (t: ReviewTrade) =>
      label(t.symbol) +
      " " +
      t.direction +
      " · " +
      setup(t) +
      " · net " +
      sign(t.netPnl) +
      (t.initialRiskUsd == null
        ? " · risiko awal tidak tercatat"
        : " · risiko awal tercatat");
    if (rows.length === 1)
      add(describe(rows[0]), rows, "trade", tradeContext(rows[0]));
    else {
      add(
        "Net terendah · " + describe(sorted[0]),
        [sorted[0]],
        "overview",
        "Terendah: " + tradeContext(sorted[0]),
      );
      add(
        "Net tertinggi · " + describe(sorted.at(-1)!),
        [sorted.at(-1)!],
        "overview",
        "Tertinggi: " + tradeContext(sorted.at(-1)!),
      );
      const pairs = reentries(history, new Set(rows.map((t) => t.id)));
      const after = new Set(pairs.map((p) => p[1]));
      add(
        "Entry ulang ≤5 menit setelah rugi (tanggal NY sama, waktu keluar diketahui) · " +
          pairs.length +
          " transaksi pada " +
          new Set([...after].map((t) => nyDay(t.entryTime))).size +
          " hari · net " +
          sum([...after]) +
          " · di luar kelompok ini " +
          (rows.length - after.size) +
          " transaksi, net " +
          sum(rows.filter((t) => !after.has(t))),
        pairs.flat(),
        "reentry",
        "Entry ulang cepat setelah rugi: " +
          result([...after]) +
          ". Transaksi lainnya: " +
          result(rows.filter((t) => !after.has(t))) +
          ". Motif belum diketahui." +
          (pairs.length < 10 ? " Sedikit contoh." : ""),
      );
    }
    const mistakes = new Map(
      data.tags
        .filter((t) => ["psychology", "mistake"].includes(t.category))
        .map((t) => [t.id, label(t.label)]),
    );
    const flagged = rows.filter(
      (t) => t.tagIds.some((id) => mistakes.has(id)) || !t.followedPlan,
    );
    add(
      "Emosi dan kepatuhan positif belum terverifikasi karena ada nilai bawaan impor. " +
        flagged.length +
        " transaksi bertanda psikologi, kesalahan atau tidak mengikuti rencana · net " +
        sum(flagged),
      flagged,
      "discipline",
      "Emosi dan kepatuhan positif belum terverifikasi karena data impor bisa memuat nilai bawaan. " +
        (flagged.length
          ? "Ada penanda psikologi, kesalahan atau pelanggaran rencana."
          : "Tidak ada penanda eksplisit."),
    );
    const tags = [
      ...new Set(
        flagged.flatMap((t) => t.tagIds).filter((id) => mistakes.has(id)),
      ),
    ];
    for (const id of tags.slice(0, 3)) {
      const tagged = flagged.filter((t) => t.tagIds.includes(id));
      add(
        "Tag " +
          mistakes.get(id) +
          " · " +
          tagged.length +
          " transaksi · net " +
          sum(tagged),
        tagged,
        "discipline",
        "Tag " + mistakes.get(id) + ": " + result(tagged),
      );
    }
    const rules = evaluateAccountRules(
      history.filter(
        (t) => Date.parse(t.exitTime || t.entryTime) <= now.getTime(),
      ),
      account.initialBalance,
      account.rules,
      now,
    );
    add(
      "Aturan akun saat ini, seluruh riwayat tertutup hingga " +
        rules.todayNyDate +
        " NY · " +
        (rules.hasAnyRuleEnabled ? rules.overallStatus : "tidak aktif") +
        (account.rules.maxDrawdownEnabled
          ? " · sisa buffer drawdown " + usd(rules.remainingDrawdownBufferUsd)
          : "") +
        (account.rules.dailyLossEnabled
          ? " · PnL hari ini " +
            usd(rules.todayNyPnl) +
            " · batas rugi harian " +
            usd(account.rules.dailyLossLimitUsd)
          : "") +
        (account.rules.profitTargetEnabled
          ? " · sisa target " + usd(rules.remainingProfitToPassUsd)
          : "") +
        " · Ekuitas intraday tidak terekam.",
      [],
      "risk",
      "Status aturan akun saat ini: " +
        (rules.hasAnyRuleEnabled ? rules.overallStatus : "aturan tidak aktif") +
        ". " +
        (account.rules.maxDrawdownEnabled
          ? "Buffer drawdown " + sign(rules.remainingDrawdownBufferUsd) + ". "
          : "") +
        "Ekuitas intraday tidak tersedia. Jangan simpulkan akun aman.",
    );
    for (const [name, list] of groups(rows, (t) => t.nySession))
      add(
        "Sesi " +
          label(name) +
          " · " +
          list.length +
          " transaksi · net " +
          sum(list),
        list,
        "session",
        "Sesi " + label(name) + ": " + result(list),
      );
    for (const [name, list] of groups(rows, (t) => t.direction))
      add(
        name + " · " + list.length + " transaksi · net " + sum(list),
        list,
        "overview",
        name + ": " + result(list),
      );
    const setups = groups(rows, setup);
    const bestNet = Math.max(...setups.map(([, list]) => net(list)));
    for (const [name, list] of setups.slice(0, 5))
      add(
        "Setup " +
          name +
          " · " +
          list.length +
          " transaksi · net " +
          sum(list) +
          " · menang " +
          list.filter((t) => t.status === "WIN").length,
        list,
        "setup",
        "Setup " +
          name +
          ": " +
          result(list) +
          (setups.length > 1 && net(list) === bestNet
            ? " (net tertinggi)"
            : "") +
          (list.length < 10 ? ". Sampel kecil." : "."),
      );
    if (setups.length > 5)
      add("Hanya lima kelompok setup terbanyak yang ditampilkan.", [], "setup");
  }
  return { rows, summary: s, facts: facts.slice(0, 26) };
}
const prose = z
  .string()
  .trim()
  .min(1)
  .max(900)
  .refine(
    (v) =>
      !/[\p{N}$%]|https?:|<[^>]+>|\b(usd|dolar|persen|ratus|ribu|puluh|juta|forex)\b|mata uang/iu.test(
        v,
      ),
  );
const answer = z.strictObject({
  bukti: z
    .array(z.string().regex(/^[A-Z]$/))
    .min(1)
    .max(3),
  ulasan: prose,
  tindakLanjut: prose,
});
export function validateReply(value: unknown, facts: Fact[]) {
  const parsed = answer.safeParse(value);
  if (!parsed.success) return null;
  const evidence = [...new Set(parsed.data.bukti)].map(
    (k) => facts[k.charCodeAt(0) - 65],
  );
  if (evidence.some((f) => !f)) return null;
  return { text: parsed.data.ulasan, next: parsed.data.tindakLanjut, evidence };
}
