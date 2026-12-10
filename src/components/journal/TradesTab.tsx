"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import type { TradeNewsMatch } from "@/lib/economic-news";
import type {
  JournalPlaybook,
  JournalTag,
  JournalTrade,
} from "@/types/journal";
import { formatNyTime, formatPoints, formatR, formatUsd } from "./formatters";
import { LiquidSelect } from "@/components/ui/LiquidSelect";

interface TradesTabProps {
  trades: JournalTrade[];
  playbooks: JournalPlaybook[];
  tags: JournalTag[];
  tradeNewsMatches: Record<string, TradeNewsMatch>;
  onNewTrade: () => void;
  onPreviewTrade: (trade: JournalTrade) => void;
  onEditTrade: (trade: JournalTrade) => void;
  onDeleteTrade: (tradeId: string) => Promise<void>;
}

export function TradesTab({
  trades,
  playbooks,
  tags,
  tradeNewsMatches,
  onNewTrade,
  onPreviewTrade,
  onEditTrade,
  onDeleteTrade,
}: TradesTabProps) {
  const [symbolFilter, setSymbolFilter] = useState("ALL");
  const [sessionFilter, setSessionFilter] = useState("ALL");
  const [directionFilter, setDirectionFilter] = useState("ALL");
  const [search, setSearch] = useState("");

  const playbookMap = useMemo(
    () => new Map(playbooks.map((p) => [p.id, p.name])),
    [playbooks]
  );
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const filtered = useMemo(() => {
    return trades.filter((t) => {
      if (symbolFilter !== "ALL" && t.symbol !== symbolFilter) return false;
      if (sessionFilter !== "ALL" && t.nySession !== sessionFilter) return false;
      if (directionFilter !== "ALL" && t.direction !== directionFilter)
        return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const pb = (playbookMap.get(t.playbookId ?? "") ?? "").toLowerCase();
        const note = (t.notes ?? "").toLowerCase();
        if (
          !t.symbol.toLowerCase().includes(q) &&
          !pb.includes(q) &&
          !note.includes(q)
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
  ]);

  const symbolChips = ["ALL", "MNQ", "NQ", "NAS100", "ES", "MES"];

  return (
    <div className="space-y-5">
      {/* Translucent Filter Pills & Search Bar */}
      <div className="liquid-glass p-4 sm:p-5 space-y-3.5 sm:space-y-4">
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="relative w-full sm:flex-1 sm:min-w-56 sm:max-w-sm">
            <Search className="h-4 w-4 text-[var(--ink-muted)] absolute left-4 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari catatan, simbol, atau playbook..."
              className="liquid-input w-full pl-10 pr-4 py-2.5 rounded-full text-xs placeholder:text-[var(--ink-muted)]"
            />
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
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

            <button
              type="button"
              onClick={onNewTrade}
              className="col-span-2 sm:col-span-1 liquid-cta px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Catat Trade Baru
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {symbolChips.map((sym) => {
            const active = symbolFilter === sym;
            return (
              <button
                key={sym}
                type="button"
                onClick={() => setSymbolFilter(sym)}
                className={`px-4 py-1.5 rounded-full text-xs font-mono font-semibold whitespace-nowrap transition cursor-pointer ${
                  active ? "liquid-cta" : "liquid-pill text-[var(--ink-secondary)]"
                }`}
              >
                {sym === "ALL" ? "Semua Instrumen" : sym}
              </button>
            );
          })}
        </div>
      </div>

      {/* Mobile Liquid Glass Trade Card List */}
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
                </div>

                <div
                  className="font-mono font-extrabold text-base tabular-nums shrink-0"
                  style={{
                    color: t.netPnl >= 0 ? "var(--pnl-pos)" : "var(--pnl-neg)",
                  }}
                >
                  {formatUsd(t.netPnl, true)}
                </div>
              </div>

              {/* Meta Row: Time, Prices, Points, R */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[var(--ink-secondary)]">
                <span>
                  {formatNyTime(t.entryTime)} • {t.nySession.replace("_", " ")}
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
                <th className="py-4 px-4 text-right font-semibold">Net PnL</th>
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
                      <div className="text-[10px] text-[var(--ink-muted)] mt-0.5">
                        {t.nySession.replace("_", " ")}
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
                        {t.exitPrice != null ? t.exitPrice.toFixed(2) : "OPEN"}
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
                                tradeNewsMatches[t.id].event.impact === "High"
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
                          t.netPnl >= 0 ? "var(--pnl-pos)" : "var(--pnl-neg)",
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
    </div>
  );
}
