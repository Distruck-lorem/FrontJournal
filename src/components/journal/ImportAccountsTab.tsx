"use client";
import { AccountManager, type ManagerProps } from "./AccountManager";
import "./accounts.css";

import { useMemo, useState } from "react";
import { CheckCircle2, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import {
  parseBrokerCsv,
  type BrokerPreset,
  type CustomColumnMapping,
} from "@/lib/csv-importers";
import {
  getAccountBadgeMeta,
  isPracticeAccount,
  isRetiredLifecycle,
} from "@/lib/prop-hub";

import { formatNyTime, formatUsd } from "./formatters";
import { journalTime } from "@/lib/journal-time";
import { useJournalTime } from "./JournalTime";
import { fillZones, newFills, type FillZone } from "@/lib/account-fills";
import { LiquidSelect } from "@/components/ui/LiquidSelect";
import { ImportGroupDialog } from "./ImportGroupDialog";
import { MAX_MULTI_TRADES } from "@/lib/multi-trade";
import { importDuplicates, tradeSource } from "@/lib/trade-duplicates";
import { useDragSelection } from "./useDragSelection";

const SAMPLE_TRADOVATE_CSV = `symbol,qty,buyPrice,sellPrice,boughtTimestamp,soldTimestamp,fees
MNQZ6,4,21420.25,21445.25,2026-12-09T14:35:00Z,2026-12-09T14:52:00Z,4.96
MNQZ6,3,21480.00,21465.00,2026-12-09T15:30:00Z,2026-12-09T15:10:00Z,3.72
NQZ6,1,21510.50,21528.50,2026-12-10T14:42:00Z,2026-12-10T14:58:00Z,4.20`;

export function ImportAccountsTab(
  props: ManagerProps & {
    importMode: boolean;
    setImportMode: (value: boolean) => void;
  },
) {
  const { importMode, setImportMode } = props;
  return (
    <div className="am-workspace">
      <div className="fj-picks" role="group" aria-label="Akun dan impor">
        <button
          type="button"
          aria-pressed={!importMode}
          onClick={() => setImportMode(false)}
        >
          Kelola akun
        </button>
        <button
          type="button"
          aria-pressed={importMode}
          onClick={() => setImportMode(true)}
        >
          Import CSV
        </button>
      </div>
      <div hidden={importMode}>
        <AccountManager
          {...props}
          onImport={(id) => {
            props.onAccount(id);
            setImportMode(true);
            window.scrollTo(0, 0);
          }}
        />
      </div>
      <div hidden={!importMode}>
        <CsvImport {...props} />
      </div>
    </div>
  );
}

export function CsvImport(
  props: Pick<
    ManagerProps,
    "accounts" | "trades" | "selectedAccountId" | "onAccount" | "onRefresh"
  > & { embedded?: boolean },
) {
  const { accounts, selectedAccountId, onRefresh } = props;

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !isRetiredLifecycle(a.lifecycleStatus)),
    [accounts],
  );

  // Share the workspace selection, but never infer an import target for a group or retired account.
  const targetAccountId =
    activeAccounts.find((a) => a.id === selectedAccountId)?.id ?? "";
  function setTargetAccountId(id: string) {
    props.onAccount(id);
    setExcluded(null);
    setImportFeedback(null);
  }
  const [preset, setPreset] = useState<BrokerPreset>("AUTO");
  const [csvText, setCsvText] = useState("");
  const report = useJournalTime();
  const [sourceOverrides, setSourceOverrides] = useState<
    Record<string, FillZone>
  >({});
  const zone =
    sourceOverrides[targetAccountId] ?? report.sourceZone(targetAccountId);
  const [excluded, setExcluded] = useState<string[] | null>(null);
  const [grouping, setGrouping] = useState(false);
  const [customMap, setCustomMap] = useState<CustomColumnMapping>({
    symbolCol: "Symbol",
    directionCol: "Side",
    contractsCol: "Qty",
    entryPriceCol: "Entry Price",
    exitPriceCol: "Exit Price",
    entryTimeCol: "Entry Time",
    exitTimeCol: "Exit Time",
    commissionCol: "Commission",
  });
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const parsedPreview = useMemo(() => {
    if (!csvText.trim()) return null;
    const acc = activeAccounts.find((a) => a.id === targetAccountId);
    return parseBrokerCsv(
      csvText,
      preset,
      preset === "CUSTOM" ? customMap : undefined,
      acc?.defaultFeePerSide,
      { zone, accountId: targetAccountId },
    );
  }, [csvText, preset, customMap, targetAccountId, activeAccounts, zone]);

  const isFills = parsedPreview?.detectedPreset === "ACCOUNT_FILLS";
  const previewTime = journalTime(isFills ? zone : "ET");
  const csvDays = useMemo(() => {
    const days = new Map<string, { count: number; cents: number }>();
    if (isFills)
      for (const t of parsedPreview.trades) {
        const key = previewTime.dateKey(t.entryTime);
        const day = days.get(key) ?? { count: 0, cents: 0 };
        day.count++;
        day.cents += Math.round(t.netPnl * 100);
        days.set(key, day);
      }
    return [...days].reverse();
  }, [isFills, parsedPreview, previewTime]);
  const available = useMemo(() => {
    const items = parsedPreview?.trades ?? [];
    if (isFills) return newFills(items, props.trades, targetAccountId);
    const known = new Set(props.trades.map((t) => t.externalHash));
    return items.filter((t) => {
      if (known.has(t.externalHash)) return false;
      known.add(t.externalHash);
      return true;
    });
  }, [parsedPreview, props.trades, targetAccountId, isFills]);
  const suspected = useMemo(
    () => importDuplicates(available, props.trades, targetAccountId),
    [available, props.trades, targetAccountId],
  );
  const excludedHashes = new Set(excluded ?? suspected.keys());
  const selected = available.filter((t) => !excludedHashes.has(t.externalHash));
  const drag = useDragSelection(available, selected, (rows) => {
    const keep = new Set(rows);
    setExcluded(
      available.filter((row) => !keep.has(row)).map((row) => row.externalHash),
    );
  });
  const duplicateCount = (parsedPreview?.trades.length ?? 0) - available.length;
  function updateCsv(text: string) {
    setCsvText(text);
    setExcluded(null);
    setImportFeedback(null);
  }

  function handleFileUpload(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      updateCsv(String(reader.result || ""));
    };
    reader.readAsText(file);
  }

  async function handleCommitImport() {
    if (!selected.length || importing) return;
    const resolvedAccountId = targetAccountId;
    if (!resolvedAccountId) {
      setImportFeedback(
        "Pilih akun aktif untuk menerima transaksi sebelum mengimpor CSV.",
      );
      return;
    }
    setImporting(true);
    setImportFeedback(null);
    try {
      const res = await fetch("/api/trades/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: resolvedAccountId,
          trades: selected,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal import CSV");
      }
      setImportFeedback(
        `Berhasil mengimpor ${data.importedCount} transaksi baru (${data.skippedDuplicateCount + duplicateCount} duplikat dilewati otomatis).`,
      );
      setCsvText("");
      if (isFills && data.importedCount)
        report.rememberSource(resolvedAccountId, zone);
      await onRefresh(resolvedAccountId);
    } catch (err) {
      setImportFeedback(
        err instanceof Error ? err.message : "Gagal mengimpor CSV",
      );
    } finally {
      setImporting(false);
    }
  }

  const presetChips: Array<{ id: BrokerPreset; label: string }> = [
    { id: "AUTO", label: "Auto-Detect" },
    { id: "ACCOUNT_FILLS", label: "Account Fills" },
    { id: "TRADOVATE", label: "Tradovate / Topstep" },
    { id: "NINJATRADER", label: "NinjaTrader 8" },
    { id: "TRADINGVIEW", label: "TradingView" },
    { id: "MT5", label: "MT5" },
    { id: "CUSTOM", label: "Custom" },
  ];

  return (
    <div className="am-import">
      <div
        className={
          props.embedded
            ? "px-4 py-5 sm:px-7 space-y-5"
            : "lg:col-span-7 liquid-glass p-6 sm:p-7 space-y-5"
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="liquid-glass-subtle h-10 w-10 rounded-xl! flex items-center justify-center text-[var(--accent-primary)]">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                Import CSV Otomatis dari Broker
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                Deteksi header otomatis & perlindungan anti-duplikat
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              updateCsv(SAMPLE_TRADOVATE_CSV);
              setPreset("AUTO");
              setImportFeedback(null);
            }}
            className="liquid-pill px-4 py-2 rounded-full text-xs font-semibold text-[var(--accent-primary)] cursor-pointer"
          >
            Coba Contoh CSV Tradovate
          </button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
            Impor ke Akun Trading
          </label>
          <LiquidSelect
            ariaLabel="Impor ke Akun Trading"
            value={targetAccountId}
            onChange={setTargetAccountId}
            disabled={activeAccounts.length === 0}
            placeholder={
              activeAccounts.length
                ? "Pilih akun tujuan impor"
                : "Belum ada akun aktif"
            }
            triggerClassName="liquid-input px-4 py-2.5 rounded-2xl text-xs font-semibold"
            options={activeAccounts.map((a) => ({
              value: a.id,
              label: a.name,
              sublabel: [
                getAccountBadgeMeta(a).label,
                !isPracticeAccount(a) && a.firmName,
              ]
                .filter(Boolean)
                .join(" · "),
            }))}
          />
          {!targetAccountId && (
            <p className="mt-2 text-xs text-[var(--ink-secondary)]">
              {activeAccounts.length
                ? "Pilih akun aktif secara eksplisit. Akun riwayat tidak menerima impor."
                : "Tambahkan akun aktif dari Kelola akun."}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-2">
            Format Platform / Broker
          </label>
          <div className="flex flex-wrap gap-1.5">
            {presetChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setPreset(chip.id);
                  setExcluded(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                  preset === chip.id
                    ? "liquid-cta"
                    : "liquid-pill text-[var(--ink-secondary)]"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex flex-col items-center justify-center p-7 border border-dashed border-[var(--glass-border)] rounded-3xl liquid-glass-subtle hover:bg-[var(--glass-bg-hover)] cursor-pointer transition">
          <div className="liquid-orb h-11 w-11 flex items-center justify-center mb-2.5">
            <Upload className="h-5 w-5 text-white" />
          </div>
          <span className="text-xs font-bold text-[var(--ink-primary)]">
            Klik untuk memilih file .CSV dari komputer
          </span>
          <span className="text-[11px] text-[var(--ink-muted)] mt-1">
            Atau tempel langsung isi teks CSV pada kotak di bawah
          </span>
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileUpload(f);
              e.target.value = "";
            }}
          />
        </label>

        <textarea
          rows={4}
          value={csvText}
          onChange={(e) => updateCsv(e.target.value)}
          placeholder="symbol,qty,buyPrice,sellPrice,boughtTimestamp,soldTimestamp,fees..."
          className="liquid-input w-full px-4 py-3 rounded-2xl text-xs font-mono placeholder:text-[var(--ink-muted)]"
        />

        {preset === "CUSTOM" && parsedPreview && (
          <div className="liquid-glass-subtle p-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(
              [
                ["symbolCol", "Kolom Symbol"],
                ["directionCol", "Kolom Side/Arah"],
                ["contractsCol", "Kolom Qty"],
                ["entryPriceCol", "Kolom Entry Price"],
                ["exitPriceCol", "Kolom Exit Price"],
                ["entryTimeCol", "Kolom Waktu Entry"],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                  {label}
                </label>
                <select
                  value={customMap[field] ?? ""}
                  onChange={(e) =>
                    setCustomMap((prev) => ({
                      ...prev,
                      [field]: e.target.value,
                    }))
                  }
                  className="liquid-input w-full px-2.5 py-1.5 rounded-xl text-xs"
                >
                  {parsedPreview.headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {parsedPreview && (
          <div className="liquid-glass-subtle p-5 space-y-3">
            {isFills && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold">Account Fills</h3>
                    <p className="text-xs text-[var(--ink-secondary)]">
                      Pilih zona waktu yang dipakai platform saat ekspor.
                      Tanggal di bawah mengikuti jam entry di CSV.
                    </p>
                  </div>
                  <select
                    aria-label="Zona waktu CSV"
                    className="liquid-input rounded-xl text-xs px-3 py-2"
                    value={zone}
                    onChange={(event) => {
                      setSourceOverrides({
                        ...sourceOverrides,
                        [targetAccountId]: event.target.value as FillZone,
                      });
                      setExcluded(null);
                    }}
                  >
                    {Object.entries(fillZones).map(([key, label]) => (
                      <option key={key} value={key}>
                        {key} · {label}
                      </option>
                    ))}
                  </select>
                </div>
                {csvDays.length > 0 && (
                  <div className="space-y-2 text-xs">
                    <p>Seluruh CSV · {zone} · termasuk trade yang sudah ada</p>
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {csvDays.map(([date, day]) => (
                        <div
                          key={date}
                          className="liquid-glass-subtle shrink-0 rounded-xl! px-3 py-2"
                        >
                          <span className="text-[var(--ink-secondary)]">
                            {date} · {day.count} trade
                          </span>
                          <strong className="block mt-1 tabular-nums">
                            {formatUsd(day.cents / 100, true)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {parsedPreview.errors.map((error) => (
                  <p
                    key={error}
                    role="alert"
                    className="text-xs text-[var(--pnl-neg)]"
                  >
                    {error}
                  </p>
                ))}
              </>
            )}
            {duplicateCount > 0 && (
              <p className="text-xs text-[var(--ink-secondary)]">
                {duplicateCount} trade sudah tercatat atau berulang di file dan
                dilewati.
              </p>
            )}
            {!!suspected.size && (
              <div className="ig-detected">
                <b>{suspected.size} kemungkinan duplikat</b>
                <p>
                  Awalnya tidak dicentang. Periksa zona waktu dan bandingkan
                  dengan jurnal. Centang hanya jika memang trade berbeda.
                </p>
                <button type="button" onClick={() => setExcluded(null)}>
                  Pilih hanya yang baru
                </button>
              </div>
            )}
            {available.length > 0 && (
              <>
                <div className="flex flex-wrap justify-between items-center gap-2 border-y border-[var(--glass-border-subtle)] py-3 text-xs">
                  <button
                    type="button"
                    className="liquid-pill px-3 py-1.5 rounded-full cursor-pointer"
                    onClick={() =>
                      setExcluded(
                        selected.length
                          ? available.map((t) => t.externalHash)
                          : [],
                      )
                    }
                  >
                    {selected.length
                      ? "Kosongkan pilihan"
                      : suspected.size
                        ? "Pilih semua termasuk dugaan duplikat"
                        : "Pilih semua"}
                  </button>
                  <span>
                    {selected.length} dipilih · Biaya{" "}
                    {formatUsd(
                      selected.reduce((sum, t) => sum + t.commissions, 0),
                    )}
                  </span>
                  <strong className="fj-net-amount text-base">
                    Net{" "}
                    {formatUsd(
                      selected.reduce((sum, t) => sum + t.netPnl, 0),
                      true,
                    )}
                  </strong>
                </div>
                <div
                  {...drag}
                  className="ig-pick-list max-h-72 overflow-auto divide-y divide-[var(--glass-border-subtle)] text-xs tabular-nums"
                >
                  {available.map((t, i) => (
                    <label
                      data-pick={i}
                      key={t.externalHash}
                      className="flex items-center gap-3 py-2.5 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={!excludedHashes.has(t.externalHash)}
                        onChange={(e) =>
                          setExcluded(
                            e.target.checked
                              ? [...excludedHashes].filter(
                                  (id) => id !== t.externalHash,
                                )
                              : [...excludedHashes, t.externalHash],
                          )
                        }
                      />
                      <span className="flex flex-1 flex-wrap items-center gap-x-4 gap-y-1">
                        <b>
                          {t.symbol} · {t.direction} ×{t.contracts}
                        </b>
                        <span>
                          {t.entryPrice} → {t.exitPrice}
                        </span>
                        <span className="text-[var(--ink-secondary)]">
                          {previewTime.formatTime(t.entryTime)}
                          {t.exitTime &&
                            " → " + previewTime.formatTime(t.exitTime)}{" "}
                          {previewTime.zone}
                          {previewTime.zone !== "ET" && (
                            <small className="block">
                              Entry {formatNyTime(t.entryTime)} ET
                            </small>
                          )}
                        </span>
                        {suspected.has(t.externalHash) && (
                          <small className="ig-flag">
                            {suspected.get(t.externalHash)!.reason} · Jurnal{" "}
                            {tradeSource(suspected.get(t.externalHash)!.b)} ·{" "}
                            {previewTime.formatTime(
                              suspected.get(t.externalHash)!.b.entryTime,
                            )}{" "}
                            {previewTime.zone} ·{" "}
                            {formatUsd(
                              suspected.get(t.externalHash)!.b.netPnl,
                              true,
                            )}
                          </small>
                        )}
                      </span>
                      <strong className="fj-net-amount">
                        {formatUsd(t.netPnl, true)}
                      </strong>
                    </label>
                  ))}
                </div>
              </>
            )}
            {available.length > 1 && (
              <div className="ig-bar">
                <span>
                  {!targetAccountId
                    ? "Pilih akun tujuan dahulu."
                    : selected.length > MAX_MULTI_TRADES
                      ? `Pilih maksimal ${MAX_MULTI_TRADES} entry untuk satu grup.`
                      : "Klik atau seret untuk memilih minimal 2 trade dengan satu alasan dan screenshot."}
                </span>
                <button
                  type="button"
                  disabled={
                    !targetAccountId ||
                    importing ||
                    selected.length < 2 ||
                    selected.length > MAX_MULTI_TRADES
                  }
                  onClick={() => setGrouping(true)}
                >
                  Gabungkan jadi Multi Trade
                </button>
              </div>
            )}
            {grouping && (
              <ImportGroupDialog
                mode="new"
                sourceTime={previewTime}
                rows={selected}
                accountId={targetAccountId}
                name={
                  accounts.find((a) => a.id === targetAccountId)?.name ?? ""
                }
                close={() => setGrouping(false)}
                saved={async () => {
                  const count = selected.length;
                  setGrouping(false);
                  setExcluded(available.map((t) => t.externalHash));
                  if (available.length === count) setCsvText("");
                  setImportFeedback(
                    `${count} entry tersimpan dalam satu Multi Trade.`,
                  );
                  if (isFills) report.rememberSource(targetAccountId, zone);
                  await onRefresh(targetAccountId);
                }}
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--ink-secondary)]">
                Format Terdeteksi:{" "}
                <strong className="font-mono text-[var(--accent-cobalt)]">
                  {isFills ? "Account Fills" : parsedPreview.detectedPreset}
                </strong>{" "}
                • Valid:{" "}
                <strong style={{ color: "var(--pnl-pos)" }}>
                  {parsedPreview.trades.length} trade
                </strong>
              </span>
              <button
                type="button"
                disabled={
                  importing || selected.length === 0 || !targetAccountId
                }
                onClick={() => void handleCommitImport()}
                className="liquid-cta px-5 py-2.5 rounded-full font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Simpan {selected.length} Trade ke Cloud
              </button>
            </div>
          </div>
        )}

        {importFeedback && (
          <div
            className="p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2"
            style={{
              background: "var(--pnl-pos-bg)",
              borderColor: "var(--pnl-pos-border)",
              color: "var(--pnl-pos)",
            }}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {importFeedback}
          </div>
        )}
      </div>
    </div>
  );
}
