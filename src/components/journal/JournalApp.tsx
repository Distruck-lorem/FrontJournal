"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  House,
  Award,
  BarChart3,
  Bell,
  BellRing,
  Bookmark,
  Brain,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Wallet,
  ListOrdered,
  Loader2,
  LogOut,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { authClient } from "@/lib/auth/client";
import {
  detectBreachEvent,
  evaluateAccountRules,
  shouldShowPromoteBanner,
  type BreachEventInfo,
} from "@/lib/account-rules";
import {
  buildWeeklyNewsDigest,
  computeNewsLeakageSummary,
  type EconomicNewsItem,
} from "@/lib/economic-news";
import {
  isPracticeAccount,
  isRetiredLifecycle,
  type PropFirmTransactionItem,
} from "@/lib/prop-hub";
import { classifyNySession, computeAnalyticsSummary } from "@/lib/futures-math";
import type {
  DraftTradePrefill,
  JournalAccount,
  JournalBootstrapData,
  JournalTrade,
} from "@/types/journal";
import { Wordmark, JournalIntro, SignalWave } from "../FrontMark";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AccountPicker } from "./AccountPicker";
import { hiddenAccounts } from "@/lib/account-directory";
import "./workspace.css";
import { journalScopes } from "@/lib/journal-scope";
import { Home } from "./home/Home";
import { DashboardTab } from "./DashboardTab";
import { CalendarTab } from "./CalendarTab";
import { JournalTimeContext, useJournalSettings } from "./JournalTime";
import { TradesTab } from "./TradesTab";
import { PropFirmHubTab } from "./PropFirmHubTab";
import { PlaybooksPsychologyTab } from "./PlaybooksPsychologyTab";
import { ImportAccountsTab } from "./ImportAccountsTab";
import { TradeModal } from "./TradeModal";
import { TradePreviewModal } from "./TradePreviewModal";
import { TakeawaysTab } from "./TakeawaysTab";
import { AccountRulesModal } from "./AccountRulesModal";
import { PromoteToFundedModal } from "./PromoteToFundedModal";
import { WeeklyNewsDrawer } from "./WeeklyNewsDrawer";
import { AiReviewDrawer } from "./AiReviewDrawer";
import { formatUsd } from "./formatters";

const VideoEditor = lazy(() =>
  import("./video/VideoEditor").then((module) => ({ default: module.VideoEditor })),
);

export type WorkspaceTab =
  | "dashboard"
  | "analytics"
  | "calendar"
  | "trades"
  | "takeaways"
  | "prop-hub"
  | "playbooks"
  | "import";

const TAB_TITLES: Record<WorkspaceTab, { title: string; suffix: string }> = {
  dashboard: { title: "Beranda", suffix: "" },
  analytics: {
    title: "Ringkasan",
    suffix: "Performa",
  },
  calendar: {
    title: "Kalender",
    suffix: "PnL Harian",
  },
  trades: {
    title: "Jurnal &",
    suffix: "Chart Setup",
  },
  takeaways: { title: "Important", suffix: "Takeaways" },
  "prop-hub": {
    title: "Prop Firm",
    suffix: "Hub",
  },
  playbooks: {
    title: "Playbook &",
    suffix: "Psikologi",
  },
  import: {
    title: "Akun",
    suffix: "& Import",
  },
};

export function JournalApp({
  initialTab = "dashboard",
}: {
  initialTab?: WorkspaceTab;
}) {
  const [intro, setIntro] = useState(0);
  return (
    <>
      <JournalIntro key={intro} />
      <Workspace
        initialTab={initialTab}
        onIntro={() => setIntro((n) => n + 1)}
      />
    </>
  );
}

