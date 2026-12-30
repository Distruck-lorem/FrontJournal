"use client";

import { TradeTagPicker } from "./TradeTagPicker";
import { CsvImport } from "./ImportAccountsTab";
import { emotions } from "@/lib/import-group";
import { TakeawayField } from "./TakeawayField";
import { useEffect, useMemo, useRef, useState } from "react";
import { photoUrl, splitAttachments, TAKEAWAY_STAGE } from "@/lib/takeaways";
import { MultiTrade, TradeMode } from "./MultiTrade";
import {
  blankResult,
  parseContracts,
  resultTime,
  summarizeResults,
  type ResultRow,
} from "@/lib/multi-trade";
import {
  CheckCircle2,
  CheckSquare,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  calculateTradeMetrics,
  classifyNySession,
  type TradeDirection,
} from "@/lib/futures-math";
import {
  getInstrumentSpec,
  INSTRUMENT_SPECS,
  type FuturesSymbol,
} from "@/lib/futures-specs";
import {
  formatTypableDateTime,
  formatTypableEtDateTime,
  parseFlexibleTradeTime,
  resolveTargetLevelPrice,
  sanitizePriceInput,
  type LevelInputMode,
} from "@/lib/price-input";
import { DEFAULT_CUSTOM_RULES } from "@/lib/account-rules";
import { isPracticeAccount } from "@/lib/prop-hub";
import { parseQuickTradePaste } from "@/lib/quick-trade-paste";
import type {
  DraftTradePrefill,
  JournalAccount,
  JournalPlaybook,
  JournalScreenshot,
  JournalTag,
  JournalTrade,
} from "@/types/journal";
import { formatPoints, formatR, formatUsd } from "./formatters";

interface TradeModalProps {
  trades: JournalTrade[];
  open: boolean;
  onClose: () => void;
  onSaved: (accountId?: string) => Promise<void>;
  accounts: JournalAccount[];
  activeAccountId: string;
  playbooks: JournalPlaybook[];
  tags: JournalTag[];
  editingTrade: JournalTrade | null;
  focusTakeaway?: boolean;
  draftPrefill: DraftTradePrefill | null;
}

const AUTO_PAPER_DEMO_ID = "__AUTO_PAPER_DEMO__";
const AUTO_HINDSIGHT_ID = "__AUTO_HINDSIGHT__";

