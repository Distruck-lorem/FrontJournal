"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Sparkles,
} from "lucide-react";
import {
  calculatePositionSize,
  round4,
  type TradeDirection,
} from "@/lib/futures-math";
import { INSTRUMENT_SPECS, type FuturesSymbol } from "@/lib/futures-specs";
import { sanitizePriceInput } from "@/lib/price-input";
import type { DraftTradePrefill, JournalAccount } from "@/types/journal";
import { formatUsd } from "./formatters";

interface CalculatorTabProps {
  activeAccount: JournalAccount | null;
  currentEquity: number;
  onCreateDraftTrade: (prefill: DraftTradePrefill) => void;
}

export function CalculatorTab({
  activeAccount,
  currentEquity,
  onCreateDraftTrade,
}: CalculatorTabProps) {
  const [balance, setBalance] = useState(() =>
    String(Math.round(currentEquity || 50000))
  );
  const [riskMode, setRiskMode] = useState<"PERCENT" | "USD">("PERCENT");
  const [riskValue, setRiskValue] = useState("0.5");
  const [symbol, setSymbol] = useState<FuturesSymbol>(
    (activeAccount?.defaultSymbol as FuturesSymbol) || "MNQ"
  );
  const [direction, setDirection] = useState<TradeDirection>("LONG");
  const [entryPrice, setEntryPrice] = useState("");
  const [slInputMode, setSlInputMode] = useState<"POINTS" | "PRICE">("POINTS");
  const [slPointsInput, setSlPointsInput] = useState("15");
  const [slPriceInput, setSlPriceInput] = useState("");

  const resolvedSlPoints = useMemo(() => {
    if (slInputMode === "POINTS") {
      return Math.max(0, Number.parseFloat(slPointsInput) || 0);
    }
    const e = Number.parseFloat(entryPrice) || 0;
    const s = Number.parseFloat(slPriceInput) || 0;
    return Math.abs(e - s);
  }, [slInputMode, slPointsInput, entryPrice, slPriceInput]);

  const result = useMemo(() => {
    return calculatePositionSize({
      accountBalance: Number.parseFloat(balance) || 50000,
      riskMode,
      riskValue: Number.parseFloat(riskValue) || 0,
      symbol,
      direction,
      entryPrice: Number.parseFloat(entryPrice) || undefined,
      stopLossPoints: resolvedSlPoints,
    });
  }, [
    balance,
    riskMode,
    riskValue,
    symbol,
    direction,
    entryPrice,
    resolvedSlPoints,
  ]);

  const maxLimitForRecommended = useMemo(() => {
    const r = activeAccount?.rules;
    if (!r?.maxContractsEnabled) return null;
    const isMicro =
      result.recommendedSymbol === "MNQ" ||
      result.recommendedSymbol === "MES" ||
      result.recommendedSymbol === "MYM";
    return isMicro ? r.maxMicroContracts : r.maxMiniContracts;
  }, [activeAccount, result.recommendedSymbol]);

  const exceedsAccountContractLimit =
    maxLimitForRecommended != null &&
    result.recommendedContracts > maxLimitForRecommended;

  function handleSendToJournal() {
    const entry = Number.parseFloat(entryPrice);
    const hasEntry = !Number.isNaN(entry) && entry > 0;
    const dirMult = direction === "LONG" ? 1 : -1;
    const computedSl = hasEntry
      ? round4(entry - resolvedSlPoints * dirMult)
      : undefined;
    const tp2R = result.targets.find((t) => t.rMultiple === 2)?.targetPrice;

    onCreateDraftTrade({
      symbol: result.recommendedSymbol,
      direction,
      contracts: Math.max(1, result.recommendedContracts),
      entryPrice: hasEntry ? entry : undefined,
      stopLoss: computedSl,
      takeProfit: tp2R ?? undefined,
    });
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Liquid Glass Input Panel */}
      <div className="lg:col-span-5 liquid-glass p-6 sm:p-7 space-y-5 self-start">
        <div className="flex items-center gap-3">
          <div className="liquid-orb h-11 w-11 flex items-center justify-center shrink-0">
            <Calculator className="h-5 w-5 text-white" />
          </div>
          <div>
            <h2 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
              Parameter Risiko Pre-Trade
            </h2>
            <p className="text-xs text-[var(--ink-secondary)]">
              Sudah memperhitungkan komisi round-turn kontrak
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
              Saldo Akun (USD)
            </label>
            <input
              type="number"
              value={balance}
              onChange={(e) => setBalance(e.target.value)}
              className="liquid-input w-full px-4 py-2.5 rounded-2xl text-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
              Instrumen Utama
            </label>
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value as FuturesSymbol)}
              className="liquid-input w-full px-4 py-2.5 rounded-2xl text-sm font-mono"
            >
              {Object.values(INSTRUMENT_SPECS).map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} (${s.pointValue}/pt)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Batas Risiko Trade
            </label>
            <div className="inline-flex rounded-full liquid-pill p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setRiskMode("PERCENT");
                  setRiskValue("0.5");
                }}
                className={`px-3 py-1 rounded-full font-semibold transition cursor-pointer ${
                  riskMode === "PERCENT"
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                % Saldo
              </button>
              <button
                type="button"
                onClick={() => {
                  setRiskMode("USD");
                  setRiskValue("250");
                }}
                className={`px-3 py-1 rounded-full font-semibold transition cursor-pointer ${
                  riskMode === "USD"
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                Nominal $
              </button>
            </div>
          </div>

          <input
            type="number"
            step="0.1"
            value={riskValue}
            onChange={(e) => setRiskValue(e.target.value)}
            className="liquid-input w-full px-4 py-2.5 rounded-2xl text-sm font-mono"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {(riskMode === "PERCENT"
              ? ["0.25", "0.5", "1.0", "1.5"]
              : ["100", "200", "250", "500"]
            ).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setRiskValue(preset)}
                className={`px-3 py-1 rounded-full text-[11px] font-mono font-semibold cursor-pointer ${
                  riskValue === preset
                    ? "liquid-cta"
                    : "liquid-pill text-[var(--ink-secondary)]"
                }`}
              >
                {riskMode === "PERCENT" ? `${preset}%` : `$${preset}`}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
              Arah Setup
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full liquid-pill">
              <button
                type="button"
                onClick={() => setDirection("LONG")}
                className={`py-1.5 rounded-full text-xs font-mono font-bold transition cursor-pointer ${
                  direction === "LONG"
                    ? "bg-emerald-500 text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                LONG
              </button>
              <button
                type="button"
                onClick={() => setDirection("SHORT")}
                className={`py-1.5 rounded-full text-xs font-mono font-bold transition cursor-pointer ${
                  direction === "SHORT"
                    ? "bg-rose-500 text-white shadow-sm"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                SHORT
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
              Rencana Entry Price
            </label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Paste / ketik harga entry"
              value={entryPrice}
              onPaste={(e) => {
                const c = sanitizePriceInput(e.clipboardData.getData("text"));
                if (c) {
                  e.preventDefault();
                  setEntryPrice(c);
                }
              }}
              onChange={(e) =>
                setEntryPrice(
                  /[$,\s]/.test(e.target.value)
                    ? sanitizePriceInput(e.target.value)
                    : e.target.value.replace(/[^0-9.]/g, "")
                )
              }
              className="liquid-input w-full px-4 py-2.5 rounded-2xl text-sm font-mono placeholder:text-[var(--ink-muted)]"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-semibold text-[var(--ink-secondary)]">
              Jarak Stop Loss
            </label>
            <div className="inline-flex rounded-full liquid-pill p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setSlInputMode("POINTS")}
                className={`px-3 py-1 rounded-full font-semibold transition cursor-pointer ${
                  slInputMode === "POINTS"
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                Jarak Points
              </button>
              <button
                type="button"
                onClick={() => setSlInputMode("PRICE")}
                className={`px-3 py-1 rounded-full font-semibold transition cursor-pointer ${
                  slInputMode === "PRICE"
                    ? "bg-white text-slate-950 shadow-sm"
                    : "text-[var(--ink-secondary)]"
                }`}
              >
                Level Harga SL
              </button>
            </div>
          </div>

          {slInputMode === "POINTS" ? (
            <input
              type="text"
              inputMode="decimal"
              placeholder="Jarak stop loss (points)"
              value={slPointsInput}
              onChange={(e) =>
                setSlPointsInput(e.target.value.replace(/[^0-9.]/g, ""))
              }
              className="liquid-input w-full px-4 py-2.5 rounded-2xl text-sm font-mono placeholder:text-[var(--ink-muted)]"
            />
          ) : (
            <input
              type="text"
              inputMode="decimal"
              placeholder="Paste / ketik harga SL"
              value={slPriceInput}
              onPaste={(e) => {
                const c = sanitizePriceInput(e.clipboardData.getData("text"));
                if (c) {
                  e.preventDefault();
                  setSlPriceInput(c);
                }
              }}
              onChange={(e) =>
                setSlPriceInput(
                  /[$,\s]/.test(e.target.value)
                    ? sanitizePriceInput(e.target.value)
                    : e.target.value.replace(/[^0-9.]/g, "")
                )
              }
              className="liquid-input w-full px-4 py-2.5 rounded-2xl text-sm font-mono placeholder:text-[var(--ink-muted)]"
            />
          )}
          <div className="text-xs font-mono tabular-nums text-[var(--ink-secondary)] mt-2">
            Jarak SL:{" "}
            <strong className="text-[var(--ink-primary)]">
              {result.stopLossPoints.toFixed(2)} pt
            </strong>{" "}
            ({result.stopLossTicks} ticks) • Budget:{" "}
            <strong className="text-[var(--accent-primary)]">
              {formatUsd(result.riskBudgetUsd)}
            </strong>
          </div>
        </div>
      </div>

      {/* Output: Deep Refractive Action Card + Side-by-Side Liquid Cards */}
      <div className="lg:col-span-7 space-y-6">
        <div className="liquid-glass-deep p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-semibold text-teal-100">
                <Sparkles className="h-3.5 w-3.5 text-teal-300" />
                Rekomendasi Ukuran Posisi Optimal
              </div>
              <div className="mt-4 text-4xl sm:text-5xl font-extrabold font-mono tabular-nums tracking-tight text-white">
                {result.recommendedContracts} Kontrak{" "}
                <span className="italic text-teal-200">
                  {result.recommendedSymbol}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-white/80 mt-2">
                Risiko aktual termasuk komisi round-turn:{" "}
                <strong className="font-mono text-white">
                  {formatUsd(
                    result.recommendedSymbol === "NQ"
                      ? result.nqComparison.totalDollarRisk
                      : result.recommendedSymbol === "MNQ"
                      ? result.mnqComparison.totalDollarRisk
                      : result.selected.totalDollarRisk
                  )}
                </strong>{" "}
                dari budget {formatUsd(result.riskBudgetUsd)}.
              </p>
            </div>
            <div className="liquid-orb h-14 w-14 shrink-0 hidden sm:block" />
          </div>

          {exceedsAccountContractLimit && maxLimitForRecommended != null && (
            <div className="mt-4 p-3.5 rounded-2xl bg-amber-400/20 border border-amber-300/40 text-amber-100 text-xs flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
              <span>
                Peringatan Limit Akun: Rekomendasi ({result.recommendedContracts}{" "}
                {result.recommendedSymbol}) melebihi batas maksimal akunmu (
                <strong>{maxLimitForRecommended} kontrak</strong>).
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleSendToJournal}
            className="mt-6 w-full py-3.5 rounded-full bg-white text-slate-950 hover:bg-teal-50 font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition hover:scale-[1.01] cursor-pointer"
          >
            Catat sebagai Draft Trade ke Jurnal
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* NQ vs MNQ Side-by-Side Comparison */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {[
            {
              title: "Micro E-mini (MNQ • $2/pt)",
              opt: result.mnqComparison,
            },
            {
              title: "E-mini Penuh (NQ • $20/pt)",
              opt: result.nqComparison,
            },
          ].map(({ title, opt }) => {
            const isRec = result.recommendedSymbol === opt.symbol;
            return (
              <div
                key={opt.symbol}
                className={`liquid-glass liquid-glass-interactive p-6 ${
                  isRec ? "ring-2 ring-[var(--accent-primary)]" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink-secondary)]">
                    {title}
                  </span>
                  {isRec && (
                    <span
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border"
                      style={{
                        background: "var(--pnl-pos-bg)",
                        borderColor: "var(--pnl-pos-border)",
                        color: "var(--pnl-pos)",
                      }}
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Optimal
                    </span>
                  )}
                </div>
                <div className="mt-3 text-3xl font-bold font-mono tabular-nums text-[var(--ink-primary)]">
                  {opt.maxContracts}{" "}
                  <span className="text-base font-sans font-semibold text-[var(--ink-muted)]">
                    Kontrak
                  </span>
                </div>
                <div className="mt-4 pt-3 border-t border-[var(--glass-border-subtle)] space-y-1.5 text-xs font-mono tabular-nums text-[var(--ink-secondary)]">
                  <div className="flex justify-between">
                    <span>Risiko / Kontrak</span>
                    <span className="text-[var(--ink-primary)] font-semibold">
                      {formatUsd(opt.riskPerContractUsd)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Risiko + Fee</span>
                    <span className="text-[var(--accent-primary)] font-bold">
                      {formatUsd(opt.totalDollarRisk)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Estimasi Fee RT</span>
                    <span>{formatUsd(opt.roundTurnFee)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Take Profit Ladder */}
        <div className="liquid-glass p-6 sm:p-7">
          <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)] mb-4">
            Tangga Target Take Profit ({result.recommendedContracts}{" "}
            {result.recommendedSymbol})
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            {result.targets.map((t) => (
              <div
                key={t.rMultiple}
                className="liquid-glass-subtle p-4 hover:bg-[var(--glass-bg-hover)]"
              >
                <div className="text-xs font-mono font-bold text-[var(--accent-cobalt)]">
                  {t.rMultiple}R (+{t.targetPoints} pt)
                </div>
                <div className="text-lg font-mono tabular-nums font-bold text-[var(--ink-primary)] mt-1">
                  {t.targetPrice != null ? t.targetPrice.toFixed(2) : "—"}
                </div>
                <div
                  className="text-xs font-mono tabular-nums font-bold mt-1"
                  style={{ color: "var(--pnl-pos)" }}
                >
                  {formatUsd(t.projectedNetProfit, true)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
