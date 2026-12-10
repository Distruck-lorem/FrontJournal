"use client";

import { Activity, RefreshCw, WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-5 text-center">
      <div className="w-full max-w-sm liquid-glass p-7 space-y-5">
        <div className="mx-auto liquid-orb h-14 w-14 flex items-center justify-center">
          <WifiOff className="h-6 w-6 text-white" />
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-wider text-[var(--accent-primary)]">
            <Activity className="h-3.5 w-3.5" />
            FrontJournal
          </div>
          <h1 className="text-xl font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
            Koneksi Internet Terputus
          </h1>
          <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
            Jurnal trading dan data Neon Cloud membutuhkan koneksi internet
            aktif. Periksa WiFi atau data selulermu lalu muat ulang.
          </p>
        </div>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="liquid-cta w-full py-2.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Coba Muat Ulang
        </button>
      </div>
    </div>
  );
}
