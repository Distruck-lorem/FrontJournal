"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { BreachEventInfo } from "@/lib/account-rules";
import type { EconomicNewsItem } from "@/lib/economic-news";
import { computeAnalyticsSummary } from "@/lib/futures-math";
import {
  getAccountBadgeMeta,
  isPracticeAccount,
  normalizeLifecycleStatus,
  type AccountLifecycleStatus,
} from "@/lib/prop-hub";
import type { JournalAccount, JournalTrade } from "@/types/journal";
import { LiquidSelect } from "@/components/ui/LiquidSelect";
import { formatNyTime, formatPoints, formatR, formatUsd } from "./formatters";

interface CalendarTabProps {
  trades: JournalTrade[];
  accounts: JournalAccount[];
  breachInfoByAccount: Record<string, BreachEventInfo>;
  eventsByNyDate: Record<string, EconomicNewsItem[]>;
  onSelectTrade: (trade: JournalTrade) => void;
  focusDate?: string | null;
}

const ACCOUNT_COLORS = [
  "#2dd4bf",
  "#60a5fa",
  "#a78bfa",
  "#f472b6",
  "#fbbf24",
  "#34d399",
  "#fb923c",
  "#22d3ee",
];

function statusBadgeClass(
  tone: "cyan" | "emerald" | "teal" | "rose" | "slate" | "violet"
): string {
  switch (tone) {
    case "rose":
      return "bg-rose-500/15 text-rose-400 border-rose-400/40";
    case "emerald":
      return "bg-emerald-500/15 text-emerald-400 border-emerald-400/40";
    case "teal":
      return "bg-teal-500/15 text-teal-400 border-teal-400/40";
    case "violet":
      return "bg-violet-500/15 text-violet-400 border-violet-400/40";
    case "slate":
      return "bg-slate-500/15 text-[var(--ink-secondary)] border-[var(--glass-border-subtle)]";
    default:
      return "bg-cyan-500/15 text-cyan-400 border-cyan-400/40";
  }
}

const nyDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function toNyDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : nyDateFormatter.format(d);
}

function getTodayNyParts(): { dateStr: string; year: number; month: number } {
  const dateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const [y, m] = dateStr.split("-").map(Number);
  return {
    dateStr,
    year: y || new Date().getFullYear(),
    month: (m || new Date().getMonth() + 1) - 1,
  };
}

function formatShortDayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

