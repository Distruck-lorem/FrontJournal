"use client";
import { Sections } from "./Sections";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Plus,
  SlidersHorizontal,
  Trash2,
  Upload,
  Wallet,
} from "lucide-react";
import {
  parseBrokerCsv,
  type BrokerPreset,
  type CustomColumnMapping,
} from "@/lib/csv-importers";
import {
  getAccountBadgeMeta,
  isPracticeAccount,
  isRetiredLifecycle,
  normalizeLifecycleStatus,
} from "@/lib/prop-hub";
import type { JournalAccount } from "@/types/journal";
import { formatUsd } from "./formatters";
import { LiquidSelect } from "@/components/ui/LiquidSelect";

interface ImportAccountsTabProps {
  accounts: JournalAccount[];
  activeAccountId: string;
  onRefresh: (accountId?: string) => Promise<void>;
  onCreateAccount: () => void;
  onEditAccount: (acc: JournalAccount) => void;
}

const SAMPLE_TRADOVATE_CSV = `symbol,qty,buyPrice,sellPrice,boughtTimestamp,soldTimestamp,fees
MNQZ6,4,21420.25,21445.25,2026-12-09T14:35:00Z,2026-12-09T14:52:00Z,4.96
MNQZ6,3,21480.00,21465.00,2026-12-09T15:30:00Z,2026-12-09T15:10:00Z,3.72
NQZ6,1,21510.50,21528.50,2026-12-10T14:42:00Z,2026-12-10T14:58:00Z,4.20`;

