"use client";
import { Sections } from "./Sections";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  Award,
  BellRing,
  CheckCircle2,
  Flame,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  XCircle,
} from "lucide-react";
import {
  canPromoteEvalToFunded,
  type AccountRulesEvaluation,
} from "@/lib/account-rules";
import { getAccountBadgeMeta, isPracticeAccount } from "@/lib/prop-hub";
import type { NewsLeakageSummary, WeeklyNewsDigest } from "@/lib/economic-news";
import type { AnalyticsSummary } from "@/lib/futures-math";
import type { JournalAccount } from "@/types/journal";
import { useTheme } from "@/components/ThemeProvider";
import { formatR, formatUsd } from "./formatters";

interface DashboardTabProps {
  hasManualNet: boolean;
  summary: AnalyticsSummary;
  activeAccount: JournalAccount | null;
  rulesEval: AccountRulesEvaluation | null;
  newsLeakage: NewsLeakageSummary;
  newsDigest: WeeklyNewsDigest;
  newsWindowMinutes: number;
  onChangeNewsWindow: (minutes: number) => void;
  onOpenNewsDrawer: () => void;
  onEditAccountRules: () => void;
  onPromoteToFunded: () => void;
  onNewTrade: () => void;
  onLoadSample: () => void;
  loadingSample: boolean;
}

