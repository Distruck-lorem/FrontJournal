"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, ChartCandlestick, Loader2, ScanLine, X } from "lucide-react";
import {
  chartFacts,
  describeChart,
  encodeChart,
  executionReview,
  savedCharts,
  stages,
  validateCharts,
  type Observation,
  type Stage,
} from "@/lib/ai/charts";
import { validateReply, type ReviewTrade } from "@/lib/ai/review";
import { errors, request } from "@/lib/ai/local";
import { formatNyTime, formatUsd } from "./formatters";
import styles from "./AiReviewDrawer.module.css";

type Connection = { token: string; onDisconnect: () => void };
type Attachment = { jpeg: string; id?: string };
type ChartTurn = { question: string; text: string; next: string };
export function ChartReview({
  rows,
  ...connection
}: Connection & { rows: ReviewTrade[] }) {
  const [id, setId] = useState(rows.at(-1)!.id);
  const trade = rows.find((t) => t.id === id) ?? rows.at(-1)!;
  return (
    <div className={styles.messages}>
      <label className={styles.tradeSelect}>
        <small>Transaksi tertutup · New York</small>
        <select
          aria-label="Transaksi chart"
          value={trade.id}
          onChange={(e) => setId(e.target.value)}
        >
          {[...rows].reverse().map((t) => (
            <option key={t.id} value={t.id}>
              {formatNyTime(t.entryTime)} · {t.symbol} {t.direction} ·{" "}
              {formatUsd(t.netPnl, true)}
            </option>
          ))}
        </select>
      </label>
      <ChartSession key={trade.id} trade={trade} {...connection} />
    </div>
  );
}

