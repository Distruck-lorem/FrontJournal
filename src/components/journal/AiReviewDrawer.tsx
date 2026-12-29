"use client";
import { accountLabel } from "@/lib/journal-scope";

import { useState, useRef, useEffect, useMemo } from "react";
import {
  Sparkles,
  X,
  ArrowUp,
  Loader2,
  PlugZap,
  Square,
  ExternalLink,
} from "lucide-react";
import {
  dates,
  nyDay,
  makeReview,
  selectFacts,
  validateReply,
  type JournalSource,
  type Fact,
  type Scope,
} from "@/lib/ai/review";
import { formatUsd, formatNyTime } from "./formatters";
import styles from "./AiReviewDrawer.module.css";

import { local, errors, request } from "@/lib/ai/local";
import { ChartReview } from "./AiReviewChart";
const topics = [
  "Review performaku",
  "Bandingkan setup",
  "Entry setelah rugi",
  "Disiplin & emosi",
  "Risiko akun",
  "Bandingkan sesi",
];
type Props = {
  hiddenIds?: ReadonlySet<string>;
  data: JournalSource;
  initialAccount: string;
  tradeId?: string;
  demo?: string;
  token: string;
  onToken: (token: string) => void;
  onClose: () => void;
  onPreview?: (id: string) => void;
};
type Turn = {
  question: string;
  text: string;
  next: string;
  evidence: Fact[];
  reduced: boolean;
};
export function AiReviewDrawer(props: Props) {
  const { data, initialAccount, tradeId, onClose, demo } = props;
  const [accountId, setAccount] = useState(initialAccount);
  const [now] = useState(() => (demo ? new Date(demo) : new Date()));
  const [period, setPeriod] = useState(() => {
    if (tradeId) return "trade";
    const week = dates("week", now);
    const month = dates("month", now);
    let recent = false;
    for (const trade of data.trades) {
      if (trade.accountId !== initialAccount || trade.status === "OPEN")
        continue;
      const date = nyDay(trade.entryTime);
      if (date > week.end) continue;
      if (date >= week.start) return "week";
      if (date >= month.start) recent = true;
    }
    return recent ? "month" : "week";
  });
  const [custom, setCustom] = useState(() => dates("week", now));
  const scope: Scope = {
    accountId,
    ...(period === "custom" ? custom : dates(period, now)),
    tradeId: period === "trade" ? tradeId : undefined,
  };
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element.close();
      document.body.style.overflow = prev;
    };
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby="review-title"
      className={styles.drawer}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.layout}>
        <header className={styles.header}>
          <div className={styles.line}>
            <span className={styles.icon}>
              <Sparkles size={19} />
            </span>
            <div className={styles.grow}>
              <h2 id="review-title">AI Review</h2>
              <small>
                {demo ? "Demo · Data fiktif" : "Jurnal pribadi"} · Qwen3.5 4B Q4
              </small>
            </div>
            <button aria-label="Tutup AI Review" onClick={onClose}>
              <X size={17} />
            </button>
          </div>
          <div className={styles.line}>
            <select
              aria-label="Akun review"
              value={accountId}
              onChange={(e) => {
                setAccount(e.target.value);
                if (period === "trade") setPeriod("week");
              }}
            >
              <option value="" disabled>
                Pilih satu akun
              </option>
              {data.accounts.filter(a => !props.hiddenIds?.has(a.id) || a.id === accountId).map((a) => (
                <option key={a.id} value={a.id}>
                  {accountLabel(a)}
                </option>
              ))}
            </select>
            <select
              aria-label="Periode review"
              value={period}
              onChange={(e) => setPeriod(e.target.value)}
            >
              {tradeId && accountId === initialAccount && (
                <option value="trade">Transaksi ini</option>
              )}
              <option value="today">Hari ini</option>
              <option value="week">Minggu ini</option>
              <option value="month">30 hari terakhir</option>
              <option value="custom">Pilih tanggal</option>
            </select>
          </div>
          {period === "custom" && (
            <div className={styles.line}>
              {(["start", "end"] as const).map((k) => (
                <input
                  key={k}
                  type="date"
                  aria-label={k === "start" ? "Dari tanggal" : "Sampai tanggal"}
                  value={custom[k]}
                  onChange={(e) =>
                    setCustom({ ...custom, [k]: e.target.value })
                  }
                />
              ))}
            </div>
          )}
        </header>
        <ReviewSession
          {...props}
          scope={scope}
          now={now}
          key={JSON.stringify(scope)}
        />
      </div>
    </dialog>
  );
}

