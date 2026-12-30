import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Layers,
  Search,
  X,
  Edit3,
  Trash2,
} from "lucide-react";
import type { JournalAccount, JournalTrade, JournalTag } from "@/types/journal";
import { ImportGroupDialog } from "./ImportGroupDialog";
import { useDragSelection } from "./useDragSelection";
import { tradeBatch } from "@/lib/trade-batch";
import { GroupTools } from "./TradeActions";
import { canGroupImport } from "@/lib/import-group";
import { MAX_MULTI_TRADES } from "@/lib/multi-trade";
import type { TradeNewsMatch } from "@/lib/economic-news";
import { useJournalTime } from "./JournalTime";
import { formatPoints, formatR, formatUsd } from "./formatters";
import { groupMarket, type JournalGroup } from "./journal-groups";
import "./journal-book.css";

type Actions = {
  onRefresh: () => Promise<void>;
  fullGroup: (group: JournalGroup) => JournalTrade[];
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
  const { formatTime } = useJournalTime();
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
                formatTime(t.entryTime) +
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
  const { formatTime, clock, zone } = useJournalTime();
  return (
    <details className="jb-summary">
      <summary>
        <span>{formatTime(g.first.entryTime)}</span>
        <strong>{groupMarket(g.entries)}</strong>
        {badge}
        <span className="jb-batch">Multi · {g.label}</span>
        <span>
          {g.wins}W / {g.losses}L
        </span>
        <b>{pnl(g.net)}</b>
        <ChevronRight size={15} />
      </summary>
      <GroupTools rows={actions.fullGroup(g)} refresh={actions.onRefresh} />
      {g.entries.map((t, i) => (
        <div key={t.id}>
          <button type="button" onClick={() => actions.onPreviewTrade(t)}>
            #{num(g.numbers[i])} · {clock.format(new Date(t.entryTime))} {zone}{" "}
            · {t.symbol} {t.direction} ×{t.contracts} {pnl(t.netPnl)}
          </button>
          <Tools trade={t} actions={actions} />
        </div>
      ))}
    </details>
  );
}

type BookProps = {
  onRefresh: () => Promise<void>;
  accounts: JournalAccount[];
  pages: Page[];
  actions: Actions;
  badge: (id: string) => ReactNode;
  tags: Map<string, JournalTag>;
  playbooks: Map<string, string>;
  news: Record<string, TradeNewsMatch>;
};

