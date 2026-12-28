"use client";

import { useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  CalendarClock,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import type {
  EconomicNewsItem,
  WeeklyNewsDigest,
} from "@/lib/economic-news";
import {
  formatTypableEtDateTime,
  parseFlexibleTradeTime,
} from "@/lib/price-input";

interface WeeklyNewsDrawerProps {
  open: boolean;
  onClose: () => void;
  digest: WeeklyNewsDigest;
  lastSyncedAt: string | null;
  syncWarning: string | null;
  syncing: boolean;
  onSyncNow: () => Promise<void>;
  onAddManual: (payload: {
    title: string;
    impact: "High" | "Medium";
    eventTime: string;
    forecast?: string;
    previous?: string;
  }) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  browserNotifEnabled: boolean;
  onToggleBrowserNotif: () => Promise<void>;
}

function formatEtTimeShort(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

function formatLocalTimeShort(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

function formatDayHeader(iso: string): string {
  const d = new Date(iso);
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "America/New_York",
    weekday: "long",
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function WeeklyNewsDrawer({
  open,
  onClose,
  digest,
  lastSyncedAt,
  syncWarning,
  syncing,
  onSyncNow,
  onAddManual,
  onDeleteEvent,
  browserNotifEnabled,
  onToggleBrowserNotif,
}: WeeklyNewsDrawerProps) {
  const [impactFilter, setImpactFilter] = useState<"ALL" | "High" | "Medium">(
    "ALL"
  );
  const [showManualForm, setShowManualForm] = useState(false);
  const [title, setTitle] = useState("");
  const [impact, setImpact] = useState<"High" | "Medium">("High");
  const [timeEtText, setTimeEtText] = useState(() =>
    formatTypableEtDateTime()
  );
  const [forecast, setForecast] = useState("");
  const [previous, setPrevious] = useState("");
  const [savingManual, setSavingManual] = useState(false);
  const [manualErr, setManualErr] = useState<string | null>(null);

  const groupedByDay = useMemo(() => {
    const filtered = digest.weekEvents.filter((ev) =>
      impactFilter === "ALL" ? true : ev.impact === impactFilter
    );
    const map = new Map<
      string,
      { dayLabel: string; items: EconomicNewsItem[] }
    >();
    for (const ev of filtered) {
      const nyDay = new Intl.DateTimeFormat("en-CA", {
        timeZone: "America/New_York",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date(ev.eventTime));
      if (!map.has(nyDay)) {
        map.set(nyDay, { dayLabel: formatDayHeader(ev.eventTime), items: [] });
      }
      map.get(nyDay)!.items.push(ev);
    }
    return Array.from(map.entries());
  }, [digest.weekEvents, impactFilter]);

  async function handleSaveManual(e: React.FormEvent) {
    e.preventDefault();
    setManualErr(null);
    const dt = parseFlexibleTradeTime(timeEtText, new Date(), "ET");
    if (!title.trim() || !dt) {
      setManualErr(
        "Isi judul berita dan waktu ET valid (contoh: 10/12/2026 08:30)."
      );
      return;
    }
    setSavingManual(true);
    try {
      await onAddManual({
        title: title.trim(),
        impact,
        eventTime: dt.toISOString(),
        forecast: forecast.trim() || undefined,
        previous: previous.trim() || undefined,
      });
      setTitle("");
      setForecast("");
      setPrevious("");
      setShowManualForm(false);
    } finally {
      setSavingManual(false);
    }
  }

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-end p-3 sm:p-5"
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="liquid-modal w-full max-w-xl h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Deep Refractive Header */}
        <div className="shrink-0 liquid-glass-deep! rounded-none! border-x-0! border-t-0! px-6 py-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="liquid-orb h-10 w-10 flex items-center justify-center shrink-0">
              <BellRing className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-[-0.02em] text-white">
                Weekly USD News (ForexFactory)
              </h2>
              <p className="text-xs text-white/75 mt-0.5">
                Khusus USD • {digest.redCount} Red Folder & {digest.orangeCount}{" "}
                Orange Folder minggu ini
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Action & Notification Controls */}
        <div className="px-6 py-3.5 border-b border-[var(--glass-border-subtle)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(
              [
                ["ALL", `Semua (${digest.weekEvents.length})`],
                ["High", `Red (${digest.redCount})`],
                ["Medium", `Orange (${digest.orangeCount})`],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setImpactFilter(val)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                  impactFilter === val
                    ? "liquid-cta"
                    : "liquid-pill text-[var(--ink-secondary)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onToggleBrowserNotif()}
              className={`px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                browserNotifEnabled
                  ? "bg-emerald-500/20 border border-emerald-400/40 text-emerald-300"
                  : "liquid-pill text-[var(--ink-secondary)]"
              }`}
              title="Aktifkan notifikasi browser untuk list weekly & 15 menit sebelum Red News"
            >
              <Bell className="h-3.5 w-3.5" />
              {browserNotifEnabled ? "Notif Aktif" : "Aktifkan Notif"}
            </button>

            <button
              type="button"
              disabled={syncing}
              onClick={() => void onSyncNow()}
              className="liquid-pill px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
              />
              Sync
            </button>

            <button
              type="button"
              onClick={() => setShowManualForm((v) => !v)}
              className="liquid-pill px-2.5 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              title="Tambah berita historis manual"
            >
              <Plus className="h-3.5 w-3.5" />
              Manual
            </button>
          </div>
        </div>

        {/* Scrollable Weekly List */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {syncWarning && (
            <div
              className="p-3 rounded-2xl border text-[11px] font-medium"
              style={{
                background: "var(--warn-bg)",
                borderColor: "var(--warn-border)",
                color: "var(--warn-text)",
              }}
            >
              {syncWarning}
            </div>
          )}

          {showManualForm && (
            <form
              onSubmit={handleSaveManual}
              className="liquid-glass-subtle p-4 space-y-3"
            >
              <div className="text-xs font-bold text-[var(--ink-primary)]">
                + Tambah Berita USD Manual (Untuk Trade Historis / Custom)
              </div>
              {manualErr && (
                <div className="text-[11px]" style={{ color: "var(--pnl-neg)" }}>
                  {manualErr}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="Nama news (mis: CPI m/m / FOMC)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="sm:col-span-2 liquid-input px-3 py-2 rounded-xl text-xs"
                />
                <select
                  value={impact}
                  onChange={(e) =>
                    setImpact(e.target.value as "High" | "Medium")
                  }
                  className="liquid-input px-3 py-2 rounded-xl text-xs"
                >
                  <option value="High">Red Folder (High)</option>
                  <option value="Medium">Orange Folder (Medium)</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  required
                  placeholder="DD/MM/YYYY HH:mm (ET)"
                  value={timeEtText}
                  onChange={(e) => setTimeEtText(e.target.value)}
                  className="liquid-input px-3 py-2 rounded-xl text-xs font-mono"
                />
                <input
                  type="text"
                  placeholder="Forecast (opsional)"
                  value={forecast}
                  onChange={(e) => setForecast(e.target.value)}
                  className="liquid-input px-3 py-2 rounded-xl text-xs font-mono"
                />
                <input
                  type="text"
                  placeholder="Previous (opsional)"
                  value={previous}
                  onChange={(e) => setPrevious(e.target.value)}
                  className="liquid-input px-3 py-2 rounded-xl text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={savingManual}
                className="liquid-cta px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingManual && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simpan ke Kalender Ekonomi
              </button>
            </form>
          )}

          {groupedByDay.length === 0 ? (
            <div className="liquid-glass-subtle p-10 text-center text-xs text-[var(--ink-muted)]">
              Belum ada jadwal USD Red/Orange Folder untuk filter ini. Klik{" "}
              <strong>Sync</strong> untuk menarik jadwal terbaru ForexFactory.
            </div>
          ) : (
            groupedByDay.map(([nyDay, group]) => (
              <div key={nyDay} className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-primary)] uppercase tracking-wider pt-1">
                  <CalendarClock className="h-3.5 w-3.5" />
                  {group.dayLabel}
                </div>

                <div className="space-y-2">
                  {group.items.map((ev) => {
                    const isHigh = ev.impact === "High";
                    const isPast =
                      new Date(ev.eventTime).getTime() < Date.now();
                    return (
                      <div
                        key={ev.id}
                        className={`liquid-glass-subtle p-3.5 flex items-center justify-between gap-3 ${
                          isPast ? "opacity-65" : ""
                        }`}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span
                            className={`mt-1 h-3 w-3 rounded-full shrink-0 ${
                              isHigh
                                ? "bg-rose-500 shadow-[0_0_10px_rgba(210,210,210,0.2)]"
                                : "bg-amber-400 shadow-[0_0_10px_rgba(210,210,210,0.2)]"
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-[var(--ink-primary)] truncate">
                                {ev.title}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase ${
                                  isHigh
                                    ? "bg-rose-500/20 text-rose-400 border border-rose-400/35"
                                    : "bg-amber-500/20 text-amber-400 border border-amber-400/35"
                                }`}
                              >
                                {isHigh ? "RED" : "ORANGE"}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-[var(--ink-secondary)] mt-0.5">
                              {formatEtTimeShort(ev.eventTime)} ET •{" "}
                              {formatLocalTimeShort(ev.eventTime)} Lokal
                              {(ev.forecast || ev.previous) && (
                                <span className="text-[var(--ink-muted)]">
                                  {" "}
                                  | Fcst: {ev.forecast || "—"} • Prev:{" "}
                                  {ev.previous || "—"}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {ev.source === "manual" && (
                          <button
                            type="button"
                            onClick={() => void onDeleteEvent(ev.id)}
                            className="p-1.5 rounded-full text-rose-400 hover:bg-rose-500/15 cursor-pointer shrink-0"
                            title="Hapus event manual"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Sync Metadata */}
        <div className="px-6 py-3 border-t border-[var(--glass-border-subtle)] text-[11px] font-mono text-[var(--ink-muted)] flex items-center justify-between">
          <span>Sumber: ForexFactory (USD Red & Orange)</span>
          <span>
            {lastSyncedAt
              ? `Sync: ${formatLocalTimeShort(lastSyncedAt)}`
              : "Belum tersinkron"}
          </span>
        </div>
      </div>
    </div>
  );
}