function ReviewSession({
  data,
  scope,
  now,
  onPreview,
  token,
  onToken,
}: Props & { scope: Scope; now: Date }) {
  const { accountId, start, end, tradeId } = scope;
  const valid = !!start && !!end && start <= end;
  const review = useMemo(
    () =>
      valid ? makeReview(data, { accountId, start, end, tradeId }, now) : null,
    [data, accountId, start, end, tradeId, now, valid],
  );
  const [turns, setTurns] = useState<Turn[]>([]);
  const [charts, setCharts] = useState(false);
  const [question, setQuestion] = useState("");
  const [deep, setDeep] = useState(false);
  const [pending, setPending] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [pairing, setPairing] = useState(false);
  const task = useRef<AbortController | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => {
    if (scroll.current && (turns.length || pending || error))
      scroll.current.scrollTop = scroll.current.scrollHeight;
  }, [turns, pending, error]);
  const busy = !!pending || pairing;
  const ready = !!review?.rows.length;
  const s = review?.summary;
  const highlight =
    review?.facts.find(
      (f) => f.text.startsWith("Entry ulang") && f.ids.length,
    ) ??
    review?.facts.find((f) => f.text.startsWith("Net terendah")) ??
    review?.facts.find((f) => f.text.includes(" ×"));
  function handleFailure(e: unknown) {
    const key =
      e instanceof Error
        ? e.name === "TimeoutError"
          ? "TIME"
          : e.message
        : "NETWORK";
    if (key === "SESSION") onToken("");
    setError(errors[key] ?? errors.NETWORK);
  }
  async function pair() {
    if (busy || code.length !== 6) return;
    const controller = new AbortController();
    task.current = controller;
    setError("");
    setPairing(true);
    try {
      const value = await request(
        "/pair",
        { code },
        AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]),
      );
      if (!controller.signal.aborted && typeof value.token === "string")
        onToken(value.token);
    } catch (e) {
      if (!controller.signal.aborted) handleFailure(e);
    } finally {
      setCode("");
      setPairing(false);
      task.current = null;
    }
  }
  async function ask(input: string, preset = false) {
    const q = input.trim();
    if (!q || !ready || !review || busy || !token) return;
    const controller = new AbortController();
    task.current = controller;
    setPending(q);
    setError("");
    setQuestion("");
    const facts = selectFacts(q, review.facts);
    try {
      const history = (preset ? [] : turns.slice(-2)).map((t) => ({
        question: t.question,
        answer: (
          t.text +
          " " +
          t.next +
          " " +
          t.evidence.map((f) => f.context).join(" ")
        ).slice(0, 900),
      }));
      const payload = {
        question: q,
        deep,
        history,
        facts: facts.map((f) => f.context),
      };
      const value = await request(
        "/review",
        payload,
        AbortSignal.any([controller.signal, AbortSignal.timeout(160000)]),
        token,
      );
      if (controller.signal.aborted) return;
      const reply = validateReply(value.result, facts);
      if (!reply) throw new Error("OUTPUT");
      setTurns((prev) => [
        ...prev.slice(-11),
        { question: q, ...reply, reduced: !!value.reduced },
      ]);
    } catch (e) {
      setQuestion(q);
      if (!controller.signal.aborted) handleFailure(e);
    } finally {
      task.current = null;
      setPending("");
    }
  }
  function evidence(f: Fact) {
    return (
      <div className={styles.fact} key={f.text}>
        {f.text}
        {f.ids.length > 0 && (
          <div className={styles.chips}>
            {f.ids.map((id) => {
              const t = review!.rows.find((t) => t.id === id)!;
              const title =
                t.symbol +
                " · " +
                formatNyTime(t.entryTime) +
                " · " +
                formatUsd(t.netPnl, true);
              return onPreview ? (
                <button key={id} onClick={() => onPreview(id)}>
                  {title}
                  <ExternalLink size={11} />
                </button>
              ) : (
                <small key={id}>{title}</small>
              );
            })}
          </div>
        )}
      </div>
    );
  }
  return (
    <>
      {token && ready && (
        <div className={styles.switcher}>
          <button
            disabled={busy}
            aria-pressed={!charts}
            onClick={() => setCharts(false)}
          >
            Chat jurnal
          </button>
          <button
            disabled={busy}
            aria-pressed={charts}
            onClick={() => setCharts(true)}
          >
            Chart entry &amp; exit
          </button>
        </div>
      )}
      {charts && token && ready && review ? (
        <ChartReview
          rows={review.rows}
          token={token}
          onDisconnect={() => {
            setCharts(false);
            setTurns([]);
            onToken("");
          }}
        />
      ) : (
        <>
          <div className={styles.messages} ref={scroll}>
            {!valid ? (
              <p>Pilih rentang tanggal yang valid.</p>
            ) : !review ? (
              <p>Pilih satu akun untuk memulai review.</p>
            ) : !ready ? (
              <p>
                Belum ada transaksi tertutup{" "}
                {tradeId ? "untuk pilihan ini" : "pada periode ini"}. Pilih
                periode lain untuk melihat hasil.
              </p>
            ) : (
              s && (
                <>
                  <small>
                    {tradeId
                      ? formatNyTime(review.rows[0].entryTime)
                      : start + " — " + end}{" "}
                    · New York · {s.totalTrades} transaksi tertutup
                  </small>
                  <div className={styles.stats}>
                    <div>
                      <small>Net P&amp;L</small>
                      <b
                        style={{
                          color:
                            s.netPnl < 0 ? "var(--pnl-neg)" : "var(--pnl-pos)",
                        }}
                      >
                        {formatUsd(s.netPnl, true)}
                      </b>
                    </div>
                    <div>
                      <small>Win rate</small>
                      <b>{s.winCount + s.lossCount ? s.winRate + "%" : "—"}</b>
                    </div>
                    <div>
                      <small>Profit factor</small>
                      <b>
                        {s.lossCount && s.avgLoss !== 0 ? s.profitFactor : "—"}
                      </b>
                    </div>
                  </div>
                  <details>
                    <summary>
                      Lihat dasar review · {review.facts.length} fakta
                    </summary>
                    {review.facts.map(evidence)}
                  </details>
                  {!turns.length && !busy && !token && highlight && (
                    <section>
                      <strong>Catatan dari jurnal</strong>
                      {evidence(highlight)}
                      <p className={styles.hint}>
                        Statistik tersedia tanpa koneksi AI. Hubungkan model
                        lokal untuk membahas hasil ini.
                      </p>
                    </section>
                  )}
                  {!turns.length && !busy && token && (
                    <p>
                      {tradeId
                        ? "Tinjau hasil dan risiko transaksi ini."
                        : "Apa yang ingin kamu evaluasi?"}{" "}
                      Pilih topik atau ketik pertanyaan. Angka dihitung oleh
                      FrontJournal.
                    </p>
                  )}
                </>
              )
            )}
            {turns.map((turn, i) => (
              <article key={i}>
                <p className={styles.bubble}>{turn.question}</p>
                <strong>AI Review</strong>
                {turn.reduced && (
                  <p className={styles.hint}>
                    Batas analisis mendalam tercapai. Jawaban ini memakai mode
                    Cepat.
                  </p>
                )}
                <p>{turn.text}</p>
                {turn.evidence.map(evidence)}
                <div className={styles.tip}>{turn.next}</div>
              </article>
            ))}
            {pending && (
              <>
                <p className={styles.bubble}>{pending}</p>
                <div className={styles.line} role="status">
                  <Loader2 className="animate-spin" size={16} />
                  {deep ? "Menganalisis lebih dalam…" : "Meninjau jurnal…"}
                </div>
              </>
            )}
            {error && (
              <p role="alert" className={styles.warning}>
                {error}
              </p>
            )}
          </div>
          <footer className={styles.footer}>
            {!token ? (
              <>
                <div className={styles.line}>
                  <PlugZap size={16} />
                  <b>Hubungkan AI di laptop ini</b>
                </div>
                <small>
                  Jalankan FrontJournal AI dan Ollama. Buka kode lokal, lalu
                  masukkan di sini. Izinkan akses jaringan lokal jika diminta
                  browser.
                </small>
                <form
                  className={styles.line}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void pair();
                  }}
                >
                  <a
                    href={local + "/"}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Buka kode <ExternalLink size={12} />
                  </a>
                  <input
                    aria-label="Kode lokal"
                    autoComplete="off"
                    inputMode="numeric"
                    placeholder="6 digit"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  />
                  <button
                    className={styles.primary}
                    disabled={busy || code.length !== 6}
                  >
                    {pairing ? "Memeriksa…" : "Hubungkan"}
                  </button>
                </form>
              </>
            ) : (
              <>
                <div className={styles.line}>
                  <small className={styles.grow}>● Lokal</small>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setTurns([]);
                      setQuestion("");
                      setError("");
                    }}
                  >
                    Reset
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      void request(
                        "/disconnect",
                        {},
                        AbortSignal.timeout(3000),
                        token,
                      ).catch(() => {});
                      onToken("");
                      setTurns([]);
                      setError("");
                      setQuestion("");
                    }}
                  >
                    Putuskan
                  </button>
                  <button
                    disabled={busy}
                    aria-pressed={deep}
                    onClick={() => setDeep(!deep)}
                  >
                    {deep ? "Mendalam" : "Cepat"}
                  </button>
                </div>
                <div className={styles.chips}>
                  {(tradeId
                    ? [
                        "Review transaksi ini",
                        "Evaluasi risikonya",
                        "Disiplin & emosi",
                      ]
                    : topics
                  ).map((t) => (
                    <button
                      key={t}
                      disabled={!ready || busy}
                      onClick={() => void ask(t, true)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                <form
                  className={styles.line}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void ask(question);
                  }}
                >
                  <input
                    aria-label="Pertanyaan AI"
                    placeholder="Tanya tentang jurnalmu…"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    maxLength={500}
                    disabled={busy || !ready}
                  />
                  {pending ? (
                    <button
                      type="button"
                      aria-label="Hentikan"
                      onClick={() => task.current?.abort()}
                    >
                      <Square size={15} />
                    </button>
                  ) : (
                    <button
                      className={styles.primary}
                      disabled={!ready || !question.trim()}
                      aria-label="Kirim"
                    >
                      <ArrowUp size={18} />
                    </button>
                  )}
                </form>
              </>
            )}
            <small>
              {token ? "Periksa bukti sebelum menarik kesimpulan. " : ""}Chat
              hanya di memori.{" "}
              {token
                ? "Gunakan tab Chart untuk memilih gambar."
                : "Hubungkan AI untuk menganalisis chart."}
            </small>
          </footer>
        </>
      )}
    </>
  );
}
