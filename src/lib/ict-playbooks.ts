// Original journaling prompts for replay. Time windows use America/New_York.
// Educational references: ICT 2022 Mentorship ep. 6 (Bkt8B3kLATQ),
// ICT Core Content Month 04 Breaker Block (UrS-mtGHtAA) and Silver Bullet (May 15, 2023).
export const ictPlaybooks = [
  {
    name: "ICT 2022 · Sweep + MSS + FVG",
    category: "Reversal",
    description:
      "Uji perubahan struktur setelah harga menyapu likuiditas di tepi range.",
    checklistRules: [
      "Tandai high atau low yang terlihat sebelum sweep.",
      "Cek apakah candle impulsif menutup melewati swing berlawanan (MSS).",
      "Catat entry pada retest fair value gap (FVG) yang muncul saat impuls.",
      "Tandai titik batal di ekstrem sweep dan bandingkan exit dengan target likuiditas.",
    ],
  },
  {
    name: "ICT Silver Bullet · London",
    category: "Sesi",
    description:
      "Tinjau FVG yang terbentuk pukul 03:00–04:00 ET dalam sesi London.",
    checklistRules: [
      "Petakan batas range Asia dan likuiditas yang belum tersentuh.",
      "Catat waktu dan arah impuls yang membentuk FVG dalam jendela London.",
      "Bandingkan entry dengan retest gap sebelum pukul 04:00 ET.",
      "Catat pembatalan saat swing pemicu ditembus dan jarak exit ke target awal.",
    ],
  },
  {
    name: "ICT Silver Bullet · NY PM",
    category: "Sesi",
    description:
      "Evaluasi pergerakan setelah jam makan siang New York, pukul 14:00–15:00 ET.",
    checklistRules: [
      "Tandai ekstrem sesi pagi dan range makan siang.",
      "Identifikasi tujuan harga dan FVG baru selama jendela PM.",
      "Catat apakah entry terjadi pada retest sebelum pukul 15:00 ET atau mengejar impuls.",
      "Tandai level pembatalan dan bandingkan exit aktual dengan ekstrem sesi yang dipilih.",
    ],
  },
  {
    name: "ICT Breaker Block",
    category: "Reversal",
    description:
      "Dokumentasikan perubahan fungsi order block setelah sweep dan pergeseran struktur.",
    checklistRules: [
      "Tandai order block asal dan eksternal high atau low yang tersapu.",
      "Pastikan harga menutup melewati blok disertai perubahan struktur.",
      "Catat reaksi pada retest sisi sebaliknya dan posisi entry terhadap blok.",
      "Tinjau apakah harga kembali menembus blok sebelum exit atau mencapai swing tujuan.",
    ],
  },
  {
    name: "ICT Unicorn · Breaker + FVG",
    category: "Reversal",
    description:
      "Uji retest area tempat breaker dan gap dari impuls yang sama bertumpuk.",
    checklistRules: [
      "Validasi breaker setelah pengambilan likuiditas.",
      "Gambar batas FVG lalu tandai hanya area irisannya dengan breaker.",
      "Catat entry terhadap irisan itu, termasuk jika harga tidak kembali.",
      "Bandingkan exit dengan target awal dan tandai bila penutupan melewati batas batal.",
    ],
  },
  {
    name: "ICT Inversion FVG",
    category: "Reversal",
    description:
      "Amati perubahan peran gap setelah harga menutup menembus batas luarnya.",
    checklistRules: [
      "Tandai FVG asal dan arah pergerakan yang menciptakannya.",
      "Bedakan wick dari penutupan penuh menembus gap.",
      "Cek reaksi dari sisi sebaliknya saat retest dan tandai entry.",
      "Catat jika harga merebut kembali gap dan tinjau exit terhadap likuiditas terdekat.",
    ],
  },
  {
    name: "ICT FVG · Continuation",
    category: "Continuation",
    description:
      "Bandingkan pullback pertama dan lanjutan pada gap searah struktur utama.",
    checklistRules: [
      "Tandai swing acuan, arah struktur dan target yang belum dicapai.",
      "Validasi gap tiga candle dari impuls yang memecah struktur.",
      "Catat nomor retest dan kedalaman entry terhadap titik tengah gap.",
      "Bandingkan exit dengan swing tujuan dan level pembatalan yang sudah ditandai.",
    ],
  },
  {
    name: "ICT PDH / PDL · Reclaim",
    category: "Reversal",
    description:
      "Telaah kembalinya harga ke range hari sebelumnya setelah menembus ekstrem.",
    checklistRules: [
      "Gunakan sesi acuan yang sama untuk high dan low hari sebelumnya.",
      "Bedakan sweep singkat dari harga yang bertahan di luar range.",
      "Tandai candle yang menutup kembali di dalam range dan waktu entry setelahnya.",
      "Catat pembatalan di luar ekstrem sweep serta posisi exit terhadap titik tengah range.",
    ],
  },
  {
    name: "ICT NY Open · Judas Swing",
    category: "Sesi",
    description:
      "Tinjau gerak awal pembukaan New York yang kemudian berbalik arah.",
    checklistRules: [
      "Catat bias sebelum pembukaan dan high serta low premarket.",
      "Tandai sisi likuiditas yang pertama kali tersapu setelah pukul 09:30 ET.",
      "Cek apakah entry didahului pergeseran struktur ke arah sebaliknya.",
      "Bandingkan exit aktual dengan target semula dan rekam jika swing pembukaan ditembus lagi.",
    ],
  },
  {
    name: "ICT Liquidity · Internal ke Eksternal",
    category: "Continuation",
    description:
      "Lacak perjalanan harga dari gap di dalam range ke swing di luar range.",
    checklistRules: [
      "Pilih satu timeframe acuan lalu tandai kedua ujung range.",
      "Identifikasi gap internal dan ekstrem luar yang masih utuh.",
      "Catat reaksi pada gap dan bukti impuls sebelum entry menuju ekstrem.",
      "Catat pembatalan jika struktur berubah dan jarak exit dari ekstrem pilihan.",
    ],
  },
];
export function playbookKey(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}