export function TradeModal(props: TradeModalProps) {
  return props.open ? (
    <TradeForm key={props.editingTrade?.id ?? "new"} {...props} />
  ) : null;
}
function TradeForm({
  trades,
  onClose,
  onSaved,
  accounts,
  activeAccountId,
  playbooks,
  tags,
  editingTrade,
  focusTakeaway,
  draftPrefill,
}: TradeModalProps) {
  const [csv, setCsv] = useState(false);
  const [csvAccount, setCsvAccount] = useState(activeAccountId);
  const defaultAccId =
    activeAccountId !== "ALL" && accounts.some((a) => a.id === activeAccountId)
      ? activeAccountId
      : (accounts[0]?.id ?? AUTO_PAPER_DEMO_ID);

  // Start a fresh form before the opening animation, with no stale values from the previous trade.
  const seed = editingTrade ?? draftPrefill;
  const netEdit = editingTrade !== null && editingTrade.entryPrice === null;
  const [multi, setMulti] = useState(netEdit);
  const [direction, setDirection] = useState<TradeDirection>(
    seed?.direction ?? "LONG",
  );
  const [contracts, setContracts] = useState(String(seed?.contracts ?? 2));
  const [rows, setRows] = useState<ResultRow[]>(() => {
    const row = blankResult({ direction, contracts });
    return netEdit
      ? [{ ...row, amount: String(editingTrade.netPnl) }]
      : [row, { ...row }];
  });
  const startedMulti = useRef(false);
  const summary = summarizeResults(rows);
  const requestId = useRef<string | null>(null);
  const createdAccounts = useRef(new Map<string, string>());
  const target = accounts.find((a) => a.id === defaultAccId);
  const [accountId, setAccountId] = useState(
    editingTrade?.accountId ?? defaultAccId,
  );
  const [symbol, setSymbol] = useState<FuturesSymbol>(
    (seed?.symbol || target?.defaultSymbol || "MNQ") as FuturesSymbol,
  );
  const [entryPrice, setEntryPrice] = useState(String(seed?.entryPrice ?? ""));
  const [exitPrice, setExitPrice] = useState(
    String(editingTrade?.exitPrice ?? ""),
  );
  const [slMode, setSlMode] = useState<LevelInputMode>("PRICE");
  const [stopLossInput, setStopLossInput] = useState(
    String(seed?.stopLoss ?? ""),
  );
  const [tpMode, setTpMode] = useState<LevelInputMode>("PRICE");
  const [takeProfitInput, setTakeProfitInput] = useState(
    String(seed?.takeProfit ?? ""),
  );
  const [commissions, setCommissions] = useState(
    String(editingTrade?.commissions ?? ""),
  );
  const [timeTzMode, setTimeTzMode] = useState<"ET" | "LOCAL">("ET");
  const [entryTimeText, setEntryTimeText] = useState(() =>
    formatTypableEtDateTime(editingTrade?.entryTime),
  );
  const [exitTimeText, setExitTimeText] = useState(() =>
    editingTrade?.exitTime
      ? formatTypableEtDateTime(editingTrade.exitTime)
      : "",
  );
  const [playbookId, setPlaybookId] = useState(editingTrade?.playbookId ?? "");
  const [checkedRules, setCheckedRules] = useState<string[]>(
    editingTrade?.checkedRules ?? [],
  );
  const [setupGrade, setSetupGrade] = useState(editingTrade?.setupGrade || "A");
  const [followedPlan, setFollowedPlan] = useState(
    editingTrade?.followedPlan ?? true,
  );
  const [emotionState, setEmotionState] = useState(
    editingTrade?.emotionState || "Calm",
  );
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>(
    editingTrade?.tagIds ?? [],
  );
  const [notes, setNotes] = useState(editingTrade?.notes ?? "");
  const [importantTakeaway, setImportant] = useState(
    editingTrade?.importantTakeaway ?? false,
  );
  const [takeawayNote, setTakeawayNote] = useState(
    editingTrade?.takeawayNote ?? "",
  );
  // Preserve the original timestamps, imported fills and broker fees on a
  // takeaway-only edit, even if the form displays rounded prices or times.
  const execution = JSON.stringify([
    accountId,
    symbol,
    direction,
    contracts,
    entryPrice,
    exitPrice,
    slMode,
    stopLossInput,
    tpMode,
    takeProfitInput,
    commissions,
    timeTzMode,
    entryTimeText,
    exitTimeText,
    playbookId,
    checkedRules,
    setupGrade,
    followedPlan,
    emotionState,
    selectedTagIds,
    notes,
    rows,
  ]);
  const [originalExecution] = useState(execution);
  const [existingScreenshots, setExistingScreenshots] = useState<
    JournalScreenshot[]
  >(editingTrade?.screenshots ?? []);
  const [queuedFiles, setQueuedFiles] = useState<
    Array<{ file: File; previewUrl: string; stage: string }>
  >([]);
  const [removedPhotos, setRemovedPhotos] = useState<string[]>([]);
  const { screenshots: queuedCharts, takeawayPhotos: queuedPhotos } =
    splitAttachments(queuedFiles);
  const previewUrls = useRef(new Set<string>());
  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);
  function removeQueued(url: string) {
    URL.revokeObjectURL(url);
    previewUrls.current.delete(url);
    setQueuedFiles((prev) => prev.filter((item) => item.previewUrl !== url));
  }
  const [uploadStage, setUploadStage] = useState("ENTRY");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{
    accountId: string;
    pending: { tradeId: string; file: File; stage: string }[];
    deletions: string[];
  } | null>(null);
  const [uploadingScreen, setUploadingScreen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Quick Paste Broker Execution Row
  const [pasteTzMode, setPasteTzMode] = useState<"LOCAL" | "ET">("LOCAL");
  const [quickPasteText, setQuickPasteText] = useState("");
  const [quickPasteStatus, setQuickPasteStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const activeAccount = accounts.find((a) => a.id === accountId);
  const mainAccounts = useMemo(
    () => accounts.filter((a) => !isPracticeAccount(a)),
    [accounts],
  );
  const practiceAccounts = useMemo(
    () => accounts.filter((a) => isPracticeAccount(a)),
    [accounts],
  );
  const hasPaperDemoAccount = useMemo(
    () => practiceAccounts.some((a) => a.accountType === "demo"),
    [practiceAccounts],
  );
  const hasHindsightAccount = useMemo(
    () => practiceAccounts.some((a) => a.accountType === "hindsight"),
    [practiceAccounts],
  );
  const selectedPracticeKind: "demo" | "hindsight" | null =
    accountId === AUTO_HINDSIGHT_ID ||
    activeAccount?.accountType === "hindsight"
      ? "hindsight"
      : accountId === AUTO_PAPER_DEMO_ID ||
          activeAccount?.accountType === "demo"
        ? "demo"
        : null;

  const activePlaybook = playbooks.find((p) => p.id === playbookId);
  const spec = getInstrumentSpec(symbol);

  const parsedEntryNum = Number.parseFloat(sanitizePriceInput(entryPrice));

  const resolvedSl = useMemo(
    () =>
      resolveTargetLevelPrice({
        mode: slMode,
        rawValue: stopLossInput,
        entryPrice: parsedEntryNum,
        direction,
        tickSize: spec.tickSize,
        kind: "SL",
      }),
    [slMode, stopLossInput, parsedEntryNum, direction, spec.tickSize],
  );

  const resolvedTp = useMemo(
    () =>
      resolveTargetLevelPrice({
        mode: tpMode,
        rawValue: takeProfitInput,
        entryPrice: parsedEntryNum,
        direction,
        tickSize: spec.tickSize,
        kind: "TP",
      }),
    [tpMode, takeProfitInput, parsedEntryNum, direction, spec.tickSize],
  );

  const parsedEntryDate = useMemo(
    () => parseFlexibleTradeTime(entryTimeText, new Date(), timeTzMode),
    [entryTimeText, timeTzMode],
  );
  const parsedExitDate = useMemo(
    () =>
      exitTimeText.trim()
        ? parseFlexibleTradeTime(exitTimeText, new Date(), timeTzMode)
        : null,
    [exitTimeText, timeTzMode],
  );

  function formatForActiveTz(iso?: string | null, mode = timeTzMode): string {
    return mode === "ET"
      ? formatTypableEtDateTime(iso)
      : formatTypableDateTime(iso);
  }

  function handleSwitchTimeTz(nextMode: "ET" | "LOCAL") {
    if (nextMode === timeTzMode) return;
    if (parsedEntryDate) {
      setEntryTimeText(
        formatForActiveTz(parsedEntryDate.toISOString(), nextMode),
      );
    }
    if (parsedExitDate) {
      setExitTimeText(
        formatForActiveTz(parsedExitDate.toISOString(), nextMode),
      );
    }
    setTimeTzMode(nextMode);
  }

  const liveCalc = useMemo(() => {
    const qty = Number.parseFloat(sanitizePriceInput(contracts));
    if (
      Number.isNaN(parsedEntryNum) ||
      parsedEntryNum <= 0 ||
      Number.isNaN(qty) ||
      qty <= 0
    ) {
      return null;
    }
    const cleanExit = sanitizePriceInput(exitPrice);
    const exit = cleanExit !== "" ? Number.parseFloat(cleanExit) : null;
    const cleanComm = sanitizePriceInput(commissions);
    const comm = cleanComm !== "" ? Number.parseFloat(cleanComm) : null;

    return calculateTradeMetrics({
      symbol,
      direction,
      contracts: qty,
      entryPrice: parsedEntryNum,
      exitPrice: exit,
      stopLoss: resolvedSl.price,
      commissionsOverride: comm,
      feePerSide:
        accountId === AUTO_HINDSIGHT_ID
          ? 0
          : accountId === AUTO_PAPER_DEMO_ID
            ? undefined
            : activeAccount?.defaultFeePerSide,
    });
  }, [
    symbol,
    direction,
    contracts,
    parsedEntryNum,
    exitPrice,
    resolvedSl.price,
    commissions,
    accountId,
    activeAccount,
  ]);

  function applyQuickPaste(rawText: string, sourceTzOverride?: "LOCAL" | "ET") {
    const activeSourceTz = sourceTzOverride ?? pasteTzMode;
    setQuickPasteText(rawText);
    if (!rawText.trim()) {
      setQuickPasteStatus(null);
      return;
    }
    const parsed = parseQuickTradePaste(rawText, new Date(), activeSourceTz);
    if (!parsed) {
      setQuickPasteStatus({
        ok: false,
        message:
          "Format belum terbaca — tempel 1 baris trade broker (Waktu + Simbol + Long/Short + Qty + Entry + Exit + PnL).",
      });
      return;
    }

    setSymbol(parsed.symbol);
    setDirection(parsed.direction);
    setContracts(String(parsed.contracts));
    setEntryPrice(String(parsed.entryPrice));
    setExitPrice(String(parsed.exitPrice));
    setEntryTimeText(formatForActiveTz(parsed.entryTime.toISOString()));
    if (parsed.exitTime) {
      setExitTimeText(formatForActiveTz(parsed.exitTime.toISOString()));
    }

    const sess = classifyNySession(parsed.entryTime).replace("_", " ");
    setQuickPasteStatus({
      ok: true,
      message: `Terisi otomatis: ${parsed.rawSymbol} (${parsed.symbol}) • ${parsed.direction} ×${parsed.contracts} • ${parsed.entryPrice} → ${parsed.exitPrice} • ${parsed.etTimeLabel} (Sesi ${sess})${
        parsed.durationLabel ? ` • Durasi ${parsed.durationLabel}` : ""
      }${
        parsed.reportedPnl != null
          ? ` • ${formatUsd(parsed.reportedPnl, true)}`
          : ""
      }`,
    });
  }

  function handleSmartPricePaste(
    e: React.ClipboardEvent<HTMLInputElement>,
    setter: (val: string) => void,
  ) {
    const text = e.clipboardData.getData("text");
    if (!text) return;
    const cleaned = sanitizePriceInput(text);
    if (cleaned) {
      e.preventDefault();
      setter(cleaned);
    }
  }

  function handleSmartPriceChange(raw: string, setter: (val: string) => void) {
    // Allow smooth typing of digits, dots, or commas; immediately normalize formatted pastes like 26,724.25
    if (/[$,\s]/.test(raw)) {
      setter(sanitizePriceInput(raw));
    } else {
      setter(raw.replace(/[^0-9.]/g, ""));
    }
  }

  async function uploadSingleFileToTrade(
    tradeId: string,
    file: File,
    stage: string,
  ) {
    const fd = new FormData();
    fd.append("file", file);
    fd.append("tradeId", tradeId);
    fd.append("stage", stage);
    const res = await fetch("/api/screenshots", {
      method: "POST",
      body: fd,
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || "Gagal mengunggah screenshot");
    }
    const data = await res.json();
    return data.screenshot as JournalScreenshot;
  }

  async function handleIncomingFiles(
    files: FileList | File[],
    stage = uploadStage,
  ) {
    const arr = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (arr.length === 0) return;

    if (stage === TAKEAWAY_STAGE) {
      if (
        arr.some(
          (file) =>
            !/^image\/(png|jpeg|webp|gif)$/.test(file.type) ||
            file.size > 4 * 1024 * 1024,
        )
      ) {
        setError("Pilih foto PNG, JPG, WebP, atau GIF hingga 4 MB per foto.");
        return;
      }
      setError(null);
    }
    if (editingTrade && stage !== TAKEAWAY_STAGE) {
      setUploadingScreen(true);
      setError(null);
      try {
        for (const f of arr) {
          const uploaded = await uploadSingleFileToTrade(
            editingTrade.id,
            f,
            stage,
          );
          setExistingScreenshots((prev) => [...prev, uploaded]);
        }
        await onSaved();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Gagal upload screenshot",
        );
      } finally {
        setUploadingScreen(false);
      }
    } else {
      const mapped = arr.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
        stage,
      }));
      mapped.forEach(({ previewUrl }) => previewUrls.current.add(previewUrl));
      setQueuedFiles((prev) => [...prev, ...mapped]);
    }
  }

  function handleModalPaste(e: React.ClipboardEvent) {
    if (saving || saved) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      const inTakeaway =
        e.target instanceof Element && e.target.closest("[data-takeaway]");
      void handleIncomingFiles(
        imageFiles,
        inTakeaway ? TAKEAWAY_STAGE : uploadStage,
      );
    }
  }

  async function handleDeleteExistingScreenshot(id: string) {
    await fetch(`/api/screenshots?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    setExistingScreenshots((prev) => prev.filter((s) => s.id !== id));
    await onSaved();
  }

  function toggleTag(id: string) {
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleRule(rule: string) {
    setCheckedRules((prev) =>
      prev.includes(rule) ? prev.filter((r) => r !== rule) : [...prev, rule],
    );
  }

  // Once committed, retry just the remaining uploads, never the trade insert.
  async function finishSave(batch: NonNullable<typeof saved>) {
    const pending = batch.pending.slice();
    const deletions = batch.deletions.slice();
    try {
      while (pending.length > 0) {
        const next = pending[0];
        await uploadSingleFileToTrade(next.tradeId, next.file, next.stage);
        pending.shift();
      }
      while (deletions.length) {
        const res = await fetch(
          `/api/screenshots?id=${encodeURIComponent(deletions[0])}`,
          {
            method: "DELETE",
          },
        );
        if (!res.ok && res.status !== 404)
          throw new Error("Gagal menghapus foto");
        deletions.shift();
      }
      await onSaved(batch.accountId);
      onClose();
    } catch {
      setSaved({ ...batch, pending, deletions });
      setError(
        pending.length
          ? "Trade sudah tersimpan. " +
              pending.length +
              " lampiran belum terunggah."
          : deletions.length
            ? "Trade sudah tersimpan. Penghapusan foto belum selesai. Coba lagi."
            : "Trade sudah tersimpan. Coba muat ulang jurnal.",
      );
      if (pending.length || deletions.length) await onSaved(batch.accountId);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setError(null);
    if (saved) {
      setSaving(true);
      try {
        await finishSave(saved);
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!multi && (Number.isNaN(parsedEntryNum) || parsedEntryNum <= 0)) {
      setError("Harga Entry wajib diisi dengan angka valid.");
      return;
    }
    if (!parsedEntryDate) {
      setError(
        "Format Waktu Entry tidak valid. Contoh: 21:35 atau 10/12/2026 21:35",
      );
      return;
    }
    if (!multi && exitTimeText.trim() && !parsedExitDate) {
      setError(
        "Format Waktu Exit tidak valid. Contoh: 21:55 atau 10/12/2026 21:55",
      );
      return;
    }

    const results = rows.map((row, i) => ({
      direction: row.direction,
      contracts: parseContracts(row.contracts),
      cents: summary.cents[i],
      entryTime: resultTime(row.time, parsedEntryDate, "ET")?.toISOString(),
    }));
    if (multi) {
      const bad = results.findIndex((r) => r.cents == null || !r.entryTime);
      if (bad !== -1) {
        setError(
          "Periksa trade " +
            (bad + 1) +
            ". Isi P&L bersih dan gunakan format jam HH:mm atau kosongkan jam.",
        );
        return;
      }
      const invalidQty = results.findIndex((r) => r.contracts === null);
      if (invalidQty !== -1) {
        setError(
          "Periksa kontrak trade " +
            (invalidQty + 1) +
            ". Isi angka positif dengan maksimal dua desimal.",
        );
        return;
      }
    }
    setSaving(true);

    try {
      let resolvedAccountId =
        createdAccounts.current.get(accountId) ?? accountId;
      if (
        resolvedAccountId === AUTO_PAPER_DEMO_ID ||
        resolvedAccountId === AUTO_HINDSIGHT_ID
      ) {
        const isHindsight = resolvedAccountId === AUTO_HINDSIGHT_ID;
        const accRes = await fetch("/api/accounts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: isHindsight ? "Hindsight / Replay" : "Paper / Demo",
            accountType: isHindsight ? "hindsight" : "demo",
            lifecycleStatus: "EVAL_ACTIVE",
            initialBalance: 50000,
            defaultSymbol: symbol || "MNQ",
            defaultFeePerSide: isHindsight ? 0 : 0.62,
            rules: { ...DEFAULT_CUSTOM_RULES },
          }),
        });
        const accJson = await accRes.json();
        if (!accRes.ok || !accJson.account?.id) {
          throw new Error(
            accJson.error || "Gagal membuat akun Paper / Demo / Hindsight",
          );
        }
        resolvedAccountId = accJson.account.id;
        createdAccounts.current.set(accountId, resolvedAccountId);
      }

      const cleanExit = sanitizePriceInput(exitPrice);
      const cleanComm = sanitizePriceInput(commissions);
      const takeaway = {
        importantTakeaway,
        takeawayNote: takeawayNote.trim() || null,
      };
      const shared = {
        ...takeaway,
        accountId: resolvedAccountId,
        symbol,
        playbookId: playbookId || null,
        checkedRules,
        setupGrade,
        followedPlan,
        emotionState,
        tagIds: selectedTagIds,
        notes,
      };
      const payload = multi
        ? netEdit
          ? {
              ...shared,
              entryTime: parsedEntryDate.toISOString(),
              netCents: results[0].cents,
              direction: results[0].direction,
              contracts: results[0].contracts,
            }
          : {
              ...shared,
              requestId: (requestId.current ??= crypto.randomUUID()),
              results,
            }
        : {
            ...shared,
            direction,
            contracts: Number(sanitizePriceInput(contracts)) || 1,
            entryPrice: parsedEntryNum,
            exitPrice: cleanExit !== "" ? Number(cleanExit) : null,
            stopLoss: resolvedSl.price,
            takeProfit: resolvedTp.price,
            commissions: cleanComm !== "" ? Number(cleanComm) : null,
            entryTime: parsedEntryDate.toISOString(),
            exitTime: parsedExitDate ? parsedExitDate.toISOString() : null,
          };

      const url = editingTrade
        ? `/api/trades/${editingTrade.id}`
        : multi
          ? "/api/trades/multi"
          : "/api/trades";
      const method = editingTrade ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingTrade && execution === originalExecution ? takeaway : payload,
        ),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan transaksi");
      }

      const tradeIds: string[] = editingTrade
        ? [editingTrade.id]
        : multi
          ? data.tradeIds
          : [data.trade.id];
      await finishSave({
        accountId: resolvedAccountId,
        pending: tradeIds.flatMap((tradeId) =>
          (importantTakeaway ? queuedFiles : queuedCharts).map((q) => ({
            ...q,
            tradeId,
          })),
        ),
        deletions: importantTakeaway ? removedPhotos : [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setSaving(false);
    }
  }

  const modeButtons: Array<{ id: LevelInputMode; label: string }> = [
    { id: "PRICE", label: "Harga" },
    { id: "POINTS", label: "Points" },
    { id: "TICKS", label: "Ticks" },
  ];

  return (
    <div
      onPaste={csv ? undefined : handleModalPaste}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center p-2 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="liquid-modal w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden"
      >
        <div className="shrink-0 liquid-glass-deep! rounded-none! border-x-0! border-t-0! px-4 sm:px-7 py-4 sm:py-5 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-[-0.02em] text-white">
              {csv
                ? "Import CSV"
                : editingTrade
                  ? `Edit Transaksi ${editingTrade.symbol}`
                  : multi
                    ? "Catat Multi Trade"
                    : "Catat Transaksi Futures Baru"}
            </h2>
            <p className="text-xs text-white/75 mt-0.5">
              {csv ? (
                "Pilih akun dan periksa hasil impor sebelum menyimpan."
              ) : multi ? (
                netEdit ? (
                  "Perubahan hanya berlaku untuk trade ini."
                ) : (
                  "Satu setup untuk beberapa trade. Alasan entry, playbook, tag dan screenshot dipakai bersama."
                )
              ) : (
                <>
                  Paste harga berformat (mis.{" "}
                  <span className="font-mono text-teal-200">26,724.25</span>)
                  otomatis dibersihkan, atau tekan{" "}
                  <kbd className="px-1.5 py-0.5 rounded-md bg-white/15 border border-white/25 text-white font-mono">
                    Ctrl+V
                  </kbd>{" "}
                  untuk menempel screenshot chart.
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup formulir"
            className="shrink-0 h-9 w-9 rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 inline-flex items-center justify-center cursor-pointer transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!editingTrade && (
          <fieldset
            disabled={saving || !!saved}
            className="shrink-0 min-w-0 px-4 pt-4 sm:px-7"
          >
            <TradeMode
              multi={multi}
              csv={csv}
              openCsv={() => setCsv(true)}
              change={(next) => {
                setCsv(false);
                if (next && !startedMulti.current) {
                  setRows((prev) =>
                    prev.map((row) => ({ ...row, direction, contracts })),
                  );
                  startedMulti.current = true;
                }
                setMulti(next);
                setError(null);
              }}
            />
          </fieldset>
        )}
        {!editingTrade && (
          <div hidden={!csv} className="min-h-0 overflow-y-auto">
            <CsvImport
              embedded
              accounts={accounts}
              trades={trades}
              selectedAccountId={csvAccount}
              onAccount={setCsvAccount}
              onRefresh={onSaved}
            />
          </div>
        )}
        <form
          style={csv ? { display: "none" } : undefined}
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto flex flex-col"
        >
          <fieldset
            disabled={saving || !!saved}
            className="min-w-0 px-4 py-5 sm:p-7 space-y-5 grow shrink-0"
          >
            {!multi && (
              <>
                {/* Quick Paste Execution Row Slot */}
                <div className="liquid-glass-subtle p-4 space-y-2.5 border-teal-400/25!">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[var(--ink-primary)] inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      Quick Paste Baris Trade Broker
                    </label>
                    <div className="inline-flex items-center gap-1.5 text-[10px]">
                      <span className="text-[var(--ink-muted)]">
                        Jam di Paste:
                      </span>
                      <div className="inline-flex rounded-full liquid-pill p-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setPasteTzMode("LOCAL");
                            if (quickPasteText.trim()) {
                              applyQuickPaste(quickPasteText, "LOCAL");
                            }
                          }}
                          className={`px-2.5 py-0.5 rounded-full font-semibold transition cursor-pointer ${
                            pasteTzMode === "LOCAL"
                              ? "bg-white text-slate-950 shadow-sm"
                              : "text-[var(--ink-secondary)]"
                          }`}
                        >
                          Lokal (WIB)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPasteTzMode("ET");
                            if (quickPasteText.trim()) {
                              applyQuickPaste(quickPasteText, "ET");
                            }
                          }}
                          className={`px-2.5 py-0.5 rounded-full font-semibold transition cursor-pointer ${
                            pasteTzMode === "ET"
                              ? "bg-white text-slate-950 shadow-sm"
                              : "text-[var(--ink-secondary)]"
                          }`}
                        >
                          ET (New York)
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={quickPasteText}
                      onPaste={(e) => {
                        const text = e.clipboardData.getData("text");
                        if (text) {
                          e.preventDefault();
                          applyQuickPaste(text);
                        }
                      }}
                      onChange={(e) => applyQuickPaste(e.target.value)}
                      placeholder="Tempel langsung baris riwayat dari broker..."
                      className="liquid-input flex-1 px-3.5 py-2 rounded-full text-xs font-mono placeholder:text-[var(--ink-muted)]"
                    />
                    {quickPasteText && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickPasteText("");
                          setQuickPasteStatus(null);
                        }}
                        className="liquid-pill px-3 py-2 rounded-full text-[11px] font-semibold cursor-pointer"
                      >
                        Bersihkan
                      </button>
                    )}
                  </div>
                  {quickPasteStatus && (
                    <div
                      className="text-[11px] font-mono flex items-center gap-1.5"
                      style={{
                        color: quickPasteStatus.ok
                          ? "var(--pnl-pos)"
                          : "var(--warn-text)",
                      }}
                    >
                      {quickPasteStatus.ok && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span>{quickPasteStatus.message}</span>
                    </div>
                  )}
                </div>

                {/* Live Calculation Strip */}
                <div className="liquid-glass-deep p-4 rounded-2xl! grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <div className="text-[11px] text-white/70">
                      Estimasi Net PnL
                    </div>
                    <div
                      className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                        !liveCalc
                          ? "text-white/50"
                          : liveCalc.netPnl >= 0
                            ? "text-emerald-300"
                            : "text-rose-300"
                      }`}
                    >
                      <span className="fj-net-amount">
                        {liveCalc ? formatUsd(liveCalc.netPnl, true) : "—"}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/70">
                      Points / Ticks
                    </div>
                    <div className="text-sm font-mono tabular-nums font-semibold text-white mt-1">
                      {liveCalc
                        ? `${formatPoints(liveCalc.pointsCaptured)} (${liveCalc.ticksCaptured} tks)`
                        : "—"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/70">
                      Risiko Awal ($)
                    </div>
                    <div className="text-sm font-mono tabular-nums font-semibold text-amber-200 mt-1">
                      {liveCalc?.initialRiskUsd != null
                        ? formatUsd(liveCalc.initialRiskUsd)
                        : "Isi Stop Loss"}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/70">
                      Realized R-Multiple
                    </div>
                    <div className="text-sm font-mono tabular-nums font-semibold text-teal-200 mt-1">
                      {liveCalc ? formatR(liveCalc.rMultiple) : "—"}
                    </div>
                  </div>
                </div>
              </>
            )}
            {/* Core Execution Fields */}
            <div
              className={
                multi
                  ? "grid grid-cols-1 sm:grid-cols-2 gap-3"
                  : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
              }
            >
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                  Akun Trading
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
                >
                  {mainAccounts.length > 0 && (
                    <optgroup label="Akun Utama (Real / Prop)">
                      {mainAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Paper / Demo / Hindsight (Simulasi)">
                    {practiceAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                        {a.accountType === "hindsight"
                          ? " [Hindsight]"
                          : " [Paper/Demo]"}
                      </option>
                    ))}
                    {!hasPaperDemoAccount && (
                      <option value={AUTO_PAPER_DEMO_ID}>
                        + Paper / Demo (Buat Otomatis)
                      </option>
                    )}
                    {!hasHindsightAccount && (
                      <option value={AUTO_HINDSIGHT_ID}>
                        + Hindsight / Replay (Buat Otomatis)
                      </option>
                    )}
                  </optgroup>
                </select>
                {selectedPracticeKind && (
                  <p className="mt-1.5 text-[11px] font-medium text-[var(--accent-primary)] leading-snug">
                    {selectedPracticeKind === "hindsight"
                      ? "Mode Hindsight: untuk backtest/missed trade. Rule OFF, tidak bisa breach & terpisah dari PnL akun utama."
                      : "Mode Paper/Demo: simulasi latihan. Rule OFF, tidak bisa breach & terpisah dari Prop Hub."}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                  Instrumen Futures
                </label>
                <select
                  value={symbol}
                  onChange={(e) => setSymbol(e.target.value as FuturesSymbol)}
                  className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-mono"
                >
                  {Object.values(INSTRUMENT_SPECS).map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol} (${s.pointValue}/pt)
                    </option>
                  ))}
                </select>
              </div>

              {!multi && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Arah Posisi
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-full liquid-pill">
                    <button
                      type="button"
                      onClick={() => setDirection("LONG")}
                      className={`py-1.5 rounded-full text-xs font-bold font-mono transition cursor-pointer ${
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
                      className={`py-1.5 rounded-full text-xs font-bold font-mono transition cursor-pointer ${
                        direction === "SHORT"
                          ? "bg-rose-500 text-white shadow-sm"
                          : "text-[var(--ink-secondary)]"
                      }`}
                    >
                      SHORT
                    </button>
                  </div>
                </div>
              )}

              {!multi && (
                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Jumlah Kontrak
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="Jumlah kontrak"
                    value={contracts}
                    onPaste={(e) => handleSmartPricePaste(e, setContracts)}
                    onChange={(e) =>
                      handleSmartPriceChange(e.target.value, setContracts)
                    }
                    className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-mono placeholder:text-[var(--ink-muted)]"
                  />
                </div>
              )}
            </div>

            {!multi && (
              <>
                {/* Entry & Exit Prices (Smart Paste + Contextual Placeholders) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                      Entry Price *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="Ketik atau paste harga entry"
                      value={entryPrice}
                      onPaste={(e) => handleSmartPricePaste(e, setEntryPrice)}
                      onChange={(e) =>
                        handleSmartPriceChange(e.target.value, setEntryPrice)
                      }
                      className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-mono placeholder:text-[var(--ink-muted)]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                      Exit Price
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder="Harga keluar (kosongkan jika masih OPEN)"
                      value={exitPrice}
                      onPaste={(e) => handleSmartPricePaste(e, setExitPrice)}
                      onChange={(e) =>
                        handleSmartPriceChange(e.target.value, setExitPrice)
                      }
                      className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-mono placeholder:text-[var(--ink-muted)]"
                    />
                  </div>
                </div>

                {/* Customizable Stop Loss & Take Profit (Price / Points / Ticks) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="liquid-glass-subtle p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[var(--ink-primary)]">
                        Stop Loss (Untuk Kalkulasi R)
                      </label>
                      <div className="inline-flex rounded-full liquid-pill p-0.5 text-[10px]">
                        {modeButtons.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSlMode(m.id);
                              setStopLossInput("");
                            }}
                            className={`px-2.5 py-0.5 rounded-full font-semibold transition cursor-pointer ${
                              slMode === m.id
                                ? "bg-white text-slate-950 shadow-sm"
                                : "text-[var(--ink-secondary)]"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder={
                        slMode === "PRICE"
                          ? "Ketik / paste harga stop loss"
                          : slMode === "POINTS"
                            ? "Jarak stop loss dalam points"
                            : `Jarak stop loss dalam ticks (1 tick = ${spec.tickSize} pt)`
                      }
                      value={stopLossInput}
                      onPaste={(e) =>
                        handleSmartPricePaste(e, setStopLossInput)
                      }
                      onChange={(e) =>
                        handleSmartPriceChange(e.target.value, setStopLossInput)
                      }
                      className="liquid-input w-full px-3.5 py-2 rounded-xl text-sm font-mono placeholder:text-[var(--ink-muted)]"
                    />
                    {resolvedSl.price != null && (
                      <div className="text-[11px] font-mono text-[var(--accent-primary)]">
                        Level SL: <strong>{resolvedSl.price.toFixed(2)}</strong>
                        {resolvedSl.points != null &&
                          ` (${resolvedSl.points} pt • ${resolvedSl.ticks} ticks)`}
                      </div>
                    )}
                  </div>

                  <div className="liquid-glass-subtle p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[var(--ink-primary)]">
                        Take Profit Target
                      </label>
                      <div className="inline-flex rounded-full liquid-pill p-0.5 text-[10px]">
                        {modeButtons.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setTpMode(m.id);
                              setTakeProfitInput("");
                            }}
                            className={`px-2.5 py-0.5 rounded-full font-semibold transition cursor-pointer ${
                              tpMode === m.id
                                ? "bg-white text-slate-950 shadow-sm"
                                : "text-[var(--ink-secondary)]"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder={
                        tpMode === "PRICE"
                          ? "Ketik / paste harga take profit"
                          : tpMode === "POINTS"
                            ? "Jarak take profit dalam points"
                            : `Jarak take profit dalam ticks (1 tick = ${spec.tickSize} pt)`
                      }
                      value={takeProfitInput}
                      onPaste={(e) =>
                        handleSmartPricePaste(e, setTakeProfitInput)
                      }
                      onChange={(e) =>
                        handleSmartPriceChange(
                          e.target.value,
                          setTakeProfitInput,
                        )
                      }
                      className="liquid-input w-full px-3.5 py-2 rounded-xl text-sm font-mono placeholder:text-[var(--ink-muted)]"
                    />
                    {resolvedTp.price != null && (
                      <div
                        className="text-[11px] font-mono"
                        style={{ color: "var(--pnl-pos)" }}
                      >
                        Level TP: <strong>{resolvedTp.price.toFixed(2)}</strong>
                        {resolvedTp.points != null &&
                          ` (${resolvedTp.points} pt • ${resolvedTp.ticks} ticks)`}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
            {/* Directly Typable Entry/Exit Timestamps (ET default + Local toggle) & Commission */}
            <div
              className={
                multi
                  ? "grid sm:grid-cols-2 gap-4"
                  : "grid grid-cols-1 sm:grid-cols-3 gap-4"
              }
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                    Waktu Entry ({timeTzMode === "ET" ? "ET" : "Lokal"})
                  </label>
                  <div className="flex items-center gap-1.5">
                    <div className="inline-flex rounded-full liquid-pill p-0.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => handleSwitchTimeTz("ET")}
                        className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                          timeTzMode === "ET"
                            ? "bg-white text-slate-950"
                            : "text-[var(--ink-secondary)]"
                        }`}
                      >
                        ET
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSwitchTimeTz("LOCAL")}
                        className={`px-2 py-0.5 rounded-full font-semibold cursor-pointer ${
                          timeTzMode === "LOCAL"
                            ? "bg-white text-slate-950"
                            : "text-[var(--ink-secondary)]"
                        }`}
                      >
                        Lokal
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setEntryTimeText(formatForActiveTz(undefined))
                      }
                      className="text-[10px] font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                    >
                      Now
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  required
                  placeholder={
                    timeTzMode === "ET"
                      ? "HH:mm atau DD/MM/YYYY HH:mm (ET)"
                      : "HH:mm atau DD/MM/YYYY HH:mm (Lokal)"
                  }
                  value={entryTimeText}
                  onChange={(e) => setEntryTimeText(e.target.value)}
                  className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs font-mono placeholder:text-[var(--ink-muted)]"
                />
                <div className="mt-1 text-[10px] font-mono text-[var(--ink-muted)]">
                  {parsedEntryDate
                    ? `Sesi ${classifyNySession(parsedEntryDate).replace("_", " ")} • ${formatTypableEtDateTime(parsedEntryDate.toISOString())} ET (${formatTypableDateTime(parsedEntryDate.toISOString()).split(" ")[1]} Lokal)`
                    : "Format: 09:31 atau 10/12/2026 09:31"}
                </div>
              </div>

              {multi && (
                <label className="text-xs text-[var(--ink-secondary)] font-semibold">
                  {netEdit ? "Catatan evaluasi" : "Alasan entry bersama"}
                  <textarea
                    value={notes}
                    rows={2}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={
                      netEdit
                        ? "Tulis catatan trade ini"
                        : "Tulis setup sekali untuk semua trade"
                    }
                    className="liquid-input w-full px-3 py-2 mt-2 text-sm font-normal"
                  />
                </label>
              )}
              {!multi && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-[var(--ink-secondary)]">
                        Waktu Exit ({timeTzMode === "ET" ? "ET" : "Lokal"})
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setExitTimeText(formatForActiveTz(undefined))
                        }
                        className="text-[10px] font-semibold text-[var(--accent-primary)] hover:underline cursor-pointer"
                      >
                        Sekarang
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder={
                        timeTzMode === "ET"
                          ? "Opsional (waktu ET)"
                          : "Opsional (waktu lokal)"
                      }
                      value={exitTimeText}
                      onChange={(e) => setExitTimeText(e.target.value)}
                      className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs font-mono placeholder:text-[var(--ink-muted)]"
                    />
                    {exitTimeText.trim() && (
                      <div className="mt-1 text-[10px] font-mono text-[var(--ink-muted)]">
                        {parsedExitDate
                          ? `${formatTypableEtDateTime(parsedExitDate.toISOString())} ET`
                          : "Format tidak valid (contoh: 09:55)"}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                      Komisi Override ($)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      placeholder={
                        liveCalc
                          ? `Otomatis ($${liveCalc.commissions})`
                          : "Kosongkan untuk komisi otomatis"
                      }
                      value={commissions}
                      onPaste={(e) => handleSmartPricePaste(e, setCommissions)}
                      onChange={(e) =>
                        handleSmartPriceChange(e.target.value, setCommissions)
                      }
                      className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-xs font-mono placeholder:text-[var(--ink-muted)]"
                    />
                  </div>
                </>
              )}
            </div>
            {multi && (
              <MultiTrade
                rows={rows}
                setRows={setRows}
                base={parsedEntryDate}
                editing={netEdit}
              />
            )}

            {/* Playbook & Psychology */}
            <div className="liquid-glass-subtle p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Playbook / Setup Strategi
                  </label>
                  <select
                    value={playbookId}
                    onChange={(e) => {
                      setPlaybookId(e.target.value);
                      setCheckedRules([]);
                    }}
                    className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
                  >
                    <option value="">— Tanpa Playbook —</option>
                    {playbooks.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Kualitas Setup
                  </label>
                  <select
                    value={setupGrade}
                    onChange={(e) => setSetupGrade(e.target.value)}
                    className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-sm font-mono"
                  >
                    <option value="A+">A+ (Sempurna)</option>
                    <option value="A">A (Valid)</option>
                    <option value="B">B (Cukup)</option>
                    <option value="C">C (Spekulatif)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                    Kondisi Emosi
                  </label>
                  <select
                    value={emotionState}
                    onChange={(e) => setEmotionState(e.target.value)}
                    className="liquid-input w-full px-3.5 py-2.5 rounded-2xl text-sm"
                  >
                    {Object.entries(emotions).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {activePlaybook && activePlaybook.checklistRules.length > 0 && (
                <div className="liquid-glass-subtle p-4">
                  <div className="text-xs font-bold text-[var(--accent-primary)] mb-2.5 flex items-center gap-1.5">
                    <CheckSquare className="h-4 w-4" />
                    Checklist Syarat Entry ({activePlaybook.name})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activePlaybook.checklistRules.map((rule) => (
                      <label
                        key={rule}
                        className="flex items-start gap-2 text-xs text-[var(--ink-primary)] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checkedRules.includes(rule)}
                          onChange={() => toggleRule(rule)}
                          className="mt-0.5 accent-teal-500"
                        />
                        <span>{rule}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--ink-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={followedPlan}
                  onChange={(e) => setFollowedPlan(e.target.checked)}
                  className="accent-teal-500 h-4 w-4"
                />
                Eksekusi ini 100% mematuhi aturan Trading Plan saya
              </label>

              <TradeTagPicker
                tags={tags}
                selected={selectedTagIds}
                toggle={toggleTag}
                disabled={saving}
              />
            </div>

            {!multi && (
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-secondary)] mb-1.5">
                  Catatan Evaluasi & Narasi Market
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Apa alasan entry, bagaimana reaksi harga di level likuiditas NQ, dan apa yang bisa ditingkatkan?"
                  className="liquid-input w-full px-4 py-3 rounded-2xl text-sm placeholder:text-[var(--ink-muted)]"
                />
              </div>
            )}

            <TakeawayField
              focus={focusTakeaway}
              enabled={importantTakeaway}
              toggle={setImportant}
              note={takeawayNote}
              change={setTakeawayNote}
              shared={multi && !netEdit}
              addPhotos={(files) =>
                void handleIncomingFiles(files, TAKEAWAY_STAGE)
              }
              photos={[
                ...(editingTrade?.takeawayPhotos ?? [])
                  .filter((photo) => !removedPhotos.includes(photo.id))
                  .map((photo) => ({
                    id: photo.id,
                    url: photoUrl(photo),
                    remove: () => setRemovedPhotos((ids) => [...ids, photo.id]),
                  })),
                ...queuedPhotos.map(({ previewUrl }) => ({
                  id: previewUrl,
                  url: previewUrl,
                  remove: () => removeQueued(previewUrl),
                })),
              ]}
            />

            {/* Neon Object Storage Screenshots */}
            <div className="liquid-glass-subtle p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--ink-primary)]">
                  <ClipboardPaste className="h-4 w-4 text-[var(--accent-primary)]" />
                  {multi && !netEdit
                    ? "Screenshot untuk semua trade"
                    : "Screenshot Chart"}
                </div>

                <div className="flex flex-wrap items-center gap-2 max-w-full">
                  <select
                    value={uploadStage}
                    onChange={(e) => setUploadStage(e.target.value)}
                    className="liquid-input px-3 py-1.5 rounded-full text-xs font-semibold"
                  >
                    <option value="HTF_BIAS">HTF Bias (1H/15m)</option>
                    <option value="ENTRY">Before / Entry (1m/5m)</option>
                    <option value="EXIT">After / Exit</option>
                    <option value="REVIEW">EOD Review</option>
                  </select>
                  <label className="liquid-cta px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer inline-flex items-center gap-1.5">
                    <ImagePlus className="h-3.5 w-3.5" />
                    Pilih Gambar
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files) {
                          void handleIncomingFiles(e.target.files);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              {uploadingScreen && (
                <div className="text-xs text-[var(--accent-primary)] font-semibold flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Mengunggah gambar ke Neon Object Storage...
                </div>
              )}

              {(existingScreenshots.length > 0 || queuedCharts.length > 0) && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
                  {existingScreenshots.map((sc) => (
                    <div
                      key={sc.id}
                      className="liquid-glass-subtle overflow-hidden"
                    >
                      {sc.url ? (
                        <a
                          href={sc.url}
                          target="_blank"
                          rel="noreferrer"
                          className="block"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={sc.url}
                            alt={sc.stage}
                            className="h-28 w-full object-cover"
                          />
                        </a>
                      ) : (
                        <div className="h-28 flex items-center justify-center text-xs text-[var(--ink-muted)]">
                          {sc.storageKey}
                        </div>
                      )}
                      <div className="px-3 py-1.5 flex items-center justify-between text-[11px]">
                        <span className="font-mono font-bold text-[var(--accent-primary)]">
                          {sc.stage}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            void handleDeleteExistingScreenshot(sc.id)
                          }
                          className="cursor-pointer"
                          style={{ color: "var(--pnl-neg)" }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {queuedCharts.map((qf) => (
                    <div
                      key={qf.previewUrl}
                      className="liquid-glass-subtle overflow-hidden border-emerald-400/50!"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qf.previewUrl}
                        alt="Queued chart"
                        className="h-28 w-full object-cover"
                      />
                      <div className="px-3 py-1.5 flex items-center justify-between text-[11px]">
                        <span
                          className="font-mono font-bold"
                          style={{ color: "var(--pnl-pos)" }}
                        >
                          {qf.stage} (Siap Upload)
                        </span>
                        <button
                          type="button"
                          onClick={() => removeQueued(qf.previewUrl)}
                          className="cursor-pointer"
                          style={{ color: "var(--pnl-neg)" }}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </fieldset>

          <div className="sticky bottom-0 z-10 px-4 sm:px-7 py-4 border-t border-[var(--glass-border-subtle)] bg-[var(--glass-modal-bg)] backdrop-blur-xl flex flex-wrap items-center justify-end gap-2">
            {error && (
              <p
                role="alert"
                className="w-full text-xs font-semibold text-[var(--ink-primary)]"
              >
                {error}
              </p>
            )}
            {multi && !netEdit && !saved && summary.complete && (
              <span className="mr-auto text-xs font-semibold tabular-nums">
                Net {formatUsd(summary.total, true)}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="liquid-pill px-5 py-2.5 rounded-full text-sm font-semibold cursor-pointer"
            >
              {saved ? "Tutup" : "Batal"}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="liquid-cta px-6 py-2.5 rounded-full font-bold text-sm inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving
                ? "Menyimpan..."
                : saved
                  ? saved.deletions.length && !saved.pending.length
                    ? "Ulangi penghapusan"
                    : saved.pending.length
                      ? "Ulangi upload"
                      : "Muat ulang"
                  : multi && !netEdit
                    ? "Simpan " + rows.length + " Trade"
                    : "Simpan Transaksi"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
