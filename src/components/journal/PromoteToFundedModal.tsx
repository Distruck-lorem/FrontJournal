"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Loader2,
  Receipt,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import {
  buildDefaultFundedRules,
  suggestFundedAccountName,
  type AccountRulesConfig,
  type AccountRulesEvaluation,
  type DailyLossAction,
  type DrawdownType,
} from "@/lib/account-rules";
import type { JournalAccount } from "@/types/journal";
import { LiquidSelect } from "@/components/ui/LiquidSelect";
import { formatUsd } from "./formatters";

interface PromoteToFundedModalProps {
  open: boolean;
  sourceAccount: JournalAccount | null;
  sourceEval: AccountRulesEvaluation | null;
  sourceTradeCount: number;
  onClose: () => void;
  onPromoted: (opts: {
    fundedAccountId: string;
    switchToFunded: boolean;
    recordedActivationFee: boolean;
  }) => Promise<void>;
}

function todayDateInput(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function MiniToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer border ${
        checked
          ? "bg-[var(--accent-primary)] border-[var(--accent-primary)]"
          : "bg-[var(--glass-bg-subtle)] border-[var(--glass-border)]"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-5.5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function PromoteToFundedModal({
  open,
  sourceAccount,
  sourceEval,
  sourceTradeCount,
  onClose,
  onPromoted,
}: PromoteToFundedModalProps) {
  const [mounted, setMounted] = useState(false);
  const [fundedName, setFundedName] = useState("");
  const [firmName, setFirmName] = useState("");
  const [initialBalance, setInitialBalance] = useState("50000");
  const [rules, setRules] = useState<AccountRulesConfig>(() =>
    buildDefaultFundedRules(null)
  );
  const [activationFeeUsd, setActivationFeeUsd] = useState("");
  const [activationFeeDate, setActivationFeeDate] = useState(todayDateInput);
  const [activationFeeNotes, setActivationFeeNotes] = useState("");
  const [switchToFunded, setSwitchToFunded] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open || !sourceAccount) return;
    setFundedName(suggestFundedAccountName(sourceAccount.name));
    setFirmName(sourceAccount.firmName ?? "");
    setInitialBalance(String(sourceAccount.initialBalance || 50000));
    setRules(buildDefaultFundedRules(sourceAccount.rules));
    setActivationFeeUsd("");
    setActivationFeeDate(todayDateInput());
    setActivationFeeNotes(
      `Biaya aktivasi Funded dari Eval "${sourceAccount.name}"`
    );
    setSwitchToFunded(true);
    setError(null);
  }, [open, sourceAccount]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, saving, onClose]);

  if (!open || !mounted || !sourceAccount) return null;

  const feeNumber = Number(activationFeeUsd.replace(/,/g, ""));
  const hasActivationFee = Number.isFinite(feeNumber) && feeNumber > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!sourceAccount) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/accounts/promote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceAccountId: sourceAccount.id,
          fundedName: fundedName.trim() || suggestFundedAccountName(sourceAccount.name),
          firmName: firmName.trim() || null,
          initialBalance: Number(initialBalance) || sourceAccount.initialBalance,
          rules,
          activationFeeUsd: hasActivationFee ? feeNumber : 0,
          activationFeeDate: hasActivationFee ? activationFeeDate : undefined,
          activationFeeNotes: hasActivationFee
            ? activationFeeNotes.trim()
            : undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal menaikkan akun ke Funded");
      }

      await onPromoted({
        fundedAccountId: String(json.fundedAccount?.id ?? ""),
        switchToFunded,
        recordedActivationFee: Boolean(json.activationTransaction),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setSaving(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-2 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Naikkan Akun Eval ke Funded"
        className="liquid-modal w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* Celebration Header */}
        <div className="shrink-0 liquid-glass-deep! rounded-none! border-x-0! border-t-0! px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="liquid-orb h-11 w-11 flex items-center justify-center shrink-0">
              <Award className="h-5 w-5 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-bold tracking-[-0.02em] text-white">
                  Naikkan ke Akun Funded
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-400/20 border border-emerald-300/40 text-emerald-200">
                  EVAL PASSED
                </span>
              </div>
              <p className="text-xs text-white/75 mt-0.5 truncate">
                Arsipkan histori Eval tetap rapi & mulai akun Funded baru dari $0.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup modal"
            className="h-9 w-9 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto flex flex-col"
        >
          <div className="p-4 sm:p-6 space-y-5 flex-1">
            {error && (
              <div
                className="p-3.5 rounded-2xl border text-xs font-semibold"
                style={{
                  background: "var(--pnl-neg-bg)",
                  borderColor: "var(--pnl-neg-border)",
                  color: "var(--pnl-neg)",
                }}
              >
                {error}
              </div>
            )}

            {/* Visual Transition Summary */}
            <div className="liquid-glass-subtle p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
                <div className="rounded-2xl p-3 border border-[var(--glass-border-subtle)] bg-[var(--glass-bg)]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-[var(--ink-muted)]">
                    Akun Eval (Diarsipkan Lulus)
                  </div>
                  <div className="text-sm font-bold text-[var(--ink-primary)] mt-0.5 truncate">
                    {sourceAccount.name}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                    {sourceEval && (
                      <span
                        className="font-bold"
                        style={{ color: "var(--pnl-pos)" }}
                      >
                        {formatUsd(sourceEval.totalNetPnl, true)}
                      </span>
                    )}
                    <span className="text-[var(--ink-muted)]">•</span>
                    <span className="text-[var(--ink-secondary)]">
                      {sourceTradeCount} trd
                    </span>
                    {sourceEval && (
                      <>
                        <span className="text-[var(--ink-muted)]">•</span>
                        <span className="text-[var(--ink-secondary)]">
                          {sourceEval.totalTradingDays} hari
                        </span>
                      </>
                    )}
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                    <CheckCircle2 className="h-3 w-3" />
                    Status → Eval Passed
                  </div>
                </div>

                <div className="hidden sm:flex h-9 w-9 rounded-full liquid-pill items-center justify-center text-[var(--accent-primary)] mx-auto">
                  <ArrowRight className="h-4 w-4" />
                </div>

                <div className="rounded-2xl p-3 border border-emerald-500/35 bg-emerald-500/8">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-500 font-semibold">
                    Akun Funded Baru
                  </div>
                  <div className="text-sm font-bold text-[var(--ink-primary)] mt-0.5 truncate">
                    {fundedName.trim() || suggestFundedAccountName(sourceAccount.name)}
                  </div>
                  <div className="mt-1.5 text-[11px] font-mono text-[var(--ink-secondary)]">
                    Saldo {formatUsd(Number(initialBalance) || sourceAccount.initialBalance)} •
                    PnL mulai <strong className="text-[var(--ink-primary)]">$0.00</strong>
                  </div>
                  <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-teal-500/15 text-teal-400 border border-teal-500/35">
                    <Sparkles className="h-3 w-3" />
                    Status → Funded Aktif
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-[var(--ink-secondary)]">
                Seluruh trade Eval tetap tersimpan utuh di{" "}
                <strong className="text-[var(--ink-primary)]">
                  {sourceAccount.name}
                </strong>{" "}
                sehingga statistik Funded barumu 100% bersih dan akurat.
              </p>
            </div>

            {/* Funded Account Identity */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-[var(--ink-secondary)] mb-1.5">
                  Nama Akun Funded Baru
                </label>
                <input
                  type="text"
                  required
                  value={fundedName}
                  onChange={(e) => setFundedName(e.target.value)}
                  placeholder="mis. 25k FFO — Funded"
                  className="liquid-input w-full px-4 py-2.5 rounded-2xl text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--ink-secondary)] mb-1.5">
                  Prop Firm
                </label>
                <input
                  type="text"
                  value={firmName}
                  onChange={(e) => setFirmName(e.target.value)}
                  placeholder="Topstep, FFO, Alpha..."
                  className="liquid-input w-full px-4 py-2.5 rounded-2xl text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--ink-secondary)] mb-1.5">
                  Saldo Awal Funded (USD)
                </label>
                <input
                  type="number"
                  min={100}
                  step="any"
                  required
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className="liquid-input w-full px-4 py-2.5 rounded-2xl text-xs font-mono font-semibold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[var(--ink-secondary)] mb-1.5">
                  Profit Split (%)
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={rules.profitSplitPercent}
                  onChange={(e) =>
                    setRules((prev) => ({
                      ...prev,
                      profitSplitPercent: Math.min(
                        100,
                        Math.max(1, Number(e.target.value) || 80)
                      ),
                    }))
                  }
                  className="liquid-input w-full px-4 py-2.5 rounded-2xl text-xs font-mono font-semibold"
                />
              </div>

              <div className="flex items-end">
                <div className="liquid-glass-subtle w-full px-3.5 py-2.5 rounded-2xl! flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold text-[var(--ink-primary)]">
                      Pass Profit Target
                    </div>
                    <div className="text-[10px] text-[var(--ink-muted)]">
                      Otomatis OFF di Funded
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[var(--glass-bg)] text-[var(--ink-muted)] border border-[var(--glass-border-subtle)]">
                    OFF
                  </span>
                </div>
              </div>
            </div>

            {/* Funded Risk & Payout Rules */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
                Aturan Akun Funded (Bisa Diubah Kapan Saja di Edit Rules)
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Loss Breach / Max Drawdown */}
                <div className="liquid-glass-subtle p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[var(--ink-primary)]">
                        Loss Breach / Max Drawdown
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        Batas kerugian akun Funded
                      </div>
                    </div>
                    <MiniToggle
                      checked={rules.maxDrawdownEnabled}
                      onChange={(next) =>
                        setRules((prev) => ({ ...prev, maxDrawdownEnabled: next }))
                      }
                      label="Aktifkan Max Drawdown"
                    />
                  </div>
                  {rules.maxDrawdownEnabled && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                          Tipe Drawdown
                        </label>
                        <LiquidSelect
                          ariaLabel="Tipe drawdown"
                          value={rules.drawdownType}
                          onChange={(val) =>
                            setRules((prev) => ({
                              ...prev,
                              drawdownType: val as DrawdownType,
                            }))
                          }
                          triggerClassName="liquid-input w-full px-3 py-1.5 rounded-xl text-[11px] font-semibold"
                          options={[
                            { value: "EOD_TRAILING", label: "EOD Trailing" },
                            {
                              value: "INTRADAY_TRAILING",
                              label: "Intraday Trailing",
                            },
                            { value: "STATIC", label: "Static" },
                          ]}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                          Limit (USD)
                        </label>
                        <input
                          type="number"
                          min={50}
                          step="any"
                          value={rules.maxDrawdownUsd}
                          onChange={(e) =>
                            setRules((prev) => ({
                              ...prev,
                              maxDrawdownUsd: Number(e.target.value) || 0,
                            }))
                          }
                          className="liquid-input w-full px-3 py-1.5 rounded-xl text-[11px] font-mono font-semibold"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Daily Loss Limit */}
                <div className="liquid-glass-subtle p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[var(--ink-primary)]">
                        Daily Loss Limit
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        Batas rugi harian (opsional)
                      </div>
                    </div>
                    <MiniToggle
                      checked={rules.dailyLossEnabled}
                      onChange={(next) =>
                        setRules((prev) => ({ ...prev, dailyLossEnabled: next }))
                      }
                      label="Aktifkan Daily Loss Limit"
                    />
                  </div>
                  {rules.dailyLossEnabled && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                          Limit Harian (USD)
                        </label>
                        <input
                          type="number"
                          min={50}
                          step="any"
                          value={rules.dailyLossLimitUsd}
                          onChange={(e) =>
                            setRules((prev) => ({
                              ...prev,
                              dailyLossLimitUsd: Number(e.target.value) || 0,
                            }))
                          }
                          className="liquid-input w-full px-3 py-1.5 rounded-xl text-[11px] font-mono font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                          Aksi
                        </label>
                        <LiquidSelect
                          ariaLabel="Aksi daily loss limit"
                          value={rules.dailyLossAction}
                          onChange={(val) =>
                            setRules((prev) => ({
                              ...prev,
                              dailyLossAction: val as DailyLossAction,
                            }))
                          }
                          triggerClassName="liquid-input w-full px-3 py-1.5 rounded-xl text-[11px] font-semibold"
                          options={[
                            { value: "SOFT_LOCK", label: "Soft Lock" },
                            { value: "HARD_BREACH", label: "Hard Breach" },
                          ]}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Consistency Rule for Funded */}
                <div className="liquid-glass-subtle p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[var(--ink-primary)]">
                        Consistency Rule Funded
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        Aktifkan jika syarat payout pakai consistency %
                      </div>
                    </div>
                    <MiniToggle
                      checked={rules.consistencyEnabled}
                      onChange={(next) =>
                        setRules((prev) => ({
                          ...prev,
                          consistencyEnabled: next,
                        }))
                      }
                      label="Aktifkan Consistency Rule Funded"
                    />
                  </div>
                  {rules.consistencyEnabled && (
                    <div className="pt-1">
                      <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                        Max Best Day (%)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={rules.consistencyMaxPercent}
                        onChange={(e) =>
                          setRules((prev) => ({
                            ...prev,
                            consistencyMaxPercent: Math.min(
                              100,
                              Math.max(1, Number(e.target.value) || 40)
                            ),
                          }))
                        }
                        className="liquid-input w-full px-3 py-1.5 rounded-xl text-[11px] font-mono font-semibold"
                      />
                    </div>
                  )}
                </div>

                {/* Min Qualifying Days for Payout */}
                <div className="liquid-glass-subtle p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-[var(--ink-primary)]">
                        Syarat Hari Payout
                      </div>
                      <div className="text-[10px] text-[var(--ink-muted)]">
                        Mis. 5 hari profit min. $150/$200 sebelum WD
                      </div>
                    </div>
                    <MiniToggle
                      checked={rules.minTradingDaysEnabled}
                      onChange={(next) =>
                        setRules((prev) => ({
                          ...prev,
                          minTradingDaysEnabled: next,
                        }))
                      }
                      label="Aktifkan Syarat Hari Payout"
                    />
                  </div>
                  {rules.minTradingDaysEnabled && (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                          Min. Hari
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={rules.minTradingDays}
                          onChange={(e) =>
                            setRules((prev) => ({
                              ...prev,
                              minTradingDays: Math.max(
                                1,
                                Number(e.target.value) || 5
                              ),
                            }))
                          }
                          className="liquid-input w-full px-3 py-1.5 rounded-xl text-[11px] font-mono font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                          Min. Profit/Hari ($)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={rules.minQualifyingDayProfitUsd}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setRules((prev) => ({
                              ...prev,
                              minQualifyingDayProfitEnabled: val > 0,
                              minQualifyingDayProfitUsd: val,
                            }));
                          }}
                          className="liquid-input w-full px-3 py-1.5 rounded-xl text-[11px] font-mono font-semibold"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Optional Activation Fee to Prop Firm Hub */}
            <div className="liquid-glass-subtle p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                  <Receipt className="h-4 w-4 text-amber-400" />
                  Catat Activation Fee ke Prop Firm Hub (Opsional)
                </div>
                <span className="text-[10px] text-[var(--ink-muted)]">
                  Kosongkan atau isi 0 jika gratis / tanpa biaya aktivasi
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                    Biaya Aktivasi (USD)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={activationFeeUsd}
                    onChange={(e) => setActivationFeeUsd(e.target.value)}
                    placeholder="0 (mis. 149)"
                    className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                    Tanggal Bayar
                  </label>
                  <input
                    type="date"
                    disabled={!hasActivationFee}
                    value={activationFeeDate}
                    onChange={(e) => setActivationFeeDate(e.target.value)}
                    className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono disabled:opacity-45"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-semibold text-[var(--ink-muted)] mb-1">
                    Catatan Buku Kas
                  </label>
                  <input
                    type="text"
                    disabled={!hasActivationFee}
                    value={activationFeeNotes}
                    onChange={(e) => setActivationFeeNotes(e.target.value)}
                    placeholder="Activation fee..."
                    className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs disabled:opacity-45"
                  />
                </div>
              </div>
            </div>

            {/* Switch active account preference */}
            <label className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={switchToFunded}
                onChange={(e) => setSwitchToFunded(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)] rounded cursor-pointer"
              />
              <span>
                Langsung pindah ke akun{" "}
                <strong className="text-[var(--ink-primary)]">Funded baru</strong>{" "}
                setelah selesai dibuat
              </span>
            </label>
          </div>

          {/* Sticky Footer */}
          <div className="shrink-0 px-4 sm:px-6 py-3.5 border-t border-[var(--glass-border-subtle)] bg-[var(--glass-bg)] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="liquid-pill px-4 py-2 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="liquid-cta px-5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Memproses...
                </>
              ) : (
                <>
                  <Award className="h-3.5 w-3.5" />
                  Naikkan ke Funded
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
