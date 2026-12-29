import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  ImageIcon,
  Pencil,
  Search,
} from "lucide-react";
import type {
  JournalAccount,
  JournalPlaybook,
  JournalTrade,
} from "@/types/journal";
import { groupTakeaways, takeawayText } from "@/lib/takeaways";
import { formatUsd } from "./formatters";
import { summarizeEntries } from "./journal-groups";
import styles from "./Takeaways.module.css";

const day = new Intl.DateTimeFormat("id-ID", {
  timeZone: "America/New_York",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
});

export function TakeawaysTab({
  trades,
  accounts,
  playbooks,
  onPreview,
  onEdit,
  onJournal,
}: {
  trades: JournalTrade[];
  accounts: JournalAccount[];
  playbooks: JournalPlaybook[];
  onPreview: (trade: JournalTrade) => void;
  onEdit: (trade: JournalTrade) => void;
  onJournal: () => void;
}) {
  const [search, setSearch] = useState("");
  const groups = useMemo(() => groupTakeaways(trades), [trades]);
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const setups = new Map(playbooks.map((p) => [p.id, p.name]));
  const query = search.trim().toLowerCase();
  const visible = query
    ? groups.filter((group) =>
        group.some((t) =>
          [
            t.notes,
            t.takeawayNote,
            t.symbol,
            t.status,
            t.direction,
            names.get(t.accountId),
            setups.get(t.playbookId ?? ""),
            day.format(new Date(t.entryTime)),
          ].some((value) => value?.toLowerCase().includes(query)),
        ),
      )
    : groups;
  if (!groups.length)
    return (
      <section className={styles.empty}>
        <Bookmark size={28} />
        <h2>Belum ada trade yang ditandai</h2>
        <p>
          Saat mencatat atau mengedit trade, aktifkan <b>Important Takeaways</b>
          . Pelajaran dan riwayat trade dari akun yang dipilih akan muncul di
          sini.
        </p>
        <button type="button" className="liquid-cta" onClick={onJournal}>
          Buka jurnal <ArrowUpRight size={16} />
        </button>
      </section>
    );
  return (
    <section aria-label="Catatan dan riwayat trade">
      <div className={styles.tools}>
        <div role="status">
          {visible.length} catatan · {visible.reduce((n, g) => n + g.length, 0)}{" "}
          entry
        </div>
        <label>
          <Search size={16} />
          <input
            type="search"
            aria-label="Cari takeaway"
            placeholder="Cari catatan, simbol, atau playbook"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>
      {!visible.length && (
        <div className={styles.empty}>
          <p>Tidak ada catatan yang cocok.</p>
          <button
            type="button"
            className="liquid-pill"
            onClick={() => setSearch("")}
          >
            Hapus pencarian
          </button>
        </div>
      )}
      {visible.map((group) => {
        const first = group[0];
        return (
          <article key={first.id} className={styles.card}>
            <header>
              <Bookmark size={16} fill="currentColor" />
              <time dateTime={first.entryTime}>
                {day.format(new Date(first.entryTime))}
              </time>
              <span>{names.get(first.accountId)}</span>
            </header>
            <p>{takeawayText(first) || "Trade ditandai tanpa catatan."}</p>
            {first.takeawayNote?.trim() &&
              first.notes?.trim() &&
              first.notes.trim() !== first.takeawayNote.trim() &&
              group.every((t) => t.notes === first.notes) && (
                <details>
                  <summary>Catatan jurnal</summary>
                  <p>{first.notes}</p>
                </details>
              )}
            <h3>Riwayat trade</h3>
            <TradeHistory
              group={group}
              setups={setups}
              onPreview={onPreview}
              onEdit={onEdit}
            />
          </article>
        );
      })}
    </section>
  );
}

function TradeHistory({
  group,
  setups,
  onPreview,
  onEdit,
}: {
  group: JournalTrade[];
  setups: Map<string, string>;
  onPreview: (trade: JournalTrade) => void;
  onEdit: (trade: JournalTrade) => void;
}) {
  const history = summarizeEntries(group);
  const {
    entries,
    numbers,
    first,
    net,
    wins,
    losses,
    breakevens,
    open,
    isOpen,
  } = history;
  const multi = entries.length > 1;
  const rows = entries.map((trade, index) => {
    const time = clock.format(new Date(trade.entryTime));
    const number = multi
      ? "#" + String(numbers[index]).padStart(2, "0") + " "
      : "";
    const label = number + trade.symbol + " " + time + " ET";
    return (
      <div className={styles.row} key={trade.id}>
        <button
          type="button"
          onClick={() => onPreview(trade)}
          aria-label={"Lihat trade " + label}
        >
          <time dateTime={trade.entryTime}>
            {number}
            {time} ET
          </time>
          <span>
            <b>
              {trade.symbol} · {trade.direction}
            </b>
            <small>
              {setups.get(trade.playbookId ?? "") ||
                trade.nySession.replaceAll("_", " ")}{" "}
              · {trade.contracts} kontrak
            </small>
          </span>
          {!!trade.screenshots.length && (
            <ImageIcon size={15} aria-label="Ada screenshot" />
          )}
          <span className={styles.pnl}>
            <b className="fj-net-amount">
              {trade.status === "OPEN" ? "—" : formatUsd(trade.netPnl, true)}
            </b>
            <small>{trade.status}</small>
          </span>
          <ArrowUpRight size={16} />
        </button>
        <button
          type="button"
          aria-label={"Edit takeaway " + label}
          title="Edit takeaway dan trade"
          onClick={() => onEdit(trade)}
        >
          <Pencil size={15} />
        </button>
      </div>
    );
  });
  if (!multi) return rows;
  const sameMarket = entries.every(
    (t) => t.symbol === first.symbol && t.direction === first.direction,
  );
  const start = clock.format(new Date(group[group.length - 1].entryTime));
  const end = clock.format(new Date(group[0].entryTime));
  const range = start === end ? start : start + "–" + end;

  return (
    <details className={styles.history}>
      <summary>
        <span className={styles.market}>
          <b>
            {sameMarket
              ? first.symbol + " · " + first.direction
              : "Multi Trade"}
          </b>
          <small>
            {range} ET · {entries.length} entry
          </small>
        </span>
        {entries.some((t) => t.screenshots.length > 0) && (
          <ImageIcon size={15} aria-label="Ada screenshot" />
        )}
        <span className={styles.pnl}>
          <b className="fj-net-amount">
            {isOpen ? "OPEN" : formatUsd(net, true)}
          </b>
          <small>
            {wins}W / {losses}L{breakevens ? " / " + breakevens + " BE" : ""}
            {open ? " / " + open + " open" : ""}
          </small>
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      {rows}
    </details>
  );
}