function accountStatusBadgeClass(
  tone: "cyan" | "emerald" | "teal" | "rose" | "slate" | "violet",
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

export function ImportAccountsTab({
  accounts,
  activeAccountId,
  onRefresh,
  onCreateAccount,
  onEditAccount,
}: ImportAccountsTabProps) {
  const [accountFilter, setAccountFilter] = useState<
    "AVAILABLE" | "BREACHED" | "ALL"
  >("AVAILABLE");

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !isRetiredLifecycle(a.lifecycleStatus)),
    [accounts],
  );

  const breachedAccounts = useMemo(
    () => accounts.filter((a) => a.lifecycleStatus === "BREACHED"),
    [accounts],
  );

  const displayedAccounts = useMemo(() => {
    if (accountFilter === "AVAILABLE") return activeAccounts;
    if (accountFilter === "BREACHED") return breachedAccounts;
    return accounts;
  }, [accountFilter, activeAccounts, breachedAccounts, accounts]);

  const defaultTargetId =
    activeAccountId !== "ALL" &&
    activeAccounts.some((a) => a.id === activeAccountId)
      ? activeAccountId
      : (activeAccounts[0]?.id ?? "");

  const [importAccount, setTargetAccountId] = useState(defaultTargetId);
  const targetAccountId = activeAccounts.some((a) => a.id === importAccount)
    ? importAccount
    : defaultTargetId;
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
    const resolvedAccountId = targetAccountId || activeAccounts[0]?.id;
    if (!resolvedAccountId) {
      setImportFeedback(
        "Belum ada akun aktif. Buat akun baru terlebih dahulu sebelum impor CSV.",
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

  async function handleDeleteAccount(id: string) {
    if (accounts.length <= 1) return;
    await fetch(`/api/accounts?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await onRefresh();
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
    <Sections
      paired
      label="Import CSV"
      panels={[
        {
          label: "Import CSV",
          content: (
            <>
              {" "}
              {/* CSV Importer Wizard */}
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
                    placeholder="Belum ada akun aktif — buat akun baru dulu"
                    triggerClassName="liquid-input px-4 py-2.5 rounded-2xl text-xs font-semibold"
                    options={activeAccounts.map((a) => ({
                      value: a.id,
                      label: a.name,
                      sublabel: isPracticeAccount(a)
                        ? getAccountBadgeMeta(a).label
                        : a.firmName || undefined,
                    }))}
                  />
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
                          activeAccounts.length === 0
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
                              <strong>{t.symbol}</strong> {t.direction} ×
                              {t.contracts} ({t.entryPrice} → {t.exitPrice})
                            </span>
                            <span
                              className="font-bold"
                              style={{
                                color:
                                  t.netPnl >= 0
                                    ? "var(--pnl-pos)"
                                    : "var(--pnl-neg)",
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
            </>
          ),
        },
        {
          label: "Kelola akun",
          content: (
            <>
              {" "}
              {/* Layered Multi-Account & Customizable Rules Manager */}
              <div className="lg:col-span-5">
                <div className="liquid-stacked">
                  <div className="liquid-glass p-6 sm:p-7 space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="liquid-glass-subtle h-10 w-10 rounded-xl! flex items-center justify-center text-[var(--accent-cobalt)]">
                        <Wallet className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                          Akun Trading & Custom Rules
                        </h2>
                        <p className="text-xs text-[var(--ink-secondary)]">
                          Semua rule bisa di-ON/OFF dan diubah kapan saja
                        </p>
                      </div>
                    </div>

                    {/* Available / Breached / Semua Filter Strip */}
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-full liquid-glass-subtle border border-[var(--glass-border-subtle)]">
                      {(
                        [
                          {
                            key: "AVAILABLE",
                            label: `Available (${activeAccounts.length})`,
                          },
                          {
                            key: "BREACHED",
                            label: `Breached (${breachedAccounts.length})`,
                          },
                          {
                            key: "ALL",
                            label: `Semua (${accounts.length})`,
                          },
                        ] as const
                      ).map((tab) => {
                        const isActive = accountFilter === tab.key;
                        return (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setAccountFilter(tab.key)}
                            className={`py-1.5 px-2 rounded-full text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                              isActive
                                ? tab.key === "BREACHED"
                                  ? "bg-rose-500/90 text-white shadow-sm"
                                  : "bg-white text-slate-950 shadow-sm"
                                : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                            }`}
                          >
                            {tab.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-3">
                      {displayedAccounts.length === 0 ? (
                        <div className="liquid-glass-subtle p-5 rounded-2xl border border-dashed border-[var(--glass-border)] text-center space-y-1">
                          <div className="text-xs font-semibold text-[var(--ink-primary)]">
                            {accountFilter === "BREACHED"
                              ? "Tidak ada akun yang Breached"
                              : "Belum ada akun available"}
                          </div>
                          <p className="text-[11px] text-[var(--ink-secondary)]">
                            {accountFilter === "BREACHED"
                              ? "Semua akun kamu masih dalam kondisi aman."
                              : "Akun yang sudah Breached atau Arsip bisa dilihat di filter Breached / Semua, Prop Hub, & Kalender PnL."}
                          </p>
                        </div>
                      ) : (
                        displayedAccounts.map((a) => {
                          const r = a.rules;
                          const status = normalizeLifecycleStatus(
                            a.lifecycleStatus,
                            a.accountType,
                          );
                          const badge = getAccountBadgeMeta(a);
                          const activeBadges: string[] = [];
                          if (r.profitTargetEnabled)
                            activeBadges.push(
                              `Pass $${r.profitTargetUsd.toLocaleString()}`,
                            );
                          if (r.consistencyEnabled)
                            activeBadges.push(
                              `Cons ≤${r.consistencyMaxPercent}%`,
                            );
                          if (r.maxDrawdownEnabled)
                            activeBadges.push(
                              `${r.drawdownType.replace("_", " ")} $${r.maxDrawdownUsd.toLocaleString()}`,
                            );
                          if (r.dailyLossEnabled)
                            activeBadges.push(
                              `DLL $${r.dailyLossLimitUsd.toLocaleString()}`,
                            );
                          if (r.minTradingDaysEnabled)
                            activeBadges.push(`Min ${r.minTradingDays}d`);
                          if (r.maxContractsEnabled)
                            activeBadges.push(
                              `Max ${r.maxMiniContracts}NQ/${r.maxMicroContracts}MNQ`,
                            );

                          return (
                            <div
                              key={a.id}
                              className={`liquid-glass-subtle p-4 space-y-2.5 hover:bg-[var(--glass-bg-hover)] ${
                                status === "BREACHED"
                                  ? "border-rose-400/35!"
                                  : ""
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="text-sm font-bold text-[var(--ink-primary)] truncate">
                                      {a.name}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold border ${accountStatusBadgeClass(
                                        badge.tone,
                                      )}`}
                                    >
                                      {badge.shortLabel}
                                    </span>
                                  </div>
                                  <div className="text-[11px] font-mono tabular-nums text-[var(--ink-secondary)] mt-0.5">
                                    Modal {formatUsd(a.initialBalance)} •{" "}
                                    {a.defaultSymbol} (${a.defaultFeePerSide}
                                    /sisi) • Split {r.profitSplitPercent}%
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onEditAccount(a)}
                                    className="liquid-pill px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <SlidersHorizontal className="h-3 w-3 text-[var(--accent-primary)]" />
                                    Edit Rules
                                  </button>
                                  {accounts.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleDeleteAccount(a.id)
                                      }
                                      className="liquid-pill p-1.5 rounded-full cursor-pointer"
                                      style={{ color: "var(--pnl-neg)" }}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-1.5">
                                {activeBadges.length > 0 ? (
                                  activeBadges.map((b) => (
                                    <span
                                      key={b}
                                      className="liquid-pill px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold text-[var(--ink-secondary)]"
                                    >
                                      {b}
                                    </span>
                                  ))
                                ) : (
                                  <span className="text-[11px] text-[var(--ink-muted)] italic">
                                    Mode bebas (semua rule OFF)
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={onCreateAccount}
                      className="liquid-cta w-full py-3 rounded-full font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Plus className="h-4 w-4" />
                      Buat Akun Custom & Atur Rules Sendiri
                    </button>
                  </div>
                </div>
              </div>
            </>
          ),
        },
      ]}
    />
  );
}
