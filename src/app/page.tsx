import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Brain,
  Calculator,
  Calendar,
  FileSpreadsheet,
  ImagePlus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { auth } from "@/lib/auth/server";
import { ThemeToggle } from "@/components/ThemeToggle";
import { AiReviewDemo } from "@/components/journal/AiReviewDemo";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const { data: session } = await auth.getSession();
  if (session?.user) {
    redirect("/dashboard");
  }

  const features = [
    {
      icon: BarChart3,
      tag: "Analytics",
      title: "Presisi NQ & MNQ Otomatis",
      desc: "Menghitung Point ($20 vs $2), Tick (0.25), komisi round-turn, Profit Factor, R-Multiple, dan performa tiap sesi bursa New York.",
    },
    {
      icon: Calendar,
      tag: "Heatmap & Media",
      title: "Kalender PnL & Paste Chart",
      desc: "Pantau konsistensi harian lewat kalender heatmap dan tempel langsung (Ctrl+V) screenshot TradingView ke Neon Object Storage.",
    },
    {
      icon: Calculator,
      tag: "Risk Engine",
      title: "Smart NQ / MNQ Sizing",
      desc: "Hitung ukuran kontrak optimal sebelum entry dan rekomendasikan konversi otomatis ke kontrak mikro MNQ sesuai batas risiko.",
    },
    {
      icon: Brain,
      tag: "Psychology",
      title: "Playbook & Cost of Mistakes",
      desc: "Audit skor kepatuhan trading plan dan ukur persis berapa dolar yang hilang akibat FOMO, Revenge Trade, atau geser Stop Loss.",
    },
    {
      icon: FileSpreadsheet,
      tag: "Automation",
      title: "Import CSV Broker Instan",
      desc: "Mendukung Tradovate/Topstep, NinjaTrader 8, TradingView, MetaTrader 5, serta Custom Column Mapper anti-duplikat.",
    },
    {
      icon: ShieldCheck,
      tag: "Custom Rules",
      title: "Custom Prop & Personal Rules",
      desc: "Atur sendiri ON/OFF Target Profit, Consistency %, Drawdown (Static/EOD/Intraday), Daily Loss, dan Min Trading Days.",
    },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <div className="max-w-6xl w-full mx-auto px-5 sm:px-8 pt-6 pb-20 flex-1">
        {/* Top Floating Liquid Glass Navigation Bar */}
        <header className="liquid-glass rounded-full! px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <div className="liquid-orb h-8 w-8 sm:h-9 sm:w-9 flex items-center justify-center shrink-0">
              <Activity className="h-4 w-4 text-white drop-shadow" />
            </div>
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-bold tracking-[-0.02em] text-base sm:text-lg text-[var(--ink-primary)] whitespace-nowrap">
                FrontJournal
              </span>
              <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-mono liquid-pill text-[var(--ink-secondary)]">
                NASDAQ FUTURES
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <ThemeToggle />
            <Link
              href="/auth/sign-in"
              className="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] whitespace-nowrap transition"
            >
              Masuk
            </Link>
            <Link
              href="/auth/sign-up"
              className="liquid-cta px-3.5 sm:px-5 py-1.5 sm:py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap"
            >
              Buat Akun
            </Link>
          </div>
        </header>

        {/* Hero Section with Liquid Specular Orb & Stacked Glass Preview */}
        <section className="mt-14 md:mt-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full liquid-pill text-xs font-semibold text-[var(--ink-secondary)] mb-6">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              CME E-Mini NQ ($20/pt) • Micro MNQ ($2/pt) • NAS100
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-bold tracking-[-0.03em] leading-[1.08] text-[var(--ink-primary)]">
              Jurnal Trading{" "}
              <span className="italic text-[var(--accent-primary)]">
                Presisi
              </span>{" "}
              untuk Trader NASDAQ Futures.
            </h1>

            <p className="mt-5 text-base sm:text-lg text-[var(--ink-secondary)] leading-relaxed max-w-xl">
              Pantau performa New York Open, atur sendiri aturan Consistency &
              Loss Breach prop firm-mu secara bebas, dan simpan screenshot setup
              dalam satu workspace bersih.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                href="/auth/sign-up"
                className="liquid-cta px-7 py-3.5 rounded-full font-semibold text-sm inline-flex items-center gap-2"
              >
                Mulai Jurnal Gratis
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link
                href="/auth/sign-in"
                className="liquid-pill px-6 py-3.5 rounded-full font-semibold text-sm"
              >
                Masuk ke Terminal
              </Link>
              <AiReviewDemo />
            </div>
          </div>

          {/* Layered / Stacked Liquid Glass Hero Preview */}
          <div className="lg:col-span-5 pb-6">
            <div className="liquid-stacked">
              <div className="liquid-glass p-6 sm:p-7 space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    <div className="liquid-orb h-12 w-12 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink-secondary)]">
                        Custom Prop 50K • EOD Trailing
                      </div>
                      <div className="text-3xl font-bold font-mono tabular-nums text-[var(--ink-primary)] mt-0.5">
                        +$1,565.16
                      </div>
                    </div>
                  </div>
                  <span
                    className="px-3 py-1 rounded-full text-xs font-mono font-bold border"
                    style={{
                      background: "var(--pnl-pos-bg)",
                      borderColor: "var(--pnl-pos-border)",
                      color: "var(--pnl-pos)",
                    }}
                  >
                    WR 66.7%
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="liquid-glass-subtle p-3">
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Consistency
                    </div>
                    <div className="text-base font-bold font-mono tabular-nums text-[var(--accent-primary)] mt-0.5">
                      34.9%
                    </div>
                  </div>
                  <div className="liquid-glass-subtle p-3">
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      NY AM Open
                    </div>
                    <div className="text-base font-bold font-mono tabular-nums text-[var(--pnl-pos)] mt-0.5">
                      +$1,591
                    </div>
                  </div>
                  <div className="liquid-glass-subtle p-3">
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Profit Factor
                    </div>
                    <div className="text-base font-bold font-mono tabular-nums text-[var(--ink-primary)] mt-0.5">
                      4.30
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)] pt-1">
                  <ImagePlus className="h-4 w-4 text-[var(--accent-primary)] shrink-0" />
                  <span>
                    Paste screenshot TradingView (Ctrl+V) langsung ke dalam
                    riwayat trade.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Sculpted Liquid Glass Feature Grid */}
        <section className="mt-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="liquid-glass liquid-glass-interactive p-7 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="liquid-glass-subtle h-12 w-12 rounded-2xl! flex items-center justify-center text-[var(--accent-primary)]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="liquid-pill px-3 py-1 rounded-full text-[11px] font-semibold text-[var(--ink-secondary)]">
                      {f.tag}
                    </span>
                  </div>
                  <h3 className="font-bold text-[var(--ink-primary)] text-lg tracking-[-0.02em] mb-2">
                    {f.title}
                  </h3>
                  <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
                    {f.desc}
                  </p>
                </div>
              </div>
            );
          })}
        </section>

        {/* Deep Refractive CTA Banner */}
        <section className="mt-12 liquid-glass-deep p-7 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="liquid-orb h-14 w-14 shrink-0 hidden sm:block" />
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-teal-200/85">
                FrontJournal • NASDAQ Futures
              </div>
              <h2 className="text-2xl font-bold tracking-[-0.02em] text-white mt-1">
                Bawa konsistensi trading{" "}
                <span className="italic text-teal-200">NQ & MNQ</span> ke level
                berikutnya.
              </h2>
            </div>
          </div>
          <Link
            href="/auth/sign-up"
            className="px-7 py-3.5 rounded-full bg-white text-slate-950 hover:bg-teal-50 font-bold text-sm shrink-0 shadow-lg transition hover:scale-[1.02]"
          >
            Buka Workspace →
          </Link>
        </section>
      </div>
    </div>
  );
}
