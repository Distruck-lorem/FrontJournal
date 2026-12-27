export const local = "http://127.0.0.1:11435";
export const errors: Record<string, string> = {
  IMAGE:
    "Gambar rusak atau dimensi tidak sesuai. Gunakan chart yang jelas, minimal 100 × 80 piksel.",
  FILE: "Pilih gambar PNG, JPG, WEBP atau GIF maksimal 8 MB.",
  SIZE: "Gambar terlalu besar. Potong area chart dan coba lagi.",
  VISION:
    "Qwen tidak bisa membaca chart ini. Coba gambar yang lebih jelas atau periksa versi penghubung.",
  STORAGE:
    "Screenshot jurnal gagal dimuat. Muat ulang jurnal atau gunakan file lokal.",
  SESSION: "Sesi lokal berakhir. Hubungkan kembali dengan kode baru.",
  CODE: "Kode salah atau kedaluwarsa. Muat ulang halaman kode.",
  RATE: "Terlalu banyak percobaan. Coba lagi dalam satu menit.",
  MODEL:
    "Qwen3.5 4B Q4 belum terpasang. Jalankan ollama pull qwen3.5:4b-q4_K_M di laptop.",
  OLLAMA: "Ollama belum siap. Buka Ollama di laptop lalu coba kembali.",
  TIME: "Batas waktu tercapai. Coba mode Cepat atau rentang lebih pendek.",
  LIMIT: "Jawaban terpotong. Coba mode Cepat atau tanyakan satu hal saja.",
  BUSY: "Model masih memproses permintaan lain. Tunggu sebentar.",
  INPUT: "Pertanyaan atau konteks terlalu panjang.",
  OUTPUT:
    "Jawaban AI tidak lolos pemeriksaan bukti. Gunakan statistik jurnal di atas atau coba pertanyaan yang lebih spesifik.",
  NETWORK:
    "Tidak bisa menghubungi AI. Jalankan FrontJournal AI di laptop ini dan izinkan akses jaringan lokal untuk situs ini.",
};
export async function request(
  path: string,
  body: unknown,
  signal: AbortSignal,
  token?: string,
) {
  const res = await fetch(local + path, {
    method: "POST",
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  const value = await res.json();
  if (path === "/chart" && res.status === 403) throw new Error("VISION");
  if (!res.ok) throw new Error(value.error || "NETWORK");
  return value;
}
