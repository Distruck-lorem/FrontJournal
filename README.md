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

## AI Review lokal

AI Review memakai model Ollama `qwen3.5:4b-q4_K_M` di komputer yang membuka website. Hanya panel chat yang memerlukan penghubung lokal. FrontJournal tetap menggunakan Neon untuk jurnal. Gunakan Node.js 22 atau lebih baru dan jalankan `npm ci` jika dependensi project belum terpasang.

1. Pasang dan buka Ollama, lalu jalankan `ollama pull qwen3.5:4b-q4_K_M` satu kali.
2. Untuk website produksi, jalankan `npm run ai` dari folder project. Di Windows, alternatifnya jalankan `.\scripts\Start-AI.ps1` untuk memulai penghubung dan Ollama di latar belakang. Ulangi setelah restart Windows. Untuk pengembangan di `http://localhost:3000`, gunakan `npm run ai -- --dev` sebagai pengganti perintah produksi.
3. Buka [FrontJournal](https://frontjournal.vercel.app) di komputer yang sama. Pilih **AI Review** di header atau pratinjau transaksi tertutup. Halaman awal menyediakan **Demo AI Review** dengan data fiktif. Klik **Buka kode**, masukkan kode lokal dalam dua menit, lalu klik **Hubungkan**. Izinkan akses jaringan lokal untuk situs ini jika browser memintanya.
4. Pilih akun dan periode berdasarkan tanggal masuk New York, lalu ketik pertanyaan atau pilih topik. Klik **Cepat** untuk beralih ke **Mendalam**. Periksa angka pada kartu bukti. Tombol transaksi di jurnal membuka pratinjau. Mengganti akun atau periode menghapus percakapan. **Putuskan** membatalkan token. Muat ulang halaman memerlukan kode baru.

Mode Cepat membuat satu ulasan. Mode Mendalam melakukan pemeriksaan kedua dengan Qwen atas draf dan fakta yang sama. Keduanya menggunakan `think: false` untuk membatasi waktu inferensi. Pemeriksaan kedua bukan verifikasi independen.

Penghubung hanya mendengarkan `127.0.0.1:11435`. Origin produksi dibatasi ke `https://frontjournal.vercel.app`. Jangan membuka port penghubung atau Ollama ke internet. Jika kode tidak terbuka, cek layanan di laptop. Jika kode bisa dibuka tetapi permintaan gagal, cek izin jaringan lokal di browser dan pastikan domain cocok. Jika menjalankan layanan lewat terminal, gunakan Ctrl+C untuk menghentikannya.

Model menerima pertanyaan dan ringkasan kualitatif dari fakta di panel. Untuk pertanyaan bebas, aplikasi juga menyertakan hingga dua putaran percakapan terakhir. Topik cepat memulai analisis baru. Kartu bukti menampilkan angka yang dihitung di browser. Catatan, screenshot, nama akun dan ID database tidak disertakan dalam permintaan ke model. Nama setup dan label tag dapat ikut dalam ringkasan. Jangan tulis rahasia di pertanyaan. Panel tidak menyimpan percakapan ke server. Token berada di memori halaman dan berlaku maksimal empat jam. Keluaran model bisa keliru. Evaluasi aturan hanya memakai riwayat transaksi tertutup, tanpa rekaman ekuitas intraday. Impor CSV dapat berisi nilai psikologi bawaan sehingga AI tidak memakai nilai positif tersebut sebagai bukti kedisiplinan.

### Chart entry dan exit

Setelah menghubungkan AI, buka **Chart entry & exit**. Pilih transaksi tertutup dari periode aktif atau buka **AI Review** langsung dari pratinjau transaksi. Pilih maksimal satu gambar per tahap dari jurnal atau laptop. Untuk hasil yang lebih jelas, potong area chart, samarkan identitas akun dan tandai candle dengan tulisan ENTRY atau EXIT. Periksa pratinjau lalu klik **Analisis chart**. File PNG, JPEG, WebP dan GIF didukung hingga 8 MB per gambar. GIF dibaca sebagai satu frame.

Browser mengambil gambar tersimpan melalui sesi FrontJournal, sedangkan file lokal tidak diunggah ke jurnal. Browser mengubah gambar pilihan menjadi JPEG berukuran maksimal 1280 × 960 dan mengirimkannya ke penghubung lokal hanya saat tombol analisis ditekan. Qwen menilai tiap gambar terpisah. Aplikasi menerjemahkan arah harga dan posisi penanda ke ulasan sesuai LONG atau SHORT. Bila penanda tidak jelas, waktu eksekusi tidak dinilai. Perhitungan poin dan perbandingan SL atau TP memakai harga jurnal. Gambar tidak membuktikan kapan order terisi atau level mana yang sempat disentuh.

Pertanyaan lanjutan memakai hasil pembacaan visual dan ringkasan transaksi tanpa mengirim ulang gambar. Mengganti transaksi, akun, periode atau tab review membuang lampiran sementara. Penghubung perlu dijalankan ulang setelah pembaruan kode. Jika layanan lama masih berjalan, tutup proses penghubung lama sebelum menjalankan versi baru.

## Perintah Penting

- `npm test` — Menjalankan unit test (`vitest`).
- `npm run typecheck` — Pemeriksaan tipe TypeScript (`tsc --noEmit`).
- `npm run build` — Build produksi Next.js.
- `npm run db:push` — Sinkronisasi skema Drizzle ORM ke Neon Postgres.
