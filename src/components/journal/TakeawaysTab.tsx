import { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Bookmark,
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
          trade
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
            {group.map((trade) => {
              const time = clock.format(new Date(trade.entryTime));
              const label = trade.symbol + " " + time + " ET";
              return (
                <div className={styles.row} key={trade.id}>
                  <button
                    type="button"
                    onClick={() => onPreview(trade)}
                    aria-label={"Lihat trade " + label}
                  >
                    <time dateTime={trade.entryTime}>{time} ET</time>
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
                        {trade.status === "OPEN"
                          ? "—"
                          : formatUsd(trade.netPnl, true)}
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
            })}
          </article>
        );
      })}
    </section>
  );
}
