"use client";
import { Sections } from "./Sections";

import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Award,
  Briefcase,
  CheckCircle2,
  Coins,
  Filter,
  Loader2,
  Percent,
  Plus,
  Receipt,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  computePropHubSummary,
  isPracticeAccount,
  LIFECYCLE_STATUS_META,
  PROP_FIRM_PRESETS,
  PROP_TX_STATUS_META,
  PROP_TX_TYPE_META,
  type AccountLifecycleStatus,
  type PropFirmTransactionItem,
  type PropTxStatus,
  type PropTxType,
} from "@/lib/prop-hub";
import { canPromoteEvalToFunded } from "@/lib/account-rules";
import type { JournalAccount, JournalTrade } from "@/types/journal";
import { LiquidSelect } from "@/components/ui/LiquidSelect";
import { formatIdr, formatUsd } from "./formatters";

interface PropFirmHubTabProps {
  hiddenIds: ReadonlySet<string>;
  accounts: JournalAccount[];
  trades: JournalTrade[];
  transactions: PropFirmTransactionItem[];
  onRefreshTransactions: () => Promise<void>;
  onRefreshJournal: () => Promise<void>;
  onCreateAccount: () => void;
  onEditAccount: (acc: JournalAccount) => void;
  onPromoteAccount: (acc: JournalAccount) => void;
}

const DEFAULT_IDR_RATE = 16000;
const IDR_RATE_KEY = "nq-pulse-usd-idr-rate";
const IDR_SHOW_KEY = "nq-pulse-show-idr";

const EXPENSE_TYPES: PropTxType[] = [
  "EVAL_FEE",
  "RESET_FEE",
  "ACTIVATION_FEE",
  "SUBSCRIPTION",
  "OTHER_EXPENSE",
];

const LIFECYCLE_OPTIONS: AccountLifecycleStatus[] = [
  "EVAL_ACTIVE",
  "EVAL_PASSED",
  "FUNDED_ACTIVE",
  "BREACHED",
  "ARCHIVED",
];