function ChartSession({
  trade,
  token,
  onDisconnect,
}: Connection & { trade: ReviewTrade }) {
  const [attachments, setAttachments] = useState<
    Partial<Record<Stage, Attachment>>
  >({});
  const [observations, setObservations] = useState<Observation[]>([]);
  const [turns, setTurns] = useState<ChartTurn[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const task = useRef<AbortController | null>(null);
  const results = useRef<HTMLElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => () => task.current?.abort(), []);
  useEffect(() => {
    if (observations.length)
      results.current?.scrollIntoView({ block: "start" });
  }, [observations]);
  useEffect(() => {
    if (turns.length || error)
      bottom.current?.scrollIntoView({ block: "nearest" });
  }, [turns, error]);
  const attached = stages.filter((stage) => !!attachments[stage]);
  const readable = observations.some((v) => v.chart === "price_chart");
  async function execute(
    label: string,
    action: (signal: AbortSignal) => Promise<void>,
  ) {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    setBusy(label);
    setError("");
    try {
      await action(
        AbortSignal.any([controller.signal, AbortSignal.timeout(250000)]),
      );
    } catch (e) {
      if (!controller.signal.aborted) {
        const key =
          e instanceof Error
            ? e.name === "TimeoutError"
              ? "TIME"
              : e.message
            : "NETWORK";
        if (key === "SESSION") onDisconnect();
        else setError(errors[key] ?? errors.NETWORK);
      }
    } finally {
      task.current = null;
      setBusy("");
    }
  }
  function change(stage: Stage, next?: Attachment) {
    setAttachments((a) => ({ ...a, [stage]: next }));
    setTurns([]);
    setObservations([]);
    setError("");
    setInput("");
  }
  function pick(stage: Stage, source: File | string) {
    change(stage);
    if (!source) return;
    void execute("Menyiapkan gambar…", async (signal) => {
      let blob: Blob;
      if (typeof source === "string") {
        if (!savedCharts(trade, stage).some((s) => s.id === source))
          throw new Error("STORAGE");
        const params = new URLSearchParams({ id: source, tradeId: trade.id });
        const response = await fetch("/api/screenshots?" + params, {
          signal,
          cache: "no-store",
          redirect: "error",
        });
        if (!response.ok) throw new Error("STORAGE");
        blob = await response.blob();
      } else blob = source;
      const jpeg = await encodeChart(blob);
      signal.throwIfAborted();
      change(stage, {
        jpeg,
        id: typeof source === "string" ? source : undefined,
      });
    });
  }
  const execution = executionReview(trade);
  function analyze() {
    if (!attached.length) return;
    setTurns([]);
    setObservations([]);
    void execute("Qwen sedang membaca chart…", async (signal) => {
      const images = attached.map((stage) => ({
        stage,
        jpeg: attachments[stage]!.jpeg,
      }));
      const value = await request("/chart", { images }, signal, token);
      signal.throwIfAborted();
      setObservations(validateCharts(value.results, attached));
    });
  }
  function discuss() {
    const question = input.trim();
    if (!question || !readable) return;
    void execute("Meninjau bukti chart…", async (signal) => {
      const facts = chartFacts(trade, observations);
      const history = turns.slice(-2).map((t) => ({
        question: t.question,
        answer: (t.text + " " + t.next).slice(0, 900),
      }));
      const value = await request(
        "/review",
        { question, history, deep: false, facts: facts.map((f) => f.context) },
        signal,
        token,
      );
      const reply = validateReply(value.result, facts);
      if (!reply) throw new Error("OUTPUT");
      signal.throwIfAborted();
      setTurns((t) => [
        ...t.slice(-7),
        { question, text: reply.text, next: reply.next },
      ]);
      setInput("");
    });
  }
  return (
    <>
      <div className={styles.execution}>
        {(
          [
            ["Entry", trade.entryPrice],
            ["Exit", trade.exitPrice],
            ["SL", trade.stopLoss],
            ["TP", trade.takeProfit],
          ] as const
        ).map(([k, v]) =>
          v != null ? (
            <span key={k}>
              {k} <b>{v}</b>
            </span>
          ) : null,
        )}
        {trade.exitTime && (
          <span>Ditutup {formatNyTime(trade.exitTime)} NY</span>
        )}
      </div>
      <div className={styles.picker}>
        {stages.map((stage) => {
          const label = stage === "ENTRY" ? "Entry" : "Exit";
          const saved = savedCharts(trade, stage);
          const selected = attachments[stage];
          return (
            <section className={styles.slot} key={stage}>
              <div className={styles.line}>
                <b className={styles.grow}>{label}</b>
                {selected && (
                  <button
                    disabled={!!busy}
                    aria-label={"Hapus lampiran " + label}
                    onClick={() => change(stage)}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              {selected ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  alt={"Pratinjau " + label}
                  src={"data:image/jpeg;base64," + selected.jpeg}
                />
              ) : (
                <div className={styles.blank}>
                  <ChartCandlestick size={25} />
                </div>
              )}
              {saved.length > 0 && (
                <select
                  aria-label={"Screenshot jurnal " + label}
                  disabled={!!busy}
                  value={selected?.id ?? ""}
                  onChange={(e) => pick(stage, e.target.value)}
                >
                  <option value="">Pilih dari jurnal</option>
                  {saved.map((s, i) => (
                    <option key={s.id} value={s.id}>
                      {label} {i + 1}
                      {s.caption ? " · " + s.caption.slice(0, 30) : ""}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                disabled={!!busy}
                aria-label={"Pilih file " + label}
                onClick={(e) =>
                  (
                    e.currentTarget.nextElementSibling as HTMLInputElement
                  ).click()
                }
              >
                {selected ? "Ganti file" : "Pilih file"}
              </button>
              <input
                hidden
                aria-label={"File " + label}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={!!busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) pick(stage, f);
                  e.target.value = "";
                }}
              />
            </section>
          );
        })}
      </div>
      <small>
        Pilih satu atau dua gambar dari transaksi yang sama. Gunakan label ENTRY
        dan EXIT yang jelas. Samarkan identitas akun. PNG, JPG, WEBP atau GIF
        hingga 8 MB per gambar.
      </small>
      <button
        className={styles.primary}
        disabled={!attached.length || !!busy}
        onClick={analyze}
      >
        <ScanLine size={17} />
        Analisis chart{attached.length ? " (" + attached.length + ")" : ""}
      </button>
      <small>
        Hanya gambar pilihan yang dikirim ke Qwen di laptop ini. File lokal
        tidak disimpan ke jurnal.
      </small>
      {observations.length > 0 && (
        <section ref={results}>
          <b>
            Review visual · {trade.symbol} {trade.direction}
          </b>
          {execution && (
            <div className={styles.fact}>
              <strong>Dari jurnal</strong>
              <p>
                Hasil harga {execution.move > 0 ? "+" : ""}
                {execution.move} poin sebelum biaya. {execution.note}
              </p>
            </div>
          )}
          {observations.map((v) => (
            <div key={v.stage} className={styles.fact}>
              <strong>{v.stage === "ENTRY" ? "Entry" : "Exit"}</strong>
              <p>{describeChart(v, trade.direction)}</p>
            </div>
          ))}
          {observations.length === 2 &&
            observations.every((v) => v.chart === "price_chart") && (
              <div className={styles.tip}>
                {observations.every(
                  (v) =>
                    v.marker === "visible" &&
                    ["rising", "falling"].includes(v.approach),
                )
                  ? observations[0].approach === observations[1].approach
                    ? "Arah harga menjelang kedua penanda tampak sama. Tinjau pemicu entry dan alasan exit secara terpisah."
                    : "Arah harga menjelang kedua penanda berbeda. Apakah perubahan ini bagian dari aturan exit yang kamu tetapkan?"
                  : "Bukti visual belum cukup untuk membandingkan momentum saat entry dan exit."}
              </div>
            )}
          <p className={styles.hint}>
            Periksa penanda dan timeframe di chart asli. AI bisa salah membaca
            gambar. Gunakan jurnal untuk harga, waktu dan P&amp;L.
          </p>
        </section>
      )}
      {turns.map((turn, i) => (
        <article key={i}>
          <p className={styles.bubble}>{turn.question}</p>
          <strong>AI Review · Chart</strong>
          <p>{turn.text}</p>
          <div className={styles.tip}>{turn.next}</div>
        </article>
      ))}
      {readable && (
        <form
          className={styles.chartInput}
          onSubmit={(e) => {
            e.preventDefault();
            discuss();
          }}
        >
          <input
            aria-label="Pertanyaan chart"
            placeholder="Tanya tentang hasil chart…"
            value={input}
            disabled={!!busy}
            maxLength={500}
            onChange={(e) => setInput(e.target.value)}
          />
          <button
            className={styles.primary}
            aria-label="Kirim pertanyaan chart"
            disabled={!!busy || !input.trim()}
          >
            <ArrowUp size={17} />
          </button>
        </form>
      )}
      {busy && (
        <div role="status" className={styles.line}>
          <Loader2 className="animate-spin" size={16} />
          <span className={styles.grow}>{busy}</span>
          <button onClick={() => task.current?.abort()}>Hentikan</button>
        </div>
      )}
      {error && (
        <p role="alert" className={styles.warning}>
          {error}
        </p>
      )}
      <div className={styles.line}>
        <small className={styles.grow}>
          Beralih tab menghapus lampiran sementara.
        </small>
        <button
          disabled={!!busy}
          onClick={() => {
            void request(
              "/disconnect",
              {},
              AbortSignal.timeout(3000),
              token,
            ).catch(() => {});
            onDisconnect();
          }}
        >
          Putuskan
        </button>
      </div>
      <div ref={bottom} />
    </>
  );
}
