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

import { formatUsd } from "./formatters";
import { LiquidSelect } from "@/components/ui/LiquidSelect";

const SAMPLE_TRADOVATE_CSV = `symbol,qty,buyPrice,sellPrice,boughtTimestamp,soldTimestamp,fees
MNQZ6,4,21420.25,21445.25,2026-12-09T14:35:00Z,2026-12-09T14:52:00Z,4.96
MNQZ6,3,21480.00,21465.00,2026-12-09T15:30:00Z,2026-12-09T15:10:00Z,3.72
NQZ6,1,21510.50,21528.50,2026-12-10T14:42:00Z,2026-12-10T14:58:00Z,4.20`;

export function ImportAccountsTab(
  props: ManagerProps & { importMode: boolean; setImportMode: (value: boolean) => void },
) {
  const { accounts, selectedAccountId, onRefresh } = props;
  const { importMode, setImportMode } = props;
  const activeAccounts = useMemo(
    () => accounts.filter((a) => !isRetiredLifecycle(a.lifecycleStatus)),
    [accounts],
  );

  // Share the workspace selection, but never infer an import target for a group or retired account.
  const targetAccountId =
    activeAccounts.find((a) => a.id === selectedAccountId)?.id ?? "";
  function setTargetAccountId(id: string) {
    props.onAccount(id);
    setImportFeedback(null);
  }
  const [preset, setPreset] = useState<BrokerPreset>("AUTO");
  const [csvText, setCsvText] = useState("");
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
    );
  }, [csvText, preset, customMap, targetAccountId, activeAccounts]);

  function handleFileUpload(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      setCsvText(String(reader.result || ""));
      setImportFeedback(null);
    };
    reader.readAsText(file);
  }

  async function handleCommitImport() {
    if (!parsedPreview || parsedPreview.trades.length === 0) return;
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
          trades: parsedPreview.trades,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal import CSV");
      }
      setImportFeedback(
        `Berhasil mengimpor ${data.importedCount} transaksi baru (${data.skippedDuplicateCount} duplikat dilewati otomatis).`,
      );
      setCsvText("");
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
    { id: "TRADOVATE", label: "Tradovate / Topstep" },
    { id: "NINJATRADER", label: "NinjaTrader 8" },
    { id: "TRADINGVIEW", label: "TradingView" },
    { id: "MT5", label: "MT5" },
    { id: "CUSTOM", label: "Custom" },
  ];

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
            setTargetAccountId(id);
            setImportFeedback(null);
            setImportMode(true);
            window.scrollTo(0, 0);
          }}
        />
      </div>
      <div hidden={!importMode} className="am-import">
        <div className="lg:col-span-7 liquid-glass p-6 sm:p-7 space-y-5">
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
                setCsvText(SAMPLE_TRADOVATE_CSV);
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
                  onClick={() => setPreset(chip.id)}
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
              }}
            />
          </label>

          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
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
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--ink-secondary)]">
                  Format Terdeteksi:{" "}
                  <strong className="font-mono text-[var(--accent-cobalt)]">
                    {parsedPreview.detectedPreset}
                  </strong>{" "}
                  • Valid:{" "}
                  <strong style={{ color: "var(--pnl-pos)" }}>
                    {parsedPreview.trades.length} trade
                  </strong>
                </span>
                <button
                  type="button"
                  disabled={
                    importing ||
                    parsedPreview.trades.length === 0 ||
                    !targetAccountId
                  }
                  onClick={() => void handleCommitImport()}
                  className="liquid-cta px-5 py-2.5 rounded-full font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {importing && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Simpan {parsedPreview.trades.length} Trade ke Cloud
                </button>
              </div>

              {parsedPreview.trades.length > 0 && (
                <div className="max-h-48 overflow-y-auto text-xs font-mono tabular-nums divide-y divide-[var(--glass-border-subtle)]">
                  {parsedPreview.trades.slice(0, 12).map((t) => (
                    <div
                      key={t.externalHash}
                      className="py-2 flex items-center justify-between"
                    >
                      <span className="text-[var(--ink-primary)]">
                        <strong>{t.symbol}</strong> {t.direction} ×{t.contracts}{" "}
                        ({t.entryPrice} → {t.exitPrice})
                      </span>
                      <span
                        className="font-bold"
                        style={{
                          color:
                            t.netPnl >= 0 ? "var(--pnl-pos)" : "var(--pnl-neg)",
                        }}
                      >
                        {formatUsd(t.netPnl, true)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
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
    </div>
  );
}
