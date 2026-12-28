"use client";

import { useState } from "react";
import { Check, Loader2, SlidersHorizontal, Sparkles, X } from "lucide-react";
import {
  DEFAULT_CUSTOM_RULES,
  PROP_RULE_TEMPLATES,
  type AccountRulesConfig,
  type DailyLossAction,
  type DrawdownType,
  type PropRuleTemplate,
} from "@/lib/account-rules";
import {
  isPracticeAccount,
  LIFECYCLE_STATUS_META,
  normalizeLifecycleStatus,
  PROP_FIRM_PRESETS,
  type AccountLifecycleStatus,
} from "@/lib/prop-hub";
import type { JournalAccount } from "@/types/journal";

interface AccountRulesModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (selectedId?: string) => Promise<void>;
  editingAccount: JournalAccount | null;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer ${
        checked
          ? "bg-teal-500 border-teal-300/60"
          : "bg-slate-500/35 border-[var(--glass-border-subtle)]"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function AccountRulesModal(props: AccountRulesModalProps) {
  return props.open ? (
    <AccountEditor key={props.editingAccount?.id ?? "new"} {...props} />
  ) : null;
}
function AccountEditor({
  onClose,
  onSaved,
  editingAccount: a,
}: AccountRulesModalProps) {
  const editingAccount = a;
  const [name, setName] = useState(a?.name ?? "");
  const [firmName, setFirmName] = useState(a?.firmName ?? "");
  const [accountType, setAccountType] = useState(a?.accountType ?? "personal");
  const [lifecycleStatus, setLifecycleStatus] =
    useState<AccountLifecycleStatus>(
      normalizeLifecycleStatus(a?.lifecycleStatus, a?.accountType),
    );
  const [initialBalance, setInitialBalance] = useState(
    String(a?.initialBalance ?? 50000),
  );
  const [defaultSymbol, setDefaultSymbol] = useState(a?.defaultSymbol || "MNQ");
  const [defaultFeePerSide, setDefaultFeePerSide] = useState(
    String(a?.defaultFeePerSide ?? 0.62),
  );
  const [rules, setRules] = useState<AccountRulesConfig>({
    ...DEFAULT_CUSTOM_RULES,
    ...a?.rules,
  });
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function applyTemplate(tpl: PropRuleTemplate) {
    const previous = PROP_RULE_TEMPLATES.find((p) => p.id === selectedPresetId);
    setSelectedPresetId(tpl.id);
    if (
      !editingAccount &&
      (!name.trim() ||
        name === "Akun " + previous?.label ||
        name === "Akun Custom")
    ) {
      setName(tpl.id === "custom_blank" ? "Akun Custom" : `Akun ${tpl.label}`);
    }
    if (!editingAccount) {
      setAccountType(tpl.accountType);
      setLifecycleStatus(
        tpl.accountType === "prop_funded" ? "FUNDED_ACTIVE" : "EVAL_ACTIVE",
      );
    }
    setInitialBalance(String(tpl.initialBalance));
    setDefaultSymbol(tpl.defaultSymbol);
    setDefaultFeePerSide(String(tpl.defaultFeePerSide));
    setRules({ ...tpl.rules });
  }

  function updateRule<K extends keyof AccountRulesConfig>(
    key: K,
    value: AccountRulesConfig[K],
  ) {
    setRules((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Nama akun wajib diisi.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const payload = {
        id: editingAccount?.id,
        name: name.trim() || "Akun Trading Custom",
        firmName: isPracticeAccount({ accountType })
          ? null
          : firmName.trim() || null,
        accountType,
        lifecycleStatus,
        initialBalance: Number(initialBalance) || 50000,
        defaultSymbol,
        defaultFeePerSide: Number(defaultFeePerSide) || 0,
        rules,
      };

      const res = await fetch("/api/accounts", {
        method: editingAccount ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal menyimpan aturan akun");
      }
      await onSaved(json.account?.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setSaving(false);
    }
  }

  const idealDailyCap =
    rules.profitTargetEnabled && rules.consistencyEnabled
      ? Math.round(
          (rules.profitTargetUsd || 0) *
            ((rules.consistencyMaxPercent || 50) / 100),
        )
      : null;

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center p-2 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-editor-title"
        className="liquid-modal am-editor w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        {/* Deep Glass Header */}
        <div className="shrink-0 liquid-glass-deep! rounded-none! border-x-0! border-t-0! px-4 sm:px-7 py-4 sm:py-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="liquid-orb h-10 w-10 flex items-center justify-center shrink-0">
              <SlidersHorizontal className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 id="account-editor-title" className="text-lg font-bold">
                {editingAccount ? "Edit akun" : "Tambah akun"}
              </h2>
              <p className="text-xs text-[var(--ink-secondary)]">
                {a
                  ? a.name + " · " + (a.firmName || a.defaultSymbol)
                  : "Atur profil, biaya, dan batas risiko."}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup pengaturan akun"
            disabled={saving}
            onClick={onClose}
            className="h-9 w-9 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="min-h-0 flex flex-col">
          <div className="p-4 sm:p-7 space-y-5 min-h-0 overflow-y-auto">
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

            {/* Universal Account Size Presets */}
            <details className="am-fold" open={!editingAccount}>
              <summary>
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Preset akun <small>Opsional</small>
              </summary>
              {editingAccount && (
                <p className="text-xs mb-3">
                  Preset akan mengganti saldo awal, instrumen, biaya, dan aturan
                  pada formulir ini.
                </p>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PROP_RULE_TEMPLATES.map((tpl) => {
                  const isActive = selectedPresetId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplate(tpl)}
                      className={`px-3.5 py-2.5 rounded-2xl text-left transition cursor-pointer border ${
                        isActive
                          ? "bg-[var(--accent-primary)]/18 border-[var(--accent-primary)] text-[var(--ink-primary)] shadow-sm"
                          : "liquid-pill border-[var(--glass-border-subtle)]"
                      }`}
                    >
                      <div className="text-xs font-bold font-mono">
                        {tpl.label}
                      </div>
                      <div className="text-[10px] text-[var(--ink-secondary)] mt-0.5 leading-snug">
                        {tpl.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </details>

            {/* Account Identity & Specs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="am-name"
                  className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Nama Akun *
                </label>
                <input
                  id="am-name"
                  type="text"
                  required
                  placeholder="Mis: Alpha 50K #1 / Personal MNQ"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold"
                />
              </div>

              <div>
                <label
                  htmlFor="am-accountType"
                  className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Jenis akun
                </label>
                <select
                  id="am-accountType"
                  value={accountType}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setAccountType(nextType);
                    if (!editingAccount)
                      setLifecycleStatus(
                        nextType === "prop_funded"
                          ? "FUNDED_ACTIVE"
                          : "EVAL_ACTIVE",
                      );
                    if (nextType === "demo" || nextType === "hindsight") {
                      if (!editingAccount && !name.trim()) {
                        setName(
                          nextType === "hindsight"
                            ? "Hindsight / Replay"
                            : "Paper / Demo",
                        );
                      }
                      if (nextType === "hindsight" && !editingAccount) {
                        setDefaultFeePerSide("0");
                      }
                      if (!editingAccount) {
                        setRules({ ...DEFAULT_CUSTOM_RULES });
                      }
                    }
                  }}
                  className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold"
                >
                  <option value="prop_eval">Prop Evaluation / Challenge</option>
                  <option value="prop_funded">
                    Prop Funded / Qualified (PA)
                  </option>
                  <option value="personal">Personal Live Account</option>
                  <option value="demo">Paper / Demo (Simulasi)</option>
                  <option value="hindsight">
                    Hindsight / Replay (Backtest)
                  </option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="am-firmName"
                  className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Nama Prop Firm (Opsional)
                </label>
                <input
                  id="am-firmName"
                  type="text"
                  list="account-firm-presets"
                  disabled={isPracticeAccount({ accountType })}
                  placeholder={
                    isPracticeAccount({ accountType })
                      ? "Tidak berlaku untuk Paper / Hindsight"
                      : "Mis: Topstep / Funded Family One"
                  }
                  value={isPracticeAccount({ accountType }) ? "" : firmName}
                  onChange={(e) => setFirmName(e.target.value)}
                  className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                />
                <datalist id="account-firm-presets">
                  {PROP_FIRM_PRESETS.map((f) => (
                    <option key={f} value={f} />
                  ))}
                </datalist>
              </div>

              <div>
                <label
                  htmlFor="am-lifecycleStatus"
                  className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Status akun
                </label>
                <select
                  id="am-lifecycleStatus"
                  value={lifecycleStatus}
                  disabled={isPracticeAccount({ accountType })}
                  onChange={(e) =>
                    setLifecycleStatus(e.target.value as AccountLifecycleStatus)
                  }
                  className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-semibold disabled:opacity-50"
                >
                  {(
                    Object.keys(
                      LIFECYCLE_STATUS_META,
                    ) as AccountLifecycleStatus[]
                  ).map((k) => (
                    <option key={k} value={k}>
                      {LIFECYCLE_STATUS_META[k].label}
                    </option>
                  ))}
                </select>
                {isPracticeAccount({ accountType }) && (
                  <p className="text-[10px] text-[var(--ink-muted)] mt-1">
                    Akun simulasi/hindsight tidak masuk Prop Hub & tidak bisa
                    breach.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="am-initialBalance"
                  className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Saldo Awal (USD)
                </label>
                <input
                  id="am-initialBalance"
                  type="number"
                  required
                  min="100"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="am-defaultSymbol"
                  className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Instrumen Default
                </label>
                <select
                  id="am-defaultSymbol"
                  value={defaultSymbol}
                  onChange={(e) => {
                    const sym = e.target.value;
                    setDefaultSymbol(sym);
                    setDefaultFeePerSide(
                      sym === "NQ" || sym === "ES" ? "2.10" : "0.62",
                    );
                  }}
                  className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                >
                  <option value="MNQ">MNQ (Micro Nasdaq • $2/pt)</option>
                  <option value="NQ">NQ (E-mini Nasdaq • $20/pt)</option>
                  <option value="NAS100">NAS100 (CFD)</option>
                  <option value="MES">MES (Micro S&P 500)</option>
                  <option value="ES">ES (E-mini S&P 500)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="am-defaultFeePerSide"
                  className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Fee / Kontrak / Sisi ($)
                </label>
                <input
                  id="am-defaultFeePerSide"
                  type="number"
                  step="0.01"
                  value={defaultFeePerSide}
                  onChange={(e) => setDefaultFeePerSide(e.target.value)}
                  className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="am-rules.profitSplitPercent"
                  className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1"
                >
                  Profit Split Payout (%)
                </label>
                <input
                  id="am-rules.profitSplitPercent"
                  type="number"
                  min="1"
                  max="100"
                  value={rules.profitSplitPercent}
                  onChange={(e) =>
                    updateRule(
                      "profitSplitPercent",
                      Math.min(100, Math.max(1, Number(e.target.value) || 100)),
                    )
                  }
                  className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                />
              </div>
            </div>

            <details
              className="am-fold"
              onInvalidCapture={(e) => {
                e.currentTarget.open = true;
              }}
            >
              <summary>
                <SlidersHorizontal size={15} />
                Aturan & risiko{" "}
                <small>
                  {
                    [
                      rules.profitTargetEnabled,
                      rules.consistencyEnabled,
                      rules.maxDrawdownEnabled,
                      rules.dailyLossEnabled,
                      rules.minTradingDaysEnabled ||
                        rules.maxTradingDaysEnabled,
                      rules.maxContractsEnabled,
                    ].filter(Boolean).length
                  }{" "}
                  aktif
                </small>
              </summary>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Rule 1: Pass Profit Target */}
                <div
                  className={`liquid-glass-subtle p-5 ${
                    rules.profitTargetEnabled ? "" : "opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                        Pass Profit Target
                      </h3>
                      <p className="text-[11px] text-[var(--ink-secondary)]">
                        Target profit untuk lulus evaluasi atau payout buffer
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={rules.profitTargetEnabled}
                      onChange={(v) => updateRule("profitTargetEnabled", v)}
                      label="Toggle Pass Profit Target"
                    />
                  </div>

                  {rules.profitTargetEnabled && (
                    <div className="mt-4">
                      <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                        Target Profit (USD)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={rules.profitTargetUsd}
                        onChange={(e) =>
                          updateRule(
                            "profitTargetUsd",
                            Number(e.target.value) || 0,
                          )
                        }
                        className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                      />
                    </div>
                  )}
                </div>

                {/* Rule 2: Consistency Rule */}
                <div
                  className={`liquid-glass-subtle p-5 ${
                    rules.consistencyEnabled ? "" : "opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                        Consistency Rule (%)
                      </h3>
                      <p className="text-[11px] text-[var(--ink-secondary)]">
                        Batas maks kontribusi 1 hari terbaik terhadap total
                        profit
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={rules.consistencyEnabled}
                      onChange={(v) => updateRule("consistencyEnabled", v)}
                      label="Toggle Consistency Rule"
                    />
                  </div>

                  {rules.consistencyEnabled && (
                    <div className="mt-4 space-y-2.5">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="1"
                          max="100"
                          value={rules.consistencyMaxPercent}
                          onChange={(e) =>
                            updateRule(
                              "consistencyMaxPercent",
                              Math.min(
                                100,
                                Math.max(1, Number(e.target.value) || 50),
                              ),
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                        />
                        <span className="text-xs font-mono font-bold text-[var(--ink-muted)]">
                          %
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[20, 25, 30, 40, 50, 55].map((pct) => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() =>
                              updateRule("consistencyMaxPercent", pct)
                            }
                            className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold cursor-pointer ${
                              rules.consistencyMaxPercent === pct
                                ? "liquid-cta"
                                : "liquid-pill text-[var(--ink-secondary)]"
                            }`}
                          >
                            {pct}%
                          </button>
                        ))}
                      </div>
                      {idealDailyCap != null && (
                        <div className="text-[11px] font-mono text-[var(--accent-primary)]">
                          Batas aman profit harian ideal: ≤ $
                          {idealDailyCap.toLocaleString()}/hari
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Rule 3: Loss Breach Limit */}
                <div
                  className={`liquid-glass-subtle p-5 md:col-span-2 ${
                    rules.maxDrawdownEnabled ? "" : "opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                        Loss Breach Limit (Max Drawdown)
                      </h3>
                      <p className="text-[11px] text-[var(--ink-secondary)]">
                        Pilih tipe Static, End-of-Day (EOD) Trailing, atau
                        Intraday Trailing + opsi Lock Drawdown
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={rules.maxDrawdownEnabled}
                      onChange={(v) => updateRule("maxDrawdownEnabled", v)}
                      label="Toggle Loss Breach Limit"
                    />
                  </div>

                  {rules.maxDrawdownEnabled && (
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                          Tipe Drawdown
                        </label>
                        <select
                          value={rules.drawdownType}
                          onChange={(e) =>
                            updateRule(
                              "drawdownType",
                              e.target.value as DrawdownType,
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                        >
                          <option value="EOD_TRAILING">
                            EOD Trailing (Topstep / Alpha / FFF)
                          </option>
                          <option value="INTRADAY_TRAILING">
                            Intraday Trailing (Apex / Velocity)
                          </option>
                          <option value="STATIC">Static Floor (Tetap)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                          Batas Max Loss (USD)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={rules.maxDrawdownUsd}
                          onChange={(e) =>
                            updateRule(
                              "maxDrawdownUsd",
                              Number(e.target.value) || 0,
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                        />
                      </div>

                      {rules.drawdownType !== "STATIC" && (
                        <div className="liquid-glass-subtle p-3">
                          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rules.drawdownLockEnabled}
                              onChange={(e) =>
                                updateRule(
                                  "drawdownLockEnabled",
                                  e.target.checked,
                                )
                              }
                              className="accent-teal-500"
                            />
                            Lock di Modal Awal
                          </label>
                          {rules.drawdownLockEnabled && (
                            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--ink-secondary)]">
                              <span>+$ Buffer:</span>
                              <input
                                type="number"
                                min="0"
                                value={rules.drawdownLockBufferUsd}
                                onChange={(e) =>
                                  updateRule(
                                    "drawdownLockBufferUsd",
                                    Number(e.target.value) || 0,
                                  )
                                }
                                className="liquid-input w-20 px-2 py-0.5 rounded-lg font-mono text-xs"
                              />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Rule 4: Daily Loss Limit */}
                <div
                  className={`liquid-glass-subtle p-5 ${
                    rules.dailyLossEnabled ? "" : "opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                        Daily Loss Limit (DLL)
                      </h3>
                      <p className="text-[11px] text-[var(--ink-secondary)]">
                        Batas rugi maksimal dalam 1 hari bursa NY
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={rules.dailyLossEnabled}
                      onChange={(v) => updateRule("dailyLossEnabled", v)}
                      label="Toggle Daily Loss Limit"
                    />
                  </div>

                  {rules.dailyLossEnabled && (
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                          Limit Harian ($)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={rules.dailyLossLimitUsd}
                          onChange={(e) =>
                            updateRule(
                              "dailyLossLimitUsd",
                              Number(e.target.value) || 0,
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                          Tipe Sanksi
                        </label>
                        <select
                          value={rules.dailyLossAction}
                          onChange={(e) =>
                            updateRule(
                              "dailyLossAction",
                              e.target.value as DailyLossAction,
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs"
                        >
                          <option value="SOFT_LOCK">
                            Soft Lock (Stop Hari Ini)
                          </option>
                          <option value="HARD_BREACH">
                            Hard Breach (Gagal Akun)
                          </option>
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                {/* Rule 5: Min & Max Trading Days */}
                <div
                  className={`liquid-glass-subtle p-5 ${
                    rules.minTradingDaysEnabled || rules.maxTradingDaysEnabled
                      ? ""
                      : "opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                        Limit Hari Trading (Min / Max)
                      </h3>
                      <p className="text-[11px] text-[var(--ink-secondary)]">
                        Minimal hari sebelum pass & opsional batas waktu
                        evaluasi
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={rules.minTradingDaysEnabled}
                      onChange={(v) => updateRule("minTradingDaysEnabled", v)}
                      label="Toggle Minimum Trading Days"
                    />
                  </div>

                  {rules.minTradingDaysEnabled && (
                    <div className="mt-3.5 grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                          Minimal Hari Pass
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={rules.minTradingDays}
                          onChange={(e) =>
                            updateRule(
                              "minTradingDays",
                              Math.max(1, Number(e.target.value) || 1),
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-muted)] mb-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rules.minQualifyingDayProfitEnabled}
                            onChange={(e) =>
                              updateRule(
                                "minQualifyingDayProfitEnabled",
                                e.target.checked,
                              )
                            }
                            className="accent-teal-500"
                          />
                          Min Profit/Hari ($)
                        </label>
                        <input
                          type="number"
                          min="0"
                          disabled={!rules.minQualifyingDayProfitEnabled}
                          value={rules.minQualifyingDayProfitUsd}
                          onChange={(e) =>
                            updateRule(
                              "minQualifyingDayProfitUsd",
                              Number(e.target.value) || 0,
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono disabled:opacity-40"
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-3 pt-3 border-t border-[var(--glass-border-subtle)]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[var(--ink-primary)]">
                        Batas Maksimal Hari (Deadline)
                      </span>
                      <ToggleSwitch
                        checked={rules.maxTradingDaysEnabled}
                        onChange={(v) => updateRule("maxTradingDaysEnabled", v)}
                        label="Toggle Max Trading Days"
                      />
                    </div>
                    {rules.maxTradingDaysEnabled && (
                      <div className="mt-2.5 grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] text-[var(--ink-muted)] mb-1">
                            Maks Hari
                          </label>
                          <input
                            type="number"
                            min="1"
                            value={rules.maxTradingDays}
                            onChange={(e) =>
                              updateRule(
                                "maxTradingDays",
                                Math.max(1, Number(e.target.value) || 30),
                              )
                            }
                            className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] text-[var(--ink-muted)] mb-1">
                            Tanggal Mulai
                          </label>
                          <input
                            type="date"
                            value={rules.startDateIso || ""}
                            onChange={(e) =>
                              updateRule("startDateIso", e.target.value || null)
                            }
                            className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Rule 6: Max Position Size */}
                <div
                  className={`liquid-glass-subtle p-5 md:col-span-2 ${
                    rules.maxContractsEnabled ? "" : "opacity-65"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                        Batas Kontrak Maksimal (Position Size Limit)
                      </h3>
                      <p className="text-[11px] text-[var(--ink-secondary)]">
                        Terhubung langsung ke peringatan di Kalkulator NQ/MNQ
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={rules.maxContractsEnabled}
                      onChange={(v) => updateRule("maxContractsEnabled", v)}
                      label="Toggle Max Contracts Limit"
                    />
                  </div>

                  {rules.maxContractsEnabled && (
                    <div className="mt-4 grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                          Maks Kontrak Mini (NQ / ES)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={rules.maxMiniContracts}
                          onChange={(e) =>
                            updateRule(
                              "maxMiniContracts",
                              Math.max(1, Number(e.target.value) || 1),
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[var(--ink-muted)] mb-1">
                          Maks Kontrak Micro (MNQ / MES)
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={rules.maxMicroContracts}
                          onChange={(e) =>
                            updateRule(
                              "maxMicroContracts",
                              Math.max(1, Number(e.target.value) || 10),
                            )
                          }
                          className="liquid-input w-full px-3.5 py-2 rounded-xl text-xs font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </details>
          </div>

          <div className="shrink-0 sticky bottom-0 z-10 px-6 sm:px-7 py-4 border-t border-[var(--glass-border-subtle)] bg-[var(--glass-modal-bg)] backdrop-blur-xl flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="liquid-pill px-5 py-2.5 rounded-full text-sm font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="liquid-cta px-6 py-2.5 rounded-full font-bold text-sm inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {saving
                ? "Menyimpan..."
                : editingAccount
                  ? "Simpan perubahan"
                  : "Buat akun"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
