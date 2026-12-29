"use client";
import { FrontMark } from "../../FrontMark";
import {
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from "react";
import {
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Bookmark,
  Brain,
  CalendarDays,
  ChevronDown,
  Eye,
  EyeOff,
  Wallet,
  Grid3x3,
  House,
  Image as ImageIcon,
  LayoutDashboard,
  Maximize,
  Menu,
  Minimize,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Target,
  TrendingUp,
  TrendingDown,
  X,
  Briefcase,
  Plus,
  LogOut,
  Sparkles,
  Bell,
  Film,
} from "lucide-react";
import type { JournalTrade, JournalAccount } from "@/types/journal";
import type { PropFirmTransactionItem } from "@/lib/prop-hub";
import { AccountDirectory } from "../AccountPicker";
import type { ScopeControl } from "@/lib/journal-scope";
import type { WorkspaceTab } from "../JournalApp";
import { dashboardStats, nyDay, type Days } from "./metrics";
import {
  maxPhotoSize,
  minPhotoSize,
  photoSizeKey,
  validPhotoSize,
} from "./hero-layout";
import { GoalGallery, validImage } from "./GoalGallery";
import {
  defaultEffects,
  defaultName,
  mountMatrix,
  type Effects,
} from "./matrix";
import "./home.css";
import "./gallery.css";

interface Props {
  covered: boolean;
  onIntro: () => void;
  userId: string;
  scope: ScopeControl;
  trades: JournalTrade[];
  accounts: JournalAccount[];
  selected: JournalAccount[];
  transactions: PropFirmTransactionItem[];
  payoutStatus: "loading" | "ready" | "error";
  retryPayouts: () => void;
  navigate: (tab: WorkspaceTab) => void;
  onTrade: () => void;
  onLogout: () => void;
  onReview: () => void;
  onVideo: () => void;
  onNews: () => void;
}
type Panel = "menu" | "period" | "settings" | "goal" | number;
const stats = ["Payout cair", "Win Rate", "Profit Factor", "Total Trade"];
const icons = [Wallet, Target, TrendingUp, BarChart3];
const info = [
  "Hanya payout berstatus Sudah Cair di Prop Hub, sesuai akun dan periode. Payout tanpa akun masuk ke pilihan gabungan.",
  "Persentase trade profit dari posisi profit dan rugi, tanpa impas.",
  "Total keuntungan dibagi total kerugian absolut, tanpa posisi impas.",
  "Jumlah posisi tertutup, termasuk yang impas.",
];
const defaultGoal = { name: defaultName, saved: 0, goal: 250000, image: "" };
const usd = (n: number) =>
  "$" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
const show = (n: number | null, i: number) =>
  n === null
    ? "—"
    : !Number.isFinite(n)
      ? "∞"
      : i === 0
        ? signed(n) +
          "$" +
          Math.abs(n).toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        : i === 1
          ? n.toFixed(1) + "%"
          : i === 2
            ? n.toFixed(2)
            : n.toLocaleString("en-US");
const periodName = (n: Days) => (n === "all" ? "Semua waktu" : n + " hari");

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function readGoal(key: string) {
  const g = read(key, defaultGoal);
  return typeof g.name === "string" &&
    g.name.trim() &&
    Number.isFinite(g.saved) &&
    g.saved >= 0 &&
    Number.isFinite(g.goal) &&
    g.goal > 0 &&
    typeof g.image === "string" &&
    (!g.image ||
      validImage(g.image) ||
      /^data:image\/(webp|jpeg|png);base64,/.test(g.image))
    ? g
    : defaultGoal;
}
function readEffects(key: string) {
  const e = read(key, defaultEffects);
  return [e.left, e.right].every((v) => /^#[a-f0-9]{6}$/i.test(v)) &&
    [0.5, 1, 1.6].includes(e.speed) &&
    e.brightness >= 0.1 &&
    e.brightness <= 1.6 &&
    e.transmission >= 0 &&
    e.transmission <= 1
    ? { ...e, pointerOn: e.pointerOn ?? defaultEffects.pointerOn }
    : defaultEffects;
}
async function uploaded(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 12 * 1024 * 1024
  )
    throw Error();
  const image = await createImageBitmap(file);
  try {
    if (image.width * image.height > 36e6) throw Error();
    const c = document.createElement("canvas"),
      scale = Math.min(1, 1800 / image.width, 1200 / image.height);
    c.width = Math.max(1, Math.round(image.width * scale));
    c.height = Math.max(1, Math.round(image.height * scale));
    c.getContext("2d")!.drawImage(image, 0, 0, c.width, c.height);
    return c.toDataURL("image/webp", 0.88);
  } finally {
    image.close();
  }
}

function Spark({
  series: a,
  index: i,
  big = false,
}: {
  series: number[];
  index: number;
  big?: boolean;
}) {
  if (!a.length) return null;
  const id = "fj-chart-" + i + (big ? "-full" : ""),
    min = Math.min(...a),
    max = Math.max(...a),
    span = max - min;
  const pts = a.map((v, j) => [
    a.length === 1 ? 60 : 2 + (j * 115) / (a.length - 1),
    span === 0 ? 24 : 42 - (37 * (v - min)) / span,
  ]);
  const path = "M" + pts.map((p) => p.join(" ")).join(" L"),
    last = pts[pts.length - 1];
  return (
    <svg
      aria-hidden
      className={big ? "chart" : "mini"}
      viewBox="0 0 120 48"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".36" />
          <stop offset="1" stopColor="#aaa" stopOpacity="0" />
        </linearGradient>
      </defs>
      {i === 3 ? (
        a.map((v, j) => (
          <rect
            key={j}
            x={((j + 0.5) * 120) / a.length - 2.2}
            width="4.4"
            y={46 - (41 * v) / max}
            height={(41 * v) / max}
            rx="1.4"
            fill="white"
            opacity={0.19 + (0.78 * v) / max}
          />
        ))
      ) : (
        <>
          <path d={path + " V48 H2Z"} fill={"url(#" + id + ")"} />
          <path
            className="path"
            pathLength="1"
            d={path}
            stroke="#dedede"
            strokeWidth="1.65"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <circle r="2.4" cx={last[0]} cy={last[1]} fill="white" />
        </>
      )}
    </svg>
  );
}

export function Home({
  covered,
  onIntro,
  userId,
  scope,
  trades,
  accounts,
  selected,
  transactions,
  payoutStatus,
  retryPayouts,
  navigate,
  onReview,
  onVideo,
  onNews,
  onLogout,
  onTrade,
}: Props) {
  const { selectedAccountId: accountId, accountOptions } = scope;
  const key = "fj:home:v1:" + userId + ":";
  const [item, setItem] = useState(() => readGoal(key + "goal"));
  const [sizes, setSizes] = useState<Record<string, number>>(() =>
    read(key + "photoSizes", {}),
  );
  const sizeKey = useMemo(() => photoSizeKey(item.image), [item.image]);
  const photoSize = validPhotoSize(sizes[sizeKey]);
  const [sizeError, setSizeError] = useState(false);
  const [effects, setEffects] = useState(() => readEffects(key + "effects"));
  const [masked, mask] = useState(() => read(key + "private", false));
  const [days, setDays] = useState<Days>(() => read<Days>(key + "days", "all"));
  const [paused, pause] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [dots, setDots] = useState(false),
    [focus, setFocus] = useState(false);
  const [panel, open] = useState<Panel | null>(null),
    [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    engine = useRef<ReturnType<typeof mountMatrix> | null>(null);
  const today = nyDay(new Date());
  const { current, previous, series, goalSaved, evalOnly } = useMemo(
    () =>
      dashboardStats(
        trades,
        accounts,
        selected,
        transactions,
        accountId,
        days,
        today,
      ),
    [trades, accounts, selected, transactions, accountId, days, today],
  );
  const paidReady = payoutStatus === "ready";
  const account =
    accountOptions.find((o) => o.value === accountId)?.label ??
    (scope.hiddenIds.size ? "Pilih akun" : "Belum ada akun");
  const progress = (100 * goalSaved) / item.goal;
  function save(field: string, value: unknown) {
    try {
      localStorage.setItem(key + field, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }
  function resizePhoto(percent: number) {
    const next = { ...sizes, [sizeKey]: percent };
    setSizes(next);
    engine.current?.resizePhoto(percent);
    setSizeError(!save("photoSizes", next));
  }
  const create = useEffectEvent(() =>
    mountMatrix(
      field.current!,
      item.name,
      item.image,
      effects,
      paused,
      dots,
      photoSize,
      () => fail("Visual gagal dimuat. Coba kembalikan gambar awal."),
    ),
  );
  useEffect(() => {
    const scene = create();
    engine.current = scene;
    return () => {
      scene.destroy();
      engine.current = null;
    };
  }, [item.name, item.image]);
  useEffect(() => {
    engine.current?.update(effects, paused, dots);
  }, [effects, paused, dots]);
  // Keep the live preview running while the animation controls are open.
  const suspend = covered || (panel !== null && panel !== "settings");
  useEffect(() => {
    engine.current?.setCovered(suspend);
  }, [suspend, item.name, item.image]);
  useEffect(() => {
    if (panel !== null) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !dialog.current?.open) setFocus(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);
  function startPanel(p: Panel) {
    fail("");
    open(p);
  }
  function replay() {
    pause(false);
    setDots(false);
    engine.current?.replay();
  }
  function update(e: Partial<Effects>) {
    const next = { ...effects, ...e };
    setEffects(next);
    if (!save("effects", next))
      fail("Pengaturan hanya berlaku untuk sesi ini.");
  }
  function finish(goal: typeof item) {
    if (!save("goal", goal)) {
      fail("Penyimpanan browser penuh atau diblokir. Coba gambar lebih kecil.");
      return;
    }
    setItem(goal);
    open(null);
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form),
      file = f.get("file"),
      name = String(f.get("name")).trim();
    if (!name) {
      fail("Isi nama target.");
      return;
    }
    setBusy(true);
    try {
      const image =
        file instanceof File && file.size
          ? await uploaded(file)
          : String(f.get("art") ?? item.image);
      if (form.isConnected && dialog.current?.open)
        finish({
          name,
          image,
          saved: item.saved,
          goal: Number(f.get("goal")),
        });
    } catch {
      fail("Pilih PNG, JPG, atau WebP hingga 12 MB dan 36 MP.");
    } finally {
      setBusy(false);
    }
  }
  function delta(i: number) {
    if (i === 0 && !paidReady)
      return payoutStatus === "error" ? "Coba lagi" : "Memuat…";
    if (evalOnly && i === 3) return "Tanpa trade eval";
    if (evalOnly && i === 0 && !current.payoutCount) return "Belum cair";
    if (evalOnly && (i === 1 || i === 2)) return "Menunggu funded";
    const now = current.values[i],
      prev = previous.values[i];
    if (
      days === "all" ||
      !(i === 0 ? previous.payoutCount : previous.count) ||
      now === null ||
      prev === null ||
      !Number.isFinite(now) ||
      !Number.isFinite(prev)
    )
      return [
        current.payoutCount + " pencairan",
        current.wins + " profit",
        current.losses + " rugi",
        current.even + " impas",
      ][i];
    const d = now - prev;
    return (
      <>
        {d > 0 ? <TrendingUp /> : d < 0 ? <TrendingDown /> : null}
        {i === 0
          ? show(d, 0)
          : signed(d) +
            Math.abs(d).toFixed(i === 1 ? 1 : i === 2 ? 2 : 0) +
            (i === 1 ? " pp" : "")}
      </>
    );
  }
  const title =
    typeof panel === "number"
      ? stats[panel]
      : panel === "settings"
        ? "Atur animasi"
        : panel === "goal"
          ? "Target pribadi"
          : panel === "period"
            ? "Akun dan periode"
            : "Menu";
  const menu = [
    [House, "Beranda", () => open(null)],
    [Plus, "Catat trade", onTrade],
    [Sparkles, "AI Review", onReview],
    [Film, "Editor video", () => {
      if (masked) fail("Tampilkan angka lewat ikon mata untuk membuka editor video.");
      else onVideo();
    }],
    [BookOpen, "Jurnal & Chart", () => navigate("trades")],
    [Bookmark, "Important Takeaways", () => navigate("takeaways")],
    [BarChart3, "Analitik", () => navigate("analytics")],
    [CalendarDays, "Kalender PnL", () => navigate("calendar")],
    [Bell, "Berita", onNews],
    [Briefcase, "Prop Hub", () => navigate("prop-hub")],
    [Brain, "Playbook", () => navigate("playbooks")],
    [Wallet, "Import & Akun", () => navigate("import")],
    [LogOut, "Keluar", onLogout],
  ] as const;
  return (
    <div className={"fj-obsidian" + (focus ? " focus" : "")}>
      <main id="home">
        <header>
          <div className="shell">
            <button
              className="brand"
              aria-label="FrontJournal, ulangi intro"
              onClick={() => {
                onIntro();
                replay();
              }}
            >
              <FrontMark />
              <span>
                Front<span className="dim">Journal</span>
              </span>
            </button>
            <nav>
              <button
                className="active"
                aria-label="Beranda"
                aria-current="page"
                onClick={replay}
              >
                <LayoutDashboard />
                Beranda
              </button>
              <button aria-label="Jurnal" onClick={() => navigate("trades")}>
                <BookOpen />
                Jurnal
              </button>
              <button
                aria-label="Analitik"
                onClick={() => navigate("analytics")}
              >
                <BarChart3 />
                Analitik
              </button>
            </nav>
            <div className="tools row">
              <button
                className="pill"
                id="periodBtn"
                aria-label="Pilih akun dan periode"
                onClick={() => startPanel("period")}
              >
                <CalendarDays />
                <span>
                  {periodName(days)}
                  <small>{masked ? "••••" : account}</small>
                </span>
                <ChevronDown />
              </button>
              <i className="sep" />
              <button
                className="round"
                aria-label={masked ? "Tampilkan angka" : "Samarkan angka"}
                onClick={() => {
                  save("private", !masked);
                  mask(!masked);
                }}
              >
                {masked ? <EyeOff /> : <Eye />}
              </button>
              <button
                className="round"
                aria-label="Atur animasi"
                onClick={() => startPanel("settings")}
              >
                <SlidersHorizontal />
              </button>
              <button
                className="round"
                aria-label="Menu utama"
                onClick={() => startPanel("menu")}
              >
                <Menu />
              </button>
            </div>
          </div>
        </header>
        <section aria-label="Statistik trading" className="shell cards">
          {stats.map((label, i) => {
            const Icon = icons[i],
              v = show(current.values[i], i);
            return (
              <button
                key={label}
                className="card"
                style={{ "--i": i } as CSSProperties}
                onClick={() => startPanel(i)}
                onPointerMove={(e) => {
                  const el = e.currentTarget,
                    r = el.getBoundingClientRect();
                  el.style.setProperty("--x", e.clientX - r.x + "px");
                  el.style.setProperty("--y", e.clientY - r.y + "px");
                }}
              >
                <span className="row cap">
                  <Icon />
                  {label}
                </span>
                <span className="link">
                  <ArrowUpRight />
                </span>
                <span
                  className={
                    "value" +
                    (v.length > 11 ? " long" : "") +
                    (i === 0 && !masked ? " fj-net-amount" : "")
                  }
                >
                  {masked ? (
                    "••••"
                  ) : i === 0 && !paidReady ? (
                    "—"
                  ) : i === 0 ? (
                    <>
                      {v.slice(0, -3)}
                      <span className="fraction">{v.slice(-3)}</span>
                    </>
                  ) : (
                    v
                  )}
                </span>
                <span className="row delta">{masked ? "•••" : delta(i)}</span>
                {!masked && (i !== 0 || paidReady) && (
                  <Spark index={i} series={series[i]} />
                )}
              </button>
            );
          })}
        </section>
        <section id="stage" aria-label="Target pribadi">
          <div ref={field} id="field" role="img" aria-label={item.name} />
          {sizeError && (
            <p className="size-warning" role="alert">
              Ukuran foto hanya berlaku untuk sesi ini. Penyimpanan browser penuh atau diblokir.
            </p>
          )}
          {error && panel === null && <p role="alert">{error}</p>}
        </section>
        <footer className="shell" id="foot">
          <div className="footInner">
            <div className="target-controls">
              <button
                className="item"
                aria-label="Edit target pribadi"
                onClick={() => startPanel("goal")}
              >
                <span className="row eyebrow">
                  <Target />
                  Target pribadi
                </span>
                <span className="row">
                  <span id="itemName">{item.name}</span>
                  <span className="edit">
                    <Pencil />
                  </span>
                </span>
              </button>
              <div className="photo-size">
                <label htmlFor="photo-size">Ukuran foto</label>
                <input
                  id="photo-size"
                  type="range"
                  min={minPhotoSize}
                  max={maxPhotoSize}
                  value={photoSize}
                  aria-valuetext={photoSize + "%"}
                  onChange={(e) => resizePhoto(e.currentTarget.valueAsNumber)}
                />
                <output htmlFor="photo-size">{photoSize}%</output>
                <button
                  type="button"
                  aria-label="Reset ukuran foto ke 100%"
                  title="Reset ukuran foto ke 100%"
                  disabled={photoSize === 100}
                  onClick={() => resizePhoto(100)}
                >
                  <RotateCcw />
                </button>
              </div>
            </div>
            <button
              id="progress"
              aria-label="Progres payout dan target"
              onClick={() => startPanel("goal")}
            >
              <span className="row spread">
                <span className="amount">
                  <b>{masked ? "••••" : paidReady ? usd(goalSaved) : "—"}</b>
                  <span className="goal">
                    {" "}
                    / {masked ? "••••" : usd(item.goal)}
                  </span>
                </span>
                <span id="percent">
                  {masked || !paidReady
                    ? "••"
                    : progress.toLocaleString("id-ID", {
                        maximumFractionDigits: 1,
                      })}
                  %
                </span>
              </span>
              <span className="meter">
                <span
                  style={{
                    width:
                      (masked || !paidReady ? 0 : Math.min(100, progress)) +
                      "%",
                  }}
                />
              </span>
            </button>
            <div className="row playback">
              <button
                className="round"
                aria-label={paused ? "Putar animasi" : "Jeda animasi"}
                onClick={() => pause(!paused)}
              >
                {paused ? <Play /> : <Pause />}
              </button>
              <button
                className="round"
                aria-label="Ulangi intro"
                onClick={replay}
              >
                <RotateCcw />
              </button>
              <button
                className="round"
                aria-label={dots ? "Mode foto" : "Mode titik"}
                aria-pressed={dots}
                onClick={() => setDots(!dots)}
              >
                {dots ? <ImageIcon /> : <Grid3x3 />}
              </button>
              <button
                className="round"
                aria-label={focus ? "Keluar dari fokus" : "Mode fokus"}
                onClick={() => {
                  setFocus(!focus);
                  window.scrollTo(0, 0);
                }}
              >
                {focus ? <Minimize /> : <Maximize />}
              </button>
            </div>
          </div>
        </footer>
      </main>
      <dialog
        className={panel === "goal" && !masked ? "goal-dialog" : undefined}
        ref={dialog}
        aria-labelledby="panel-title"
        onCancel={() => open(null)}
        onClick={(e) => {
          if (e.target === dialog.current) {
            const r = e.currentTarget.getBoundingClientRect();
            if (
              e.clientX < r.left ||
              e.clientX > r.right ||
              e.clientY < r.top ||
              e.clientY > r.bottom
            )
              open(null);
          }
        }}
      >
        <div className="row spread">
          <h2 id="panel-title">{title}</h2>
          <button
            className="round"
            aria-label="Tutup"
            onClick={() => open(null)}
          >
            <X />
          </button>
        </div>
        {panel === "menu" && (
          <div className="workspace">
            {menu.map(([Icon, label, action]) => (
              <button
                key={label}
                onClick={() => {
                  open(null);
                  action();
                }}
              >
                <Icon />
                {label}
              </button>
            ))}
          </div>
        )}
        {panel === "period" && (
          <>
            <AccountDirectory
              {...scope}
              onEditAccount={(account) => {
                open(null);
                scope.onEditAccount(account);
              }}
            />
            <p className="note">
              Trade evaluasi tidak dihitung di beranda. Waktu New York.
            </p>
            <div className="acct-periods">
              {([7, 30, 90, "all"] as const).map((d) => (
                <button
                  key={d}
                  aria-pressed={days === d}
                  className="period-option"
                  onClick={() => {
                    setDays(d);
                    save("days", d);
                    open(null);
                  }}
                >
                  {periodName(d)}
                </button>
              ))}
            </div>
            <button className="primary" onClick={() => open(null)}>
              Selesai
            </button>
          </>
        )}
        {panel === "settings" && (
          <>
            <p className="note">Warna gradasi titik</p>
            <div className="inputs">
              {(["left", "right"] as const).map((side) => (
                <label key={side}>
                  {side === "left" ? "Kiri" : "Kanan"}
                  <input
                    type="color"
                    value={effects[side]}
                    onChange={(e) => update({ [side]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div
              className="colorbar"
              style={{
                background:
                  "linear-gradient(90deg," +
                  effects.left +
                  "," +
                  effects.right +
                  ")",
              }}
            />
            <div className="group">
              {[0.5, 1, 1.6].map((speed, i) => (
                <button
                  className="chip"
                  key={i}
                  aria-pressed={effects.speed === speed}
                  onClick={() => update({ speed })}
                >
                  {["Lambat", "Normal", "Cepat"][i]}
                </button>
              ))}
            </div>
            {(["brightness", "transmission"] as const).map((k) => (
              <label key={k}>
                <span className="row spread">
                  {k === "brightness"
                    ? "Intensitas titik"
                    : "Transparansi " + (item.image ? "gambar" : "mobil")}
                  <output>{Math.round(effects[k] * 100)}%</output>
                </span>
                <input
                  type="range"
                  min={k === "brightness" ? 10 : 0}
                  max={k === "brightness" ? 160 : 100}
                  value={Math.round(effects[k] * 100)}
                  onChange={(e) =>
                    update({ [k]: Number(e.target.value) / 100 })
                  }
                />
              </label>
            ))}
            <label>
              Gerakan mengikuti kursor
              <select
                value={+effects.pointerOn}
                onChange={(e) => update({ pointerOn: e.target.value === "1" })}
              >
                <option value="1">Aktif</option>
                <option value="0">Nonaktif</option>
              </select>
            </label>
            <button className="primary" onClick={() => open(null)}>
              Selesai
            </button>
            <button className="subtle" onClick={() => update(defaultEffects)}>
              Kembalikan pengaturan awal
            </button>
          </>
        )}
        {panel === "goal" &&
          (masked ? (
            <p className="note">
              Tampilkan angka lewat ikon mata untuk mengubah target.
            </p>
          ) : (
            <GoalGallery
              item={item}
              busy={busy}
              onSubmit={submit}
              saved={paidReady ? usd(goalSaved) : "—"}
            />
          ))}
        {typeof panel === "number" &&
          (masked ? (
            <p className="note">Angka disamarkan.</p>
          ) : (
            <>
              <p className="note">
                {account} · {periodName(days)} · Waktu New York
              </p>
              <p className="note">
                {info[panel]} Trade evaluasi tidak dihitung di beranda.
              </p>
              {panel === 0 && !paidReady ? (
                <div role="status">
                  {payoutStatus === "error" ? (
                    <button className="primary" onClick={retryPayouts}>
                      Muat ulang payout
                    </button>
                  ) : (
                    "Memuat payout…"
                  )}
                </div>
              ) : (
                <>
                  <div className="big">
                    {show(current.values[panel], panel)}
                  </div>
                  {series[panel].length ? (
                    <Spark index={panel} big series={series[panel]} />
                  ) : (
                    <p className="note">
                      {panel === 0
                        ? "Belum ada payout cair pada periode ini."
                        : "Belum ada data untuk grafik pada periode ini."}
                    </p>
                  )}
                  {days !== "all" && (
                    <div className="row statsheet spread">
                      Periode sebelumnya
                      <b>
                        {panel === 0 || previous.count
                          ? show(previous.values[panel], panel)
                          : "—"}
                      </b>
                    </div>
                  )}
                  <div className="row statsheet spread">
                    {panel === 0 ? (
                      <>
                        Jumlah pencairan <b>{current.payoutCount}</b>
                      </>
                    ) : (
                      <>
                        Profit / Rugi / Impas{" "}
                        <b>
                          {current.wins} / {current.losses} / {current.even}
                        </b>
                      </>
                    )}
                  </div>
                </>
              )}
              <button
                className="primary"
                onClick={() => navigate(panel === 0 ? "prop-hub" : "analytics")}
              >
                {panel === 0 ? "Buka Prop Hub" : "Analitik semua waktu"}
              </button>
            </>
          ))}
        {error && (
          <p className="note" role="alert">
            {error}
          </p>
        )}
      </dialog>
    </div>
  );
}
