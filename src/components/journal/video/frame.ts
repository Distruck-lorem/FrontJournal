import { animatedResult, type Recap } from "./recap";

export const formats = {
  "9:16": [720, 1280],
  "1:1": [900, 900],
  "16:9": [1280, 720],
} as const;

export type Design = {
  recap: Recap;
  caption: string;
  accent: string;
  shade: number;
  position: number;
  graph: boolean;
  background: "matrix" | "glow" | "video";
};

export function drawFrame(
  canvas: HTMLCanvasElement,
  design: Design,
  seconds: number,
  video: HTMLVideoElement | null,
) {
  const c = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  const { recap, accent, caption, background } = design;
  const unit = Math.min(w, h) / 720;
  c.fillStyle = "#030407";
  c.fillRect(0, 0, w, h);
  if (background === "video" && video && video.readyState >= 2) {
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
    const vw = video.videoWidth * scale,
      vh = video.videoHeight * scale;
    c.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh);
    c.fillStyle = "rgba(0,0,0," + design.shade / 100 + ")";
    c.fillRect(0, 0, w, h);
  } else {
    const x = w * (0.5 + 0.27 * Math.cos(seconds * 0.65)),
      y = h * (0.5 + 0.24 * Math.sin(seconds * 0.8));
    const glow = c.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.69);
    glow.addColorStop(0, accent + (background === "glow" ? "8c" : "45"));
    glow.addColorStop(0.53, accent + "18");
    glow.addColorStop(1, accent + "00");
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
    if (background === "matrix") {
      c.fillStyle = accent;
      for (let j = 0; j < 30; j++) {
        c.globalAlpha = 0.08 + 0.55 * (j / 30) ** 3;
        for (let i = 0; i <= 100; i++) {
          const u = i / 100;
          const v =
            0.56 +
            0.17 * Math.sin(5 * u + seconds * 0.9 + j * 0.037) +
            0.29 * (j / 30 - 0.5) * Math.cos(4 * u - seconds * 0.6);
          c.fillRect(u * w, v * h, 2.2 * unit, 2.2 * unit);
        }
      }
      c.globalAlpha = 1;
    }
  }
  const shade = c.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, "#0009");
  shade.addColorStop(0.35, "#0000");
  shade.addColorStop(0.68, "#0000");
  shade.addColorStop(1, "#000a");
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
  c.save();
  c.translate(w / 2, h / 2);
  c.scale(unit, unit);
  c.textAlign = "center";
  c.textBaseline = "middle";
  function line(
    text: string,
    y: number,
    size: number,
    weight: number,
    color: string,
    max = 630,
  ) {
    c.font = weight + " " + size + "px FJGeist, Arial, sans-serif";
    c.fillStyle = color;
    c.fillText(text, 0, y, max);
  }
  const top = -h / (2 * unit) + Math.max(57, (h / unit) * 0.093);
  c.shadowColor = "#000a";
  c.shadowBlur = 14;
  c.save();
  c.translate(-77, top - 12);
  c.scale(0.8, 0.8);
  c.fillStyle = accent;
  c.fill(
    new Path2D(
      "M12 2H38L34 9H17L6.5 29H0Z M18 13H31L27 20H14Z M12 23H20L16.5 29H9Z",
    ),
  );
  c.restore();
  c.save();
  c.translate(19, 0);
  line("FrontJournal", top, 21, 650, "#fff");
  c.restore();
  const reveal = 1 - Math.pow(1 - Math.min(1, seconds / 0.75), 3);
  c.translate(0, design.position * (h / unit / 2 - 292) + 22 * (1 - reveal));
  c.globalAlpha = 0.72 + 0.28 * reveal;
  line(recap.kind + "   /   NET P&L", -117, 21, 650, accent);
  const { amount, progress } = animatedResult(recap, seconds);
  line(amount, -36, 108, 750, "#ffffff", 620);
  line(recap.detail, 51, 24, 600, "#ffffff");
  line(recap.period, 90, 20, 450, "#f0f2f7");
  if (design.graph && recap.curve.length > 2) {
    const values = recap.curve;
    let max = 0,
      min = 0;
    for (const n of values) {
      max = Math.max(max, n);
      min = Math.min(min, n);
    }
    const cursor = progress * (values.length - 1);
    const point = (i: number, value: number) => {
      const x = (440 * i) / (values.length - 1) - 220;
      const y = 184 - (52 * (value - min)) / (max - min || 1);
      c.lineTo(x, y);
    };
    c.beginPath();
    const last = Math.floor(cursor);
    for (let i = 0; i <= last; i++) point(i, values[i]);
    if (cursor > last) {
      point(
        cursor,
        values[last] + (values[last + 1] - values[last]) * (cursor - last),
      );
    }
    c.strokeStyle = accent;
    c.lineWidth = 3;
    c.lineJoin = "round";
    c.lineCap = "round";
    c.stroke();
  }
  c.restore();
  if (caption) {
    c.save();
    c.translate(w / 2, h / 2 - top * unit);
    c.scale(unit, unit);
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.shadowBlur = 12;
    c.shadowColor = "#000";
    line(caption, 0, 24, 550, "#fff", 600);
    c.restore();
  }
}