export function JournalBook(props: BookProps) {
  const { clock, shortDate, zone } = useJournalTime();
  const { pages } = props;
  const [picker, setPicker] = useState<"browse" | "group" | null>(null);
  const [batch, setBatch] = useState<JournalTrade[]>([]);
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
          (e.target as Element).closest("dialog") ||
          picker ||
          batch.length ||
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
        <button
          type="button"
          className="jb-current"
          aria-label="Daftar isi jurnal"
          aria-haspopup="dialog"
          onClick={() => setPicker("browse")}
        >
          <span>
            {num(index + 1)} / {num(pages.length)}
          </span>
          <b>
            {shortDate.format(new Date(group.first.entryTime))} ·{" "}
            {marketLabel(group)}
          </b>
          <small>
            {group.count > 1
              ? group.label
              : clock.format(new Date(group.first.entryTime)) + " " + zone}
          </small>
          {group.isOpen ? "OPEN" : pnl(group.net)}
          <ChevronDown size={15} />
        </button>
        <button
          type="button"
          aria-label="Halaman berikutnya"
          disabled={index === pages.length - 1}
          onClick={() => turn(index + 1)}
        >
          <ChevronRight size={18} />
        </button>
        {pages.some((p) => canGroupImport(p.group.first)) && (
          <button
            type="button"
            className="jb-merge"
            onClick={() => setPicker("group")}
          >
            <Layers size={15} /> Gabungkan
          </button>
        )}
        <div className="jb-day" aria-live="polite">
          <span>
            Total hari · {chapter.trades.length} trade · {chapter.wins}W /{" "}
            {chapter.losses}L{" "}
            {chapter.rSum != null ? "· " + formatR(chapter.rSum) : ""}
          </span>
          <b>{pnl(chapter.netPnl)}</b>
        </div>
      </div>
      {picker && (
        <JournalIndex
          pages={pages}
          current={index}
          mode={picker}
          accounts={props.accounts}
          close={() => setPicker(null)}
          turn={turn}
          group={setBatch}
        />
      )}
      {!!batch.length && (
        <ImportGroupDialog
          mode="existing"
          rows={batch}
          accountId={batch[0].accountId}
          name={
            props.accounts.find((a) => a.id === batch[0].accountId)?.name ?? ""
          }
          close={() => setBatch([])}
          saved={async (id) => {
            setSelected(JSON.stringify([batch[0].accountId, "csv", id]));
            await props.onRefresh();
          }}
        />
      )}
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

function marketLabel(group: JournalGroup) {
  return group.entries.some((t) => t.symbol !== group.first.symbol)
    ? "Multi"
    : group.first.symbol;
}

function JournalIndex({
  pages,
  current,
  mode,
  accounts,
  close,
  turn,
  group,
}: {
  pages: Page[];
  current: number;
  accounts: JournalAccount[];
  mode: "browse" | "group";
  close: () => void;
  turn: (index: number) => void;
  group: (rows: JournalTrade[]) => void;
}) {
  const { clock, shortDate, zone } = useJournalTime();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<JournalTrade[]>([]);
  const merge = mode === "group";
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    if (!merge)
      node
        .querySelector('[aria-current="page"]')
        ?.scrollIntoView({ block: "nearest" });
    return () => node.close();
  }, [merge]);
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const search = query.toLowerCase().trim();
  const results = pages
    .map((page, i) => ({ ...page, i }))
    .filter(({ chapter, group: g, i }) => {
      if (merge && !canGroupImport(g.first)) return false;
      if (!search) return true;
      return [
        num(i + 1),
        chapter.dateLabel,
        groupMarket(g.entries),
        names.get(g.first.accountId),
        ...g.entries.map((t) =>
          [
            t.symbol,
            t.direction,
            clock.format(new Date(t.entryTime)),
            shortDate.format(new Date(t.entryTime)),
          ].join(" "),
        ),
        formatUsd(g.net, true),
        g.count > 1 ? g.label : "",
      ]
        .join(" ")
        .toLowerCase()
        .includes(search);
    });
  const drag = useDragSelection(
    results.map(({ group }) => group.first),
    picked,
    setPicked,
    MAX_MULTI_TRADES,
    (row, first) => row.accountId === first.accountId,
  );
  return (
    <dialog
      ref={dialog}
      className="ig-modal jb-index"
      aria-label={merge ? "Pilih trade untuk digabung" : "Daftar isi jurnal"}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <header>
        <div>
          <h3>{merge ? "Gabungkan trade" : "Daftar isi jurnal"}</h3>
          <small>
            {merge
              ? "Klik atau seret 2–" +
                MAX_MULTI_TRADES +
                " trade dari satu akun."
              : "Waktu " + zone + " · " + results.length + " catatan"}
          </small>
        </div>
        <button type="button" aria-label="Tutup daftar" onClick={close}>
          <X size={17} />
        </button>
      </header>
      <label className="jb-find">
        <Search size={16} />
        <input
          type="search"
          aria-label="Cari halaman"
          value={query}
          placeholder="Cari tanggal, jam, simbol, akun, atau P&L"
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="jb-index-list ig-pick-list" {...(merge ? drag : {})}>
        {results.length === 0 && <p>Tidak ada catatan yang cocok.</p>}
        {results.map(({ chapter, group: g, i }, k) => {
          const t = g.first;
          const checked = picked.some((row) => row.id === t.id);
          const disabled =
            merge &&
            !checked &&
            (picked.length >= MAX_MULTI_TRADES ||
              (!!picked.length && t.accountId !== picked[0].accountId));
          return (
            <div key={g.key}>
              {results[k - 1]?.chapter.dateKey !== chapter.dateKey && (
                <h4>{chapter.dateLabel}</h4>
              )}
              <button
                type="button"
                className="jb-index-row"
                data-pick={merge ? k : undefined}
                disabled={disabled}
                aria-current={!merge && i === current ? "page" : undefined}
                aria-pressed={merge ? checked : undefined}
                onClick={() => {
                  if (!merge) {
                    turn(i);
                    close();
                    return;
                  }
                  setPicked(
                    checked
                      ? picked.filter((row) => row.id !== t.id)
                      : [...picked, t],
                  );
                }}
              >
                <span>
                  {merge ? (
                    <span className="jb-check">
                      {checked && <Check size={13} />}
                    </span>
                  ) : (
                    num(i + 1)
                  )}
                </span>
                <time>{clock.format(new Date(t.entryTime))}</time>
                <span>
                  <b>{marketLabel(g)}</b>
                  <small>
                    {g.count > 1 ? g.label : t.direction + " ×" + t.contracts} ·{" "}
                    {names.get(t.accountId)}
                  </small>
                </span>
                <b>{g.isOpen ? "OPEN" : pnl(g.net)}</b>
                {!merge && i === current && <Check size={14} />}
              </button>
            </div>
          );
        })}
      </div>
      {merge && (
        <footer>
          <span>
            {picked.length} dipilih ·{" "}
            {pnl(picked.reduce((sum, t) => sum + t.netPnl, 0))}
          </span>
          <button
            type="button"
            className="liquid-cta"
            disabled={picked.length < 2}
            onClick={() => {
              close();
              group(
                [...picked].sort(
                  (a, b) => Date.parse(a.entryTime) - Date.parse(b.entryTime),
                ),
              );
            }}
          >
            Lanjut
          </button>
        </footer>
      )}
    </dialog>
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
  const { fullDate, clock, shortDate, zone } = useJournalTime();
  const [entry, setEntry] = useState("");
  const t = g.entries.find((row) => row.id === entry) ?? g.first;
  const multi = g.count > 1;
  const mixedSymbols = marketLabel(g) === "Multi";
  const date = fullDate.format(new Date(g.first.entryTime));
  const mixedDates = g.entries.some(
    (row) => fullDate.format(new Date(row.entryTime)) !== date,
  );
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
          <span>{zone}</span>
        </div>
        <h3>
          {mixedDates
            ? fullDate.format(new Date(t.entryTime))
            : chapter.dateLabel}
        </h3>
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
        {tradeBatch(g.first) && (
          <GroupTools rows={actions.fullGroup(g)} refresh={actions.onRefresh} />
        )}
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
                  {mixedSymbols && " " + row.symbol}
                  <small className="jb-direction">
                    {row.direction} ×{row.contracts}
                  </small>
                </span>
                <span>
                  {clock.format(new Date(row.entryTime))}
                  {mixedDates && (
                    <small className="jb-direction">
                      {shortDate.format(new Date(row.entryTime))}
                    </small>
                  )}
                </span>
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
              <dd>
                {clock.format(new Date(t.entryTime))} {zone}
              </dd>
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
          <span>
            {clock.format(new Date(t.entryTime))} {zone}
          </span>
        </div>
      </section>
    </article>
  );
}
