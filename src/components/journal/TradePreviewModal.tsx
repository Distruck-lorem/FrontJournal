"use client";

import { useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  Image as ImageIcon,
  Maximize2,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { getInstrumentSpec } from "@/lib/futures-specs";
import { round2, round4 } from "@/lib/futures-math";
import type { TradeNewsMatch } from "@/lib/economic-news";
import type {
  JournalPlaybook,
  JournalTag,
  JournalTrade,
} from "@/types/journal";
import { formatNyTime, formatPoints, formatR, formatUsd } from "./formatters";
import { useJournalTime } from "./JournalTime";
import { TakeawayContent } from "./TakeawayPhotos";

interface TradePreviewModalProps {
  trade: JournalTrade | null;
  playbooks: JournalPlaybook[];
  tags: JournalTag[];
  newsMatch: TradeNewsMatch | null;
  onClose: () => void;
  onReview: (trade: JournalTrade) => void;
  onEdit: (trade: JournalTrade) => void;
  onDelete: (tradeId: string) => Promise<void>;
}

export function TradePreviewModal({
  trade,
  playbooks,
  tags,
  newsMatch,
  onClose,
  onReview,
  onEdit,
  onDelete,
}: TradePreviewModalProps) {
  const { zone, formatTime } = useJournalTime();
  const [zoomedImg, setZoomedImg] = useState<{
    url: string;
    stage: string;
  } | null>(null);

  const playbook = useMemo(
    () => playbooks.find((p) => p.id === trade?.playbookId) ?? null,
    [playbooks, trade?.playbookId]
  );

  const resolvedTags = useMemo(() => {
    if (!trade) return [];
    const byId = new Map(tags.map((t) => [t.id, t]));
    return trade.tagIds
      .map((id) => byId.get(id))
      .filter((t): t is JournalTag => Boolean(t));
  }, [tags, trade]);

  if (!trade) return null;

  const spec = getInstrumentSpec(trade.symbol);
  const slPts =
    trade.stopLoss != null && trade.entryPrice != null
      ? round4(Math.abs(trade.entryPrice - trade.stopLoss))
      : null;
  const slTicks =
    slPts != null && spec.tickSize > 0 ? round2(slPts / spec.tickSize) : null;

  const tpPts =
    trade.takeProfit != null && trade.entryPrice != null
      ? round4(Math.abs(trade.takeProfit - trade.entryPrice))
      : null;
  const tpTicks =
    tpPts != null && spec.tickSize > 0 ? round2(tpPts / spec.tickSize) : null;

  const localEntryStr = new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(trade.entryTime));

  const localExitStr = trade.exitTime
    ? new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(trade.exitTime))
    : null;

  return (
    <>
      <div
        onClick={onClose}
        className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center p-2 sm:p-4"
      >
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.stopPropagation()}
          className="liquid-modal w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden"
        >
          {/* Deep Refractive Preview Header */}
          <div className="shrink-0 liquid-glass-deep! rounded-none! border-x-0! border-t-0! px-4 sm:px-7 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xl font-extrabold font-mono tracking-tight text-white">
                  {trade.symbol}
                </span>
                {trade.status !== "OPEN" && (
                  <button
                    type="button"
                    onClick={() => onReview(trade)}
                    className="liquid-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold cursor-pointer text-[var(--accent-primary)]"
                  >
                    <Sparkles size={14} /> AI Review
                  </button>
                )}
                <span
                  className={`px-3 py-0.5 rounded-full text-xs font-mono font-bold border ${
                    trade.direction === "LONG"
                      ? "bg-emerald-400/20 border-emerald-300/40 text-emerald-200"
                      : "bg-rose-500/25 border-rose-300/40 text-rose-200"
                  }`}
                >
                  {trade.direction} ×{trade.contracts}
                </span>
                {trade.setupGrade && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-xs font-mono font-bold text-white">
                    Grade {trade.setupGrade}
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-white/12 border border-white/20 text-[11px] font-mono text-teal-100">
                  {trade.nySession.replace("_", " ")}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-white/75 font-mono">
                <Clock className="h-3.5 w-3.5 text-teal-300" />
                <span>{localEntryStr} WIB</span>
                <span>•</span>
                <span>{formatTime(trade.entryTime)} {zone}
                  {zone !== "ET" && <small className="block">{formatNyTime(trade.entryTime)} ET</small>}
                </span>
                {localExitStr && (
                  <>
                    <span>→</span>
                    <span>Exit {localExitStr}</span>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10">
              <div className="text-left sm:text-right">
                <div className="text-[10px] uppercase tracking-wider text-white/65">
                  Net PnL
                </div>
                <div
                  className={`text-xl sm:text-2xl font-extrabold font-mono tabular-nums ${
                    trade.netPnl >= 0 ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {formatUsd(trade.netPnl, true)}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-9 w-9 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer transition"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-7 space-y-4 sm:space-y-5">
            {newsMatch && (
              <div
                className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                  newsMatch.event.impact === "High"
                    ? "bg-rose-500/15 border-rose-400/40 text-rose-300"
                    : "bg-amber-500/15 border-amber-400/40 text-amber-300"
                }`}
              >
                <div className="flex items-center gap-2 font-bold">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      newsMatch.event.impact === "High"
                        ? "bg-rose-500"
                        : "bg-amber-400"
                    }`}
                  />
                  <span>
                    News Overlay ({newsMatch.event.impact === "High" ? "USD Red Folder" : "USD Orange Folder"}):{" "}
                    {newsMatch.badgeText}
                  </span>
                </div>
                <span className="font-mono text-[11px] opacity-85">
                  Rilis {formatTime(newsMatch.event.eventTime)} {zone}
                </span>
              </div>
            )}

            {/* Execution & Levels Grid */}
            {trade.entryPrice === null ? (
              <p className="liquid-glass-subtle p-4 text-sm">
                Multi Trade · P&L bersih dicatat langsung. Harga, poin, dan rincian komisi tidak tersedia.
              </p>
            ) : <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="liquid-glass-subtle p-3.5">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Entry Price
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-[var(--ink-primary)] mt-0.5">
                  {trade.entryPrice.toFixed(2)}
                </div>
              </div>

              <div className="liquid-glass-subtle p-3.5">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Exit Price
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-[var(--ink-primary)] mt-0.5">
                  {trade.exitPrice != null
                    ? trade.exitPrice.toFixed(2)
                    : "OPEN"}
                </div>
              </div>

              <div className="liquid-glass-subtle p-3.5">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Stop Loss
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-[var(--ink-primary)] mt-0.5">
                  {trade.stopLoss != null ? trade.stopLoss.toFixed(2) : "—"}
                </div>
                {slPts != null && (
                  <div className="text-[10px] font-mono text-[var(--ink-secondary)] mt-0.5">
                    {slPts} pt ({slTicks} tks)
                  </div>
                )}
              </div>

              <div className="liquid-glass-subtle p-3.5">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Take Profit
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-[var(--ink-primary)] mt-0.5">
                  {trade.takeProfit != null ? trade.takeProfit.toFixed(2) : "—"}
                </div>
                {tpPts != null && (
                  <div className="text-[10px] font-mono text-[var(--ink-secondary)] mt-0.5">
                    {tpPts} pt ({tpTicks} tks)
                  </div>
                )}
              </div>
            </div>

            {/* Performance Breakdown Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="liquid-glass-subtle p-3.5">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Points / Ticks
                </div>
                <div
                  className="text-sm font-bold font-mono tabular-nums mt-0.5"
                  style={{
                    color:
                      trade.pointsCaptured >= 0
                        ? "var(--pnl-pos)"
                        : "var(--pnl-neg)",
                  }}
                >
                  {formatPoints(trade.pointsCaptured)} ({trade.ticksCaptured} tks)
                </div>
              </div>

              <div className="liquid-glass-subtle p-3.5">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  R-Multiple
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-[var(--accent-cobalt)] mt-0.5">
                  {formatR(trade.rMultiple)}
                </div>
              </div>

              <div className="liquid-glass-subtle p-3.5">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Gross PnL / Fee
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-[var(--ink-primary)] mt-0.5">
                  {formatUsd(trade.grossPnl, true)} /{" "}
                  <span className="text-[var(--ink-muted)]">
                    -{formatUsd(trade.commissions)}
                  </span>
                </div>
              </div>

              <div className="liquid-glass-subtle p-3.5">
                <div className="text-[11px] text-[var(--ink-muted)]">
                  Risiko Awal ($)
                </div>
                <div className="text-sm font-bold font-mono tabular-nums text-[var(--warn-text)] mt-0.5">
                  {trade.initialRiskUsd != null
                    ? formatUsd(trade.initialRiskUsd)
                    : "—"}
                </div>
              </div>
            </div>

            </>}
            {/* Playbook, Discipline & Tags */}
            <div className="liquid-glass-subtle p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                  <BookOpen className="h-4 w-4 text-[var(--accent-primary)]" />
                  {playbook ? playbook.name : "Tanpa Playbook Khusus"}
                </div>
                <div className="flex items-center gap-2">
                  {trade.emotionState && (
                    <span className="liquid-pill px-3 py-1 rounded-full text-[11px] font-semibold">
                      Emosi: {trade.emotionState}
                    </span>
                  )}
                  {trade.followedPlan ? (
                    <span
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold border"
                      style={{
                        background: "var(--pnl-pos-bg)",
                        borderColor: "var(--pnl-pos-border)",
                        color: "var(--pnl-pos)",
                      }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Sesuai Plan
                    </span>
                  ) : (
                    <span
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold border"
                      style={{
                        background: "var(--pnl-neg-bg)",
                        borderColor: "var(--pnl-neg-border)",
                        color: "var(--pnl-neg)",
                      }}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Melanggar Plan
                    </span>
                  )}
                </div>
              </div>

              {trade.checkedRules && trade.checkedRules.length > 0 && (
                <div className="pt-2 border-t border-[var(--glass-border-subtle)] space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
                    Checklist Terpenuhi:
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {trade.checkedRules.map((rule) => (
                      <span
                        key={rule}
                        className="liquid-pill px-2.5 py-1 rounded-full text-[11px] text-[var(--ink-secondary)]"
                      >
                        ✓ {rule}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {resolvedTags.length > 0 && (
                <div className="pt-2 border-t border-[var(--glass-border-subtle)] flex flex-wrap gap-1.5">
                  {resolvedTags.map((tg) => (
                    <span
                      key={tg.id}
                      className="liquid-pill px-3 py-1 rounded-full text-xs font-semibold"
                    >
                      <span
                        className="inline-block w-2 h-2 rounded-full mr-1.5"
                        style={{ backgroundColor: tg.color, filter: "grayscale(1)" }}
                      />
                      {tg.label}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {trade.importantTakeaway && (
              <div className="liquid-glass-subtle p-5">
                <h3 className="text-sm font-semibold fj-net-amount w-fit">Important Takeaways</h3>
                <TakeawayContent photos={trade.takeawayPhotos ?? []}>
                  <p className="mt-2 text-sm whitespace-pre-wrap wrap-anywhere">
                    {trade.takeawayNote?.trim() || (trade.notes?.trim() ? "Ditandai dengan catatan evaluasi di bawah." : "Trade ini ditandai untuk ditinjau kembali.")}
                  </p>
                </TakeawayContent>
              </div>
            )}
            {/* Trade Notes */}
            <div className="liquid-glass-subtle p-5">
              <div className="text-xs font-bold text-[var(--ink-primary)] mb-1.5">
                Catatan Evaluasi & Narasi Market
              </div>
              <p className="text-sm text-[var(--ink-secondary)] whitespace-pre-wrap leading-relaxed">
                {trade.notes?.trim()
                  ? trade.notes
                  : "Belum ada catatan tertulis untuk transaksi ini."}
              </p>
            </div>

            {/* Chart Screenshots Gallery */}
            <div className="liquid-glass-subtle p-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                <ImageIcon className="h-4 w-4 text-[var(--accent-primary)]" />
                Screenshot Chart ({trade.screenshots.length})
              </div>

              {trade.screenshots.length === 0 ? (
                <div className="text-xs text-[var(--ink-muted)] py-6 text-center border border-dashed border-[var(--glass-border-subtle)] rounded-2xl">
                  Belum ada screenshot chart dilampirkan. Klik{" "}
                  <strong>Edit Transaksi</strong> lalu tekan{" "}
                  <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono">
                    Ctrl+V
                  </kbd>{" "}
                  untuk menempel chart.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {trade.screenshots.map((sc) => (
                    <div
                      key={sc.id}
                      className="liquid-glass-subtle overflow-hidden group"
                    >
                      {sc.url ? (
                        <button
                          type="button"
                          onClick={() =>
                            setZoomedImg({ url: sc.url!, stage: sc.stage })
                          }
                          className="relative block w-full cursor-pointer overflow-hidden"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={sc.url}
                            alt={sc.stage}
                            className="h-44 w-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                          />
                          <span className="absolute right-2.5 bottom-2.5 h-8 w-8 rounded-full bg-black/60 text-white inline-flex items-center justify-center backdrop-blur-md">
                            <Maximize2 className="h-3.5 w-3.5" />
                          </span>
                        </button>
                      ) : (
                        <div className="h-44 flex items-center justify-center text-xs text-[var(--ink-muted)]">
                          {sc.storageKey}
                        </div>
                      )}
                      <div className="px-3.5 py-2 flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-[var(--accent-primary)]">
                          {sc.stage}
                        </span>
                        {sc.caption && (
                          <span className="text-[var(--ink-secondary)] truncate">
                            {sc.caption}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="sticky bottom-0 z-10 px-6 sm:px-7 py-4 border-t border-[var(--glass-border-subtle)] bg-[var(--glass-modal-bg)] backdrop-blur-xl flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={async () => {
                await onDelete(trade.id);
                onClose();
              }}
              className="liquid-pill px-4 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              style={{ color: "var(--pnl-neg)" }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Hapus
            </button>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="liquid-pill px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(trade);
                }}
                className="liquid-cta px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Transaksi
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox for Zoomed Screenshot */}
      {zoomedImg && (
        <div
          onClick={() => setZoomedImg(null)}
          className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-lg flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-6xl max-h-[92vh] flex flex-col items-center gap-3"
          >
            <div className="w-full flex items-center justify-between text-white">
              <span className="font-mono text-xs font-bold px-3 py-1 rounded-full bg-white/15 border border-white/25">
                {zoomedImg.stage}
              </span>
              <button
                type="button"
                onClick={() => setZoomedImg(null)}
                className="h-9 w-9 rounded-full bg-white/15 border border-white/25 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={zoomedImg.url}
              alt={zoomedImg.stage}
              className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl border border-white/20"
            />
          </div>
        </div>
      )}
    </>
  );
}
