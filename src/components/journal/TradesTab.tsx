"use client";
import { JournalBook, MultiSummary } from "./JournalBook";
import { journalGroups, type JournalGroup } from "./journal-groups";
import { BulkTrades } from "./TradeActions";
import { GroupOptions } from "./GroupReviewFields";
import { AccountPicker } from "./AccountPicker";
import type { ScopeControl } from "@/lib/journal-scope";

import { useMemo, useState } from "react";
import {
  BookOpen,
  Bookmark,
  CheckCircle2,
  Edit3,
  Film,
  Image as ImageIcon,
  SlidersHorizontal,
  Search,
  ShieldAlert,
  Table2,
  Trash2,
  XCircle,
} from "lucide-react";
import type { TradeNewsMatch } from "@/lib/economic-news";
import { getAccountBadgeMeta, isPracticeAccount } from "@/lib/prop-hub";
import type {
  JournalAccount,
  JournalPlaybook,
  JournalTag,
  JournalTrade,
} from "@/types/journal";
import { formatNyTime, formatPoints, formatR, formatUsd } from "./formatters";
import { LiquidSelect } from "@/components/ui/LiquidSelect";

interface TradesTabProps {
  onRefresh: () => Promise<void>;
  scope: ScopeControl;
  trades: JournalTrade[];
  accounts?: JournalAccount[];

  playbooks: JournalPlaybook[];
  tags: JournalTag[];
  tradeNewsMatches: Record<string, TradeNewsMatch>;
  onVideo: (trades: JournalTrade[]) => void;
  onPreviewTrade: (trade: JournalTrade) => void;
  onEditTrade: (trade: JournalTrade) => void;
  onDeleteTrade: (tradeId: string) => Promise<void>;
}

type TradesViewMode = "BOOK" | "TABLE";

function prices(trade: JournalTrade) {
  if (trade.entryPrice === null) return "P&L manual";
  return (
    <>
      {trade.entryPrice.toFixed(2)} →{" "}
      <strong className="text-[var(--ink-primary)]">
        {trade.exitPrice?.toFixed(2) ?? "OPEN"}
      </strong>
    </>
  );
}

const VIEW_MODE_STORAGE_KEY = "fj-trades-view";

const nyDateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toNyDateKey(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "Unknown" : nyDateKeyFormatter.format(d);
}