function NewYorkClock() {
  const [now, setNow] = useState<Date | null>(null);
  const format = useMemo(
    () =>
      new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        hourCycle: "h23",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
    [],
  );
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="fj-time">
      <Clock size={13} /> NY {now ? format.format(now) : "–"} ET <i />{" "}
      {now && classifyNySession(now).replace("_", " ")}
    </div>
  );
}
function Workspace({
  onIntro,
  initialTab = "dashboard",
}: {
  initialTab?: WorkspaceTab;
  onIntro: () => void;
}) {
  const router = useRouter();
  const [importMode, setImportMode] = useState(
    initialTab === "import",
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(initialTab);
  const [data, setData] = useState<JournalBootstrapData | null>(null);
  const [hiddenIds, setHiddenIds] = useState(() => new Set<string>());
  const [storageError, setStorageError] = useState(false);
  const [choice, setSelectedAccountId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [loadingSample, setLoadingSample] = useState(false);

  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [editingTrade, setEditingTrade] = useState<JournalTrade | null>(null);
  const [videoTrades, setVideoTrades] = useState<JournalTrade[] | null>(null);
  const [previewTrade, setPreviewTrade] = useState<JournalTrade | null>(null);
  const [review, setReview] = useState<{
    accountId: string;
    tradeId?: string;
  } | null>(null);
  const [aiToken, setAiToken] = useState("");
  const [draftPrefill, setDraftPrefill] = useState<DraftTradePrefill | null>(
    null,
  );
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<JournalAccount | null>(
    null,
  );
  const [promoteSourceAccount, setPromoteSourceAccount] =
    useState<JournalAccount | null>(null);
  const [dismissedPromoteIds, setDismissedPromoteIds] = useState<
    Record<string, boolean>
  >({});
  const [promoteSuccessNotice, setPromoteSuccessNotice] = useState<
    string | null
  >(null);

  // Economic News Overlay & Weekly Notifications State
  const [newsEvents, setNewsEvents] = useState<EconomicNewsItem[]>([]);
  const [newsLastSyncedAt, setNewsLastSyncedAt] = useState<string | null>(null);
  const [newsSyncWarning, setNewsSyncWarning] = useState<string | null>(null);
  const [newsSyncing, setNewsSyncing] = useState(false);
  const [newsDrawerOpen, setNewsDrawerOpen] = useState(false);
  const [newsWindowMinutes, setNewsWindowMinutes] = useState<number>(15);
  const [dismissedWeek, setDismissedWeek] = useState<string | null>(null);
  const [browserNotifEnabled, setBrowserNotifEnabled] = useState(() => {
    try {
      return (
        typeof window !== "undefined" &&
        "Notification" in window &&
        Notification.permission === "granted" &&
        localStorage.getItem("nq-pulse-browser-notif") === "on"
      );
    } catch {
      return false;
    }
  });
  const [loadFailed, setLoadFailed] = useState(false);

  // Prop Firm Hub Transactions State
  const [propTransactions, setPropTransactions] = useState<
    PropFirmTransactionItem[]
  >([]);
  const [payoutStatus, setPayoutStatus] = useState<"loading" | "ready" | "error">("loading");

  const fetchJournal = useCallback(async () => {
    const res = await fetch("/api/journal/bootstrap", {
      cache: "no-store",
    });
    if (res.status === 401) {
      router.push("/auth/sign-in");
      return;
    }
    if (!res.ok) throw new Error("Gagal memuat data jurnal.");
    const json = (await res.json()) as JournalBootstrapData;
    try {
      const raw = localStorage.getItem("fj-hidden-accounts:" + json.user.id);
      setHiddenIds(hiddenAccounts(json.accounts, raw));
    } catch {
      // Storage may be blocked. The current session can still filter accounts.
    }
    setData(json);
    setLoading(false);
  }, [router]);

  const fetchNews = useCallback(async () => {
    try {
      const res = await fetch("/api/news", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setNewsEvents(Array.isArray(json.events) ? json.events : []);
      setNewsLastSyncedAt(json.lastSyncedAt ?? null);
      setNewsSyncWarning(json.syncWarning ?? null);
    } catch {
      // Non-fatal: keep existing cached state
    }
  }, []);

  const fetchPropTransactions = useCallback(async () => {
    try {
      const res = await fetch("/api/prop-hub", { cache: "no-store" });
      if (!res.ok) throw new Error("Prop Hub tidak tersedia");
      const json = await res.json();
      if (!Array.isArray(json.transactions)) throw new Error("Data payout tidak tersedia");
      setPropTransactions(json.transactions);
      setPayoutStatus("ready");
    } catch {
      setPayoutStatus("error");
    }
  }, []);

  useEffect(() => {
    // Skip the discarded mount in Strict Mode before starting bootstrap requests.
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      void Promise.all([
        fetchJournal(),
        fetchNews(),
        fetchPropTransactions(),
      ]).catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [fetchJournal, fetchNews, fetchPropTransactions]);

  const scopes = useMemo(
    () => journalScopes(data?.accounts ?? [], data?.trades ?? [], hiddenIds),
    [data, hiddenIds],
  );
  const selectedAccountId = scopes.pools.has(choice)
    ? choice
    : scopes.initialId;
  const activeAccounts = scopes.active;
  const pool = scopes.pools.get(selectedAccountId);
  const selectedAccount = data?.accounts.find(
    (a) => a.id === selectedAccountId,
  );
  const activeAccount =
    activeAccounts.find((a) => a.id === selectedAccountId) ?? null;
  const historyView = pool?.some((a) => isRetiredLifecycle(a.lifecycleStatus));
  const visibleTrades = useMemo(() => {
    const ids = new Set(pool?.map((a) => a.id));
    return data?.trades.filter((t) => ids.has(t.accountId)) ?? [];
  }, [data, pool]);
  const journalTime = useJournalSettings(`${data?.user.id}:${selectedAccountId}`, visibleTrades);
  const { dateKey } = journalTime;
  function onHidden(id: string, hide: boolean) {
    const account = data?.accounts.find(a => a.id === id);
    if (!data || !account || !isRetiredLifecycle(account.lifecycleStatus)) return;
    const next = new Set(hiddenIds);
    if (hide) next.add(id);
    else next.delete(id);
    if (hide && selectedAccountId === id) {
      const fallback = activeAccounts.find(a => !isPracticeAccount(a)) ?? activeAccounts[0]
        ?? data.accounts.find(a => !next.has(a.id));
      setSelectedAccountId(fallback?.id ?? "");
    } else if (!hide) {
      // Restoring history must not silently replace a live selection.
      setSelectedAccountId(pool ? selectedAccountId : id);
    }
    setHiddenIds(next);
    try {
      localStorage.setItem("fj-hidden-accounts:" + data.user.id, JSON.stringify([...next]));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }
  const visibility = { hiddenIds, onHidden, storageError };
  const scopeControl = {
    ...visibility,
    directoryAccounts: data?.accounts ?? [],
    selectedAccountId,
    onAccount: setSelectedAccountId,
    accountOptions: scopes.options,
    onEditAccount: (account: JournalAccount) => {
      setEditingAccount(account);
      setAccountModalOpen(true);
    },
    onManageAccounts: () => switchTab("import"),
  };
  const breachInfoByAccount = useMemo(() => {
    const map: Record<string, BreachEventInfo> = {};
    if (!data) return map;
    const grouped = new Map<string, JournalTrade[]>();
    for (const t of data.trades) {
      const list = grouped.get(t.accountId);
      if (list) list.push(t);
      else grouped.set(t.accountId, [t]);
    }
    for (const acc of data.accounts) {
      if (isPracticeAccount(acc)) continue;
      const accTrades = (grouped.get(acc.id) ?? []).map((t) => ({
        entryTime: t.entryTime,
        exitTime: t.exitTime,
        status: t.status,
        netPnl: t.netPnl,
      }));
      const info = detectBreachEvent(accTrades, acc.initialBalance, acc.rules, {
        assumeBreached: acc.lifecycleStatus === "BREACHED",
      });
      if (info.breached) map[acc.id] = info;
    }
    return map;
  }, [data]);

  const mistakeTagSet = useMemo(() => {
    if (!data) return new Set<string>();
    return new Set(
      data.tags.filter((t) => t.category === "mistake").map((t) => t.id),
    );
  }, [data]);

  const summary = useMemo(() => {
    const initialBal =
      pool?.reduce((total, a) => total + a.initialBalance, 0) ?? 0;
    return computeAnalyticsSummary(
      visibleTrades.map((t) => ({
        id: t.id,
        symbol: t.symbol,
        direction: t.direction,
        status: t.status,
        entryTime: t.entryTime,
        nySession: t.nySession,
        netPnl: t.netPnl,
        grossPnl: t.grossPnl,
        commissions: t.commissions,
        rMultiple: t.rMultiple,
        followedPlan: t.followedPlan,
        emotionState: t.emotionState,
        hasMistakeTag: t.tagIds.some((id) => mistakeTagSet.has(id)),
      })),
      initialBal,
      dateKey,
    );
  }, [visibleTrades, pool, mistakeTagSet, dateKey]);

  const rulesEval = useMemo(() => {
    if (!activeAccount) return null;
    return evaluateAccountRules(
      visibleTrades.map((t) => ({
        entryTime: t.entryTime,
        exitTime: t.exitTime,
        status: t.status,
        netPnl: t.netPnl,
      })),
      activeAccount.initialBalance,
      activeAccount.rules,
    );
  }, [activeAccount, visibleTrades]);

  const promoteSourceStats = useMemo(() => {
    if (!promoteSourceAccount || !data) {
      return { evalResult: null, tradeCount: 0 };
    }
    const accTrades = data.trades.filter(
      (t) => t.accountId === promoteSourceAccount.id,
    );
    return {
      tradeCount: accTrades.length,
      evalResult: evaluateAccountRules(
        accTrades.map((t) => ({
          entryTime: t.entryTime,
          exitTime: t.exitTime,
          status: t.status,
          netPnl: t.netPnl,
        })),
        promoteSourceAccount.initialBalance,
        promoteSourceAccount.rules,
      ),
    };
  }, [promoteSourceAccount, data]);

  const showActivePromoteBanner =
    (activeTab === "analytics" || activeTab === "trades") &&
    Boolean(activeAccount) &&
    shouldShowPromoteBanner(activeAccount, rulesEval) &&
    !dismissedPromoteIds[activeAccount!.id];

  // Auto-move breached EVAL/FUNDED accounts into the BREACHED lifecycle phase
  const [breachNotices, setBreachNotices] = useState<
    Array<{
      accountId: string;
      name: string;
      reason: string;
      breachNyDate: string | null;
    }>
  >([]);
  const [calendarFocusDate, setCalendarFocusDate] = useState<string | null>(
    null,
  );
  const autoBreachHandled = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!data) return;
    const toBreach = data.accounts.filter((acc) => {
      if (isPracticeAccount(acc)) return false;
      if (
        acc.lifecycleStatus !== "EVAL_ACTIVE" &&
        acc.lifecycleStatus !== "FUNDED_ACTIVE"
      ) {
        return false;
      }
      const info = breachInfoByAccount[acc.id];
      if (!info || !info.breached || info.isManual) return false;
      if (autoBreachHandled.current.has(acc.id)) return false;
      try {
        // Respect manual re-activation after a previous auto-breach
        if (localStorage.getItem(`fj-auto-breached-${acc.id}`) === "1") {
          return false;
        }
      } catch {
        // ignore
      }
      return true;
    });

    if (toBreach.length === 0) return;
    toBreach.forEach((acc) => autoBreachHandled.current.add(acc.id));

    void (async () => {
      const notices: typeof breachNotices = [];
      for (const acc of toBreach) {
        try {
          const res = await fetch("/api/accounts", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: acc.id, lifecycleStatus: "BREACHED" }),
          });
          if (!res.ok) continue;
          try {
            localStorage.setItem(`fj-auto-breached-${acc.id}`, "1");
          } catch {
            // ignore
          }
          const info = breachInfoByAccount[acc.id];
          notices.push({
            accountId: acc.id,
            name: acc.name,
            reason: info?.reason ?? "Rule akun dilanggar",
            breachNyDate: info?.breachNyDate ?? null,
          });
        } catch {
          // Non-fatal; retried on next load
          autoBreachHandled.current.delete(acc.id);
        }
      }
      if (notices.length > 0) {
        setBreachNotices((prev) => [
          ...prev.filter(
            (p) => !notices.some((n) => n.accountId === p.accountId),
          ),
          ...notices,
        ]);
        await fetchJournal();
      }
    })();
  }, [data, breachInfoByAccount, fetchJournal]);

  const tradeModalAccounts = useMemo(() => {
    if (!data) return [];
    if (editingTrade) {
      const owner = data.accounts.find((a) => a.id === editingTrade.accountId);
      if (owner && isRetiredLifecycle(owner.lifecycleStatus)) {
        return [...activeAccounts, owner];
      }
    }
    return activeAccounts;
  }, [data, activeAccounts, editingTrade]);

  useEffect(() => {
    if (!promoteSuccessNotice) return;
    const timer = setTimeout(() => setPromoteSuccessNotice(null), 6500);
    return () => clearTimeout(timer);
  }, [promoteSuccessNotice]);

  const newsDigest = useMemo(
    () => buildWeeklyNewsDigest(newsEvents),
    [newsEvents],
  );

  const newsLeakage = useMemo(
    () =>
      computeNewsLeakageSummary(
        visibleTrades.map((t) => ({
          id: t.id,
          entryTime: t.entryTime,
          status: t.status,
          netPnl: t.netPnl,
        })),
        newsEvents,
        newsWindowMinutes,
      ),
    [visibleTrades, newsEvents, newsWindowMinutes],
  );

  const allTradeNewsMatches = useMemo(() => {
    // An AI review can open a trade outside the workspace selection.
    if (!previewTrade || pool?.some((a) => a.id === previewTrade.accountId)) {
      return newsLeakage.tradeMatches;
    }
    return computeNewsLeakageSummary(
      [previewTrade],
      newsEvents,
      newsWindowMinutes,
    ).tradeMatches;
  }, [previewTrade, pool, newsLeakage, newsEvents, newsWindowMinutes]);

  const weeklyBannerDismissed = useMemo(() => {
    if (dismissedWeek === newsDigest.weekKey) return true;
    try {
      return (
        localStorage.getItem(
          `nq-pulse-weekly-news-seen-${newsDigest.weekKey}`,
        ) === "1"
      );
    } catch {
      return false;
    }
  }, [newsDigest.weekKey, dismissedWeek]);

  // Fire browser weekly notification (once/week) + 15m pre-release Red News alerts when enabled
  useEffect(() => {
    if (
      !browserNotifEnabled ||
      typeof window === "undefined" ||
      !("Notification" in window) ||
      Notification.permission !== "granted" ||
      newsDigest.weekEvents.length === 0
    ) {
      return;
    }

    try {
      const pushedKey = `nq-pulse-weekly-notif-pushed-${newsDigest.weekKey}`;
      if (!localStorage.getItem(pushedKey)) {
        const nextStr = newsDigest.nextEvent
          ? ` Terdekat: ${newsDigest.nextEvent.title}.`
          : "";
        new Notification("FrontJournal: Weekly USD News (ForexFactory)", {
          body: `Minggu ini ada ${newsDigest.redCount} Red Folder & ${newsDigest.orangeCount} Orange Folder USD.${nextStr}`,
        });
        localStorage.setItem(pushedKey, "1");
      }
    } catch {
      // ignore
    }

    const checkUpcoming = () => {
      const now = Date.now();
      for (const ev of newsDigest.upcomingEvents) {
        if (ev.impact !== "High") continue;
        const diffMin = (new Date(ev.eventTime).getTime() - now) / 60_000;
        if (diffMin > 0 && diffMin <= 15) {
          const alertKey = `nq-pulse-news-alert-${ev.externalKey}`;
          try {
            if (!localStorage.getItem(alertKey)) {
              new Notification(
                `🔴 Red Folder USD dalam ${Math.ceil(diffMin)}m`,
                {
                  body: `${ev.title} (USD High Impact) segera rilis. Waspada volatilitas NQ/MNQ!`,
                },
              );
              localStorage.setItem(alertKey, "1");
            }
          } catch {
            // ignore
          }
        }
      }
    };

    checkUpcoming();
    const timer = setInterval(checkUpcoming, 60_000);
    return () => clearInterval(timer);
  }, [browserNotifEnabled, newsDigest]);

  async function handleSyncNewsNow() {
    setNewsSyncing(true);
    try {
      const res = await fetch("/api/news", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const json = await res.json();
      if (res.ok) {
        setNewsEvents(Array.isArray(json.events) ? json.events : []);
        setNewsLastSyncedAt(json.lastSyncedAt ?? null);
        setNewsSyncWarning(json.syncWarning ?? null);
      }
    } finally {
      setNewsSyncing(false);
    }
  }

  async function handleAddManualNews(payload: {
    title: string;
    impact: "High" | "Medium";
    eventTime: string;
    forecast?: string;
    previous?: string;
  }) {
    const res = await fetch("/api/news", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "add_manual", ...payload }),
    });
    const json = await res.json();
    if (res.ok) {
      setNewsEvents(Array.isArray(json.events) ? json.events : []);
    }
  }

  async function handleDeleteManualNews(id: string) {
    const res = await fetch(`/api/news?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok) {
      setNewsEvents(Array.isArray(json.events) ? json.events : []);
    }
  }

  async function handleToggleBrowserNotif() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNewsSyncWarning("Browser ini tidak mendukung Web Notification API.");
      return;
    }
    if (browserNotifEnabled) {
      setBrowserNotifEnabled(false);
      localStorage.setItem("nq-pulse-browser-notif", "off");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setBrowserNotifEnabled(true);
      localStorage.setItem("nq-pulse-browser-notif", "on");
      new Notification("Notifikasi Weekly USD News Aktif", {
        body: `Kamu akan menerima ringkasan mingguan (${newsDigest.redCount} Red & ${newsDigest.orangeCount} Orange) serta peringatan 15 menit sebelum Red News.`,
      });
    } else {
      setNewsSyncWarning(
        "Izin notifikasi browser ditolak. Aktifkan izin notifikasi di pengaturan browser jika ingin menerima alert.",
      );
    }
  }

  function handleDismissWeeklyBanner() {
    setDismissedWeek(newsDigest.weekKey);
    try {
      localStorage.setItem(
        `nq-pulse-weekly-news-seen-${newsDigest.weekKey}`,
        "1",
      );
    } catch {
      // ignore
    }
  }

  async function handleLoadSample() {
    if (!activeAccount) return;
    setLoadingSample(true);
    try {
      await fetch("/api/journal/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accountId: activeAccount.id,
        }),
      });
      await fetchJournal();
    } finally {
      setLoadingSample(false);
    }
  }

  async function handleDeleteTrade(id: string) {
    await fetch(`/api/trades/${id}`, { method: "DELETE" });
    await fetchJournal();
  }

  async function handleSignOut() {
    await authClient.signOut();
    router.push("/");
    router.refresh();
  }

  if (loading || !data) {
    if (initialTab === "dashboard" || loadFailed) {
      return (
        <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-neutral-950 text-white">
          {loadFailed ? (
            <>
              <p role="alert">Data jurnal belum bisa dimuat.</p>
              <button
                className="rounded-xl border px-4 py-2"
                onClick={() => window.location.reload()}
              >
                Coba lagi
              </button>
            </>
          ) : (
            <>
              <Loader2 className="h-6 w-6 motion-safe:animate-spin" />
              <span role="status">Memuat FrontJournal…</span>
            </>
          )}
        </div>
      );
    }
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <div className="liquid-orb h-14 w-14 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-white" />
        </div>
        <span className="text-sm font-semibold text-[var(--ink-secondary)]">
          Memuat FrontJournal...
        </span>
      </div>
    );
  }

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    shortLabel: string;
    icon: typeof BarChart3;
  }> = [
    { id: "dashboard", label: "Beranda", shortLabel: "Home", icon: House },
    {
      id: "analytics",
      label: "Analitik",
      shortLabel: "Analitik",
      icon: BarChart3,
    },
    {
      id: "calendar",
      label: "Kalender",
      shortLabel: "Kalender",
      icon: Calendar,
    },
    { id: "trades", label: "Jurnal", shortLabel: "Jurnal", icon: ListOrdered },
    { id: "takeaways", label: "Takeaways", shortLabel: "Takeaways", icon: Bookmark },
    { id: "prop-hub", label: "Prop Hub", shortLabel: "Prop", icon: Briefcase },
    { id: "playbooks", label: "Playbook", shortLabel: "Playbook", icon: Brain },
    {
      id: "import",
      label: "Import & Akun",
      shortLabel: "Akun",
      icon: Wallet,
    },
  ];

  const currentEquity = summary.equityCurve.at(-1)?.equity ?? 0;
  const headerCopy = TAB_TITLES[activeTab];
  function switchTab(tab: WorkspaceTab) {
    if (tab === "import") setImportMode(false);
    setActiveTab(tab);
    window.scrollTo(0, 0);
  }

  return (
    <div
      className={
        activeTab === "dashboard"
          ? "min-h-screen"
          : "fj-workspace min-h-screen flex flex-col pb-28 md:pb-16"
      }
    >
      <JournalTimeContext.Provider value={journalTime}>
      {activeTab === "dashboard" ? (
        <Home
          key={data.user.id}
          covered={tradeModalOpen || accountModalOpen || newsDrawerOpen || !!review || !!videoTrades}
          onIntro={onIntro}
          userId={data.user.id}
          scope={scopeControl}
          trades={visibleTrades}
          accounts={data.accounts}
          selected={pool ?? []}
          transactions={propTransactions}
          payoutStatus={payoutStatus}
          retryPayouts={fetchPropTransactions}
          navigate={switchTab}
          onVideo={() => setVideoTrades(visibleTrades)}
          onReview={() => setReview({ accountId: selectedAccount?.id ?? "" })}
          onNews={() => setNewsDrawerOpen(true)}
          onTrade={() => {
            setEditingTrade(null);
            setDraftPrefill(null);
            setTradeModalOpen(true);
          }}
          onLogout={handleSignOut}
        />
      ) : (
        <>
          <header className="fj-top">
            <div className="fj-wrap fj-top-inner">
              <button
                type="button"
                aria-label="FrontJournal, kembali ke Beranda"
                onClick={() => switchTab("dashboard")}
              >
                <Wordmark />
              </button>
              <div className="fj-switch">
                <AccountPicker scope={scopeControl} label="Pilih akun trading" className="fj-account" />
                {activeAccount && activeTab !== "import" && (
                  <button
                    type="button"
                    aria-label="Kustomisasi Rules Akun"
                    title="Aturan akun"
                    className="liquid-pill fj-rules"
                    onClick={() => scopeControl.onEditAccount(activeAccount)}
                  >
                    <SlidersHorizontal size={16} />
                    <span>Rules</span>
                  </button>
                )}
              </div>
              <nav aria-label="Navigasi Workspace" className="fj-tabs">
                {navItems.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    aria-current={id === activeTab ? "page" : undefined}
                    aria-label={label}
                    title={label}
                    onClick={() => switchTab(id)}
                  >
                    <Icon size={18} />
                    <span>{label}</span>
                  </button>
                ))}
              </nav>
              <div className="fj-totals">
                <span>Ringkasan akun</span>
                <div className="fj-summary">
                  <span>
                    Ekuitas <b>{formatUsd(currentEquity)}</b>
                  </span>
                  <span>
                    Net <b>{formatUsd(summary.netPnl, true)}</b>
                  </span>
                  <span>
                    Trade <b>{summary.totalTrades}</b>
                  </span>
                  <span>
                    WR <b>{summary.winRate.toFixed(0)}%</b>
                  </span>
                </div>
              </div>
              <div className="fj-utils">
                <ThemeToggle />
                <button
                  type="button"
                  onClick={() => setNewsDrawerOpen(true)}
                  aria-label="Notifikasi Weekly USD News"
                  title="Berita minggu ini"
                >
                  <Bell size={18} />
                  {newsDigest.weekEvents.length > 0 && (
                    <small>{newsDigest.weekEvents.length}</small>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  aria-label="Keluar"
                  title={"Keluar (" + data.user.email + ")"}
                >
                  <LogOut size={18} />
                </button>
              </div>
            </div>
          </header>
          <div className="fj-wrap fj-section">
            <SignalWave />
            <div className="fj-heading" key={activeTab}>
              <NewYorkClock />
              <h1>
                {headerCopy.title} <span>{headerCopy.suffix}</span>
              </h1>
            </div>
            <div className="fj-actions">
              <button
                type="button"
                className="liquid-pill fj-review"
                aria-label="AI Review"
                onClick={() =>
                  setReview({ accountId: selectedAccount?.id ?? "" })
                }
              >
                <Sparkles size={16} />
                <span>AI Review</span>
              </button>
              <button
                type="button"
                className="liquid-cta fj-trade"
                aria-label="Catat Trade"
                onClick={() => {
                  setEditingTrade(null);
                  setDraftPrefill(null);
                  setTradeModalOpen(true);
                }}
              >
                <Plus size={17} />
                <span>Catat Trade</span>
              </button>
            </div>
          </div>
          <main
            key={activeTab}
            className="fj-wrap fj-content space-y-4 sm:space-y-5"
          >
            {historyView &&
              activeTab !== "prop-hub" &&
              activeTab !== "import" && (
                <div className="fj-history">
                  <span>Riwayat akun</span>
                  <p>
                    {pool?.length === 1
                      ? "Kamu melihat akun lama."
                      : "Ringkasan mencakup akun lama."}{" "}
                    Trade baru dan impor hanya untuk akun aktif.
                  </p>
                  {activeAccounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedAccountId(
                          (
                            activeAccounts.find((a) => !isPracticeAccount(a)) ??
                            activeAccounts[0]
                          ).id,
                        )
                      }
                    >
                      Ke akun aktif ↗
                    </button>
                  )}
                </div>
              )}
            {/* Auto-Breach Notice Banner */}
            {breachNotices.map((notice) => (
              <div
                key={notice.accountId}
                className="liquid-glass px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 border-rose-400/50!"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="h-10 w-10 rounded-full bg-rose-500/20 border border-rose-400/45 text-rose-400 flex items-center justify-center shrink-0">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div className="text-xs min-w-0">
                    <div className="font-bold text-[var(--ink-primary)] flex flex-wrap items-center gap-2">
                      <span>
                        Akun &ldquo;{notice.name}&rdquo; terdeteksi Breach
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-400/40 font-mono text-[10px]">
                        FASE BREACHED
                      </span>
                    </div>
                    <div className="text-[var(--ink-secondary)] mt-0.5">
                      {notice.reason}
                      {notice.breachNyDate
                        ? ` pada ${notice.breachNyDate} (ET)`
                        : ""}
                      . Akun dikosongkan dari workspace aktif, tapi seluruh
                      trade-nya tetap tercatat di Kalender PnL.
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      const trigger = breachInfoByAccount[notice.accountId]?.breachTradeTime;
                      setCalendarFocusDate(trigger ? dateKey(trigger) : notice.breachNyDate);
                      setActiveTab("calendar");
                    }}
                    className="liquid-pill px-3.5 py-2 rounded-full text-xs font-semibold cursor-pointer"
                  >
                    Lihat di Kalender
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAccount(null);
                      setAccountModalOpen(true);
                    }}
                    className="liquid-cta px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Akun Baru
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setBreachNotices((prev) =>
                        prev.filter((p) => p.accountId !== notice.accountId),
                      )
                    }
                    aria-label="Tutup notifikasi breach"
                    className="liquid-pill h-8 w-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {/* No Active Account Empty State */}
            {activeAccounts.length === 0 &&
              data.accounts.length > 0 &&
              (activeTab === "analytics" || activeTab === "trades") && (
                <div className="liquid-glass p-6 sm:p-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div>
                    <h3 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                      Belum ada akun aktif
                    </h3>
                    <p className="text-xs text-[var(--ink-secondary)] mt-1 max-w-2xl">
                      Semua akun sedang di fase Breached / Arsip. Riwayatnya
                      tetap aman di Kalender PnL & Prop Firm Hub. Buat akun baru
                      untuk mulai mencatat lagi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAccount(null);
                      setAccountModalOpen(true);
                    }}
                    className="liquid-cta px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    Buat Akun Baru
                  </button>
                </div>
              )}

            {/* Promotion Success Toast Banner */}
            {promoteSuccessNotice && (
              <div className="liquid-glass px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 border-emerald-400/45!">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                  <div className="text-xs font-semibold text-[var(--ink-primary)]">
                    {promoteSuccessNotice}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPromoteSuccessNotice(null)}
                  aria-label="Tutup pesan sukses"
                  className="liquid-pill h-8 w-8 rounded-full inline-flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Eval Passed -> Promote to Funded Celebration Banner */}
            {showActivePromoteBanner && activeAccount && rulesEval && (
              <div className="liquid-glass px-4 sm:px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 border-emerald-400/45!">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="liquid-orb h-10 w-10 flex items-center justify-center shrink-0">
                    <Award className="h-5 w-5 text-white" />
                  </div>
                  <div className="text-xs min-w-0">
                    <div className="font-bold text-[var(--ink-primary)] flex flex-wrap items-center gap-2">
                      <span>
                        Selamat! Akun Eval &ldquo;{activeAccount.name}&rdquo;
                        Siap Naik ke Funded
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-400/35 font-mono text-[10px]">
                        TARGET TERPENUHI
                      </span>
                    </div>
                    <div className="text-[var(--ink-secondary)] mt-0.5">
                      Net profit{" "}
                      <strong
                        className="font-mono"
                        style={{ color: "var(--pnl-pos)" }}
                      >
                        {formatUsd(rulesEval.totalNetPnl, true)}
                      </strong>{" "}
                      memenuhi semua syarat Eval. Buat akun Funded baru dari $0
                      agar riwayat Eval tetap rapi & terpisah.
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPromoteSourceAccount(activeAccount)}
                    className="liquid-cta px-4 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Award className="h-3.5 w-3.5" />
                    Naikkan ke Funded
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDismissedPromoteIds((prev) => ({
                        ...prev,
                        [activeAccount.id]: true,
                      }))
                    }
                    aria-label="Tutup banner promosi funded"
                    className="liquid-pill h-8 w-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Incoming Weekly USD News Notification Banner */}
            {!weeklyBannerDismissed && newsDigest.weekEvents.length > 0 && (
              <div className="liquid-glass px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-rose-400/35!">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-9 w-9 rounded-full bg-rose-500/20 border border-rose-400/40 text-rose-400 flex items-center justify-center shrink-0">
                    <BellRing className="h-4 w-4" />
                  </div>
                  <div className="text-xs min-w-0">
                    <div className="font-bold text-[var(--ink-primary)] flex flex-wrap items-center gap-2">
                      <span>Notifikasi Weekly USD News (ForexFactory)</span>
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-400/35 font-mono text-[10px]">
                        {newsDigest.redCount} Red
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-400/35 font-mono text-[10px]">
                        {newsDigest.orangeCount} Orange
                      </span>
                    </div>
                    <div className="text-[var(--ink-secondary)] mt-0.5 truncate">
                      {newsDigest.nextEvent
                        ? `Rilis USD terdekat: ${newsDigest.nextEvent.title} (${new Intl.DateTimeFormat(
                            "id-ID",
                            {
                              timeZone: "America/New_York",
                              weekday: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                              hour12: false,
                            },
                          ).format(
                            new Date(newsDigest.nextEvent.eventTime),
                          )} ET)`
                        : "Seluruh jadwal news USD minggu ini siap ditinjau."}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setNewsDrawerOpen(true);
                      handleDismissWeeklyBanner();
                    }}
                    className="liquid-cta px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer"
                  >
                    Buka List Weekly
                  </button>
                  <button
                    type="button"
                    onClick={handleDismissWeeklyBanner}
                    aria-label="Tutup notifikasi weekly"
                    className="liquid-pill h-8 w-8 rounded-full inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {activeTab === "analytics" && (
              <DashboardTab
                hasManualNet={visibleTrades.some(t => t.entryPrice === null)}
                summary={summary}
                activeAccount={activeAccount}
                rulesEval={rulesEval}
                newsLeakage={newsLeakage}
                newsDigest={newsDigest}
                newsWindowMinutes={newsWindowMinutes}
                onChangeNewsWindow={setNewsWindowMinutes}
                onOpenNewsDrawer={() => setNewsDrawerOpen(true)}
                onEditAccountRules={() => {
                  if (activeAccount) {
                    setEditingAccount(activeAccount);
                    setAccountModalOpen(true);
                  }
                }}
                onPromoteToFunded={() => {
                  if (activeAccount) {
                    setPromoteSourceAccount(activeAccount);
                  }
                }}
                onNewTrade={() => {
                  setEditingTrade(null);
                  setDraftPrefill(null);
                  setTradeModalOpen(true);
                }}
                onLoadSample={() => void handleLoadSample()}
                loadingSample={loadingSample || !activeAccount}
              />
            )}

            {activeTab === "calendar" && (
              <CalendarTab
                key={calendarFocusDate ?? "month"}
                trades={visibleTrades}
                accounts={pool ?? []}
                scope={scopeControl}
                dailyCalendar={summary.dailyCalendar}
                breachInfoByAccount={breachInfoByAccount}
                focusDate={calendarFocusDate}
                eventsByNyDate={newsDigest.eventsByNyDate}
                onSelectTrade={(trd) => {
                  setPreviewTrade(trd);
                }}
              />
            )}

            {activeTab === "takeaways" && (
              <TakeawaysTab
                trades={visibleTrades}
                accounts={data.accounts}
                playbooks={data.playbooks}
                onJournal={() => switchTab("trades")}
                onPreview={setPreviewTrade}
                onEdit={(trade) => {
                  setEditingTrade(trade);
                  setTradeModalOpen(true);
                }}
              />
            )}

            {activeTab === "trades" && (
              <TradesTab
                onRefresh={fetchJournal}
                onVideo={setVideoTrades}
                trades={visibleTrades}
                accounts={data.accounts}
                scope={scopeControl}
                playbooks={data.playbooks}
                tags={data.tags}
                tradeNewsMatches={allTradeNewsMatches}
                onPreviewTrade={(trd) => {
                  setPreviewTrade(trd);
                }}
                onEditTrade={(trd) => {
                  setEditingTrade(trd);
                  setTradeModalOpen(true);
                }}
                onDeleteTrade={handleDeleteTrade}
              />
            )}

            {activeTab === "prop-hub" && (
              <PropFirmHubTab
                hiddenIds={hiddenIds}
                accounts={data.accounts}
                trades={data.trades}
                transactions={propTransactions}
                onRefreshTransactions={fetchPropTransactions}
                onRefreshJournal={fetchJournal}
                onCreateAccount={() => {
                  setEditingAccount(null);
                  setAccountModalOpen(true);
                }}
                onEditAccount={scopeControl.onEditAccount}
                onPromoteAccount={(acc) => {
                  setPromoteSourceAccount(acc);
                }}
              />
            )}

            {activeTab === "playbooks" && (
              <PlaybooksPsychologyTab
                playbooks={data.playbooks}
                tags={data.tags}
                trades={visibleTrades}
                onRefresh={fetchJournal}
              />
            )}

            {activeTab === "import" && (
              <ImportAccountsTab
                {...visibility}
                accounts={data.accounts}
                importMode={importMode}
                setImportMode={setImportMode}
                trades={data.trades}
                selectedAccountId={selectedAccountId}
                onAccount={setSelectedAccountId}
                onView={(id, view) => {
                  setSelectedAccountId(id);
                  switchTab(view);
                }}
                onRefresh={async (id) => {
                  if (id) setSelectedAccountId(id);
                  await fetchJournal();
                }}
                onCreateAccount={() => {
                  setEditingAccount(null);
                  setAccountModalOpen(true);
                }}
                onEditAccount={scopeControl.onEditAccount}
              />
            )}
          </main>

          {/* Mobile Floating Liquid Bottom Dock */}
          <nav
            aria-label="Navigasi Mobile"
            style={{ bottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
            className="md:hidden fixed left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-20px)] px-1.5 py-1.5 liquid-dock flex items-center gap-0.5 overflow-x-auto no-scrollbar"
          >
            {navItems.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={active ? "page" : undefined}
                  onClick={() => switchTab(tab.id)}
                  title={tab.label}
                  aria-label={tab.label}
                  className={`h-10 shrink-0 rounded-full inline-flex items-center justify-center gap-1.5 text-[11px] font-semibold transition-all duration-150 cursor-pointer ${
                    active
                      ? "px-3.5 bg-white text-slate-950 shadow-sm"
                      : "px-2.5 text-white/75 hover:text-white"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {active && (
                    <span className="whitespace-nowrap">{tab.shortLabel}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </>
      )}

      {review && (
        <AiReviewDrawer
          hiddenIds={hiddenIds}
          key={data.user.id}
          data={data}
          initialAccount={review.accountId}
          tradeId={review.tradeId}
          token={aiToken}
          onToken={setAiToken}
          onClose={() => setReview(null)}
          onPreview={(id) => {
            setReview(null);
            setPreviewTrade(data.trades.find((t) => t.id === id) ?? null);
          }}
        />
      )}
      {videoTrades && (
        <Suspense fallback={<p role="status" className="fixed inset-0 z-50 grid place-items-center bg-black/80 text-white">Memuat editor video…</p>}>
          <VideoEditor
            accounts={data.accounts}
            trades={videoTrades}
            onClose={() => setVideoTrades(null)}
          />
        </Suspense>
      )}
      <TradePreviewModal
        onReview={(trade) => {
          setPreviewTrade(null);
          setReview({ accountId: trade.accountId, tradeId: trade.id });
        }}
        trade={previewTrade}
        playbooks={data.playbooks}
        tags={data.tags}
        newsMatch={
          previewTrade ? (allTradeNewsMatches[previewTrade.id] ?? null) : null
        }
        onClose={() => setPreviewTrade(null)}
        onEdit={(trd) => {
          setEditingTrade(trd);
          setTradeModalOpen(true);
        }}
        onDelete={handleDeleteTrade}
      />

      <WeeklyNewsDrawer
        open={newsDrawerOpen}
        onClose={() => setNewsDrawerOpen(false)}
        digest={newsDigest}
        lastSyncedAt={newsLastSyncedAt}
        syncWarning={newsSyncWarning}
        syncing={newsSyncing}
        onSyncNow={handleSyncNewsNow}
        onAddManual={handleAddManualNews}
        onDeleteEvent={handleDeleteManualNews}
        browserNotifEnabled={browserNotifEnabled}
        onToggleBrowserNotif={handleToggleBrowserNotif}
      />

      <TradeModal
        trades={data.trades}
        open={tradeModalOpen}
        onClose={() => setTradeModalOpen(false)}
        onSaved={async (id) => {
          if (id && !editingTrade) setSelectedAccountId(id);
          await fetchJournal();
        }}
        accounts={tradeModalAccounts}
        focusTakeaway={activeTab === "takeaways" && !!editingTrade}
        activeAccountId={activeAccount?.id ?? "ALL"}
        playbooks={data.playbooks}
        tags={data.tags}
        editingTrade={editingTrade}
        draftPrefill={draftPrefill}
      />

      <AccountRulesModal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        editingAccount={editingAccount}
        onSaved={async (newId) => {
          await fetchJournal();
          if (newId) setSelectedAccountId(newId);
        }}
      />

      <PromoteToFundedModal
        open={Boolean(promoteSourceAccount)}
        sourceAccount={promoteSourceAccount}
        sourceEval={promoteSourceStats.evalResult}
        sourceTradeCount={promoteSourceStats.tradeCount}
        onClose={() => setPromoteSourceAccount(null)}
        onPromoted={async ({
          fundedAccountId,
          switchToFunded,
          recordedActivationFee,
        }) => {
          await fetchJournal();
          if (recordedActivationFee) {
            await fetchPropTransactions();
          }
          if (switchToFunded && fundedAccountId) {
            setSelectedAccountId(fundedAccountId);
          }
          setPromoteSuccessNotice(
            recordedActivationFee
              ? "Akun Eval ditandai Passed, akun Funded baru aktif dari $0, dan Activation Fee tercatat di Prop Firm Hub."
              : "Akun Eval ditandai Passed dan akun Funded baru telah dibuat dengan saldo mulai dari $0.",
          );
        }}
      />
      </JournalTimeContext.Provider>
    </div>
  );
}