function formatCompactMobileUsd(value: number): string {
  const sign = value > 0 ? "+" : value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(1)}k`;
  }
  return `${sign}$${Math.round(abs)}`;
}

export function CalendarTab({
  trades,
  accounts,
  breachInfoByAccount,
  eventsByNyDate,
  onSelectTrade,
  focusDate,
}: CalendarTabProps) {
  const todayNy = useMemo(() => getTodayNyParts(), []);
  const [cursorDate, setCursorDate] = useState(
    () => new Date(todayNy.year, todayNy.month, 1)
  );
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const [showWeekends, setShowWeekends] = useState(false);
  const [accountFilter, setAccountFilter] = useState<string>("ALL");

  // Jump to a requested date (e.g. from the breach notice)
  useEffect(() => {
    if (!focusDate) return;
    const [fy, fm] = focusDate.split("-").map(Number);
    if (fy && fm) {
      setCursorDate(new Date(fy, fm - 1, 1));
      setSelectedDateStr(focusDate);
    }
  }, [focusDate]);

  const accountMeta = useMemo(() => {
    const map = new Map<
      string,
      {
        account: JournalAccount;
        color: string;
        status: AccountLifecycleStatus;
        isPractice: boolean;
        badge: ReturnType<typeof getAccountBadgeMeta>;
      }
    >();
    accounts.forEach((acc, idx) => {
      map.set(acc.id, {
        account: acc,
        color: ACCOUNT_COLORS[idx % ACCOUNT_COLORS.length],
        status: normalizeLifecycleStatus(acc.lifecycleStatus, acc.accountType),
        isPractice: isPracticeAccount(acc),
        badge: getAccountBadgeMeta(acc),
      });
    });
    return map;
  }, [accounts]);

  const hasMainAccounts = useMemo(
    () => accounts.some((a) => !isPracticeAccount(a)),
    [accounts]
  );
  const hasPracticeAccounts = useMemo(
    () => accounts.some((a) => isPracticeAccount(a)),
    [accounts]
  );

  const filteredTrades = useMemo(() => {
    if (accountFilter === "ALL_WITH_SIM") return trades;
    if (accountFilter === "ALL") {
      if (!hasMainAccounts) return trades;
      return trades.filter((t) => !accountMeta.get(t.accountId)?.isPractice);
    }
    return trades.filter((t) => t.accountId === accountFilter);
  }, [trades, accountFilter, hasMainAccounts, accountMeta]);

  // Overall performance across every account (incl. breached / archived)
  const summary = useMemo(
    () =>
      computeAnalyticsSummary(
        filteredTrades.map((t) => ({
          id: t.id,
          symbol: t.symbol,
          direction: t.direction,
          status: t.status,
          entryTime: t.entryTime,
          nySession: t.nySession,
          netPnl: t.netPnl,
          grossPnl: t.grossPnl,
          commissions: t.commissions,
          rMultiple: t.rMultiple,
          followedPlan: t.followedPlan,
          emotionState: t.emotionState,
          hasMistakeTag: false,
        })),
        0
      ),
    [filteredTrades]
  );

  // Per-day per-account breakdown (NY date)
  const dayAccountMap = useMemo(() => {
    const map: Record<string, Record<string, { pnl: number; trades: number }>> =
      {};
    for (const t of filteredTrades) {
      if (t.status === "OPEN") continue;
      const d = toNyDate(t.entryTime);
      if (!d) continue;
      map[d] ??= {};
      map[d][t.accountId] ??= { pnl: 0, trades: 0 };
      map[d][t.accountId].pnl =
        Math.round((map[d][t.accountId].pnl + t.netPnl) * 100) / 100;
      map[d][t.accountId].trades += 1;
    }
    return map;
  }, [filteredTrades]);

  const breachByDate = useMemo(() => {
    const map: Record<string, Array<{ accountId: string; reason: string }>> = {};
    for (const [accountId, info] of Object.entries(breachInfoByAccount)) {
      if (!info.breached || !info.breachNyDate) continue;
      if (accountFilter === "ALL" && hasMainAccounts && accountMeta.get(accountId)?.isPractice) {
        continue;
      }
      if (
        accountFilter !== "ALL" &&
        accountFilter !== "ALL_WITH_SIM" &&
        accountFilter !== accountId
      ) {
        continue;
      }
      map[info.breachNyDate] ??= [];
      map[info.breachNyDate].push({
        accountId,
        reason: info.reason ?? "Breached",
      });
    }
    return map;
  }, [breachInfoByAccount, accountFilter]);

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();
  const isCurrentNyMonth = year === todayNy.year && month === todayNy.month;

  const monthLabel = new Intl.DateTimeFormat("id-ID", {
    month: "long",
    year: "numeric",
  }).format(cursorDate);

  const weeks = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon = 0 .. Sun = 6
    const totalDays = lastDay.getDate();

    const rows: Array<{
      days: Array<{ dayNum: number | null; dateStr: string | null }>;
      weekPnl: number;
      weekTrades: number;
      weekActiveDays: number;
    }> = [];

    let currentDay = 1 - startOffset;
    while (currentDay <= totalDays) {
      const days: Array<{ dayNum: number | null; dateStr: string | null }> = [];
      let weekPnl = 0;
      let weekTrades = 0;
      let weekActiveDays = 0;

      for (let i = 0; i < 7; i++) {
        if (currentDay < 1 || currentDay > totalDays) {
          days.push({ dayNum: null, dateStr: null });
        } else {
          const dateStr = `${year}-${String(month + 1).padStart(
            2,
            "0"
          )}-${String(currentDay).padStart(2, "0")}`;
          const stat = summary.dailyCalendar[dateStr];
          if (stat) {
            weekPnl += stat.netPnl;
            weekTrades += stat.trades;
            if (stat.trades > 0) weekActiveDays++;
          }
          days.push({ dayNum: currentDay, dateStr });
        }
        currentDay++;
      }

      rows.push({ days, weekPnl, weekTrades, weekActiveDays });
    }
    return rows;
  }, [year, month, summary.dailyCalendar]);

  // In 5-day (Mon-Fri) mode, omit any edge week where Mon-Fri has no dates in this month
  const visibleWeeks = useMemo(() => {
    if (showWeekends) return weeks;
    return weeks.filter((w) => w.days.slice(0, 5).some((d) => d.dayNum !== null));
  }, [weeks, showWeekends]);

  const monthStats = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, "0")}-`;
    let pnl = 0;
    let totalTrades = 0;
    let totalR = 0;
    let greenDays = 0;
    let redDays = 0;
    let maxAbsDayPnl = 0;
    let bestDay: { dateStr: string; netPnl: number } | null = null;
    let worstDay: { dateStr: string; netPnl: number } | null = null;

    Object.entries(summary.dailyCalendar).forEach(([k, v]) => {
      if (k.startsWith(prefix)) {
        pnl += v.netPnl;
        totalTrades += v.trades;
        totalR += v.rTotal;
        const absPnl = Math.abs(v.netPnl);
        if (absPnl > maxAbsDayPnl) maxAbsDayPnl = absPnl;

        if (v.netPnl > 0) {
          greenDays++;
          if (!bestDay || v.netPnl > bestDay.netPnl) {
            bestDay = { dateStr: k, netPnl: v.netPnl };
          }
        } else if (v.netPnl < 0) {
          redDays++;
          if (!worstDay || v.netPnl < worstDay.netPnl) {
            worstDay = { dateStr: k, netPnl: v.netPnl };
          }
        }
      }
    });

    const decidedDays = greenDays + redDays;
    const winDayRate = decidedDays > 0 ? (greenDays / decidedDays) * 100 : 0;

    return {
      pnl,
      totalTrades,
      totalR,
      greenDays,
      redDays,
      decidedDays,
      winDayRate,
      maxAbsDayPnl,
      bestDay: bestDay as { dateStr: string; netPnl: number } | null,
      worstDay: worstDay as { dateStr: string; netPnl: number } | null,
    };
  }, [year, month, summary.dailyCalendar]);

  const selectedDayTrades = useMemo(() => {
    if (!selectedDateStr) return [];
    return filteredTrades.filter((t) => toNyDate(t.entryTime) === selectedDateStr);
  }, [selectedDateStr, filteredTrades]);

  const selectedDayAccounts = useMemo(() => {
    if (!selectedDateStr) return [];
    const perAccount = dayAccountMap[selectedDateStr] ?? {};
    const breaches = breachByDate[selectedDateStr] ?? [];
    const ids = new Set([
      ...Object.keys(perAccount),
      ...breaches.map((b) => b.accountId),
    ]);
    return Array.from(ids)
      .map((id) => ({
        id,
        meta: accountMeta.get(id),
        pnl: perAccount[id]?.pnl ?? 0,
        trades: perAccount[id]?.trades ?? 0,
        breach: breaches.find((b) => b.accountId === id) ?? null,
      }))
      .filter((row) => row.meta);
  }, [selectedDateStr, dayAccountMap, breachByDate, accountMeta]);

  const gridTemplateClass = showWeekends
    ? "grid-cols-[repeat(7,minmax(0,1fr))_minmax(96px,1.2fr)]"
    : "grid-cols-5 sm:grid-cols-[repeat(5,minmax(0,1fr))_minmax(112px,1.25fr)]";

  const dayHeaders = showWeekends
    ? ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
    : ["Sen", "Sel", "Rab", "Kam", "Jum"];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 pb-5">
      <div className="xl:col-span-2 liquid-glass p-5 sm:p-7 space-y-5">
        {/* Calendar Top Controls: Month Navigator + Today Jump + Mon-Fri / 7-Day Switch */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
          <div className="flex items-center justify-between sm:justify-start gap-2">
            <button
              type="button"
              aria-label="Bulan sebelumnya"
              onClick={() => setCursorDate(new Date(year, month - 1, 1))}
              className="liquid-pill h-9 w-9 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h2 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-[var(--ink-primary)] capitalize sm:min-w-40 text-center">
              {monthLabel}
            </h2>
            <button
              type="button"
              aria-label="Bulan berikutnya"
              onClick={() => setCursorDate(new Date(year, month + 1, 1))}
              className="liquid-pill h-9 w-9 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCursorDate(new Date(todayNy.year, todayNy.month, 1));
                setSelectedDateStr(todayNy.dateStr);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition cursor-pointer ${
                isCurrentNyMonth
                  ? "liquid-pill text-[var(--accent-primary)]"
                  : "liquid-cta"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0" />
              Bulan Ini
            </button>

            {/* 5-Day (Futures) vs 7-Day View Switch */}
            <div className="inline-flex items-center p-1 rounded-full liquid-glass-subtle border border-[var(--glass-border-subtle)]">
              <button
                type="button"
                onClick={() => setShowWeekends(false)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  !showWeekends
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                Sen–Jum
              </button>
              <button
                type="button"
                onClick={() => setShowWeekends(true)}
                className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  showWeekends
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                }`}
              >
                7 Hari
              </button>
            </div>
          </div>
        </div>

        {/* Overall Account Filter + Account Legend */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
          <LiquidSelect
            ariaLabel="Filter akun kalender"
            value={accountFilter}
            onChange={setAccountFilter}
            className="w-full sm:w-64 shrink-0"
            triggerClassName="liquid-pill h-9 px-3.5 rounded-full text-xs font-semibold"
            menuMinWidth={240}
            options={[
              {
                value: "ALL",
                label:
                  hasPracticeAccounts && hasMainAccounts
                    ? "Semua Akun Utama (Real & Prop)"
                    : "Semua Akun (Overall)",
              },
              ...(hasPracticeAccounts && hasMainAccounts
                ? [
                    {
                      value: "ALL_WITH_SIM",
                      label: "Semua Akun (+ Paper & Hindsight)",
                    },
                  ]
                : []),
              ...accounts.map((acc) => {
                const meta = accountMeta.get(acc.id);
                const statusLabel = meta?.badge.shortLabel ?? "";
                return {
                  value: acc.id,
                  label: acc.name,
                  sublabel: [
                    statusLabel,
                    !meta?.isPractice ? acc.firmName : null,
                  ]
                    .filter(Boolean)
                    .join(" • "),
                };
              }),
            ]}
          />
          {(accountFilter === "ALL" || accountFilter === "ALL_WITH_SIM") &&
            accounts.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {accounts
                .filter((acc) =>
                  accountFilter === "ALL_WITH_SIM" || !hasMainAccounts
                    ? true
                    : !isPracticeAccount(acc)
                )
                .map((acc) => {
                const meta = accountMeta.get(acc.id);
                if (!meta) return null;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountFilter(acc.id)}
                    title={`${acc.name} • ${meta.badge.label}`}
                    className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full liquid-pill text-[10px] font-semibold cursor-pointer"
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ background: meta.color }}
                    />
                    <span
                      className={`max-w-[110px] truncate ${
                        meta.status === "BREACHED" && !meta.isPractice
                          ? "line-through opacity-70"
                          : ""
                      }`}
                    >
                      {acc.name}
                    </span>
                    {meta.status === "BREACHED" && !meta.isPractice && (
                      <ShieldAlert className="h-3 w-3 text-rose-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Enriched Monthly Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Net PnL Bulan Ini */}
          <div className="liquid-glass-subtle px-4 py-3 flex flex-col justify-between">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
              Net PnL Bulan Ini
            </span>
            <div
              className="text-lg font-bold font-mono tabular-nums mt-0.5 truncate"
              style={{
                color:
                  monthStats.pnl > 0
                    ? "var(--pnl-pos)"
                    : monthStats.pnl < 0
                    ? "var(--pnl-neg)"
                    : "var(--ink-primary)",
              }}
            >
              {formatUsd(monthStats.pnl, true)}
            </div>
            <span className="text-[10px] font-mono text-[var(--ink-secondary)] mt-0.5">
              {monthStats.totalTrades} trade • {formatR(monthStats.totalR)}
            </span>
          </div>

          {/* Win Day Rate */}
          <div className="liquid-glass-subtle px-4 py-3 flex flex-col justify-between">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
              Win Day Rate
            </span>
            <div className="text-lg font-bold font-mono tabular-nums text-[var(--ink-primary)] mt-0.5">
              {monthStats.decidedDays > 0
                ? `${monthStats.winDayRate.toFixed(0)}%`
                : "—"}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] font-mono mt-0.5">
              <span className="text-emerald-400 font-semibold">
                {monthStats.greenDays} Profit
              </span>
              <span className="text-[var(--ink-muted)]">•</span>
              <span className="text-rose-400 font-semibold">
                {monthStats.redDays} Loss
              </span>
            </div>
          </div>

          {/* Best Day (Clickable) */}
          <button
            type="button"
            disabled={!monthStats.bestDay}
            onClick={() => {
              if (monthStats.bestDay) {
                setSelectedDateStr(monthStats.bestDay.dateStr);
              }
            }}
            className={`liquid-glass-subtle px-4 py-3 text-left flex flex-col justify-between transition ${
              monthStats.bestDay
                ? "hover:bg-[var(--glass-bg-hover)] cursor-pointer"
                : "opacity-65 cursor-default"
            }`}
          >
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] inline-flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-emerald-400" />
              Best Day
            </span>
            <div className="text-base font-bold font-mono tabular-nums text-emerald-400 mt-0.5 truncate">
              {monthStats.bestDay
                ? formatUsd(monthStats.bestDay.netPnl, true)
                : "—"}
            </div>
            <span className="text-[10px] font-mono text-[var(--ink-secondary)] mt-0.5">
              {monthStats.bestDay
                ? formatShortDayLabel(monthStats.bestDay.dateStr)
                : "Belum ada hari profit"}
            </span>
          </button>

          {/* Worst Day (Clickable) */}
          <button
            type="button"
            disabled={!monthStats.worstDay}
            onClick={() => {
              if (monthStats.worstDay) {
                setSelectedDateStr(monthStats.worstDay.dateStr);
              }
            }}
            className={`liquid-glass-subtle px-4 py-3 text-left flex flex-col justify-between transition ${
              monthStats.worstDay
                ? "hover:bg-[var(--glass-bg-hover)] cursor-pointer"
                : "opacity-65 cursor-default"
            }`}
          >
            <span className="text-[11px] font-semibold text-[var(--ink-muted)] inline-flex items-center gap-1">
              <TrendingDown className="h-3 w-3 text-rose-400" />
              Worst Day
            </span>
            <div className="text-base font-bold font-mono tabular-nums text-rose-400 mt-0.5 truncate">
              {monthStats.worstDay
                ? formatUsd(monthStats.worstDay.netPnl, true)
                : "—"}
            </div>
            <span className="text-[10px] font-mono text-[var(--ink-secondary)] mt-0.5">
              {monthStats.worstDay
                ? formatShortDayLabel(monthStats.worstDay.dateStr)
                : "Belum ada hari loss"}
            </span>
          </button>
        </div>

        {/* Calendar Grid */}
        <div className="overflow-x-auto pb-1">
          <div className={showWeekends ? "min-w-[660px]" : "w-full"}>
            <div
              className={`grid ${gridTemplateClass} gap-1.5 sm:gap-2 text-center text-[11px] sm:text-xs font-semibold text-[var(--ink-muted)] mb-2 sm:mb-2.5`}
            >
              {dayHeaders.map((day) => (
                <div key={day}>{day}</div>
              ))}
              <div
                className={`text-[var(--accent-primary)] ${
                  showWeekends ? "" : "hidden sm:block"
                }`}
              >
                Mingguan
              </div>
            </div>

            <div className="space-y-1.5 sm:space-y-2">
              {visibleWeeks.map((week, wIdx) => {
                const rowDays = showWeekends ? week.days : week.days.slice(0, 5);

                const weekStyle: React.CSSProperties =
                  week.weekTrades > 0
                    ? week.weekPnl > 0
                      ? {
                          background:
                            "linear-gradient(150deg, rgba(16, 185, 129, 0.2) 0%, rgba(15, 36, 42, 0.72) 100%)",
                          borderColor: "rgba(52, 211, 153, 0.34)",
                        }
                      : week.weekPnl < 0
                      ? {
                          background:
                            "linear-gradient(150deg, rgba(244, 63, 94, 0.2) 0%, rgba(36, 16, 28, 0.72) 100%)",
                          borderColor: "rgba(251, 113, 133, 0.34)",
                        }
                      : {}
                    : {};

                return (
                  <div
                    key={wIdx}
                    className={`grid ${gridTemplateClass} gap-1.5 sm:gap-2`}
                  >
                    {rowDays.map((cell, cIdx) => {
                      if (!cell.dayNum || !cell.dateStr) {
                        return (
                          <div
                            key={cIdx}
                            className="h-20 sm:h-26 rounded-xl sm:rounded-2xl border border-[var(--glass-border-subtle)] opacity-25"
                          />
                        );
                      }

                      const stat = summary.dailyCalendar[cell.dateStr];
                      const isSelected = selectedDateStr === cell.dateStr;
                      const isTodayNy = cell.dateStr === todayNy.dateStr;
                      const dayNews = eventsByNyDate[cell.dateStr] ?? [];
                      const dayBreaches = breachByDate[cell.dateStr] ?? [];
                      const dayAccountIds = Object.keys(
                        dayAccountMap[cell.dateStr] ?? {}
                      );

                      // Dynamic heatmap intensity proportional to monthly peak
                      const rawRatio =
                        stat && monthStats.maxAbsDayPnl > 0
                          ? Math.min(
                              1,
                              Math.abs(stat.netPnl) / monthStats.maxAbsDayPnl
                            )
                          : 0;
                      const bgAlpha = 0.1 + rawRatio * 0.22; // 0.10 .. 0.32
                      const borderAlpha = 0.22 + rawRatio * 0.34; // 0.22 .. 0.56

                      const inlineStyle: React.CSSProperties = stat
                        ? stat.netPnl > 0
                          ? {
                              background: `rgba(16, 185, 129, ${bgAlpha.toFixed(
                                3
                              )})`,
                              borderColor: `rgba(52, 211, 153, ${borderAlpha.toFixed(
                                3
                              )})`,
                            }
                          : stat.netPnl < 0
                          ? {
                              background: `rgba(244, 63, 94, ${bgAlpha.toFixed(
                                3
                              )})`,
                              borderColor: `rgba(251, 113, 133, ${borderAlpha.toFixed(
                                3
                              )})`,
                            }
                          : {}
                        : {};

                      return (
                        <button
                          key={cIdx}
                          type="button"
                          onClick={() => setSelectedDateStr(cell.dateStr)}
                          style={inlineStyle}
                          className={`relative h-20 sm:h-26 p-1.5 sm:p-2.5 rounded-xl sm:rounded-2xl border text-left flex flex-col justify-between overflow-hidden transition cursor-pointer ${
                            !stat
                              ? "liquid-glass-subtle hover:bg-[var(--glass-bg-hover)]"
                              : "backdrop-blur-md hover:brightness-110"
                          } ${
                            isSelected
                              ? "ring-2 ring-[var(--accent-primary)] scale-[1.015]"
                              : dayBreaches.length > 0
                              ? "ring-1 ring-rose-500/80"
                              : isTodayNy
                              ? "ring-1 ring-teal-400/75"
                              : ""
                          }`}
                        >
                          {/* Top Row: Day Number + Account Dots + Breach + News Dots */}
                          <div className="flex items-center justify-between w-full gap-0.5">
                            <div className="flex items-center gap-1 min-w-0">
                              <span
                                className={`text-[11px] sm:text-xs font-mono font-semibold ${
                                  isTodayNy
                                    ? "px-1.5 py-0.5 rounded-full bg-teal-400 text-slate-950 text-[10px] font-bold leading-none"
                                    : "text-[var(--ink-secondary)]"
                                }`}
                              >
                                {cell.dayNum}
                              </span>
                              {accountFilter === "ALL" &&
                                dayAccountIds.length > 0 && (
                                  <div
                                    className="flex items-center -space-x-0.5"
                                    title={dayAccountIds
                                      .map(
                                        (id) =>
                                          accountMeta.get(id)?.account.name ?? ""
                                      )
                                      .join(" • ")}
                                  >
                                    {dayAccountIds.slice(0, 3).map((id) => (
                                      <span
                                        key={id}
                                        className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full ring-1 ring-black/30"
                                        style={{
                                          background:
                                            accountMeta.get(id)?.color ?? "#94a3b8",
                                        }}
                                      />
                                    ))}
                                  </div>
                                )}
                            </div>

                            <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                              {dayBreaches.length > 0 && (
                                <span
                                  title={dayBreaches
                                    .map(
                                      (b) =>
                                        `${accountMeta.get(b.accountId)?.account.name ?? "Akun"} BREACHED — ${b.reason}`
                                    )
                                    .join(" • ")}
                                  className="inline-flex items-center gap-0.5 px-1 sm:px-1.5 py-0.5 rounded-full bg-rose-500/90 text-white text-[8px] sm:text-[9px] font-mono font-bold leading-none"
                                >
                                  <ShieldAlert className="h-2.5 w-2.5" />
                                  <span className="hidden sm:inline">BREACH</span>
                                </span>
                              )}
                              {dayNews.length > 0 && (
                                <div
                                  className="flex items-center gap-0.5 sm:gap-1"
                                  title={dayNews
                                    .map(
                                      (e) =>
                                        `${
                                          e.impact === "High" ? "🔴" : "🟠"
                                        } ${e.title}`
                                    )
                                    .join(" • ")}
                                >
                                  {dayNews.some((e) => e.impact === "High") && (
                                    <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.8)]" />
                                  )}
                                  {dayNews.some((e) => e.impact === "Medium") && (
                                    <span className="h-1.5 w-1.5 sm:h-2 sm:w-2 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.75)]" />
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Middle / Bottom PnL Content */}
                          {stat ? (
                            <div className="space-y-0.5 sm:space-y-1">
                              <div
                                className={`${
                                  showWeekends
                                    ? "text-xs"
                                    : "text-[11px] sm:text-sm"
                                } font-bold font-mono tabular-nums truncate leading-tight`}
                                style={{
                                  color:
                                    stat.netPnl >= 0
                                      ? "var(--pnl-pos)"
                                      : "var(--pnl-neg)",
                                }}
                              >
                                <span className="sm:hidden">
                                  {formatCompactMobileUsd(stat.netPnl)}
                                </span>
                                <span className="hidden sm:inline">
                                  {formatUsd(stat.netPnl, true)}
                                </span>
                              </div>
                              <div className="text-[9px] sm:text-[10px] font-mono text-[var(--ink-secondary)] truncate">
                                <span className="sm:hidden">{stat.trades}t</span>
                                <span className="hidden sm:inline">
                                  {stat.trades} trd • {formatR(stat.rTotal)}
                                </span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[10px] text-[var(--ink-muted)]">
                              —
                            </span>
                          )}

                          {/* Proportional Intensity Bottom Accent Bar */}
                          {stat && rawRatio > 0 && (
                            <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/20">
                              <div
                                className={`h-full ${
                                  stat.netPnl >= 0
                                    ? "bg-emerald-400"
                                    : "bg-rose-400"
                                }`}
                                style={{
                                  width: `${Math.max(18, Math.round(rawRatio * 100))}%`,
                                }}
                              />
                            </div>
                          )}
                        </button>
                      );
                    })}

                    {/* Polished Weekly Rollup Cell */}
                    <div
                      style={weekStyle}
                      className={`${
                        showWeekends ? "flex" : "hidden sm:flex"
                      } h-20 sm:h-26 p-2.5 rounded-2xl liquid-glass-deep! rounded-2xl! border flex-col justify-between`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold text-teal-200">
                          W{wIdx + 1}
                        </span>
                        {week.weekActiveDays > 0 && (
                          <span className="text-[9px] font-mono text-white/60">
                            {week.weekActiveDays}h
                          </span>
                        )}
                      </div>
                      <div>
                        <div
                          className={`text-xs sm:text-sm font-bold font-mono tabular-nums truncate ${
                            week.weekPnl > 0
                              ? "text-emerald-300"
                              : week.weekPnl < 0
                              ? "text-rose-300"
                              : "text-white/45"
                          }`}
                        >
                          {week.weekTrades > 0
                            ? formatUsd(week.weekPnl, true)
                            : "$0.00"}
                        </div>
                        <div className="text-[10px] font-mono text-white/65 mt-0.5">
                          {week.weekTrades} trade
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Mobile-only Weekly Summary Strip (when in 5-day mode so grid fits 100% width with 0 scroll) */}
        {!showWeekends && (
          <div className="sm:hidden pt-1">
            <div className="text-[11px] font-semibold text-[var(--ink-muted)] mb-2">
              Ringkasan Mingguan
            </div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {visibleWeeks.map((week, wIdx) => (
                <div
                  key={wIdx}
                  className="shrink-0 px-3 py-2 rounded-2xl liquid-glass-deep! border border-white/12 min-w-[104px]"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="font-bold text-teal-200">W{wIdx + 1}</span>
                    <span className="text-white/60">{week.weekTrades}t</span>
                  </div>
                  <div
                    className={`text-xs font-bold font-mono tabular-nums mt-0.5 ${
                      week.weekPnl > 0
                        ? "text-emerald-300"
                        : week.weekPnl < 0
                        ? "text-rose-300"
                        : "text-white/50"
                    }`}
                  >
                    {week.weekTrades > 0
                      ? formatUsd(week.weekPnl, true)
                      : "$0.00"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Layered Stacked Daily Review Panel */}
      <div className="liquid-stacked self-start">
        <div className="liquid-glass p-6 sm:p-7">
          <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
            Review Sesi Harian{" "}
            {selectedDateStr ? (
              <span className="font-mono text-sm text-[var(--accent-primary)]">
                ({selectedDateStr})
              </span>
            ) : (
              ""
            )}
          </h3>
          <p className="text-xs text-[var(--ink-secondary)] mt-1">
            Klik salah satu tanggal di kalender untuk memeriksa rincian eksekusi,
            news USD, & screenshot chart (waktu bursa NY).
          </p>

          {selectedDateStr &&
            eventsByNyDate[selectedDateStr] &&
            eventsByNyDate[selectedDateStr].length > 0 && (
              <div className="mt-4 p-3.5 rounded-2xl liquid-glass-subtle space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                  Jadwal USD News Hari Ini
                </div>
                {eventsByNyDate[selectedDateStr].map((ev) => (
                  <div
                    key={ev.id}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          ev.impact === "High" ? "bg-rose-500" : "bg-amber-400"
                        }`}
                      />
                      <span className="font-semibold text-[var(--ink-primary)] truncate">
                        {ev.title}
                      </span>
                    </div>
                    <span className="text-[10px] font-mono text-[var(--ink-muted)] shrink-0">
                      {formatNyTime(ev.eventTime).split(", ")[1] || ""} ET
                    </span>
                  </div>
                ))}
              </div>
            )}

          {selectedDateStr && selectedDayAccounts.length > 0 && (
            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Akun yang Ditradingkan
              </div>
              {selectedDayAccounts.map((row) => (
                <div
                  key={row.id}
                  className={`p-3 rounded-2xl liquid-glass-subtle ${
                    row.breach ? "border-rose-400/50!" : ""
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ background: row.meta!.color }}
                      />
                      <span className="text-xs font-bold text-[var(--ink-primary)] truncate">
                        {row.meta!.account.name}
                      </span>
                      <span
                        className={`shrink-0 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold border ${statusBadgeClass(
                          row.meta!.badge.tone
                        )}`}
                      >
                        {row.meta!.badge.shortLabel}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className="text-xs font-bold font-mono tabular-nums"
                        style={{
                          color:
                            row.pnl >= 0 ? "var(--pnl-pos)" : "var(--pnl-neg)",
                        }}
                      >
                        {formatUsd(row.pnl, true)}
                      </div>
                      <div className="text-[10px] font-mono text-[var(--ink-muted)]">
                        {row.trades} trade
                      </div>
                    </div>
                  </div>
                  {row.breach && (
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-rose-400">
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                      Breach di hari ini — {row.breach.reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {!selectedDateStr ? (
            <div className="mt-6 text-center text-sm text-[var(--ink-muted)] py-14 border border-dashed border-[var(--glass-border)] rounded-2xl liquid-glass-subtle">
              Pilih tanggal pada kalender untuk membuka catatan eksekusi harian.
            </div>
          ) : selectedDayTrades.length === 0 ? (
            <div className="mt-6 text-center text-sm text-[var(--ink-muted)] py-14 border border-dashed border-[var(--glass-border)] rounded-2xl liquid-glass-subtle">
              Tidak ada transaksi tercatat pada {selectedDateStr}.
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {selectedDayTrades.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTrade(t)}
                  className="w-full text-left p-4 rounded-2xl liquid-glass-subtle hover:bg-[var(--glass-bg-hover)] cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-[var(--ink-primary)]">
                        {t.symbol}
                      </span>
                      <span
                        className="text-[10px] font-mono px-2.5 py-0.5 rounded-full font-bold border"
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
                      {t.screenshots.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--accent-cobalt)]">
                          <ImageIcon className="h-3 w-3" />
                          {t.screenshots.length}
                        </span>
                      )}
                    </div>
                    <span
                      className="font-mono font-bold text-sm tabular-nums"
                      style={{
                        color:
                          t.netPnl >= 0 ? "var(--pnl-pos)" : "var(--pnl-neg)",
                      }}
                    >
                      {formatUsd(t.netPnl, true)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[var(--ink-secondary)] mt-2 font-mono tabular-nums">
                    <span>{formatNyTime(t.entryTime)} ET</span>
                    <span>
                      {formatPoints(t.pointsCaptured)} • {formatR(t.rMultiple)}
                    </span>
                  </div>
                  {accountMeta.get(t.accountId) && (
                    <div className="mt-2 flex items-center gap-1.5 text-[10px] min-w-0">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ background: accountMeta.get(t.accountId)!.color }}
                      />
                      <span className="font-semibold text-[var(--ink-secondary)] truncate">
                        {accountMeta.get(t.accountId)!.account.name}
                      </span>
                      <span
                        className={`shrink-0 px-1.5 py-0.5 rounded-full font-mono font-bold border ${statusBadgeClass(
                          accountMeta.get(t.accountId)!.badge.tone
                        )}`}
                      >
                        {accountMeta.get(t.accountId)!.badge.shortLabel}
                      </span>
                    </div>
                  )}
                  {t.notes && (
                    <p className="text-xs text-[var(--ink-secondary)] mt-2 line-clamp-2">
                      {t.notes}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
