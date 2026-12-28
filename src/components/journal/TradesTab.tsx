"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  Image as ImageIcon,
  SlidersHorizontal,
  Search,
  ShieldAlert,
  Table2,
  Trash2,
  Wallet,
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
  trades: JournalTrade[];
  accounts?: JournalAccount[];
  selectedAccountId?: string;
  playbooks: JournalPlaybook[];
  tags: JournalTag[];
  tradeNewsMatches: Record<string, TradeNewsMatch>;
  onPreviewTrade: (trade: JournalTrade) => void;
  onEditTrade: (trade: JournalTrade) => void;
  onDeleteTrade: (tradeId: string) => Promise<void>;
}

type TradesViewMode = "BOOK" | "TABLE";

const VIEW_MODE_STORAGE_KEY = "fj-trades-view";

const nyDateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const nyClockFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

function toNyDateKey(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "Unknown" : nyDateKeyFormatter.format(d);
}

function formatNyClockOnly(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : nyClockFormatter.format(d);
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

export function TradesTab({
  trades,
  accounts = [],
  selectedAccountId = "ALL",
  playbooks,
  tags,
  tradeNewsMatches,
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
  const [accountFilter, setAccountFilter] = useState<string>("ALL_MAIN");
  const [symbolFilter, setSymbolFilter] = useState("ALL");
  const [sessionFilter, setSessionFilter] = useState("ALL");
  const [directionFilter, setDirectionFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [collapsedDays, setCollapsedDays] = useState<Record<string, boolean>>(
    {},
  );

  // Sync only if the user explicitly changes the top account switcher while viewing Jurnal
  const prevTopAccountRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevTopAccountRef.current === null) {
      prevTopAccountRef.current = selectedAccountId;
      return;
    }
    if (prevTopAccountRef.current !== selectedAccountId) {
      prevTopAccountRef.current = selectedAccountId;
      setAccountFilter(
        selectedAccountId === "ALL" ? "ALL_MAIN" : selectedAccountId,
      );
    }
  }, [selectedAccountId]);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterCount =
    [symbolFilter, sessionFilter, directionFilter].filter((v) => v !== "ALL")
      .length + Number(accountFilter !== "ALL_MAIN");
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

  const hasMainAccounts = useMemo(
    () => accounts.some((a) => !isPracticeAccount(a)),
    [accounts],
  );
  const hasPracticeAccounts = useMemo(
    () => accounts.some((a) => isPracticeAccount(a)),
    [accounts],
  );
  const hasBreachedAccounts = useMemo(
    () => accounts.some((a) => a.lifecycleStatus === "BREACHED"),
    [accounts],
  );

  const filtered = useMemo(() => {
    return trades.filter((t) => {
      const acc = accountMap.get(t.accountId);
      if (accountFilter === "ALL_MAIN") {
        if (hasMainAccounts && acc && isPracticeAccount(acc)) return false;
      } else if (accountFilter === "BREACHED") {
        if (!acc || acc.lifecycleStatus !== "BREACHED") return false;
      } else if (accountFilter === "PRACTICE") {
        if (!acc || !isPracticeAccount(acc)) return false;
      } else if (accountFilter !== "ALL") {
        if (t.accountId !== accountFilter) return false;
      }
      if (symbolFilter !== "ALL" && t.symbol !== symbolFilter) return false;
      if (sessionFilter !== "ALL" && t.nySession !== sessionFilter)
        return false;
      if (directionFilter !== "ALL" && t.direction !== directionFilter)
        return false;
      if (search.trim()) {
        const q = search.toLowerCase();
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
    accountFilter,
    hasMainAccounts,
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

  function toggleChapter(dateKey: string) {
    setCollapsedDays((prev) => ({ ...prev, [dateKey]: !prev[dateKey] }));
  }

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
              <LiquidSelect
                ariaLabel="Filter akun jurnal"
                value={accountFilter}
                onChange={setAccountFilter}
                className="col-span-2 sm:col-span-1 w-full sm:w-52"
                triggerClassName="liquid-pill px-3.5 py-2 rounded-full text-xs font-semibold"
                menuMinWidth={240}
                icon={
                  <Wallet className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                }
                options={[
                  {
                    value: "ALL_MAIN",
                    label: hasBreachedAccounts
                      ? "Semua Akun (+ Breached)"
                      : hasPracticeAccounts && hasMainAccounts
                        ? "Semua Akun Utama"
                        : "Semua Akun",
                  },
                  ...(hasPracticeAccounts && hasMainAccounts
                    ? [
                        {
                          value: "ALL",
                          label: "Semua (+ Paper & Hindsight)",
                        },
                      ]
                    : []),
                  ...(hasBreachedAccounts
                    ? [
                        {
                          value: "BREACHED",
                          label: "Khusus Akun Breached",
                        },
                      ]
                    : []),
                  ...(hasPracticeAccounts
                    ? [
                        {
                          value: "PRACTICE",
                          label: "Paper / Demo & Hindsight",
                        },
                      ]
                    : []),
                  ...accounts.map((a) => {
                    const badge = getAccountBadgeMeta(a);
                    return {
                      value: a.id,
                      label: a.name,
                      sublabel: [
                        badge.shortLabel,
                        !isPracticeAccount(a) ? a.firmName : null,
                      ]
                        .filter(Boolean)
                        .join(" • "),
                    };
                  }),
                ]}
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
            Trade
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
          <div className="space-y-7">
            {dailyChapters.map((chapter) => {
              const isCollapsed = Boolean(collapsedDays[chapter.dateKey]);
              return (
                <section key={chapter.dateKey} className="space-y-3.5">
                  {/* Editorial Book Chapter Header (Per Trading Day) */}
                  <div className="fj-day">
                    <button
                      type="button"
                      onClick={() => toggleChapter(chapter.dateKey)}
                      className="flex items-center gap-3 text-left cursor-pointer group min-w-0"
                    >
                      <span className="h-8 w-8 rounded-full bg-white/12 border border-white/20 text-white inline-flex items-center justify-center shrink-0 group-hover:bg-white/20 transition">
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-teal-200/90 font-bold">
                            Halaman #
                            {String(chapter.chapterNumber).padStart(2, "0")}
                          </span>
                          <span className="text-white/35">•</span>
                          <span className="text-[11px] font-mono text-white/75">
                            {chapter.trades.length} Entri ({chapter.wins}W •{" "}
                            {chapter.losses}L)
                          </span>
                        </div>
                        <h3 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-white truncate">
                          {chapter.dateLabel}
                        </h3>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5 sm:gap-3 font-mono tabular-nums shrink-0">
                      {chapter.rSum != null && (
                        <span className="px-3 py-1 rounded-full bg-white/12 border border-white/20 text-xs font-bold text-teal-200">
                          {formatR(chapter.rSum)}
                        </span>
                      )}
                      <span
                        className={`px-3.5 py-1 rounded-full text-sm font-extrabold border ${
                          chapter.netPnl >= 0
                            ? "bg-emerald-400/20 border-emerald-300/40 text-emerald-200"
                            : "bg-rose-500/25 border-rose-300/40 text-rose-200"
                        }`}
                      >
                        {formatUsd(chapter.netPnl, true)}
                      </span>
                    </div>
                  </div>

                  {/* Open 2-Page Book Spread Cards */}
                  {!isCollapsed && (
                    <div className="space-y-4">
                      {chapter.trades.map((t, tradeIdx) => {
                        const pbName = t.playbookId
                          ? playbookMap.get(t.playbookId)
                          : null;
                        const resolvedTags = t.tagIds
                          .map((id) => tagMap.get(id))
                          .filter((tg): tg is JournalTag => Boolean(tg));
                        const newsMatch = tradeNewsMatches[t.id];

                        return (
                          <article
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
                            className="journal-book-spread overflow-hidden cursor-pointer"
                          >
                            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.02fr)_14px_minmax(0,0.98fr)]">
                              {/* HALAMAN KIRI — Execution Ledger */}
                              <div className="p-5 sm:p-6 space-y-4">
                                {/* Top Strip */}
                                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[var(--glass-border-subtle)]">
                                  <div className="space-y-1.5 min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                                        Entri #
                                        {String(tradeIdx + 1).padStart(2, "0")}
                                      </span>
                                      <span className="text-[var(--ink-muted)]">
                                        •
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--ink-secondary)]">
                                        <Clock className="h-3 w-3 text-[var(--accent-primary)]" />
                                        {formatNyClockOnly(t.entryTime)} ET
                                      </span>
                                      <span className="liquid-pill px-2 py-0.5 rounded-full text-[10px] font-mono text-[var(--ink-secondary)]">
                                        {t.nySession.replace("_", " ")}
                                      </span>
                                      {renderAccountBadge(t.accountId)}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-lg font-extrabold font-mono tracking-tight text-[var(--ink-primary)]">
                                        {t.symbol}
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
                                      {t.setupGrade && (
                                        <span className="liquid-pill px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold">
                                          Grade {t.setupGrade}
                                        </span>
                                      )}
                                      {t.followedPlan ? (
                                        <span
                                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                                          style={{
                                            background: "var(--pnl-pos-bg)",
                                            borderColor:
                                              "var(--pnl-pos-border)",
                                            color: "var(--pnl-pos)",
                                          }}
                                        >
                                          <CheckCircle2 className="h-3 w-3" />
                                          Disiplin
                                        </span>
                                      ) : (
                                        <span
                                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border"
                                          style={{
                                            background: "var(--pnl-neg-bg)",
                                            borderColor:
                                              "var(--pnl-neg-border)",
                                            color: "var(--pnl-neg)",
                                          }}
                                        >
                                          <XCircle className="h-3 w-3" />
                                          Melanggar
                                        </span>
                                      )}
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <div className="text-[10px] uppercase tracking-wider text-[var(--ink-muted)] font-mono">
                                      Net PnL
                                    </div>
                                    <div
                                      className="text-xl font-extrabold font-mono tabular-nums"
                                      style={{
                                        color:
                                          t.netPnl >= 0
                                            ? "var(--pnl-pos)"
                                            : "var(--pnl-neg)",
                                      }}
                                    >
                                      {formatUsd(t.netPnl, true)}
                                    </div>
                                  </div>
                                </div>

                                {/* Ruled Execution Specs Grid */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs font-mono tabular-nums">
                                  <div className="liquid-glass-subtle px-3 py-2 rounded-2xl!">
                                    <div className="text-[10px] text-[var(--ink-muted)]">
                                      Entry → Exit
                                    </div>
                                    <div className="font-semibold text-[var(--ink-primary)] mt-0.5 truncate">
                                      {t.entryPrice.toFixed(2)} →{" "}
                                      {t.exitPrice != null
                                        ? t.exitPrice.toFixed(2)
                                        : "OPEN"}
                                    </div>
                                  </div>

                                  <div className="liquid-glass-subtle px-3 py-2 rounded-2xl!">
                                    <div className="text-[10px] text-[var(--ink-muted)]">
                                      SL / TP
                                    </div>
                                    <div className="font-semibold text-[var(--ink-secondary)] mt-0.5 truncate">
                                      {t.stopLoss != null
                                        ? t.stopLoss.toFixed(2)
                                        : "—"}{" "}
                                      /{" "}
                                      {t.takeProfit != null
                                        ? t.takeProfit.toFixed(2)
                                        : "—"}
                                    </div>
                                  </div>

                                  <div className="liquid-glass-subtle px-3 py-2 rounded-2xl!">
                                    <div className="text-[10px] text-[var(--ink-muted)]">
                                      Points / R
                                    </div>
                                    <div className="font-bold mt-0.5 truncate">
                                      <span
                                        style={{
                                          color:
                                            t.pointsCaptured >= 0
                                              ? "var(--pnl-pos)"
                                              : "var(--pnl-neg)",
                                        }}
                                      >
                                        {formatPoints(t.pointsCaptured)}
                                      </span>{" "}
                                      <span className="text-[var(--accent-cobalt)]">
                                        ({formatR(t.rMultiple)})
                                      </span>
                                    </div>
                                  </div>

                                  <div className="liquid-glass-subtle px-3 py-2 rounded-2xl!">
                                    <div className="text-[10px] text-[var(--ink-muted)]">
                                      Risk / Fee
                                    </div>
                                    <div className="font-semibold text-[var(--ink-secondary)] mt-0.5 truncate">
                                      {t.initialRiskUsd != null
                                        ? formatUsd(t.initialRiskUsd)
                                        : "—"}{" "}
                                      / -{formatUsd(t.commissions)}
                                    </div>
                                  </div>
                                </div>

                                {/* Playbook, Emotion, Tags & News Overlay */}
                                {(pbName ||
                                  t.emotionState ||
                                  resolvedTags.length > 0 ||
                                  newsMatch) && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    {pbName && (
                                      <span className="liquid-pill px-2.5 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1">
                                        <BookOpen className="h-3 w-3 text-[var(--accent-primary)]" />
                                        {pbName}
                                      </span>
                                    )}
                                    {t.emotionState && (
                                      <span className="liquid-pill px-2.5 py-0.5 rounded-full text-[11px] font-medium text-[var(--ink-secondary)]">
                                        Emosi: {t.emotionState}
                                      </span>
                                    )}
                                    {newsMatch && (
                                      <span
                                        title={`Diambil dekat news USD ${newsMatch.event.impact}: ${newsMatch.badgeText}`}
                                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold border ${
                                          newsMatch.event.impact === "High"
                                            ? "bg-rose-500/20 border-rose-400/40 text-rose-400"
                                            : "bg-amber-500/20 border-amber-400/40 text-amber-400"
                                        }`}
                                      >
                                        <span
                                          className={`h-1.5 w-1.5 rounded-full ${
                                            newsMatch.event.impact === "High"
                                              ? "bg-rose-500"
                                              : "bg-amber-400"
                                          }`}
                                        />
                                        {newsMatch.badgeText}
                                      </span>
                                    )}
                                    {resolvedTags.map((tg) => (
                                      <span
                                        key={tg.id}
                                        className="liquid-pill px-2.5 py-0.5 rounded-full text-[10px] font-semibold text-[var(--ink-secondary)] inline-flex items-center gap-1"
                                      >
                                        <span
                                          className="h-1.5 w-1.5 rounded-full shrink-0"
                                          style={{
                                            backgroundColor: tg.color,
                                            filter: "grayscale(1)",
                                          }}
                                        />
                                        {tg.label}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>

                              {/* BOOK SPINE / CENTER CREASE */}
                              <div className="hidden lg:block journal-book-spine border-x border-[var(--glass-border-subtle)]" />
                              <div className="lg:hidden h-px bg-[var(--glass-border-subtle)] mx-5" />

                              {/* HALAMAN KANAN — Narasi Jurnal & Bukti Chart */}
                              <div className="p-5 sm:p-6 flex flex-col justify-between gap-4">
                                <div className="space-y-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-[var(--accent-primary)]">
                                      Catatan Evaluasi & Narasi Market
                                    </span>

                                    <div
                                      className="inline-flex items-center gap-1 shrink-0"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => onEditTrade(t)}
                                        title="Edit Transaksi"
                                        aria-label="Edit Transaksi"
                                        className="liquid-pill p-1.5 rounded-full cursor-pointer"
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => void onDeleteTrade(t.id)}
                                        title="Hapus Transaksi"
                                        aria-label="Hapus Transaksi"
                                        className="liquid-pill p-1.5 rounded-full cursor-pointer"
                                        style={{ color: "var(--pnl-neg)" }}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Ruled Lined-Paper Notes Block */}
                                  <div className="journal-lined-paper rounded-2xl border border-[var(--glass-border-subtle)] px-4 py-2 min-h-[84px]">
                                    {t.notes?.trim() ? (
                                      <p className="text-xs sm:text-[13px] text-[var(--ink-primary)] whitespace-pre-wrap leading-[28px]">
                                        {t.notes}
                                      </p>
                                    ) : (
                                      <p className="text-xs italic text-[var(--ink-muted)] leading-[28px]">
                                        Belum ada catatan evaluasi tertulis —
                                        klik kartu atau ikon edit untuk
                                        menambahkan refleksi setup.
                                      </p>
                                    )}
                                  </div>

                                  {t.checkedRules &&
                                    t.checkedRules.length > 0 && (
                                      <div className="flex flex-wrap gap-1.5">
                                        {t.checkedRules.map((rule) => (
                                          <span
                                            key={rule}
                                            className="liquid-pill px-2.5 py-0.5 rounded-full text-[10px] text-[var(--ink-secondary)]"
                                          >
                                            ✓ {rule}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                </div>

                                {/* Inline Chart Screenshots Preview */}
                                {t.screenshots.length > 0 && (
                                  <div className="pt-2 border-t border-[var(--glass-border-subtle)] space-y-2">
                                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--ink-secondary)]">
                                      <span className="inline-flex items-center gap-1.5">
                                        <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-cobalt)]" />
                                        Lampiran Chart ({t.screenshots.length})
                                      </span>
                                      <span className="text-[10px] text-[var(--ink-muted)]">
                                        Klik untuk perbesar
                                      </span>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                      {t.screenshots.slice(0, 3).map((sc) => (
                                        <div
                                          key={sc.id}
                                          className="relative rounded-xl overflow-hidden border border-[var(--glass-border-subtle)] bg-black/20"
                                        >
                                          {sc.url ? (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img
                                              src={sc.url}
                                              alt={sc.stage}
                                              className="h-20 w-full object-cover"
                                            />
                                          ) : (
                                            <div className="h-20 flex items-center justify-center text-[10px] font-mono text-[var(--ink-muted)] px-2 text-center truncate">
                                              {sc.stage}
                                            </div>
                                          )}
                                          <span className="absolute left-1.5 bottom-1.5 px-1.5 py-0.5 rounded-md bg-black/65 backdrop-blur-sm text-[9px] font-mono font-bold text-white">
                                            {sc.stage}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )
      ) : (
        <>
          {/* Mobile Liquid Glass Trade Card List (Table Mode) */}
          <div className="md:hidden space-y-3">
            {filtered.length === 0 ? (
              <div className="liquid-glass py-12 px-5 text-center text-[var(--ink-muted)] text-xs">
                Belum ada transaksi yang cocok dengan filter.
              </div>
            ) : (
              filtered.map((t) => (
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
                        {formatPoints(t.pointsCaptured)}
                      </span>{" "}
                      •{" "}
                      <span className="text-[var(--accent-cobalt)]">
                        {formatR(t.rMultiple)}
                      </span>
                    </span>
                  </div>

                  {/* Price levels + News badge */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--ink-muted)]">
                    <span>
                      {t.entryPrice.toFixed(2)} →{" "}
                      <strong className="text-[var(--ink-primary)]">
                        {t.exitPrice != null ? t.exitPrice.toFixed(2) : "OPEN"}
                      </strong>
                    </span>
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
              ))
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
                    filtered.map((t) => (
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
                          {t.entryPrice.toFixed(2)} →{" "}
                          <span className="text-[var(--ink-primary)] font-semibold">
                            {t.exitPrice != null
                              ? t.exitPrice.toFixed(2)
                              : "OPEN"}
                          </span>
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
                          {formatPoints(t.pointsCaptured)}
                        </td>

                        <td className="py-4 px-4 font-mono tabular-nums font-bold text-[var(--accent-cobalt)] whitespace-nowrap">
                          {formatR(t.rMultiple)}
                        </td>

                        <td className="py-4 px-4 max-w-xs">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {t.playbookId && playbookMap.get(t.playbookId) && (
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
                                  tradeNewsMatches[t.id].event.impact === "High"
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
                    ))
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