function formatChapterDate(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  if (!y || !m || !d) return dateKey;
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function TradesTab(props: TradesTabProps) {
  return (
    <GroupOptions.Provider
      value={{ playbooks: props.playbooks, tags: props.tags }}
    >
      <TradesContent {...props} />
    </GroupOptions.Provider>
  );
}
function TradesContent({
  onRefresh,
  trades,
  accounts = [],
  scope,
  playbooks,
  tags,
  tradeNewsMatches,
  onVideo,
  onPreviewTrade,
  onEditTrade,
  onDeleteTrade,
}: TradesTabProps) {
  const [viewMode, setViewMode] = useState<TradesViewMode>(() => {
    try {
      return localStorage.getItem(VIEW_MODE_STORAGE_KEY) === "TABLE"
        ? "TABLE"
        : "BOOK";
    } catch {
      return "BOOK";
    }
  });
  const [symbolFilter, setSymbolFilter] = useState("ALL");
  const [perEntry, setPerEntry] = useState(false);
  const [sessionFilter, setSessionFilter] = useState("ALL");
  const [directionFilter, setDirectionFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount = [symbolFilter, sessionFilter, directionFilter].filter(
    (v) => v !== "ALL",
  ).length;
  function handleChangeViewMode(mode: TradesViewMode) {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }

  const playbookMap = useMemo(
    () => new Map(playbooks.map((p) => [p.id, p.name])),
    [playbooks],
  );
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);
  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trades.filter((t) => {
      const acc = accountMap.get(t.accountId);
      if (symbolFilter !== "ALL" && t.symbol !== symbolFilter) return false;
      if (sessionFilter !== "ALL" && t.nySession !== sessionFilter)
        return false;
      if (directionFilter !== "ALL" && t.direction !== directionFilter)
        return false;
      if (q) {
        const pb = (playbookMap.get(t.playbookId ?? "") ?? "").toLowerCase();
        const note = (t.notes ?? "").toLowerCase();
        const accName = (acc?.name ?? "").toLowerCase();
        if (
          !t.symbol.toLowerCase().includes(q) &&
          !pb.includes(q) &&
          !note.includes(q) &&
          !accName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [
    trades,

    symbolFilter,
    sessionFilter,
    directionFilter,
    search,
    playbookMap,
    accountMap,
  ]);

  // Group trades chronologically by NY date for the Book chapters (newest day first, entries ordered chronologically within the day)
  const dailyChapters = useMemo(() => {
    const groups = new Map<string, JournalTrade[]>();
    for (const t of filtered) {
      const key = toNyDateKey(t.entryTime);
      const arr = groups.get(key) ?? [];
      arr.push(t);
      groups.set(key, arr);
    }

    const sortedKeys = Array.from(groups.keys()).sort((a, b) =>
      b.localeCompare(a),
    );

    return sortedKeys.map((dateKey, idx) => {
      const dayTrades = [...(groups.get(dateKey) ?? [])].sort(
        (a, b) =>
          new Date(a.entryTime).getTime() - new Date(b.entryTime).getTime(),
      );
      let netPnl = 0;
      let wins = 0;
      let losses = 0;
      let rSum = 0;
      let rCount = 0;

      for (const t of dayTrades) {
        if (t.status === "OPEN") continue;
        netPnl += t.netPnl;
        if (t.status === "WIN" || t.netPnl > 0) wins++;
        else if (t.status === "LOSS" || t.netPnl < 0) losses++;
        if (t.rMultiple != null) {
          rSum += t.rMultiple;
          rCount++;
        }
      }

      return {
        dateKey,
        chapterNumber: sortedKeys.length - idx,
        dateLabel: formatChapterDate(dateKey),
        trades: dayTrades,
        netPnl: Math.round(netPnl * 100) / 100,
        wins,
        losses,
        rSum: rCount > 0 ? Math.round(rSum * 100) / 100 : null,
      };
    });
  }, [filtered]);

  const filteredSummary = useMemo(() => {
    let netPnl = 0;
    let wins = 0;
    let decided = 0;
    for (const t of filtered) {
      if (t.status === "OPEN") continue;
      netPnl += t.netPnl;
      if (t.status === "WIN" || t.netPnl > 0) {
        wins++;
        decided++;
      } else if (t.status === "LOSS" || t.netPnl < 0) {
        decided++;
      }
    }
    return {
      totalTrades: filtered.length,
      totalDays: dailyChapters.length,
      netPnl: Math.round(netPnl * 100) / 100,
      winRate: decided > 0 ? (wins / decided) * 100 : 0,
    };
  }, [filtered, dailyChapters.length]);

  const symbolChips = ["ALL", "MNQ", "NQ", "NAS100", "ES", "MES"];
  const showAccountBadge = accounts.length > 1;

  function renderAccountBadge(accountId: string) {
    const acc = accountMap.get(accountId);
    if (!acc) return null;
    const isBreached =
      acc.lifecycleStatus === "BREACHED" && !isPracticeAccount(acc);
    const practice = isPracticeAccount(acc);
    if (!showAccountBadge && !isBreached && !practice) return null;
    const badge = getAccountBadgeMeta(acc);

    return (
      <span
        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
          isBreached
            ? "bg-rose-500/15 text-rose-400 border-rose-400/40"
            : acc.accountType === "hindsight"
              ? "bg-violet-500/15 text-violet-400 border-violet-400/40"
              : acc.accountType === "demo"
                ? "bg-cyan-500/15 text-cyan-400 border-cyan-400/40"
                : "liquid-pill text-[var(--ink-secondary)] border-[var(--glass-border-subtle)]"
        }`}
      >
        {isBreached && <ShieldAlert className="h-3 w-3 shrink-0" />}
        {acc.name}
        {(isBreached || practice) && ` • ${badge.shortLabel}`}
      </span>
    );
  }

  const groups = useMemo(
    () => journalGroups(filtered, trades),
    [filtered, trades],
  );
  const pages = useMemo(() => {
    const byDay = new Map(
      dailyChapters.map((chapter) => [chapter.dateKey, chapter]),
    );
    return groups
      .map((group) => ({
        group,
        chapter: byDay.get(toNyDateKey(group.first.entryTime))!,
      }))
      .sort(
        (a, b) =>
          Date.parse(b.group.first.entryTime) -
          Date.parse(a.group.first.entryTime),
      );
  }, [dailyChapters, groups]);
  const allGroups = useMemo(
    () =>
      new Map(journalGroups(trades).map((group) => [group.key, group.entries])),
    [trades],
  );
  const tableRows = useMemo(() => {
    type Row =
      | { heading: string; key: string }
      | { first: JournalTrade; group?: JournalGroup };
    if (!perEntry)
      return groups.map((group) => ({ first: group.first, group })) as Row[];
    const rows: Row[] = [];
    for (const day of dailyChapters) {
      const open = day.trades.filter((t) => t.status === "OPEN").length;
      rows.push({
        key: day.dateKey,
        heading:
          day.dateLabel +
          " · " +
          (day.trades.length - open) +
          " trade" +
          (open ? " · " + open + " open" : "") +
          " · " +
          formatUsd(day.netPnl, true),
      });
      for (const first of [...day.trades].reverse()) rows.push({ first });
    }
    return rows;
  }, [perEntry, groups, dailyChapters]);
  const actions = {
    onPreviewTrade,
    onEditTrade,
    onDeleteTrade,
    onRefresh,
    fullGroup: (group: JournalGroup) =>
      allGroups.get(group.key) ?? group.entries,
  };

  return (
    <div className="space-y-5 pb-4">
      {/* Translucent Filter Pills, View Switcher & Search Bar */}
      <div className="liquid-glass fj-tools">
        <div className="flex flex-col lg:flex-row lg:flex-wrap lg:items-center justify-between gap-2.5 sm:gap-3">
          <div className="relative w-full lg:flex-1 lg:min-w-56">
            <Search className="h-4 w-4 text-[var(--ink-muted)] absolute left-4 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari catatan, simbol, akun, atau playbook..."
              className="liquid-input w-full pl-10 pr-4 py-2.5 rounded-full text-xs placeholder:text-[var(--ink-muted)]"
            />
          </div>

          <button
            type="button"
            onClick={() => onVideo(filtered)}
            className="liquid-pill fj-filter-btn justify-center"
          >
            <Film size={15} /> Editor video
          </button>
          <div className="flex items-center justify-between gap-2">
            {/* Book vs Table View Mode Toggle */}
            <div
              role="group"
              aria-label="Mode tampilan jurnal"
              className="col-span-2 sm:col-span-1 inline-flex items-center p-1 rounded-full liquid-glass-subtle border border-[var(--glass-border-subtle)]"
            >
              <button
                type="button"
                onClick={() => handleChangeViewMode("BOOK")}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                  viewMode === "BOOK"
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                Buku Jurnal
              </button>
              <button
                type="button"
                onClick={() => handleChangeViewMode("TABLE")}
                className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer ${
                  viewMode === "TABLE"
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Tabel
              </button>
            </div>

            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="journal-filters"
              onClick={() => setFiltersOpen(!filtersOpen)}
              className="liquid-pill fj-filter-btn"
            >
              <SlidersHorizontal size={15} /> Filter{" "}
              {filterCount > 0 && "(" + filterCount + ")"}
            </button>
          </div>
        </div>
        <div id="journal-filters" hidden={!filtersOpen}>
          <div className="fj-filter-fields">
            {" "}
            {accounts.length > 1 && (
              <AccountPicker
                scope={scope}
                label="Filter akun jurnal"
                className="col-span-2 sm:col-span-1 w-full sm:w-52"
              />
            )}
            <LiquidSelect
              ariaLabel="Filter arah posisi"
              value={directionFilter}
              onChange={setDirectionFilter}
              className="w-full sm:w-36"
              triggerClassName="liquid-pill px-3.5 py-2 rounded-full text-xs font-semibold"
              menuMinWidth={150}
              options={[
                { value: "ALL", label: "Long & Short" },
                { value: "LONG", label: "LONG" },
                { value: "SHORT", label: "SHORT" },
              ]}
            />
            <LiquidSelect
              ariaLabel="Filter sesi New York"
              value={sessionFilter}
              onChange={setSessionFilter}
              className="w-full sm:w-44"
              triggerClassName="liquid-pill px-3.5 py-2 rounded-full text-xs font-semibold"
              menuMinWidth={176}
              options={[
                { value: "ALL", label: "Semua Sesi NY" },
                { value: "NY_AM", label: "NY AM Open" },
                { value: "NY_PRE", label: "NY Pre-Market" },
                { value: "NY_PM", label: "NY PM" },
                { value: "NY_LUNCH", label: "NY Lunch" },
                { value: "LONDON", label: "London" },
                { value: "ASIA", label: "Asia" },
              ]}
            />
          </div>{" "}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {symbolChips.map((sym) => {
              const active = symbolFilter === sym;
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setSymbolFilter(sym)}
                  className={`px-4 py-1.5 rounded-full text-xs font-mono font-semibold whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "liquid-cta"
                      : "liquid-pill text-[var(--ink-secondary)]"
                  }`}
                >
                  {sym === "ALL" ? "Semua Instrumen" : sym}
                </button>
              );
            })}
          </div>
        </div>{" "}
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-[var(--ink-secondary)]">
          <span className="liquid-pill px-3 py-1 rounded-full">
            {filteredSummary.totalDays} Hari • {filteredSummary.totalTrades}{" "}
            Trade · {groups.length} Catatan
          </span>
          <span className="liquid-pill px-3 py-1 rounded-full">
            WR {filteredSummary.winRate.toFixed(0)}%
          </span>
          <span
            className="liquid-pill px-3 py-1 rounded-full font-bold"
            style={{
              color:
                filteredSummary.netPnl >= 0
                  ? "var(--pnl-pos)"
                  : "var(--pnl-neg)",
            }}
          >
            {formatUsd(filteredSummary.netPnl, true)}
          </span>
          <BulkTrades rows={filtered} accounts={accounts} refresh={onRefresh} />
        </div>
      </div>

      {/* BOOK VIEW — Chronological Daily Chapters + Open 2-Page Spreads */}
      {viewMode === "BOOK" ? (
        dailyChapters.length === 0 ? (
          <div className="liquid-glass py-16 px-6 text-center space-y-2">
            <BookOpen className="h-8 w-8 mx-auto text-[var(--ink-muted)]" />
            <div className="text-sm font-semibold text-[var(--ink-primary)]">
              Halaman Jurnal Masih Kosong
            </div>
            <p className="text-xs text-[var(--ink-muted)] max-w-md mx-auto">
              Belum ada transaksi yang sesuai filter. Klik{" "}
              <strong>Catat Trade</strong> untuk menulis entri pertamamu.
            </p>
          </div>
        ) : (
          <JournalBook
            onRefresh={onRefresh}
            accounts={accounts}
            pages={pages}
            actions={actions}
            badge={renderAccountBadge}
            tags={tagMap}
            playbooks={playbookMap}
            news={tradeNewsMatches}
          />
        )
      ) : (
        <>
          <div className="ig-table-mode">
            <div role="group" aria-label="Baris tabel">
              <button
                type="button"
                aria-pressed={!perEntry}
                onClick={() => setPerEntry(false)}
              >
                Per grup · {groups.length}
              </button>
              <button
                type="button"
                aria-pressed={perEntry}
                onClick={() => setPerEntry(true)}
              >
                Per entry · {filtered.length}
              </button>
            </div>
            <small>
              {perEntry
                ? "Ringkasan harian mengikuti waktu New York."
                : "Satu Multi Trade tampil sebagai satu baris."}
            </small>
          </div>
          {/* Mobile Liquid Glass Trade Card List (Table Mode) */}
          <div className="md:hidden space-y-3">
            {filtered.length === 0 ? (
              <div className="liquid-glass py-12 px-5 text-center text-[var(--ink-muted)] text-xs">
                Belum ada transaksi yang cocok dengan filter.
              </div>
            ) : (
              tableRows.map((row) => {
                if ("heading" in row)
                  return (
                    <div key={row.key} className="ig-day">
                      {row.heading}
                    </div>
                  );
                const { first: t, group } = row;
                if (group && group.count > 1)
                  return (
                    <div className="liquid-glass" key={group.key}>
                      <MultiSummary
                        group={group}
                        actions={actions}
                        badge={renderAccountBadge(t.accountId)}
                      />
                    </div>
                  );
                return (
                  <div
                    key={t.id}
                    onClick={() => onPreviewTrade(t)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onPreviewTrade(t);
                      }
                    }}
                    className="liquid-glass p-4 space-y-2.5 active:scale-[0.99] transition cursor-pointer"
                  >
                    {/* Top Row: Symbol, Direction, Grade, News & Net PnL */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="font-mono font-bold text-sm text-[var(--ink-primary)]">
                          {t.symbol}
                          {t.importantTakeaway && (
                            <Bookmark
                              aria-label="Important Takeaways"
                              size={14}
                              className="inline ml-1"
                              fill="currentColor"
                            />
                          )}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                          style={{
                            background:
                              t.direction === "LONG"
                                ? "var(--pnl-pos-bg)"
                                : "var(--pnl-neg-bg)",
                            borderColor:
                              t.direction === "LONG"
                                ? "var(--pnl-pos-border)"
                                : "var(--pnl-neg-border)",
                            color:
                              t.direction === "LONG"
                                ? "var(--pnl-pos)"
                                : "var(--pnl-neg)",
                          }}
                        >
                          {t.direction} ×{t.contracts}
                        </span>
                        {t.setupGrade && (
                          <span className="liquid-pill px-2 py-0.5 rounded-full font-mono text-[10px] font-bold">
                            {t.setupGrade}
                          </span>
                        )}
                        {t.screenshots.length > 0 && (
                          <span className="liquid-pill inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold text-[var(--accent-cobalt)]">
                            <ImageIcon className="h-3 w-3" />
                            {t.screenshots.length}
                          </span>
                        )}
                        {renderAccountBadge(t.accountId)}
                      </div>

                      <div
                        className="font-mono font-extrabold text-base tabular-nums shrink-0"
                        style={{
                          color:
                            t.netPnl >= 0 ? "var(--pnl-pos)" : "var(--pnl-neg)",
                        }}
                      >
                        {formatUsd(t.netPnl, true)}
                      </div>
                    </div>

                    {/* Meta Row: Time, Prices, Points, R */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--ink-secondary)]">
                      <span>
                        {formatNyTime(t.entryTime)} •{" "}
                        {t.nySession.replace("_", " ")}
                      </span>
                      <span className="font-semibold">
                        <span
                          style={{
                            color:
                              t.pointsCaptured >= 0
                                ? "var(--pnl-pos)"
                                : "var(--pnl-neg)",
                          }}
                        >
                          {t.entryPrice === null
                            ? "—"
                            : formatPoints(t.pointsCaptured)}
                        </span>{" "}
                        •{" "}
                        <span className="text-[var(--accent-cobalt)]">
                          {formatR(t.rMultiple)}
                        </span>
                      </span>
                    </div>

                    {/* Price levels + News badge */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--ink-muted)]">
                      <span>{prices(t)}</span>
                      {tradeNewsMatches[t.id] && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                            tradeNewsMatches[t.id].event.impact === "High"
                              ? "bg-rose-500/20 border-rose-400/40 text-rose-400"
                              : "bg-amber-500/20 border-amber-400/40 text-amber-400"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              tradeNewsMatches[t.id].event.impact === "High"
                                ? "bg-rose-500"
                                : "bg-amber-400"
                            }`}
                          />
                          {tradeNewsMatches[t.id].badgeText}
                        </span>
                      )}
                    </div>

                    {/* Footer: Playbook/Discipline + Quick Edit/Delete */}
                    <div
                      className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--glass-border-subtle)]"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        {t.playbookId && playbookMap.get(t.playbookId) && (
                          <span className="liquid-pill px-2 py-0.5 rounded-full text-[10px] font-semibold truncate max-w-[150px]">
                            {playbookMap.get(t.playbookId)}
                          </span>
                        )}
                        {t.followedPlan ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400">
                            <CheckCircle2 className="h-3 w-3" />
                            Disiplin
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-400">
                            <XCircle className="h-3 w-3" />
                            Melanggar
                          </span>
                        )}
                      </div>

                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onEditTrade(t)}
                          aria-label="Edit Transaksi"
                          className="liquid-pill p-1.5 rounded-full cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteTrade(t.id)}
                          aria-label="Hapus Transaksi"
                          className="liquid-pill p-1.5 rounded-full cursor-pointer"
                          style={{ color: "var(--pnl-neg)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Liquid Glass Table Card */}
          <div className="hidden md:block liquid-glass overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--glass-border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)] bg-[var(--glass-bg-subtle)]">
                    <th className="py-4 px-5 font-semibold">Waktu (NY ET)</th>
                    <th className="py-4 px-4 font-semibold">Kontrak</th>
                    <th className="py-4 px-4 font-semibold">Entry → Exit</th>
                    <th className="py-4 px-4 font-semibold">Points</th>
                    <th className="py-4 px-4 font-semibold">R-Multiple</th>
                    <th className="py-4 px-4 font-semibold">Playbook & Tag</th>
                    <th className="py-4 px-4 font-semibold">Disiplin</th>
                    <th className="py-4 px-4 text-right font-semibold">
                      Net PnL
                    </th>
                    <th className="py-4 px-5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-border-subtle)] text-xs">
                  {filtered.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="py-16 text-center text-[var(--ink-muted)] text-sm"
                      >
                        Belum ada transaksi yang cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    tableRows.map((row) => {
                      if ("heading" in row)
                        return (
                          <tr key={row.key}>
                            <th scope="rowgroup" colSpan={9} className="ig-day">
                              {row.heading}
                            </th>
                          </tr>
                        );
                      const { first: t, group } = row;
                      if (group && group.count > 1)
                        return (
                          <tr key={group.key}>
                            <td colSpan={9}>
                              <MultiSummary
                                group={group}
                                actions={actions}
                                badge={renderAccountBadge(t.accountId)}
                              />
                            </td>
                          </tr>
                        );
                      return (
                        <tr
                          key={t.id}
                          onClick={() => onPreviewTrade(t)}
                          title="Klik untuk melihat detail preview trade"
                          className="hover:bg-[var(--glass-bg-subtle)] transition cursor-pointer"
                        >
                          <td className="py-4 px-5 font-mono tabular-nums text-[var(--ink-primary)] whitespace-nowrap">
                            <div className="font-semibold">
                              {formatNyTime(t.entryTime)}
                            </div>
                            <div className="text-[10px] text-[var(--ink-muted)] mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>{t.nySession.replace("_", " ")}</span>
                              {renderAccountBadge(t.accountId)}
                            </div>
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[var(--ink-primary)]">
                                {t.symbol}
                                {t.importantTakeaway && (
                                  <Bookmark
                                    aria-label="Important Takeaways"
                                    size={14}
                                    className="inline ml-1"
                                    fill="currentColor"
                                  />
                                )}
                              </span>
                              <span
                                className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border"
                                style={{
                                  background:
                                    t.direction === "LONG"
                                      ? "var(--pnl-pos-bg)"
                                      : "var(--pnl-neg-bg)",
                                  borderColor:
                                    t.direction === "LONG"
                                      ? "var(--pnl-pos-border)"
                                      : "var(--pnl-neg-border)",
                                  color:
                                    t.direction === "LONG"
                                      ? "var(--pnl-pos)"
                                      : "var(--pnl-neg)",
                                }}
                              >
                                {t.direction} ×{t.contracts}
                              </span>
                            </div>
                          </td>

                          <td className="py-4 px-4 font-mono tabular-nums text-[var(--ink-secondary)] whitespace-nowrap">
                            {prices(t)}
                          </td>

                          <td
                            className="py-4 px-4 font-mono tabular-nums font-bold whitespace-nowrap"
                            style={{
                              color:
                                t.pointsCaptured >= 0
                                  ? "var(--pnl-pos)"
                                  : "var(--pnl-neg)",
                            }}
                          >
                            {t.entryPrice === null
                              ? "—"
                              : formatPoints(t.pointsCaptured)}
                          </td>

                          <td className="py-4 px-4 font-mono tabular-nums font-bold text-[var(--accent-cobalt)] whitespace-nowrap">
                            {formatR(t.rMultiple)}
                          </td>

                          <td className="py-4 px-4 max-w-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {t.playbookId &&
                                playbookMap.get(t.playbookId) && (
                                  <span className="liquid-pill px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                                    {playbookMap.get(t.playbookId)}
                                  </span>
                                )}
                              {t.setupGrade && (
                                <span className="liquid-pill px-2 py-0.5 rounded-full font-mono text-[10px] font-bold">
                                  {t.setupGrade}
                                </span>
                              )}
                              {t.screenshots.length > 0 && (
                                <span className="liquid-pill inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-[var(--accent-cobalt)]">
                                  <ImageIcon className="h-3 w-3" />
                                  {t.screenshots.length}
                                </span>
                              )}
                              {tradeNewsMatches[t.id] && (
                                <span
                                  title={`Diambil dekat news USD ${tradeNewsMatches[t.id].event.impact}: ${tradeNewsMatches[t.id].badgeText}`}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                                    tradeNewsMatches[t.id].event.impact ===
                                    "High"
                                      ? "bg-rose-500/20 border-rose-400/40 text-rose-400"
                                      : "bg-amber-500/20 border-amber-400/40 text-amber-400"
                                  }`}
                                >
                                  <span
                                    className={`h-1.5 w-1.5 rounded-full ${
                                      tradeNewsMatches[t.id].event.impact ===
                                      "High"
                                        ? "bg-rose-500"
                                        : "bg-amber-400"
                                    }`}
                                  />
                                  {tradeNewsMatches[t.id].badgeText}
                                </span>
                              )}
                            </div>
                            {t.tagIds.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-1">
                                {t.tagIds.slice(0, 3).map((tid) => {
                                  const tg = tagMap.get(tid);
                                  if (!tg) return null;
                                  return (
                                    <span
                                      key={tid}
                                      className="text-[10px] text-[var(--ink-muted)]"
                                    >
                                      #{tg.label}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </td>

                          <td className="py-4 px-4 whitespace-nowrap">
                            {t.followedPlan ? (
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border"
                                style={{
                                  background: "var(--pnl-pos-bg)",
                                  borderColor: "var(--pnl-pos-border)",
                                  color: "var(--pnl-pos)",
                                }}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Disiplin
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border"
                                style={{
                                  background: "var(--pnl-neg-bg)",
                                  borderColor: "var(--pnl-neg-border)",
                                  color: "var(--pnl-neg)",
                                }}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Melanggar
                              </span>
                            )}
                          </td>

                          <td
                            className="py-4 px-4 text-right font-mono tabular-nums font-bold whitespace-nowrap"
                            style={{
                              color:
                                t.netPnl >= 0
                                  ? "var(--pnl-pos)"
                                  : "var(--pnl-neg)",
                            }}
                          >
                            {formatUsd(t.netPnl, true)}
                          </td>

                          <td
                            className="py-4 px-5 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEditTrade(t)}
                                title="Edit Transaksi"
                                className="liquid-pill p-2 rounded-full cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteTrade(t.id)}
                                title="Hapus Transaksi"
                                className="liquid-pill p-2 rounded-full cursor-pointer"
                                style={{ color: "var(--pnl-neg)" }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
