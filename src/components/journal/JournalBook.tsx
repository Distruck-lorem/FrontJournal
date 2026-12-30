import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Trash2,
} from "lucide-react";
import type { JournalTrade, JournalTag } from "@/types/journal";
import type { TradeNewsMatch } from "@/lib/economic-news";
import { formatNyTime, formatPoints, formatR, formatUsd } from "./formatters";
import { groupMarket, type JournalGroup } from "./journal-groups";
import "./journal-book.css";

type Actions = {
  onPreviewTrade: (trade: JournalTrade) => void;
  onEditTrade: (trade: JournalTrade) => void;
  onDeleteTrade: (id: string) => Promise<void>;
};
type Chapter = {
  dateKey: string;
  dateLabel: string;
  chapterNumber: number;
  netPnl: number;
  wins: number;
  losses: number;
  rSum: number | null;
  trades: JournalTrade[];
};
type Page = { group: JournalGroup; chapter: Chapter };
const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/New_York",
});
const num = (n: number) => String(n).padStart(2, "0");
const pnl = (n: number) => (
  <span className={n < 0 ? "jb-minus" : "jb-plus"}>{formatUsd(n, true)}</span>
);

function Tools({
  trade: t,
  actions,
}: {
  trade: JournalTrade;
  actions: Actions;
}) {
  return (
    <div className="jb-tools">
      <button
        type="button"
        title="Lihat detail"
        onClick={() => actions.onPreviewTrade(t)}
      >
        <ArrowUpRight size={15} />
        Detail
      </button>
      <button
        type="button"
        title="Edit transaksi"
        aria-label="Edit transaksi"
        onClick={() => actions.onEditTrade(t)}
      >
        <Edit3 size={14} />
      </button>
      <button
        type="button"
        title="Hapus transaksi"
        aria-label="Hapus transaksi"
        onClick={() => {
          if (
            window.confirm(
              "Hapus hanya entry " +
                t.symbol +
                " " +
                formatNyTime(t.entryTime) +
                " (" +
                formatUsd(t.netPnl, true) +
                ") dari jurnal?",
            )
          )
            void actions.onDeleteTrade(t.id);
        }}
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

export function MultiSummary({
  group: g,
  actions,
  badge,
}: {
  group: JournalGroup;
  actions: Actions;
  badge: ReactNode;
}) {
  return (
    <details className="jb-summary">
      <summary>
        <span>{formatNyTime(g.first.entryTime)}</span>
        <strong>{groupMarket(g.entries)}</strong>
        {badge}
        <span className="jb-batch">Multi · {g.label}</span>
        <span>
          {g.wins}W / {g.losses}L
        </span>
        <b>{pnl(g.net)}</b>
        <ChevronRight size={15} />
      </summary>
      {g.entries.map((t, i) => (
        <div key={t.id}>
          <button type="button" onClick={() => actions.onPreviewTrade(t)}>
            #{num(g.numbers[i])} · {clock.format(new Date(t.entryTime))} ET ·{" "}
            {t.symbol} {t.direction} ×{t.contracts} {pnl(t.netPnl)}
          </button>
          <Tools trade={t} actions={actions} />
        </div>
      ))}
    </details>
  );
}

type BookProps = {
  pages: Page[];
  actions: Actions;
  badge: (id: string) => ReactNode;
  tags: Map<string, JournalTag>;
  playbooks: Map<string, string>;
  news: Record<string, TradeNewsMatch>;
};

export function JournalBook(props: BookProps) {
  const { pages } = props;
  const [selected, setSelected] = useState("");
  const [backward, setBackward] = useState(false);
  const index = Math.max(
    0,
    pages.findIndex((p) => p.group.key === selected),
  );
  const { chapter, group } = pages[index];
  function turn(next: number) {
    if (!pages[next]) return;
    setBackward(next < index);
    setSelected(pages[next].group.key);
  }
  return (
    <section
      className="jb"
      aria-label="Buku jurnal"
      onKeyDown={(e) => {
        if (
          e.target instanceof HTMLSelectElement ||
          e.altKey ||
          e.ctrlKey ||
          e.metaKey
        )
          return;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          turn(index + (e.key === "ArrowLeft" ? -1 : 1));
        }
      }}
    >
      <div className="jb-nav">
        <button
          type="button"
          aria-label="Halaman sebelumnya"
          disabled={!index}
          onClick={() => turn(index - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <select
          aria-label="Daftar isi jurnal"
          value={index}
          onChange={(e) => turn(+e.target.value)}
        >
          {pages.map(({ chapter: c, group: g }, i) => (
            <option key={g.key} value={i}>
              {num(i + 1)} · {c.dateLabel} · {g.first.symbol}{" "}
              {g.count > 1
                ? "· " + g.label
                : clock.format(new Date(g.first.entryTime))}{" "}
              · {g.isOpen ? "OPEN" : formatUsd(g.net, true)}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Halaman berikutnya"
          disabled={index === pages.length - 1}
          onClick={() => turn(index + 1)}
        >
          <ChevronRight size={18} />
        </button>
        <div className="jb-day" aria-live="polite">
          <span>
            Total hari · {chapter.trades.length} trade · {chapter.wins}W /{" "}
            {chapter.losses}L{" "}
            {chapter.rSum != null ? "· " + formatR(chapter.rSum) : ""}
          </span>
          <b>{pnl(chapter.netPnl)}</b>
        </div>
      </div>
      <div className="jb-cover" data-back={backward}>
        <Spread key={group.key} {...props} page={pages[index]} index={index} />
      </div>
      <div className="jb-bottom">
        <button type="button" disabled={index === 0} onClick={() => turn(0)}>
          Terbaru
        </button>
        <span>
          Catatan {index + 1} dari {pages.length}
        </span>
        <button
          type="button"
          disabled={index === pages.length - 1}
          onClick={() => turn(pages.length - 1)}
        >
          Terlama
        </button>
      </div>
    </section>
  );
}

function Spread({
  page: { group: g, chapter },
  index,
  actions,
  badge,
  tags,
  playbooks,
  news,
}: BookProps & { page: Page; index: number }) {
  const [entry, setEntry] = useState("");
  const t = g.entries.find((row) => row.id === entry) ?? g.first;
  const multi = g.count > 1;
  const match = news[t.id];
  const book = playbooks.get(t.playbookId ?? "");
  const charts = t.screenshots.length
    ? t
    : g.entries.find((row) => row.screenshots.length);
  const important = g.entries.some((row) => row.importantTakeaway);
  return (
    <article
      className="jb-spread"
      aria-label={"Catatan " + (index + 1) + " · " + t.symbol}
    >
      <section className="jb-page jb-left">
        <div className="jb-head">
          <span>Bab {num(chapter.chapterNumber)} &nbsp; / &nbsp; Eksekusi</span>
          <span>NY · ET</span>
        </div>
        <h3>{chapter.dateLabel}</h3>
        <div className="jb-symbol">
          <strong>{t.symbol}</strong>
          <span>
            {t.direction} ×{t.contracts}
          </span>
          {multi && <span className="jb-batch">Multi · {g.label}</span>}
        </div>
        <div className="jb-context">
          {badge(t.accountId)}
          <span>{t.nySession.replaceAll("_", " ")}</span>
          {t.setupGrade && <span>Grade {t.setupGrade}</span>}
        </div>
        <div className="jb-total">
          <small>{multi ? "Net P&L gabungan" : "Net P&L"}</small>
          <strong>{g.isOpen ? "OPEN" : pnl(g.net)}</strong>
        </div>
        {multi ? (
          <div className="jb-entries">
            <div>
              <b>Entry</b>
              <b>Waktu</b>
              <b>Hasil</b>
              <b>Net P&L</b>
            </div>
            {g.entries.map((row, i) => (
              <button
                type="button"
                key={row.id}
                aria-pressed={t.id === row.id}
                onClick={() => setEntry(row.id)}
              >
                <span>
                  #{num(g.numbers[i])}
                  <small className="jb-direction">
                    {row.direction} ×{row.contracts}
                  </small>
                </span>
                <span>{clock.format(new Date(row.entryTime))}</span>
                <span>{row.status === "BREAKEVEN" ? "BE" : row.status}</span>
                <b>{pnl(row.netPnl)}</b>
              </button>
            ))}
            <small>Pilih entry untuk melihat catatan atau mengeditnya.</small>
          </div>
        ) : (
          <dl className="jb-specs">
            <div>
              <dt>Jam entry</dt>
              <dd>{clock.format(new Date(t.entryTime))} ET</dd>
            </div>
            <div>
              <dt>Entry → Exit</dt>
              <dd>
                {t.entryPrice == null
                  ? "P&L manual"
                  : t.entryPrice.toFixed(2) +
                    " → " +
                    (t.exitPrice?.toFixed(2) ?? "OPEN")}
              </dd>
            </div>
            <div>
              <dt>Stop loss / Target</dt>
              <dd>
                {t.stopLoss?.toFixed(2) ?? "—"} /{" "}
                {t.takeProfit?.toFixed(2) ?? "—"}
              </dd>
            </div>
            <div>
              <dt>Poin / R</dt>
              <dd>
                {t.entryPrice == null ? "—" : formatPoints(t.pointsCaptured)} /{" "}
                {formatR(t.rMultiple)}
              </dd>
            </div>
            <div>
              <dt>Risiko / Biaya</dt>
              <dd>
                {t.initialRiskUsd == null ? "—" : formatUsd(t.initialRiskUsd)} /{" "}
                {t.entryPrice == null ? "—" : formatUsd(t.commissions)}
              </dd>
            </div>
          </dl>
        )}
        <div className="jb-folio">
          <span>FrontJournal</span>
          <span>{num(index * 2 + 1)}</span>
        </div>
      </section>
      <section className="jb-page jb-right">
        <div className="jb-ribbon" data-marked={important}>
          {important && (
            <Bookmark
              size={14}
              aria-label="Important Takeaways"
              fill="currentColor"
            />
          )}
        </div>
        <div className="jb-head">
          <span>
            Refleksi{" "}
            {multi ? " / Entry " + num(g.numbers[g.entries.indexOf(t)]) : ""}
          </span>
        </div>
        <div className="jb-actions">
          <h3>Catatan</h3>
          <Tools trade={t} actions={actions} />
        </div>
        <div className="jb-context">
          {book && <b>{book}</b>}
          <span>{t.followedPlan ? "Sesuai rencana" : "Di luar rencana"}</span>
          {t.emotionState && <span>{t.emotionState}</span>}
        </div>
        <div className="jb-notes">
          {t.notes?.trim() ? (
            t.notes
          ) : (
            <button type="button" onClick={() => actions.onEditTrade(t)}>
              + Tulis alasan entry dan evaluasi
            </button>
          )}
        </div>
        {t.importantTakeaway && t.takeawayNote && (
          <blockquote>{t.takeawayNote}</blockquote>
        )}
        {(!!t.tagIds.length || match || !!t.checkedRules?.length) && (
          <div className="jb-tags">
            {t.tagIds.map(
              (id) =>
                tags.get(id) && <span key={id}>{tags.get(id)?.label}</span>,
            )}
            {match && <span>{match.badgeText}</span>}
            {t.checkedRules?.map((rule) => (
              <span key={rule}>
                <Check size={12} />
                {rule}
              </span>
            ))}
          </div>
        )}
        {charts && (
          <button
            type="button"
            className="jb-print"
            aria-label={
              "Lihat " + charts.screenshots.length + " screenshot chart"
            }
            onClick={() => actions.onPreviewTrade(charts)}
          >
            {charts.screenshots[0].url && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={charts.screenshots[0].url}
                alt={charts.screenshots[0].stage}
              />
            )}
            <span>
              Chart · {charts.screenshots.length} lampiran{" "}
              <ArrowUpRight size={13} />
            </span>
          </button>
        )}
        <div className="jb-folio">
          <span>{num(index * 2 + 2)}</span>
          <span>{clock.format(new Date(t.entryTime))} ET</span>
        </div>
      </section>
    </article>
  );
}