export function DashboardTab({
  hasManualNet,
  summary,
  activeAccount,
  rulesEval,
  newsLeakage,
  newsDigest,
  newsWindowMinutes,
  onChangeNewsWindow,
  onOpenNewsDrawer,
  onEditAccountRules,
  onPromoteToFunded,
  onNewTrade,
  onLoadSample,
  loadingSample,
}: DashboardTabProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const currentEquity = summary.equityCurve.at(-1)?.equity ?? 0;
  const rules = activeAccount?.rules ?? null;

  const chartGrid = "var(--glass-border)";
  const chartTick = "var(--ink-muted)";
  const chartStroke = isDark ? "#f3f3f3" : "#161616";
  const barPosColor = isDark ? "#f3f3f3" : "#161616";
  const barNegColor = isDark ? "#828282" : "#787878";
  const tooltipStyle = {
    backgroundColor: isDark
      ? "rgba(17, 17, 17, 0.96)"
      : "rgba(255, 255, 255, 0.96)",
    backdropFilter: "blur(16px)",
    border: isDark
      ? "1px solid rgba(255, 255, 255, 0.16)"
      : "1px solid rgba(12, 12, 12, 0.12)",
    borderRadius: "14px",
    boxShadow: "0 16px 36px -6px rgba(0, 0, 0, 0.45)",
    fontSize: "12px",
    color: isDark ? "#f7f7f7" : "#121212",
  };
  const tooltipLabelStyle = {
    color: isDark ? "#f7f7f7" : "#121212",
    fontWeight: 700,
    marginBottom: 4,
  };
  const tooltipItemStyle = {
    color: isDark ? "#f3f3f3" : "#161616",
    fontWeight: 700,
  };

  return (
    <div className="space-y-6">
      {summary.totalTrades === 0 && (
        <div className="liquid-glass p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="liquid-orb h-12 w-12 flex items-center justify-center shrink-0">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                Mulai Jurnal Trading NASDAQ Futures Kamu
              </h3>
              <p className="text-sm text-[var(--ink-secondary)] mt-1 max-w-2xl">
                Belum ada transaksi di akun ini. Catat trade pertamamu, import
                CSV dari broker, atau muat 6 contoh transaksi MNQ/NQ untuk
                melihat seluruh analitik & kalender PnL bekerja.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              onClick={onLoadSample}
              disabled={loadingSample}
              className="liquid-pill px-5 py-2.5 rounded-full text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {loadingSample ? "Memuat..." : "Muat Contoh Data NQ/MNQ"}
            </button>
            <button
              onClick={onNewTrade}
              className="liquid-cta px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Catat Trade Baru
            </button>
          </div>
        </div>
      )}

      {/* Primary Liquid Glass KPI Cards */}
      <div className="fj-kpis">
        <div className="liquid-glass liquid-glass-interactive p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Net PnL (Setelah Komisi)
            </span>
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center border"
              style={{
                background:
                  summary.netPnl >= 0
                    ? "var(--pnl-pos-bg)"
                    : "var(--pnl-neg-bg)",
                borderColor:
                  summary.netPnl >= 0
                    ? "var(--pnl-pos-border)"
                    : "var(--pnl-neg-border)",
                color:
                  summary.netPnl >= 0 ? "var(--pnl-pos)" : "var(--pnl-neg)",
              }}
            >
              {summary.netPnl >= 0 ? (
                <TrendingUp className="h-4 w-4" />
              ) : (
                <TrendingDown className="h-4 w-4" />
              )}
            </div>
          </div>
          <div
            className="mt-3 text-3xl font-bold font-mono tabular-nums tracking-tight"
            style={{
              color: summary.netPnl >= 0 ? "var(--pnl-pos)" : "var(--pnl-neg)",
            }}
          >
            <span className="fj-net-amount">{formatUsd(summary.netPnl, true)}</span>
          </div>
          <div className="mt-3 pt-3 border-t border-[var(--glass-border-subtle)] text-xs text-[var(--ink-secondary)] flex items-center justify-between font-mono tabular-nums">
            {hasManualNet ? <span>Termasuk P&L manual · Rincian fee tidak lengkap</span> : <>
              <span>Gross {formatUsd(summary.grossPnl, true)}</span>
              <span>Fee {formatUsd(summary.totalCommissions)}</span>
            </>}
          </div>
        </div>

        <div className="liquid-glass liquid-glass-interactive p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Win Rate & Distribusi
            </span>
            <div className="liquid-glass-subtle h-9 w-9 rounded-xl! flex items-center justify-center text-[var(--accent-cobalt)]">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums tracking-tight text-[var(--ink-primary)]">
            {summary.winRate.toFixed(1)}%
          </div>
          <div className="mt-3 pt-3 border-t border-[var(--glass-border-subtle)] text-xs font-mono tabular-nums flex items-center gap-1.5">
            <span
              className="px-2 py-0.5 rounded-full font-bold border"
              style={{
                background: "var(--pnl-pos-bg)",
                borderColor: "var(--pnl-pos-border)",
                color: "var(--pnl-pos)",
              }}
            >
              {summary.winCount}W
            </span>
            <span
              className="px-2 py-0.5 rounded-full font-bold border"
              style={{
                background: "var(--pnl-neg-bg)",
                borderColor: "var(--pnl-neg-border)",
                color: "var(--pnl-neg)",
              }}
            >
              {summary.lossCount}L
            </span>
            <span className="liquid-pill px-2 py-0.5 rounded-full text-[var(--ink-secondary)]">
              {summary.breakevenCount}BE
            </span>
            <span className="ml-auto text-[var(--ink-muted)]">
              {summary.totalTrades} trd
            </span>
          </div>
        </div>

        <div className="liquid-glass liquid-glass-interactive p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Profit Factor & Expectancy
            </span>
            <div className="liquid-glass-subtle h-9 w-9 rounded-xl! flex items-center justify-center text-[var(--accent-primary)]">
              <Target className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums tracking-tight text-[var(--ink-primary)]">
            {summary.profitFactor.toFixed(2)}
          </div>
          <div className="mt-3 pt-3 border-t border-[var(--glass-border-subtle)] text-xs text-[var(--ink-secondary)] flex items-center justify-between font-mono tabular-nums">
            <span>Exp {formatUsd(summary.expectancy, true)}</span>
            <span className="font-bold text-[var(--accent-cobalt)]">
              Avg {formatR(summary.avgRMultiple)}
            </span>
          </div>
        </div>

        <div className="liquid-glass liquid-glass-interactive p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--ink-secondary)]">
              Saldo Ekuitas & Drawdown
            </span>
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center border"
              style={{
                background: "var(--warn-bg)",
                borderColor: "var(--warn-border)",
                color: "var(--warn-text)",
              }}
            >
              <ShieldCheck className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 text-3xl font-bold font-mono tabular-nums tracking-tight text-[var(--ink-primary)]">
            {formatUsd(currentEquity)}
          </div>
          <div className="mt-3 pt-3 border-t border-[var(--glass-border-subtle)] text-xs text-[var(--ink-secondary)] flex items-center justify-between font-mono tabular-nums">
            <span>Max DD {formatUsd(-summary.maxDrawdown)}</span>
            <span className="font-bold text-[var(--accent-primary)]">
              Plan {summary.planAdherenceRate.toFixed(0)}%
            </span>
          </div>
        </div>
      </div>

      <Sections
        label="Analitik"
        panels={[
          {
            label: "Performa",
            content: (
              <>
                {" "}
                {/* Equity Curve & NY Session Breakdown */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 liquid-glass p-6 sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                      <div>
                        <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                          Kurva Ekuitas Kumulatif{" "}
                          <span className="italic text-[var(--accent-primary)]">
                            (USD)
                          </span>
                        </h3>
                        <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                          Pertumbuhan bersih saldo akun dari eksekusi ke
                          eksekusi
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-xs font-mono tabular-nums">
                        <span
                          className="px-3 py-1 rounded-full font-bold border"
                          style={{
                            background: "var(--pnl-pos-bg)",
                            borderColor: "var(--pnl-pos-border)",
                            color: "var(--pnl-pos)",
                          }}
                        >
                          Avg Win {formatUsd(summary.avgWin)}
                        </span>
                        <span
                          className="px-3 py-1 rounded-full font-bold border"
                          style={{
                            background: "var(--pnl-neg-bg)",
                            borderColor: "var(--pnl-neg-border)",
                            color: "var(--pnl-neg)",
                          }}
                        >
                          Avg Loss {formatUsd(summary.avgLoss)}
                        </span>
                      </div>
                    </div>

                    <div className="h-72 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={summary.equityCurve}>
                          <defs>
                            <linearGradient
                              id="eqLiquidGrad"
                              x1="0"
                              y1="0"
                              x2="0"
                              y2="1"
                            >
                              <stop
                                offset="5%"
                                stopColor={chartStroke}
                                stopOpacity={isDark ? 0.38 : 0.28}
                              />
                              <stop
                                offset="95%"
                                stopColor={chartStroke}
                                stopOpacity={0}
                              />
                            </linearGradient>
                          </defs>
                          <CartesianGrid
                            strokeDasharray="4 4"
                            stroke={chartGrid}
                            vertical={false}
                          />
                          <XAxis
                            dataKey="dateLabel"
                            stroke="transparent"
                            tick={{ fill: chartTick, fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                          />
                          <YAxis
                            stroke="transparent"
                            tick={{ fill: chartTick, fontSize: 11 }}
                            tickLine={false}
                            axisLine={false}
                            domain={["auto", "auto"]}
                            tickFormatter={(v) =>
                              `$${Number(v).toLocaleString()}`
                            }
                          />
                          <Tooltip
                            cursor={{
                              stroke: chartStroke,
                              strokeOpacity: 0.45,
                              strokeDasharray: "4 4",
                            }}
                            contentStyle={tooltipStyle}
                            labelStyle={tooltipLabelStyle}
                            itemStyle={tooltipItemStyle}
                            formatter={(val) => [
                              formatUsd(Number(val)),
                              "Saldo Ekuitas",
                            ]}
                          />
                          <Area
                            type="monotone"
                            dataKey="equity"
                            stroke={chartStroke}
                            strokeWidth={2.5}
                            fill="url(#eqLiquidGrad)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <div className="liquid-glass p-6 sm:p-7 flex flex-col justify-between">
                    <div>
                      <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                        Performa Sesi New York
                      </h3>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5 mb-4">
                        Temukan jam emas eksekusi NQ/MNQ (zona ET)
                      </p>

                      <div className="space-y-2.5">
                        {summary.sessionBreakdown.map((s) => (
                          <div
                            key={s.session}
                            className="liquid-glass-subtle p-3.5 hover:bg-[var(--glass-bg-hover)]"
                          >
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-bold text-[var(--ink-primary)]">
                                {s.session.replace("_", " ")}
                              </span>
                              <span
                                className="font-mono font-bold tabular-nums"
                                style={{
                                  color:
                                    s.netPnl > 0
                                      ? "var(--pnl-pos)"
                                      : s.netPnl < 0
                                        ? "var(--pnl-neg)"
                                        : "var(--ink-muted)",
                                }}
                              >
                                {formatUsd(s.netPnl, true)}
                              </span>
                            </div>
                            <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] mt-1">
                              <span>
                                {s.label.split("(")[1]?.replace(")", "") || ""}
                              </span>
                              <span className="font-mono tabular-nums">
                                {s.trades} trd • WR {s.winRate.toFixed(0)}%
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                {/* Day of Week Performance (Full-Width Clean Card) */}
                <div className="liquid-glass p-6 sm:p-7">
                  <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                    Net PnL Berdasarkan Hari (Senin – Jumat)
                  </h3>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5 mb-4">
                    Identifikasi hari paling konsisten & hari rawan overtrading
                  </p>
                  <div className="h-60 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={summary.dayOfWeekBreakdown}>
                        <CartesianGrid
                          strokeDasharray="4 4"
                          stroke={chartGrid}
                          vertical={false}
                        />
                        <XAxis
                          dataKey="day"
                          stroke="transparent"
                          tick={{ fill: chartTick, fontSize: 12 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          stroke="transparent"
                          tick={{ fill: chartTick, fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          tickFormatter={(v) => `$${v}`}
                        />
                        <Tooltip
                          cursor={{
                            fill: isDark
                              ? "rgba(255, 255, 255, 0.06)"
                              : "rgba(12, 12, 12, 0.05)",
                            radius: 10,
                          }}
                          contentStyle={tooltipStyle}
                          labelStyle={tooltipLabelStyle}
                          itemStyle={tooltipItemStyle}
                          formatter={(val) => [
                            formatUsd(Number(val), true),
                            "Net PnL",
                          ]}
                        />
                        <Bar dataKey="netPnl" radius={[10, 10, 4, 4]}>
                          {summary.dayOfWeekBreakdown.map((entry) => (
                            <Cell
                              key={entry.day}
                              fill={
                                entry.netPnl >= 0 ? barPosColor : barNegColor
                              }
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </>
            ),
          },
          ...(activeAccount && rules && rulesEval
            ? [
                {
                  label: "Aturan & risiko",
                  content: (
                    <>
                      {" "}
                      {/* Deep Refractive Account Rules & Pass Readiness Card */}
                      {activeAccount && rules && rulesEval && (
                        <div className="liquid-glass-deep p-6 sm:p-7">
                          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                            <div className="flex items-center gap-3.5">
                              <div className="liquid-orb h-11 w-11 flex items-center justify-center shrink-0">
                                {rulesEval.overallStatus === "BREACHED" ? (
                                  <ShieldAlert className="h-5 w-5 text-rose-200" />
                                ) : (
                                  <ShieldCheck className="h-5 w-5 text-white" />
                                )}
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h3 className="text-base font-bold tracking-[-0.02em] text-white">
                                    {isPracticeAccount(activeAccount)
                                      ? `${getAccountBadgeMeta(activeAccount).label} — ${activeAccount.name}`
                                      : `Account Rules & Pass Readiness — ${activeAccount.name}`}
                                  </h3>
                                  {isPracticeAccount(activeAccount) && (
                                    <span className="px-3 py-0.5 rounded-full text-[11px] font-mono font-bold border bg-violet-400/20 border-violet-300/45 text-violet-200">
                                      {activeAccount.accountType === "hindsight"
                                        ? "HINDSIGHT / SIMULASI"
                                        : "PAPER / DEMO"}
                                    </span>
                                  )}
                                  {rulesEval.hasAnyRuleEnabled && (
                                    <span
                                      className={`px-3 py-0.5 rounded-full text-[11px] font-mono font-bold border ${
                                        rulesEval.overallStatus === "PASSED"
                                          ? "bg-emerald-400/20 border-emerald-300/45 text-emerald-200"
                                          : rulesEval.overallStatus ===
                                              "BREACHED"
                                            ? "bg-rose-500/25 border-rose-300/45 text-rose-200"
                                            : rulesEval.overallStatus ===
                                                "WARNING"
                                              ? "bg-amber-400/20 border-amber-300/45 text-amber-200"
                                              : "bg-white/15 border-white/25 text-teal-100"
                                      }`}
                                    >
                                      {rulesEval.overallStatus === "PASSED"
                                        ? "SIAP PASS / PAYOUT"
                                        : rulesEval.overallStatus === "BREACHED"
                                          ? "ACCOUNT BREACHED"
                                          : rulesEval.overallStatus ===
                                              "WARNING"
                                            ? "PERHATIAN RULE"
                                            : "ACTIVE TRACKING"}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-white/75 mt-0.5">
                                  {rulesEval.hasAnyRuleEnabled
                                    ? `Modal ${formatUsd(activeAccount.initialBalance)} • Split ${rules.profitSplitPercent}% (Est. Payout ${formatUsd(rulesEval.estimatedPayoutUsd)})`
                                    : isPracticeAccount(activeAccount)
                                      ? "Mode simulasi/latihan (semua rule OFF, tidak bisa Breach & terpisah dari Prop Hub)."
                                      : "Belum ada rule aktif pada akun ini — klik Edit Rules untuk mengaktifkan Target Profit, Consistency, Loss Breach, atau Min Trading Days."}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {canPromoteEvalToFunded(
                                activeAccount,
                                rulesEval,
                              ) && (
                                <button
                                  type="button"
                                  onClick={onPromoteToFunded}
                                  className="px-4 py-2 rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 text-slate-950 hover:brightness-105 text-xs font-bold inline-flex items-center gap-1.5 shadow-md transition hover:scale-[1.02] cursor-pointer"
                                >
                                  <Award className="h-3.5 w-3.5" />
                                  {activeAccount.lifecycleStatus ===
                                  "EVAL_PASSED"
                                    ? "Buat Funded Baru"
                                    : "Naikkan ke Funded"}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={onEditAccountRules}
                                className="px-4 py-2 rounded-full bg-white text-slate-950 hover:bg-teal-50 text-xs font-bold inline-flex items-center gap-1.5 shadow-md transition hover:scale-[1.02] cursor-pointer"
                              >
                                <SlidersHorizontal className="h-3.5 w-3.5" />
                                Edit Rules Akun
                              </button>
                            </div>
                          </div>

                          {rulesEval.hasAnyRuleEnabled && (
                            <>
                              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                {rules.profitTargetEnabled && (
                                  <div className="rule-tile p-4">
                                    <div className="flex justify-between text-xs mb-1.5">
                                      <span className="text-white/80 font-medium">
                                        Pass Profit Target
                                      </span>
                                      <span className="font-mono font-bold text-emerald-300 tabular-nums">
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
                                        className="rule-bar bg-gradient-to-r from-emerald-500 to-emerald-300 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                                        style={{
                                          width: `${rulesEval.profitProgressPercent}%`,
                                        }}
                                      />
                                    </div>
                                    <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-white/75">
                                      <span>
                                        Sisa:{" "}
                                        {formatUsd(
                                          rulesEval.remainingProfitToPassUsd,
                                        )}
                                      </span>
                                      {rulesEval.effectiveProfitTargetUsd >
                                        rulesEval.baseProfitTargetUsd && (
                                        <span className="text-amber-200">
                                          Adjusted (Base{" "}
                                          {formatUsd(
                                            rulesEval.baseProfitTargetUsd,
                                          )}
                                          )
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {rules.consistencyEnabled && (
                                  <div className="rule-tile p-4">
                                    <div className="flex justify-between text-xs mb-1.5">
                                      <span className="text-white/80 font-medium">
                                        Consistency Rule (≤{" "}
                                        {rules.consistencyMaxPercent}%)
                                      </span>
                                      <span
                                        className={`font-mono font-bold tabular-nums ${
                                          rulesEval.isConsistencyCompliant
                                            ? "text-emerald-300"
                                            : "text-amber-300"
                                        }`}
                                      >
                                        {rulesEval.currentConsistencyPercent.toFixed(
                                          1,
                                        )}
                                        %
                                      </span>
                                    </div>
                                    <div className="rule-track">
                                      <div
                                        className={`rule-bar ${
                                          rulesEval.isConsistencyCompliant
                                            ? "bg-gradient-to-r from-teal-500 to-teal-300 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                                            : "bg-gradient-to-r from-amber-500 to-yellow-300 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                                        }`}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            rulesEval.currentConsistencyPercent,
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                    <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-white/75">
                                      <span>
                                        Best Day:{" "}
                                        {formatUsd(rulesEval.bestDayProfitUsd)}
                                      </span>
                                      {rulesEval.dailyProfitCapUsd != null && (
                                        <span>
                                          Cap/Hari:{" "}
                                          {formatUsd(
                                            rulesEval.dailyProfitCapUsd,
                                          )}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {rules.maxDrawdownEnabled && (
                                  <div className="rule-tile p-4">
                                    <div className="flex justify-between text-xs mb-1.5">
                                      <span className="text-white/80 font-medium inline-flex items-center gap-1">
                                        Loss Breach (
                                        {rules.drawdownType.replace("_", " ")})
                                        {rulesEval.isDrawdownLocked && (
                                          <Lock className="h-3 w-3 text-emerald-300" />
                                        )}
                                      </span>
                                      <span
                                        className={`font-mono font-bold tabular-nums ${
                                          rulesEval.isMaxDrawdownBreached
                                            ? "text-rose-300"
                                            : "text-amber-200"
                                        }`}
                                      >
                                        Buffer{" "}
                                        {formatUsd(
                                          rulesEval.remainingDrawdownBufferUsd,
                                        )}
                                      </span>
                                    </div>
                                    <div className="rule-track">
                                      <div
                                        className={`rule-bar ${
                                          rulesEval.isMaxDrawdownBreached ||
                                          rulesEval.usedDrawdownPercent >= 75
                                            ? "bg-gradient-to-r from-rose-500 to-rose-300 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                                            : "bg-gradient-to-r from-amber-500 to-amber-200 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                                        }`}
                                        style={{
                                          width: `${rulesEval.usedDrawdownPercent}%`,
                                        }}
                                      />
                                    </div>
                                    <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-white/75">
                                      <span>
                                        Floor:{" "}
                                        {formatUsd(
                                          rulesEval.breachFloorBalance,
                                        )}
                                      </span>
                                      <span>
                                        Limit {formatUsd(rules.maxDrawdownUsd)}
                                        {rulesEval.isDrawdownLocked
                                          ? " • Locked"
                                          : ""}
                                      </span>
                                    </div>
                                  </div>
                                )}

                                {rules.dailyLossEnabled && (
                                  <div className="rule-tile p-4">
                                    <div className="flex justify-between text-xs mb-1.5">
                                      <span className="text-white/80 font-medium">
                                        Daily Loss Limit (
                                        {rules.dailyLossAction === "HARD_BREACH"
                                          ? "Hard"
                                          : "Soft"}
                                        )
                                      </span>
                                      <span
                                        className={`font-mono font-bold tabular-nums ${
                                          rulesEval.todayNyPnl < 0
                                            ? "text-rose-300"
                                            : "text-emerald-300"
                                        }`}
                                      >
                                        {formatUsd(rulesEval.todayNyPnl, true)}{" "}
                                        / -{formatUsd(rules.dailyLossLimitUsd)}
                                      </span>
                                    </div>
                                    <div className="rule-track">
                                      <div
                                        className="rule-bar bg-gradient-to-r from-rose-500 to-rose-300 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                                        style={{
                                          width: `${
                                            rules.dailyLossLimitUsd > 0
                                              ? Math.min(
                                                  100,
                                                  (rulesEval.todayLossUsedUsd /
                                                    rules.dailyLossLimitUsd) *
                                                    100,
                                                )
                                              : 0
                                          }%`,
                                        }}
                                      />
                                    </div>
                                    <div className="mt-2 text-[11px] font-mono text-white/75">
                                      Tanggal NY: {rulesEval.todayNyDate}
                                    </div>
                                  </div>
                                )}

                                {(rules.minTradingDaysEnabled ||
                                  rules.maxTradingDaysEnabled) && (
                                  <div className="rule-tile p-4">
                                    <div className="flex justify-between text-xs mb-1.5">
                                      <span className="text-white/80 font-medium">
                                        Hari Trading (Pass / Limit)
                                      </span>
                                      <span className="font-mono font-bold text-white tabular-nums">
                                        {rules.minTradingDaysEnabled
                                          ? `${rulesEval.qualifyingTradingDays} / ${rules.minTradingDays} hari`
                                          : `${rulesEval.totalTradingDays} hari`}
                                      </span>
                                    </div>
                                    {rules.minTradingDaysEnabled && (
                                      <div className="rule-track">
                                        <div
                                          className="rule-bar bg-gradient-to-r from-cyan-500 to-cyan-300 shadow-[0_0_12px_rgba(210,210,210,0.2)]"
                                          style={{
                                            width: `${Math.min(
                                              100,
                                              (rulesEval.qualifyingTradingDays /
                                                Math.max(
                                                  1,
                                                  rules.minTradingDays,
                                                )) *
                                                100,
                                            )}%`,
                                          }}
                                        />
                                      </div>
                                    )}
                                    <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-white/75">
                                      <span>
                                        {rules.minQualifyingDayProfitEnabled &&
                                        rules.minQualifyingDayProfitUsd > 0
                                          ? `Min +$${rules.minQualifyingDayProfitUsd}/hari`
                                          : `Total aktif: ${rulesEval.totalTradingDays} hari`}
                                      </span>
                                      {rules.maxTradingDaysEnabled && (
                                        <span>
                                          Sisa deadline:{" "}
                                          {rulesEval.daysRemaining}h
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>

                              {rulesEval.checklist.length > 0 && (
                                <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap gap-2">
                                  {rulesEval.checklist.map((item) => (
                                    <div
                                      key={item.key}
                                      title={item.detail}
                                      className={`px-3 py-1.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 border ${
                                        item.status === "PASS"
                                          ? "bg-emerald-400/15 border-emerald-300/35 text-emerald-100"
                                          : item.status === "BREACHED"
                                            ? "bg-rose-500/25 border-rose-300/45 text-rose-100"
                                            : item.status === "WARNING"
                                              ? "bg-amber-400/20 border-amber-300/40 text-amber-100"
                                              : "bg-white/10 border-white/18 text-white/85"
                                      }`}
                                    >
                                      {item.status === "PASS" ? (
                                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
                                      ) : item.status === "BREACHED" ? (
                                        <XCircle className="h-3.5 w-3.5 text-rose-300" />
                                      ) : (
                                        <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />
                                      )}
                                      <span className="font-semibold">
                                        {item.label}:
                                      </span>
                                      <span className="opacity-90">
                                        {item.detail}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </>
                  ),
                },
              ]
            : []),
          {
            label: "Dampak berita",
            content: (
              <>
                {" "}
                {/* Auto-Overlay Economic Calendar: News Leakage Audit & Weekly USD Schedule */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-4">
                  <div className="lg:col-span-2 liquid-glass p-6 sm:p-7 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-400">
                          <Flame className="h-3.5 w-3.5" />
                          Auto-Overlay Kalender Ekonomi (USD Red & Orange)
                        </div>
                        <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)] mt-0.5">
                          Audit Kebocoran Trading di Sekitar News Besar
                        </h3>
                      </div>

                      <div className="inline-flex items-center gap-1.5 text-[11px]">
                        <span className="text-[var(--ink-muted)]">
                          Jendela:
                        </span>
                        <div className="inline-flex rounded-full liquid-pill p-0.5">
                          {[10, 15, 30, 60].map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => onChangeNewsWindow(m)}
                              className={`px-2.5 py-0.5 rounded-full font-mono font-semibold cursor-pointer ${
                                newsWindowMinutes === m
                                  ? "bg-white text-slate-950 shadow-sm"
                                  : "text-[var(--ink-secondary)]"
                              }`}
                            >
                              ±{m}m
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {[
                        {
                          title: "Red Folder (High)",
                          dot: "bg-rose-500",
                          stat: newsLeakage.redNews,
                          subtitle: "CPI, NFP, FOMC, PPI",
                        },
                        {
                          title: "Orange Folder (Medium)",
                          dot: "bg-amber-400",
                          stat: newsLeakage.orangeNews,
                          subtitle: "Jobless Claims, PMI, Speech",
                        },
                        {
                          title: "Market Normal (Clean)",
                          dot: "bg-emerald-400",
                          stat: newsLeakage.cleanMarket,
                          subtitle: `Di luar ±${newsWindowMinutes}m news USD`,
                        },
                      ].map((bucket) => (
                        <div
                          key={bucket.title}
                          className="liquid-glass-subtle p-4"
                        >
                          <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                            <span
                              className={`h-2.5 w-2.5 rounded-full ${bucket.dot}`}
                            />
                            {bucket.title}
                          </div>
                          <div
                            className="mt-2.5 text-2xl font-bold font-mono tabular-nums"
                            style={{
                              color:
                                bucket.stat.netPnl > 0
                                  ? "var(--pnl-pos)"
                                  : bucket.stat.netPnl < 0
                                    ? "var(--pnl-neg)"
                                    : "var(--ink-primary)",
                            }}
                          >
                            {formatUsd(bucket.stat.netPnl, true)}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[var(--ink-secondary)]">
                            <span>{bucket.stat.trades} trd</span>
                            <span>WR {bucket.stat.winRate.toFixed(0)}%</span>
                          </div>
                          <div className="text-[10px] text-[var(--ink-muted)] mt-1">
                            {bucket.subtitle}
                          </div>
                        </div>
                      ))}
                    </div>

                    {newsLeakage.allNews.trades > 0 &&
                      newsLeakage.allNews.netPnl < 0 && (
                        <div
                          className="p-3.5 rounded-2xl border text-xs font-semibold flex items-center gap-2"
                          style={{
                            background: "var(--pnl-neg-bg)",
                            borderColor: "var(--pnl-neg-border)",
                            color: "var(--pnl-neg)",
                          }}
                        >
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                          <span>
                            Kebocoran Terdeteksi: {newsLeakage.allNews.trades}{" "}
                            transaksi dalam ±{newsWindowMinutes}m rilis berita
                            USD menghasilkan{" "}
                            {formatUsd(newsLeakage.allNews.netPnl, true)} (WR{" "}
                            {newsLeakage.allNews.winRate.toFixed(0)}%).
                            Pertimbangkan hindari entry dekat news merah!
                          </span>
                        </div>
                      )}
                  </div>

                  {/* Upcoming Weekly USD News Quick Card */}
                  <div className="liquid-glass p-6 sm:p-7 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)] inline-flex items-center gap-2">
                          <BellRing className="h-4 w-4 text-[var(--accent-primary)]" />
                          Weekly USD News
                        </h3>
                        <span className="liquid-pill px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold">
                          {newsDigest.redCount}R • {newsDigest.orangeCount}O
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5 mb-4">
                        Jadwal Red & Orange Folder USD minggu ini (ForexFactory)
                      </p>

                      {newsDigest.weekEvents.length === 0 ? (
                        <div className="liquid-glass-subtle p-5 text-center text-xs text-[var(--ink-muted)]">
                          Belum ada jadwal USD minggu ini. Klik tombol di bawah
                          untuk sinkronisasi ForexFactory.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {(newsDigest.upcomingEvents.length > 0
                            ? newsDigest.upcomingEvents
                            : newsDigest.weekEvents
                          )
                            .slice(0, 4)
                            .map((ev) => (
                              <div
                                key={ev.id}
                                className="liquid-glass-subtle p-3 flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span
                                    className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                                      ev.impact === "High"
                                        ? "bg-rose-500"
                                        : "bg-amber-400"
                                    }`}
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold text-[var(--ink-primary)] truncate">
                                      {ev.title}
                                    </div>
                                    <div className="text-[10px] font-mono text-[var(--ink-muted)]">
                                      {new Intl.DateTimeFormat("id-ID", {
                                        timeZone: "America/New_York",
                                        weekday: "short",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                        hour12: false,
                                      }).format(new Date(ev.eventTime))}{" "}
                                      ET
                                    </div>
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold shrink-0 ${
                                    ev.impact === "High"
                                      ? "bg-rose-500/20 text-rose-400"
                                      : "bg-amber-500/20 text-amber-400"
                                  }`}
                                >
                                  {ev.impact === "High" ? "RED" : "ORG"}
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={onOpenNewsDrawer}
                      className="liquid-pill w-full py-2.5 rounded-full text-xs font-bold cursor-pointer"
                    >
                      Buka List Weekly & Notifikasi →
                    </button>
                  </div>
                </div>
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
