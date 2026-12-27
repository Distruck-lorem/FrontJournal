import { z } from "zod";
import type { ReviewTrade, Fact } from "./review";
import { round4 } from "../futures-math";

export const stages = ["ENTRY", "EXIT"] as const;
export type Stage = (typeof stages)[number];
const movement = z.enum(["rising", "falling", "sideways", "unclear"]);
const observation = z.strictObject({
  stage: z.enum(stages),
  chart: z.enum(["price_chart", "unclear"]),
  trend: movement,
  marker: z.enum(["visible", "unclear"]),
  location: z.enum(["upper", "middle", "lower", "unclear"]),
  approach: movement,
});
export type Observation = z.infer<typeof observation>;
export function validateCharts(input: unknown, expected: Stage[]) {
  const parsed = z.array(observation).min(1).max(2).safeParse(input);
  if (
    !parsed.success ||
    parsed.data.length !== expected.length ||
    new Set(expected).size !== expected.length ||
    parsed.data.some((v, i) => v.stage !== expected[i])
  )
    throw new Error("VISION");
  return parsed.data;
}

export function savedCharts(trade: ReviewTrade, stage: Stage) {
  return (trade.screenshots ?? []).filter(
    (s) => s.tradeId === trade.id && s.stage === stage,
  );
}

const directions = {
  rising: "naik",
  falling: "turun",
  sideways: "mendatar",
  unclear: "tidak jelas",
};
const locations = {
  upper: "bagian atas",
  middle: "bagian tengah",
  lower: "bagian bawah",
  unclear: "area yang kurang jelas",
};
export function describeChart(
  v: Observation,
  direction: ReviewTrade["direction"],
) {
  const entry = v.stage === "ENTRY";
  const label = entry ? "entry" : "exit";
  if (v.chart !== "price_chart")
    return "Chart harga tidak terbaca. Coba potong gambar agar candle dan penanda terlihat.";
  const trend = "Arah umum chart " + directions[v.trend] + ". ";
  if (v.marker !== "visible")
    return (
      trend +
      "Penanda " +
      label +
      " tidak terkonfirmasi. Waktu eksekusi belum bisa dinilai."
    );
  const marker =
    "Penanda " + label + " tampak di " + locations[v.location] + " chart. ";
  if (v.approach === "unclear")
    return trend + marker + "Pergerakan menjelang eksekusi tidak jelas.";
  if (v.approach === "sideways")
    return (
      trend +
      marker +
      "Harga cenderung mendatar menjelang " +
      label +
      ". Cocokkan batas konsolidasi dengan rencana."
    );
  const aligned = (v.approach === "rising") === (direction === "LONG");
  const interpretation = entry
    ? aligned
      ? "Arah masuk sejalan dengan pergerakan terakhir. Cek apakah pemicu setup sudah muncul."
      : "Arah masuk melawan pergerakan terakhir. Cek bukti pembalikan sebelum entry."
    : aligned
      ? "Harga masih bergerak searah posisi menjelang exit. Cek apakah alasan keluar sesuai target atau aturan trailing."
      : "Harga bergerak melawan posisi menjelang exit. Cek apakah batas invalidasi sudah tercapai.";
  return (
    trend +
    marker +
    "Harga " +
    directions[v.approach] +
    " menjelang " +
    label +
    ". " +
    interpretation
  );
}
// Compare the recorded fills only. A screenshot cannot establish whether
// an order filled or whether the price crossed a level before the exit.
export function executionReview(trade: ReviewTrade) {
  const { entryPrice, exitPrice, stopLoss, takeProfit, direction } = trade;
  if (
    entryPrice == null ||
    exitPrice == null ||
    !Number.isFinite(entryPrice) ||
    !Number.isFinite(exitPrice)
  )
    return null;
  const side = direction === "LONG" ? 1 : -1;
  const move = round4((exitPrice - entryPrice) * side);
  const stop = stopLoss == null ? null : round4((stopLoss - entryPrice) * side);
  const target =
    takeProfit == null ? null : round4((takeProfit - entryPrice) * side);
  const notes: string[] = [];
  if (target != null && target > 0)
    notes.push(
      move === target
        ? "Harga exit sama dengan TP."
        : move > target
          ? "Harga exit melewati TP ke arah profit."
          : "Harga exit berada sebelum TP.",
    );
  if (stop != null && stop < 0)
    notes.push(
      move === stop
        ? "Harga exit sama dengan SL."
        : move < stop
          ? "Harga exit melewati SL ke arah rugi."
          : "Harga exit lebih baik dari SL tercatat.",
    );
  return {
    move,
    note: notes.join(" "),
    context:
      "Pergerakan dari entry ke exit " +
      (move > 0 ? "searah posisi." : move < 0 ? "melawan posisi." : "datar.") +
      " " +
      notes.join(" "),
  };
}
export function chartFacts(trade: ReviewTrade, results: Observation[]): Fact[] {
  const facts: Fact[] = [];
  for (const v of results) {
    const note = describeChart(v, trade.direction);
    facts.push({
      ids: [trade.id],
      topic: "trade",
      text: v.stage + " · " + note,
      context: v.stage + " " + trade.direction + ". " + note,
    });
  }
  const outcome =
    trade.netPnl > 0 ? "positif" : trade.netPnl < 0 ? "negatif" : "impas";
  facts.push({
    ids: [trade.id],
    topic: "trade",
    text:
      "Jurnal · " + trade.symbol + " " + trade.direction + " · net " + outcome,
    context:
      "Transaksi tertutup " +
      trade.symbol.slice(0, 30) +
      " " +
      trade.direction +
      ". Net " +
      outcome +
      ". " +
      (executionReview(trade)?.context ?? "") +
      " Jangan tebak jalur harga, angka atau jenis order.",
  });
  return facts;
}

export async function encodeChart(blob: Blob): Promise<string> {
  if (
    !["image/png", "image/jpeg", "image/webp", "image/gif"].includes(
      blob.type,
    ) ||
    !blob.size ||
    blob.size > 8 * 1024 * 1024
  )
    throw new Error("FILE");
  const image = await createImageBitmap(blob).catch(() => {
    throw new Error("IMAGE");
  });
  try {
    if (
      image.width < 100 ||
      image.height < 80 ||
      image.width * image.height > 36000000
    )
      throw new Error("IMAGE");
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1280 / image.width, 960 / image.height);
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    if (canvas.width < 100 || canvas.height < 80) throw new Error("IMAGE");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("IMAGE");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.92, 0.8, 0.65]) {
      const encoded = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (encoded && encoded.length <= 1600000) return encoded;
    }
    throw new Error("SIZE");
  } finally {
    image.close();
  }
}