function todayDateInput(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

function lifecycleBadgeClasses(status: AccountLifecycleStatus): string {
  switch (status) {
    case "FUNDED_ACTIVE":
      return "bg-emerald-500/20 text-emerald-400 border-emerald-400/35";
    case "EVAL_PASSED":
      return "bg-teal-500/20 text-teal-300 border-teal-400/35";
    case "BREACHED":
      return "bg-rose-500/20 text-rose-400 border-rose-400/35";
    case "ARCHIVED":
      return "bg-slate-500/20 text-[var(--ink-muted)] border-[var(--glass-border-subtle)]";
    default:
      return "bg-sky-500/20 text-sky-400 border-sky-400/35";
  }
}

function txStatusClasses(status: PropTxStatus): string {
  switch (status) {
    case "PAID":
      return "bg-emerald-500/20 text-emerald-400 border-emerald-400/35";
    case "APPROVED":
      return "bg-sky-500/20 text-sky-400 border-sky-400/35";
    case "REQUESTED":
      return "bg-amber-500/20 text-amber-400 border-amber-400/35";
    case "DENIED":
      return "bg-rose-500/20 text-rose-400 border-rose-400/35";
    default:
      return "bg-white/10 text-[var(--ink-secondary)] border-[var(--glass-border-subtle)]";
  }
}

export function PropFirmHubTab({
  hiddenIds,
  accounts,
  trades,
  transactions,
  onRefreshTransactions,
  onRefreshJournal,
  onCreateAccount,
  onEditAccount,
  onPromoteAccount,
}: PropFirmHubTabProps) {
  // Editable IDR conversion rate
  const [idrRate, setIdrRate] = useState(() => {
    try {
      const n = Number(localStorage.getItem(IDR_RATE_KEY));
      if (Number.isFinite(n) && n > 0) return n;
    } catch {}
    return DEFAULT_IDR_RATE;
  });
  const [idrRateInput, setIdrRateInput] = useState(String(idrRate));
  const [showIdr, setShowIdr] = useState(() => {
    try {
      return localStorage.getItem(IDR_SHOW_KEY) !== "0";
    } catch {
      return true;
    }
  });
  function handleChangeIdrRate(val: string) {
    setIdrRateInput(val);
    const cleaned = Number(val.replace(/[^0-9.]/g, ""));
    if (Number.isFinite(cleaned) && cleaned > 0) {
      setIdrRate(cleaned);
      try {
        localStorage.setItem(IDR_RATE_KEY, String(cleaned));
      } catch {
        // ignore
      }
    }
  }

  function toggleShowIdr() {
    setShowIdr((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(IDR_SHOW_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  // Filters
  const [lifecycleFilter, setLifecycleFilter] = useState<
    "ALL" | AccountLifecycleStatus
  >("ALL");
  const [ledgerFilter, setLedgerFilter] = useState<
    "ALL" | "EXPENSE" | "PAYOUT"
  >("ALL");
  const [ledgerAccountFilter, setLedgerAccountFilter] = useState<string>("ALL");
  const [ledgerSearch, setLedgerSearch] = useState<string>("");

  // Modal state for adding expense / payout
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txMode, setTxMode] = useState<"EXPENSE" | "PAYOUT">("EXPENSE");
  const [txType, setTxType] = useState<PropTxType>("EVAL_FEE");
  const [txStatus, setTxStatus] = useState<PropTxStatus>("COMPLETED");
  const [txAccountId, setTxAccountId] = useState<string>("");
  const [txFirmName, setTxFirmName] = useState<string>("Topstep");
  const [txAmount, setTxAmount] = useState<string>("");
  const [txDate, setTxDate] = useState<string>(todayDateInput());
  const [txNotes, setTxNotes] = useState<string>("");
  const [savingTx, setSavingTx] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [updatingAccountId, setUpdatingAccountId] = useState<string | null>(
    null,
  );
  const [updatingTxId, setUpdatingTxId] = useState<string | null>(null);

  const summary = useMemo(
    () => computePropHubSummary(transactions, accounts, trades),
    [transactions, accounts, trades],
  );

  const accountNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of accounts) {
      map.set(acc.id, acc.name);
    }
    return map;
  }, [accounts]);

  const filteredAccounts = useMemo(() => {
    if (lifecycleFilter === "ALL") return summary.accountRows;
    return summary.accountRows.filter(
      (r) => r.lifecycleStatus === lifecycleFilter,
    );
  }, [summary.accountRows, lifecycleFilter]);

  const filteredTransactions = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (ledgerFilter === "EXPENSE" && tx.txType === "PAYOUT") return false;
      if (ledgerFilter === "PAYOUT" && tx.txType !== "PAYOUT") return false;
      if (ledgerAccountFilter === "UNLINKED" && tx.accountId != null)
        return false;
      if (
        !hiddenIds.has(ledgerAccountFilter) &&
        ledgerAccountFilter !== "ALL" &&
        ledgerAccountFilter !== "UNLINKED" &&
        tx.accountId !== ledgerAccountFilter
      ) {
        return false;
      }
      if (q) {
        const accName = tx.accountId
          ? (accountNameMap.get(tx.accountId) ?? "").toLowerCase()
          : "";
        const hay = `${tx.firmName} ${accName} ${tx.notes ?? ""} ${
          PROP_TX_TYPE_META[tx.txType]?.label ?? tx.txType
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    transactions,
    ledgerFilter,
    ledgerAccountFilter,
    hiddenIds,
    ledgerSearch,
    accountNameMap,
  ]);

  function openNewTxModal(
    mode: "EXPENSE" | "PAYOUT",
    presetAccount?: JournalAccount,
  ) {
    setTxError(null);
    setTxMode(mode);
    setTxType(mode === "PAYOUT" ? "PAYOUT" : "EVAL_FEE");
    setTxStatus(mode === "PAYOUT" ? "PAID" : "COMPLETED");
    setTxAccountId(presetAccount?.id ?? "");
    setTxFirmName(
      presetAccount?.firmName?.trim() ||
        presetAccount?.name ||
        accounts[0]?.firmName?.trim() ||
        "Topstep",
    );
    setTxAmount("");
    setTxDate(todayDateInput());
    setTxNotes("");
    setTxModalOpen(true);
  }

  async function handleSaveTransaction(e: React.FormEvent) {
    e.preventDefault();
    setTxError(null);
    const parsedAmt = Number(txAmount.replace(/,/g, ""));
    if (!Number.isFinite(parsedAmt) || parsedAmt <= 0) {
      setTxError("Masukkan nominal USD yang valid (lebih dari 0).");
      return;
    }

    setSavingTx(true);
    try {
      const res = await fetch("/api/prop-hub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: txAccountId || null,
          firmName: txFirmName.trim() || "Custom",
          txType: txMode === "PAYOUT" ? "PAYOUT" : txType,
          status: txMode === "PAYOUT" ? txStatus : "COMPLETED",
          amountUsd: parsedAmt,
          txDate: `${txDate}T12:00:00Z`,
          notes: txNotes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan transaksi");
      }
      await onRefreshTransactions();
      setTxModalOpen(false);
    } catch (err) {
      setTxError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setSavingTx(false);
    }
  }

  async function handleUpdateAccountLifecycle(
    acc: JournalAccount,
    nextStatus: AccountLifecycleStatus,
  ) {
    setUpdatingAccountId(acc.id);
    try {
      const nextAccountType =
        nextStatus === "FUNDED_ACTIVE"
          ? "prop_funded"
          : nextStatus === "EVAL_ACTIVE" || nextStatus === "EVAL_PASSED"
            ? "prop_eval"
            : acc.accountType;

      await fetch("/api/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: acc.id,
          lifecycleStatus: nextStatus,
          accountType: nextAccountType,
        }),
      });
      await onRefreshJournal();
    } finally {
      setUpdatingAccountId(null);
    }
  }

  async function handleUpdatePayoutStatus(
    id: string,
    nextStatus: PropTxStatus,
  ) {
    setUpdatingTxId(id);
    try {
      await fetch("/api/prop-hub", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      await onRefreshTransactions();
    } finally {
      setUpdatingTxId(null);
    }
  }

  async function handleDeleteTransaction(id: string) {
    setUpdatingTxId(id);
    try {
      await fetch(`/api/prop-hub?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      await onRefreshTransactions();
    } finally {
      setUpdatingTxId(null);
    }
  }

  const bepProgressPercent =
    summary.totalExpensesUsd > 0
      ? Math.min(
          100,
          Math.round(
            (summary.totalPaidPayoutUsd / summary.totalExpensesUsd) * 100,
          ),
        )
      : summary.totalPaidPayoutUsd > 0
        ? 100
        : 0;

  const expenseMixItems = [
    {
      label: "Beli Eval",
      value: summary.expenseBreakdown.evalFee,
      barClass: "bg-gradient-to-r from-sky-500 to-cyan-300",
    },
    {
      label: "Reset Akun",
      value: summary.expenseBreakdown.resetFee,
      barClass: "bg-gradient-to-r from-rose-500 to-pink-300",
    },
    {
      label: "Biaya Aktivasi",
      value: summary.expenseBreakdown.activationFee,
      barClass: "bg-gradient-to-r from-amber-500 to-yellow-300",
    },
    {
      label: "Langganan Bulanan",
      value: summary.expenseBreakdown.subscription,
      barClass: "bg-gradient-to-r from-violet-500 to-fuchsia-300",
    },
    {
      label: "Lainnya",
      value: summary.expenseBreakdown.other,
      barClass: "bg-gradient-to-r from-slate-400 to-slate-200",
    },
  ];

  const previewModalAmount = Number(txAmount.replace(/,/g, "")) || 0;

  return (
    <div className="space-y-6">
      {/* 4 Business KPI Cards */}
      <div className="fj-kpis">
        {/* Card 1: Net Cashflow Riil */}
        <div className="liquid-glass liquid-glass-interactive p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Net Cashflow Riil
            </span>
            <span
              className="h-9 w-9 rounded-2xl flex items-center justify-center border"
              style={{
                background:
                  summary.netCashflowUsd >= 0
                    ? "var(--pnl-pos-bg)"
                    : "var(--pnl-neg-bg)",
                borderColor:
                  summary.netCashflowUsd >= 0
                    ? "var(--pnl-pos-border)"
                    : "var(--pnl-neg-border)",
                color:
                  summary.netCashflowUsd >= 0
                    ? "var(--pnl-pos)"
                    : "var(--pnl-neg)",
              }}
            >
              <Wallet className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4">
            <div
              className="text-3xl font-bold font-mono tabular-nums tracking-[-0.03em]"
              style={{
                color:
                  summary.netCashflowUsd >= 0
                    ? "var(--pnl-pos)"
                    : "var(--pnl-neg)",
              }}
            >
              {formatUsd(summary.netCashflowUsd, true)}
            </div>
            {showIdr && (
              <div className="text-xs font-mono tabular-nums text-[var(--ink-secondary)] mt-1">
                ≈ {formatIdr(summary.netCashflowUsd, idrRate, true)}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--glass-border-subtle)] flex items-center justify-between text-[11px] font-mono">
            {summary.isHouseMoney ? (
              <span className="text-emerald-400 font-bold inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" />
                HOUSE MONEY ✓
              </span>
            ) : summary.totalExpensesUsd > 0 ? (
              <span className="text-amber-300">
                Kurang {formatUsd(summary.remainingToBreakEvenUsd)} ke BEP
              </span>
            ) : (
              <span className="text-[var(--ink-muted)]">
                Belum ada transaksi kas
              </span>
            )}
          </div>
        </div>

        {/* Card 2: ROI Bisnis Prop Firm */}
        <div className="liquid-glass liquid-glass-interactive p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              ROI Prop Firm & BEP
            </span>
            <span className="h-9 w-9 rounded-2xl flex items-center justify-center bg-sky-500/15 border border-sky-400/30 text-sky-400">
              <Percent className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4">
            <div className="text-3xl font-bold font-mono tabular-nums tracking-[-0.03em] text-[var(--ink-primary)]">
              {summary.roiPercent == null
                ? "—"
                : `${summary.roiPercent > 0 ? "+" : ""}${summary.roiPercent.toFixed(1)}%`}
            </div>
            <div className="mt-2.5 rule-track">
              <div
                className={`rule-bar ${
                  bepProgressPercent >= 100
                    ? "bg-gradient-to-r from-emerald-500 to-teal-300 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                    : "bg-gradient-to-r from-sky-500 to-cyan-300 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                }`}
                style={{ width: `${bepProgressPercent}%` }}
              />
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--glass-border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--ink-secondary)]">
            <span>Progress BEP</span>
            <span className="font-bold text-[var(--ink-primary)]">
              {bepProgressPercent}% balik modal
            </span>
          </div>
        </div>

        {/* Card 3: Total Pengeluaran */}
        <div className="liquid-glass liquid-glass-interactive p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Total Pengeluaran (Biaya)
            </span>
            <span className="h-9 w-9 rounded-2xl flex items-center justify-center bg-rose-500/15 border border-rose-400/30 text-rose-400">
              <Receipt className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4">
            <div className="text-3xl font-bold font-mono tabular-nums tracking-[-0.03em] text-rose-400">
              {formatUsd(summary.totalExpensesUsd)}
            </div>
            {showIdr && (
              <div className="text-xs font-mono tabular-nums text-[var(--ink-secondary)] mt-1">
                ≈ {formatIdr(summary.totalExpensesUsd, idrRate)}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--glass-border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--ink-secondary)]">
            <span>Eval {formatUsd(summary.expenseBreakdown.evalFee)}</span>
            <span>Reset {formatUsd(summary.expenseBreakdown.resetFee)}</span>
          </div>
        </div>

        {/* Card 4: Total Payout & Estimasi */}
        <div className="liquid-glass liquid-glass-interactive p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Total Payout Diterima
            </span>
            <span className="h-9 w-9 rounded-2xl flex items-center justify-center bg-emerald-500/15 border border-emerald-400/30 text-emerald-400">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>

          <div className="mt-4">
            <div className="text-3xl font-bold font-mono tabular-nums tracking-[-0.03em] text-emerald-400">
              {formatUsd(summary.totalPaidPayoutUsd)}
            </div>
            {showIdr && (
              <div className="text-xs font-mono tabular-nums text-[var(--ink-secondary)] mt-1">
                ≈ {formatIdr(summary.totalPaidPayoutUsd, idrRate)}
              </div>
            )}
          </div>

          <div className="mt-4 pt-3 border-t border-[var(--glass-border-subtle)] flex items-center justify-between text-[11px] font-mono text-[var(--ink-secondary)]">
            <span>Pending {formatUsd(summary.pendingPayoutUsd)}</span>
            <span className="text-[var(--accent-primary)] font-semibold">
              Est. Funded {formatUsd(summary.estimatedActiveFundedPayoutUsd)}
            </span>
          </div>
        </div>
      </div>

      {/* Top Action & Editable IDR Exchange Rate Strip */}
      <div className="liquid-glass px-4 sm:px-5 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={toggleShowIdr}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer transition ${
              showIdr
                ? "bg-teal-500/20 border-teal-400/40 text-teal-300"
                : "liquid-pill text-[var(--ink-secondary)]"
            }`}
          >
            <Coins className="h-3.5 w-3.5" />
            Estimasi IDR: {showIdr ? "ON" : "OFF"}
          </button>

          {showIdr && (
            <div className="flex items-center gap-2 text-xs">
              <span className="text-[var(--ink-muted)] font-medium">
                Kurs $1 =
              </span>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[var(--ink-muted)]">
                  Rp
                </span>
                <input
                  type="number"
                  min="1000"
                  step="50"
                  aria-label="Kurs USD ke IDR"
                  value={idrRateInput}
                  onChange={(e) => handleChangeIdrRate(e.target.value)}
                  className="liquid-input w-28 pl-8 pr-3 py-1.5 rounded-full text-xs font-mono tabular-nums font-semibold"
                />
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openNewTxModal("EXPENSE")}
            className="liquid-pill px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer text-rose-400 border-rose-400/30!"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />+ Catat Biaya
          </button>
          <button
            type="button"
            onClick={() => openNewTxModal("PAYOUT")}
            className="liquid-cta px-3.5 sm:px-4 py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ArrowDownLeft className="h-3.5 w-3.5" />+ Catat Payout
          </button>
        </div>
      </div>

      <Sections
        label="Prop Hub"
        panels={[
          {
            label: "Portofolio",
            content: (
              <>
                {" "}
                {/* Portfolio Semua Akun dalam 1 Layar (Lifecycle Matrix) */}
                <div className="liquid-glass-deep p-6 sm:p-7">
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                    <div className="flex items-center gap-3.5">
                      <div className="liquid-orb h-11 w-11 flex items-center justify-center shrink-0">
                        <Briefcase className="h-5 w-5 text-white" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold tracking-[-0.02em] text-white">
                          Portfolio Semua Akun (Lifecycle Matrix)
                        </h3>
                        <p className="text-xs text-white/70 mt-0.5">
                          Pantau progres rules, ubah status
                          eval/funded/breached, dan catat biaya/payout langsung
                          dari tiap akun.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={onCreateAccount}
                      className="px-4 py-2 rounded-full bg-white text-slate-950 hover:bg-teal-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-md transition hover:scale-[1.02] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Akun
                    </button>
                  </div>

                  {/* Lifecycle Filter Pills */}
                  <div className="flex flex-wrap items-center gap-2 mb-5">
                    {(
                      [
                        {
                          key: "ALL",
                          label: `Semua (${summary.counts.totalAccounts})`,
                        },
                        {
                          key: "EVAL_ACTIVE",
                          label: `Eval Aktif (${summary.counts.evalActive})`,
                        },
                        {
                          key: "EVAL_PASSED",
                          label: `Lulus Eval (${summary.counts.evalPassed})`,
                        },
                        {
                          key: "FUNDED_ACTIVE",
                          label: `Funded Aktif (${summary.counts.fundedActive})`,
                        },
                        {
                          key: "BREACHED",
                          label: `Breached (${summary.counts.breached})`,
                        },
                        {
                          key: "ARCHIVED",
                          label: `Arsip (${summary.counts.archived})`,
                        },
                      ] as const
                    ).map((chip) => {
                      const active = lifecycleFilter === chip.key;
                      return (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={() => setLifecycleFilter(chip.key)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                            active
                              ? "bg-white text-slate-950 border-white shadow"
                              : "bg-white/8 text-white/75 border-white/15 hover:bg-white/14 hover:text-white"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    })}
                  </div>

                  {filteredAccounts.length === 0 ? (
                    <div className="rule-tile p-8 text-center text-xs text-white/65">
                      Tidak ada akun dengan status ini.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      {filteredAccounts.map((row) => {
                        const { account, rulesEval } = row;
                        const busy = updatingAccountId === account.id;
                        return (
                          <div
                            key={account.id}
                            className="rule-tile p-4 flex flex-col justify-between gap-4"
                          >
                            <div className="space-y-3">
                              {/* Account Top Row */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <h4 className="text-sm font-bold text-white truncate">
                                      {account.name}
                                    </h4>
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-white/10 text-white/80 border border-white/12">
                                      {row.firmName}
                                    </span>
                                  </div>
                                  <div className="text-[11px] font-mono text-white/65 mt-1">
                                    Saldo {formatUsd(row.currentBalance)} •{" "}
                                    <span
                                      className={
                                        row.tradingNetPnl >= 0
                                          ? "text-emerald-300 font-semibold"
                                          : "text-rose-300 font-semibold"
                                      }
                                    >
                                      {formatUsd(row.tradingNetPnl, true)}
                                    </span>{" "}
                                    ({row.tradeCount} trd)
                                  </div>
                                </div>

                                <LiquidSelect
                                  ariaLabel={`Status lifecycle ${account.name}`}
                                  disabled={busy}
                                  value={row.lifecycleStatus}
                                  onChange={(val) =>
                                    void handleUpdateAccountLifecycle(
                                      account,
                                      val as AccountLifecycleStatus,
                                    )
                                  }
                                  align="right"
                                  menuMinWidth={160}
                                  className="shrink-0"
                                  triggerClassName={`whitespace-nowrap px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${lifecycleBadgeClasses(
                                    row.lifecycleStatus,
                                  )}`}
                                  options={LIFECYCLE_OPTIONS.map((st) => ({
                                    value: st,
                                    label: LIFECYCLE_STATUS_META[st].shortLabel,
                                  }))}
                                />
                              </div>

                              {/* Rule Progress Bar (Profit Target or Drawdown Buffer) */}
                              {account.rules.profitTargetEnabled ? (
                                <div>
                                  <div className="flex justify-between text-[11px] font-mono text-white/75 mb-1">
                                    <span>Target Profit</span>
                                    <span className="text-emerald-300 font-semibold">
                                      {formatUsd(
                                        Math.max(0, rulesEval.totalNetPnl),
                                      )}{" "}
                                      /{" "}
                                      {formatUsd(
                                        rulesEval.effectiveProfitTargetUsd,
                                      )}
                                    </span>
                                  </div>
                                  <div className="rule-track">
                                    <div
                                      className="rule-bar bg-gradient-to-r from-emerald-500 to-teal-300 shadow-[0_0_10px_rgba(210,210,210,0.2)]"
                                      style={{
                                        width: `${rulesEval.profitProgressPercent}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              ) : account.rules.maxDrawdownEnabled ? (
                                <div>
                                  <div className="flex justify-between text-[11px] font-mono text-white/75 mb-1">
                                    <span>Buffer Drawdown</span>
                                    <span className="text-amber-200 font-semibold">
                                      {formatUsd(
                                        rulesEval.remainingDrawdownBufferUsd,
                                      )}
                                    </span>
                                  </div>
                                  <div className="rule-track">
                                    <div
                                      className={`rule-bar ${
                                        rulesEval.usedDrawdownPercent >= 75
                                          ? "bg-gradient-to-r from-rose-500 to-rose-300"
                                          : "bg-gradient-to-r from-amber-500 to-amber-200"
                                      }`}
                                      style={{
                                        width: `${rulesEval.usedDrawdownPercent}%`,
                                      }}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <div className="text-[11px] text-white/55 italic">
                                  Rule target/drawdown belum diaktifkan.
                                </div>
                              )}

                              {/* Per-Account Cashflow Mini Row */}
                              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[11px] font-mono">
                                <div>
                                  <div className="text-white/55 text-[10px]">
                                    Biaya
                                  </div>
                                  <div className="text-rose-300 font-bold">
                                    {formatUsd(row.accountExpensesUsd)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-white/55 text-[10px]">
                                    Payout
                                  </div>
                                  <div className="text-emerald-300 font-bold">
                                    {formatUsd(row.accountPayoutUsd)}
                                  </div>
                                </div>
                                <div>
                                  <div className="text-white/55 text-[10px]">
                                    Net Kas
                                  </div>
                                  <div
                                    className={`font-bold ${
                                      row.accountNetCashflowUsd >= 0
                                        ? "text-teal-300"
                                        : "text-rose-300"
                                    }`}
                                  >
                                    {formatUsd(row.accountNetCashflowUsd, true)}
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Quick Account Actions */}
                            <div className="space-y-2 pt-2 border-t border-white/10">
                              {canPromoteEvalToFunded(account, rulesEval) && (
                                <button
                                  type="button"
                                  onClick={() => onPromoteAccount(account)}
                                  className="w-full py-1.5 px-3 rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 hover:brightness-105 text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow-sm transition cursor-pointer"
                                >
                                  <Award className="h-3.5 w-3.5" />
                                  {row.lifecycleStatus === "EVAL_PASSED"
                                    ? "Buat Akun Funded Baru"
                                    : "Naikkan ke Funded"}
                                </button>
                              )}
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openNewTxModal("EXPENSE", account)
                                  }
                                  className="flex-1 py-1.5 px-2 rounded-full bg-white/8 hover:bg-white/16 border border-white/12 text-[11px] font-semibold text-rose-200 transition cursor-pointer"
                                >
                                  + Biaya
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    openNewTxModal("PAYOUT", account)
                                  }
                                  className="flex-1 py-1.5 px-2 rounded-full bg-emerald-500/18 hover:bg-emerald-500/28 border border-emerald-400/30 text-[11px] font-semibold text-emerald-200 transition cursor-pointer"
                                >
                                  + Payout
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onEditAccount(account)}
                                  title="Edit Rules & Nama Firm"
                                  className="h-7 w-7 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white/85 inline-flex items-center justify-center cursor-pointer transition"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            ),
          },
          {
            label: "Arus kas",
            content: (
              <>
                {" "}
                {/* Monthly Cashflow Chart + Expense Mix Card */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 liquid-glass p-6 sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                      <div>
                        <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                          Arus Kas Bulanan{" "}
                          <span className="italic text-[var(--accent-primary)]">
                            (Biaya vs Payout)
                          </span>
                        </h3>
                        <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                          Perbandingan uang keluar, pencairan cair, dan tren
                          kumulatif net cashflow
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-mono text-[var(--ink-secondary)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                          Biaya
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                          Payout
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-teal-300" />
                          Kumulatif
                        </span>
                      </div>
                    </div>

                    {summary.monthlySeries.length === 0 ? (
                      <div className="h-64 rounded-2xl liquid-glass-subtle flex flex-col items-center justify-center text-center px-6 gap-3">
                        <Briefcase className="h-8 w-8 text-[var(--ink-muted)]" />
                        <div>
                          <p className="text-sm font-semibold text-[var(--ink-primary)]">
                            Belum ada catatan biaya atau payout
                          </p>
                          <p className="text-xs text-[var(--ink-secondary)] mt-1 max-w-md">
                            Catat biaya eval/reset/aktivasi atau payout
                            pertamamu untuk melihat grafik cashflow dan ROI
                            bisnis prop firm secara otomatis.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <button
                            type="button"
                            onClick={() => openNewTxModal("EXPENSE")}
                            className="liquid-pill px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                          >
                            + Catat Biaya Pertama
                          </button>
                          <button
                            type="button"
                            onClick={() => openNewTxModal("PAYOUT")}
                            className="liquid-cta px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                          >
                            + Catat Payout
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <ComposedChart
                            data={summary.monthlySeries}
                            margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 3"
                              stroke="rgba(210,210,210,0.2)"
                              vertical={false}
                            />
                            <XAxis
                              dataKey="label"
                              tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: "var(--ink-muted)", fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) => `$${v}`}
                            />
                            <ReferenceLine
                              y={0}
                              stroke="rgba(210,210,210,0.2)"
                              strokeDasharray="4 4"
                            />
                            <Tooltip
                              cursor={{ fill: "rgba(148, 148, 148, 0.1)" }}
                              contentStyle={{
                                background: "var(--glass-modal-bg)",
                                border: "1px solid var(--glass-border)",
                                borderRadius: "14px",
                                fontSize: "12px",
                                color: "var(--ink-primary)",
                                boxShadow:
                                  "0 16px 36px -6px rgba(210,210,210,0.2)",
                              }}
                              labelStyle={{
                                color: "var(--ink-primary)",
                                fontWeight: 700,
                                marginBottom: 4,
                              }}
                              itemStyle={{
                                fontWeight: 700,
                              }}
                              formatter={(value, name) => {
                                const num = Number(value) || 0;
                                const label =
                                  name === "expenses"
                                    ? "Biaya"
                                    : name === "payouts"
                                      ? "Payout Cair"
                                      : "Net Kumulatif";
                                return [
                                  showIdr
                                    ? `${formatUsd(num)} (${formatIdr(num, idrRate)})`
                                    : formatUsd(num),
                                  label,
                                ];
                              }}
                            />
                            <Bar
                              dataKey="expenses"
                              fill="#717171"
                              radius={[8, 8, 0, 0]}
                              maxBarSize={28}
                            />
                            <Bar
                              dataKey="payouts"
                              fill="#bebebe"
                              radius={[8, 8, 0, 0]}
                              maxBarSize={28}
                            />
                            <Line
                              type="monotone"
                              dataKey="cumulativeNet"
                              stroke="var(--ink-primary)"
                              strokeWidth={2.5}
                              dot={{
                                r: 4,
                                fill: "var(--ink-primary)",
                                strokeWidth: 0,
                              }}
                            />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                    )}
                  </div>

                  {/* Right Card: Komposisi Pengeluaran */}
                  <div className="liquid-glass p-6 sm:p-7 flex flex-col justify-between">
                    <div>
                      <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                        Komposisi Pengeluaran
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5 mb-5">
                        Pantau di mana pos biaya terbesar keluar
                      </p>

                      <div className="space-y-3.5">
                        {expenseMixItems.map((item) => {
                          const pct =
                            summary.totalExpensesUsd > 0
                              ? Math.round(
                                  (item.value / summary.totalExpensesUsd) * 100,
                                )
                              : 0;
                          return (
                            <div key={item.label} className="space-y-1.5">
                              <div className="flex items-center justify-between text-xs">
                                <span className="text-[var(--ink-secondary)] font-medium">
                                  {item.label}
                                </span>
                                <span className="font-mono tabular-nums font-bold text-[var(--ink-primary)]">
                                  {formatUsd(item.value)}{" "}
                                  <span className="text-[11px] font-normal text-[var(--ink-muted)]">
                                    ({pct}%)
                                  </span>
                                </span>
                              </div>
                              <div className="rule-track">
                                <div
                                  className={`rule-bar ${item.barClass}`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-[var(--glass-border-subtle)] text-xs flex items-center justify-between">
                      <span className="text-[var(--ink-secondary)]">
                        Total Akun Tercatat
                      </span>
                      <span className="font-mono font-bold text-[var(--ink-primary)]">
                        {summary.counts.fundedActive} Funded •{" "}
                        {summary.counts.evalActive} Eval •{" "}
                        {summary.counts.breached} Blown
                      </span>
                    </div>
                  </div>
                </div>
              </>
            ),
          },
          {
            label: "Buku kas",
            content: (
              <>
                {" "}
                {/* Buku Kas Transaksi Prop Firm (Ledger) */}
                <div className="liquid-glass p-6 sm:p-7 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                        Buku Kas Transaksi{" "}
                        <span className="italic text-[var(--accent-primary)]">
                          (Biaya & Payout)
                        </span>
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        Catat seluruh biaya evaluasi, reset, aktivasi, dan
                        pencairan payout—termasuk dari akun lama yang sudah
                        blown.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: "ALL", label: "Semua" },
                          { id: "EXPENSE", label: "Biaya" },
                          { id: "PAYOUT", label: "Payout" },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setLedgerFilter(f.id)}
                          className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                            ledgerFilter === f.id
                              ? "bg-white text-slate-950 border-white shadow-sm"
                              : "liquid-pill text-[var(--ink-secondary)]"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}

                      <LiquidSelect
                        ariaLabel="Filter berdasarkan akun"
                        value={hiddenIds.has(ledgerAccountFilter) ? "ALL" : ledgerAccountFilter}
                        onChange={setLedgerAccountFilter}
                        className="w-full sm:w-44"
                        triggerClassName="liquid-input px-3 py-1.5 rounded-full text-xs font-medium"
                        menuMinWidth={190}
                        icon={
                          <Filter className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                        }
                        options={[
                          { value: "ALL", label: "Semua Akun" },
                          {
                            value: "UNLINKED",
                            label: "Tanpa Akun / Akun Lama",
                          },
                          ...accounts
                            .filter((a) => !isPracticeAccount(a) && !hiddenIds.has(a.id))
                            .map((a) => ({ value: a.id, label: a.name })),
                        ]}
                      />

                      <input
                        type="text"
                        placeholder="Cari firm / catatan..."
                        value={ledgerSearch}
                        onChange={(e) => setLedgerSearch(e.target.value)}
                        className="liquid-input px-3.5 py-1.5 rounded-full text-xs w-full sm:w-44"
                      />
                    </div>
                  </div>

                  {/* Mobile Ledger Card List */}
                  <div className="md:hidden space-y-2.5">
                    {filteredTransactions.length === 0 ? (
                      <div className="py-10 px-4 text-center text-xs text-[var(--ink-muted)] rounded-2xl border border-dashed border-[var(--glass-border-subtle)] liquid-glass-subtle">
                        Belum ada transaksi yang sesuai filter. Klik{" "}
                        <strong>+ Catat Biaya</strong> atau{" "}
                        <strong>+ Catat Payout</strong> di atas untuk mulai
                        mencatat.
                      </div>
                    ) : (
                      filteredTransactions.map((tx) => {
                        const isPayout = tx.txType === "PAYOUT";
                        const accName = tx.accountId
                          ? (accountNameMap.get(tx.accountId) ??
                            "Akun Terhapus")
                          : "Akun Lama / Umum";
                        const busy = updatingTxId === tx.id;
                        return (
                          <div
                            key={tx.id}
                            className="liquid-glass-subtle p-3.5 space-y-2.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                      isPayout
                                        ? "bg-emerald-500/20 text-emerald-400 border-emerald-400/35"
                                        : "bg-rose-500/18 text-rose-400 border-rose-400/30"
                                    }`}
                                  >
                                    {PROP_TX_TYPE_META[tx.txType]?.label ??
                                      tx.txType}
                                  </span>
                                  <span className="text-xs font-bold text-[var(--ink-primary)] truncate">
                                    {tx.firmName}
                                  </span>
                                </div>
                                <div className="text-[11px] font-mono text-[var(--ink-muted)]">
                                  {formatShortDate(tx.txDate)} • {accName}
                                </div>
                              </div>

                              <div className="text-right font-mono tabular-nums shrink-0">
                                <div
                                  className={`text-sm font-bold ${
                                    isPayout
                                      ? "text-emerald-400"
                                      : "text-rose-400"
                                  }`}
                                >
                                  {isPayout ? "+" : "-"}
                                  {formatUsd(tx.amountUsd)}
                                </div>
                                {showIdr && (
                                  <div className="text-[10px] text-[var(--ink-muted)]">
                                    ≈ {isPayout ? "+" : "-"}
                                    {formatIdr(tx.amountUsd, idrRate)}
                                  </div>
                                )}
                              </div>
                            </div>

                            {tx.notes && (
                              <p className="text-[11px] text-[var(--ink-secondary)]">
                                {tx.notes}
                              </p>
                            )}

                            <div className="flex items-center justify-between pt-2 border-t border-[var(--glass-border-subtle)]">
                              {isPayout ? (
                                <LiquidSelect
                                  ariaLabel="Ubah status payout"
                                  disabled={busy}
                                  value={tx.status}
                                  onChange={(val) =>
                                    void handleUpdatePayoutStatus(
                                      tx.id,
                                      val as PropTxStatus,
                                    )
                                  }
                                  menuMinWidth={148}
                                  triggerClassName={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${txStatusClasses(
                                    tx.status,
                                  )}`}
                                  options={[
                                    { value: "REQUESTED", label: "Diajukan" },
                                    { value: "APPROVED", label: "Disetujui" },
                                    { value: "PAID", label: "Sudah Cair" },
                                    { value: "DENIED", label: "Ditolak" },
                                  ]}
                                />
                              ) : (
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${txStatusClasses(
                                    tx.status,
                                  )}`}
                                >
                                  {PROP_TX_STATUS_META[tx.status]?.label ??
                                    tx.status}
                                </span>
                              )}

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  void handleDeleteTransaction(tx.id)
                                }
                                aria-label="Hapus transaksi"
                                className="h-7 w-7 rounded-full liquid-pill inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-rose-400 cursor-pointer transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Desktop Ledger Table */}
                  <div className="hidden md:block overflow-x-auto rounded-2xl border border-[var(--glass-border-subtle)]">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[var(--glass-border-subtle)] text-[11px] uppercase tracking-wider text-[var(--ink-muted)] bg-[var(--glass-bg-subtle)]">
                          <th className="py-3 px-4 font-semibold">Tanggal</th>
                          <th className="py-3 px-4 font-semibold">
                            Kategori & Firm
                          </th>
                          <th className="py-3 px-4 font-semibold">
                            Akun Terkait
                          </th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">
                            Nominal
                          </th>
                          <th className="py-3 px-4 font-semibold">Catatan</th>
                          <th className="py-3 px-4 font-semibold text-right">
                            Aksi
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--glass-border-subtle)] text-xs">
                        {filteredTransactions.length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="py-10 text-center text-[var(--ink-muted)]"
                            >
                              Belum ada transaksi yang sesuai filter. Klik{" "}
                              <strong>+ Catat Biaya</strong> atau{" "}
                              <strong>+ Catat Payout</strong> di atas untuk
                              mulai mencatat.
                            </td>
                          </tr>
                        ) : (
                          filteredTransactions.map((tx) => {
                            const isPayout = tx.txType === "PAYOUT";
                            const accName = tx.accountId
                              ? (accountNameMap.get(tx.accountId) ??
                                "Akun Terhapus")
                              : "Akun Lama / Umum";
                            const busy = updatingTxId === tx.id;
                            return (
                              <tr
                                key={tx.id}
                                className="hover:bg-[var(--glass-bg-subtle)] transition"
                              >
                                <td className="py-3.5 px-4 font-mono tabular-nums text-[var(--ink-secondary)] whitespace-nowrap">
                                  {formatShortDate(tx.txDate)}
                                </td>
                                <td className="py-3.5 px-4">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                        isPayout
                                          ? "bg-emerald-500/20 text-emerald-400 border-emerald-400/35"
                                          : "bg-rose-500/18 text-rose-400 border-rose-400/30"
                                      }`}
                                    >
                                      {PROP_TX_TYPE_META[tx.txType]?.label ??
                                        tx.txType}
                                    </span>
                                    <span className="font-semibold text-[var(--ink-primary)]">
                                      {tx.firmName}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 text-[var(--ink-secondary)]">
                                  {accName}
                                </td>
                                <td className="py-3.5 px-4">
                                  {isPayout ? (
                                    <LiquidSelect
                                      ariaLabel="Ubah status payout"
                                      disabled={busy}
                                      value={tx.status}
                                      onChange={(val) =>
                                        void handleUpdatePayoutStatus(
                                          tx.id,
                                          val as PropTxStatus,
                                        )
                                      }
                                      menuMinWidth={148}
                                      triggerClassName={`px-2.5 py-1 rounded-full text-[10px] font-mono font-bold border ${txStatusClasses(
                                        tx.status,
                                      )}`}
                                      options={[
                                        {
                                          value: "REQUESTED",
                                          label: "Diajukan",
                                        },
                                        {
                                          value: "APPROVED",
                                          label: "Disetujui",
                                        },
                                        { value: "PAID", label: "Sudah Cair" },
                                        { value: "DENIED", label: "Ditolak" },
                                      ]}
                                    />
                                  ) : (
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${txStatusClasses(
                                        tx.status,
                                      )}`}
                                    >
                                      {PROP_TX_STATUS_META[tx.status]?.label ??
                                        tx.status}
                                    </span>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                                  <div
                                    className={`font-bold ${
                                      isPayout
                                        ? "text-emerald-400"
                                        : "text-rose-400"
                                    }`}
                                  >
                                    {isPayout ? "+" : "-"}
                                    {formatUsd(tx.amountUsd)}
                                  </div>
                                  {showIdr && (
                                    <div className="text-[10px] text-[var(--ink-muted)]">
                                      ≈ {isPayout ? "+" : "-"}
                                      {formatIdr(tx.amountUsd, idrRate)}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-[var(--ink-secondary)] max-w-xs truncate">
                                  {tx.notes || "—"}
                                </td>
                                <td className="py-3.5 px-4 text-right">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      void handleDeleteTransaction(tx.id)
                                    }
                                    title="Hapus transaksi"
                                    className="h-7 w-7 rounded-full liquid-pill inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-rose-400 cursor-pointer transition"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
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
            ),
          },
        ]}
      />
      {/* Modal Tambah Biaya / Payout (rendered via Portal above header stacking context) */}
      {txModalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-end sm:items-center justify-center p-2 sm:p-4">
            <div
              role="dialog"
              aria-modal="true"
              className="liquid-modal w-full max-w-lg max-h-[92dvh] flex flex-col overflow-hidden"
            >
              <div className="shrink-0 liquid-glass-deep! rounded-none! border-x-0! border-t-0! px-6 py-4 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">
                    {txMode === "PAYOUT"
                      ? "Catat Payout / Pencairan Profit"
                      : "Catat Pengeluaran Prop Firm"}
                  </h3>
                  <p className="text-[11px] text-white/70 mt-0.5">
                    Otomatis memperbarui Net Cashflow, ROI, dan grafik bulanan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTxModalOpen(false)}
                  className="h-8 w-8 rounded-full bg-white/15 border border-white/20 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form
                onSubmit={handleSaveTransaction}
                className="flex-1 overflow-y-auto p-6 space-y-4"
              >
                {/* Mode Switch */}
                <div className="grid grid-cols-2 gap-2 p-1 rounded-full liquid-glass-subtle">
                  <button
                    type="button"
                    onClick={() => {
                      setTxMode("EXPENSE");
                      setTxType("EVAL_FEE");
                      setTxStatus("COMPLETED");
                    }}
                    className={`py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                      txMode === "EXPENSE"
                        ? "bg-rose-500 text-white shadow"
                        : "text-[var(--ink-secondary)]"
                    }`}
                  >
                    Biaya (Keluar)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTxMode("PAYOUT");
                      setTxType("PAYOUT");
                      setTxStatus("PAID");
                    }}
                    className={`py-2 rounded-full text-xs font-bold transition cursor-pointer ${
                      txMode === "PAYOUT"
                        ? "bg-emerald-500 text-slate-950 shadow"
                        : "text-[var(--ink-secondary)]"
                    }`}
                  >
                    Payout (Masuk)
                  </button>
                </div>

                {txError && (
                  <div
                    className="p-3 rounded-xl border text-xs font-semibold"
                    style={{
                      background: "var(--pnl-neg-bg)",
                      borderColor: "var(--pnl-neg-border)",
                      color: "var(--pnl-neg)",
                    }}
                  >
                    {txError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {txMode === "EXPENSE" ? (
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                        Jenis Biaya
                      </label>
                      <select
                        value={txType}
                        onChange={(e) =>
                          setTxType(e.target.value as PropTxType)
                        }
                        className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold"
                      >
                        {EXPENSE_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {PROP_TX_TYPE_META[t].label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                        Status Pencairan
                      </label>
                      <select
                        value={txStatus}
                        onChange={(e) =>
                          setTxStatus(e.target.value as PropTxStatus)
                        }
                        className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold"
                      >
                        <option value="PAID">Sudah Cair (Paid)</option>
                        <option value="APPROVED">Disetujui (Approved)</option>
                        <option value="REQUESTED">Diajukan (Requested)</option>
                        <option value="DENIED">Ditolak (Denied)</option>
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                      Tanggal
                    </label>
                    <input
                      type="date"
                      required
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                      Akun Terkait (Opsional)
                    </label>
                    <select
                      value={txAccountId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setTxAccountId(nextId);
                        const found = accounts.find((a) => a.id === nextId);
                        if (found?.firmName?.trim()) {
                          setTxFirmName(found.firmName.trim());
                        }
                      }}
                      className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold"
                    >
                      <option value="">Tanpa Akun / Akun Lama</option>
                      {accounts
                        .filter((a) => !isPracticeAccount(a) && (!hiddenIds.has(a.id) || a.id === txAccountId))
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                      Nama Prop Firm
                    </label>
                    <input
                      type="text"
                      list="prop-firm-presets"
                      placeholder="Mis: Topstep / Funded Family One"
                      value={txFirmName}
                      onChange={(e) => setTxFirmName(e.target.value)}
                      className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold"
                    />
                    <datalist id="prop-firm-presets">
                      {PROP_FIRM_PRESETS.map((f) => (
                        <option key={f} value={f} />
                      ))}
                    </datalist>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    Nominal (USD) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    placeholder={txMode === "PAYOUT" ? "Mis: 1500" : "Mis: 49"}
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                    className="liquid-input w-full px-3.5 py-2.5 rounded-xl text-sm font-mono font-bold tabular-nums"
                  />
                  {showIdr && previewModalAmount > 0 && (
                    <div className="text-[11px] font-mono text-[var(--accent-primary)] mt-1">
                      Estimasi: ≈ {formatIdr(previewModalAmount, idrRate)} (kurs
                      Rp {idrRate.toLocaleString("id-ID")})
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1">
                    Catatan (Opsional)
                  </label>
                  <input
                    type="text"
                    placeholder={
                      txMode === "PAYOUT"
                        ? "Mis: Payout #1 via Rise / Wise"
                        : "Mis: Promo diskon 50% / Reset setelah FOMC"
                    }
                    value={txNotes}
                    onChange={(e) => setTxNotes(e.target.value)}
                    className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs"
                  />
                </div>

                <div className="pt-3 flex items-center justify-end gap-2 border-t border-[var(--glass-border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setTxModalOpen(false)}
                    className="liquid-pill px-4 py-2 rounded-full text-xs font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={savingTx}
                    className="liquid-cta px-5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    {savingTx && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    Simpan Transaksi
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
