# FrontJournal — NASDAQ Futures Trading Journal

Aplikasi web & PWA jurnal trading, manajemen prop firm, dan analitik performa khusus untuk trader **NASDAQ Futures (`NQ`, `MNQ`, dan `NAS100`)**, terhubung ke **Neon Cloud** (Lakebase Postgres, Neon Auth, dan Neon Object Storage) dengan desain **Liquid Glass** (Dark & Light Mode) yang responsif untuk desktop dan mobile.

## Fitur Utama

1. **Dashboard Analitik Presisi NQ & MNQ**
   - Otomatis menghitung *Point Value* (`$20/pt` untuk `NQ`, `$2/pt` untuk `MNQ`), *Tick* (`0.25`), komisi *round-turn*, *Win Rate*, *Profit Factor*, *Expectancy*, dan *R-Multiple*.
   - Grafik *Cumulative Equity Curve*, performa per sesi bursa New York (*NY AM / Pre-Market / PM / Lunch / London / Asia*), serta audit **Cost of Mistakes**.
   - **Custom Account Rules Engine (ON/OFF):** atur sendiri Pass Profit Target, Consistency Rule (`%` + cap harian), Loss Breach (`Static`, `EOD Trailing`, `Intraday Trailing` + lock buffer), Daily Loss Limit, Min/Max Trading Days, dan Profit Split.
2. **Auto-Overlay Kalender Ekonomi (ForexFactory USD Red & Orange)**
   - Sinkronisasi otomatis berita USD *High (Red)* & *Medium (Orange)* dengan cache aman rate-limit di Neon Postgres, notifikasi mingguan, audit kebocoran trading di sekitar news besar, serta badge overlay otomatis di Jurnal, Preview Trade, dan Kalender PnL.
3. **Kalender PnL Harian & Jurnal Screenshot Chart**
   - Mode default **Sen–Jum** (khusus futures) + toggle **7 Hari**, heatmap intensitas warna dinamis, statistik bulanan (*Win Day Rate*, *Best/Worst Day* yang bisa diklik), dan rekap mingguan (`W1`–`W5`).
   - Quick Paste 1 baris eksekusi broker (ET/WIB + durasi otomatis), kalkulasi SL/TP lewat Harga/Points/Ticks, popup Preview Trade, serta **`Ctrl+V`** screenshot chart ke **Neon Object Storage**.
4. **Prop Firm Hub (Cashflow Riil & Lifecycle Matrix)**
   - Melacak **Net Cashflow Riil**, **ROI & Progress BEP**, Total Pengeluaran (Eval, Reset, Aktivasi, Langganan), Total Payout (cair & pending), estimasi konversi **IDR (kurs bisa diatur sendiri)**, grafik arus kas bulanan, dan Lifecycle Matrix semua akun.
5. **Playbook, Psikologi, & Smart CSV Importer**
   - Checklist aturan setup, korelasi tag psikologi/kesalahan terhadap Net PnL, serta importer CSV untuk **Tradovate / Topstep**, **NinjaTrader 8**, **TradingView**, **MetaTrader 5**, dan **Custom Column Mapper**.
6. **Mobile-Ready & PWA**
   - Mendukung instalasi langsung ke Home Screen (Android Chrome & iOS Safari) dengan ikon *standalone*, Service Worker, dan halaman fallback offline.

## Menjalankan Aplikasi Secara Lokal

```powershell
npm install
npm run dev
```

Buka `http://localhost:3000` di browser.

## Perintah Penting

- `npm test` — Menjalankan unit test (`vitest`).
- `npm run typecheck` — Pemeriksaan tipe TypeScript (`tsc --noEmit`).
- `npm run build` — Build produksi Next.js.
- `npm run db:push` — Sinkronisasi skema Drizzle ORM ke Neon Postgres.
