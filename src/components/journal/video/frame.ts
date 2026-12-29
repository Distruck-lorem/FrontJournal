import { animatedResult, type Recap } from "./recap";

export const formats = {
  "9:16": [720, 1280],
  "1:1": [900, 900],
  "16:9": [1280, 720],
} as const;

export const layouts = [
  { id: "focus", label: "Fokus", align: "center", position: 0, size: 112 },
  { id: "top", label: "Atas", align: "center", position: -1, size: 94 },
  { id: "left", label: "Kiri", align: "left", position: 0.82, size: 86 },
  { id: "right", label: "Kanan", align: "right", position: -0.74, size: 86 },
  { id: "card", label: "Kartu", align: "center", position: 1, size: 90 },
] as const;
export const palettes = [
  ["Es", "#f1faff", "#65abff"],
  ["Aurora", "#80f6ec", "#6690ff"],
  ["Senja", "#ffd89c", "#ff7e9c"],
  ["Ungu", "#e1afff", "#868aff"],
  ["Perak", "#ffffff", "#adb7c7"],
] as const;
export const introDuration = 0.9;
export type Design = {
  recap: Recap;
  caption: string;
  layout: (typeof layouts)[number];
  intro: boolean;
  startColor: string;
  accent: string;
  shade: number;
  position: number;
  graph: boolean;
  background: "matrix" | "glow" | "video";
};
type Context = CanvasRenderingContext2D;

function gradient(c: Context, design: Design, left: number, right: number) {
  const paint = c.createLinearGradient(left, 0, right, 0);
  paint.addColorStop(0, design.startColor);
  paint.addColorStop(1, design.accent);
  return paint;
}

function logo(c: Context, x: number, y: number, scale: number, design: Design) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.translate(-19, -15);
  c.fillStyle = gradient(c, design, 0, 38);
  c.fill(
    new Path2D(
      "M12 2H38L34 9H17L6.5 29H0Z M18 13H31L27 20H14Z M12 23H20L16.5 29H9Z",
    ),
  );
  c.restore();
}

// The same wave profile as the homepage, driven by video time instead of the cursor.
function wave(c: Context, design: Design, phase: number, strength: number) {
  const { width: w, height: h } = c.canvas;
  const unit = Math.min(w, h) / 720;
  const columns = Math.round(w / (unit * 6.8));
  c.save();
  c.fillStyle = gradient(c, design, 0, w);
  for (let j = 0; j < 36; j++) {
    const z = j / 35;
    const offset = (z - 0.5) * 1.47 + 0.13 * Math.cos(7 * z + phase);
    const radius = unit * (0.96 + z * 0.88);
    c.globalAlpha =
      strength * (0.16 + 0.84 * Math.pow(Math.sin(Math.PI * z), 2));
    c.beginPath();
    for (let i = -2; i <= columns + 2; i++) {
      const u = i / columns,
        f = u * 8.9 + phase * 0.62;
      const warp =
        Math.sin(f - z * 3.6) +
        0.39 * Math.cos(u * 16.8 + z * 4.3 - phase * 0.96);
      const x = w * u + unit * (z - 0.5) * 21 * Math.sin(f + z);
      const y =
        h * 0.5 +
        unit *
          193 *
          (warp * (0.32 + 0.29 * (2 * u - 1) ** 2) +
            offset +
            0.18 * Math.sin(u * 10.5 - phase));
      c.moveTo(x + radius, y);
      c.arc(x, y, radius, 0, Math.PI * 2);
    }
    c.fill();
  }
  c.restore();
}

function smooth(v: number) {
  const x = Math.min(1, Math.max(0, v));
  return x * x * (3 - 2 * x);
}

function matrixIntro(c: Context, design: Design, seconds: number) {
  const { width: w, height: h } = c.canvas;
  const unit = Math.min(w, h) / 720;
  const t = seconds / introDuration;
  const fade = 1 - smooth((t - 0.63) / 0.37);
  c.save();
  c.globalAlpha = fade;
  c.fillStyle = "#030508";
  c.fillRect(0, 0, w, h);
  wave(c, design, t * 2.9, fade * 0.96);
  c.translate(w / 2, h / 2);
  c.scale(unit, unit);
  const halo = c.createRadialGradient(0, 0, 10, 0, 0, 250);
  halo.addColorStop(0, "#030508f0");
  halo.addColorStop(0.5, "#030508bc");
  halo.addColorStop(1, "#03050800");
  c.fillStyle = halo;
  c.fillRect(-250, -250, 500, 500);
  const pop = 1 - (1 - Math.min(t * 2.6, 1)) ** 3;
  c.shadowColor = design.accent + "66";
  c.shadowBlur = 30;
  logo(c, 0, -18, 2.45 + pop * 0.76, design);
  c.fillStyle = "#fff";
  c.textAlign = "center";
  c.font = "600 26px FJGeist, Arial, sans-serif";
  c.fillText("FrontJournal", 0, 73 - pop * 9);
  c.restore();
}

function background(
  c: Context,
  design: Design,
  seconds: number,
  video: HTMLVideoElement | null,
) {
  const { width: w, height: h } = c.canvas;
  c.fillStyle = "#030407";
  c.fillRect(0, 0, w, h);
  if (design.background === "video" && video && video.readyState >= 2) {
    const scale = Math.max(w / video.videoWidth, h / video.videoHeight);
    const vw = video.videoWidth * scale,
      vh = video.videoHeight * scale;
    c.drawImage(video, (w - vw) / 2, (h - vh) / 2, vw, vh);
    c.fillStyle = "rgba(0,0,0," + design.shade / 100 + ")";
    c.fillRect(0, 0, w, h);
  } else {
    const x = w * (0.5 + 0.29 * Math.cos(seconds * 0.65)),
      y = h * (0.5 + 0.24 * Math.sin(seconds * 0.8));
    const glow = c.createRadialGradient(x, y, 0, x, y, Math.max(w, h) * 0.74);
    glow.addColorStop(
      0,
      design.accent + (design.background === "glow" ? "69" : "40"),
    );
    glow.addColorStop(0.56, design.accent + "16");
    glow.addColorStop(1, design.accent + "00");
    c.fillStyle = glow;
    c.fillRect(0, 0, w, h);
    if (design.background === "matrix") wave(c, design, seconds * 0.75, 0.53);
  }
  const shade = c.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, "#0009");
  shade.addColorStop(0.35, "#0000");
  shade.addColorStop(0.68, "#0000");
  shade.addColorStop(1, "#000a");
  c.fillStyle = shade;
  c.fillRect(0, 0, w, h);
}

export function placement(
  w: number,
  h: number,
  layout: Design["layout"],
  position: number,
) {
  const pad = Math.max(57, h * 0.093);
  const side = layout.align !== "center";
  const scale = Math.min(1, (h - 2 * pad - 82) / 580);
  return {
    top: -h / 2 + pad,
    scale,
    x: side ? (w / 2 - 55) * (layout.align === "left" ? -1 : 1) : 0,
    y: position * (h / 2 - pad - 40 - 185 * scale),
  };
}

export function drawFrame(
  canvas: HTMLCanvasElement,
  design: Design,
  seconds: number,
  video: HTMLVideoElement | null,
) {
  const c = canvas.getContext("2d")!;
  const { width: w, height: h } = canvas;
  const { layout, recap, caption } = design;
  const unit = Math.min(w, h) / 720;
  const time = Math.max(0, seconds - (design.intro ? introDuration : 0));
  const intro = design.intro && seconds < introDuration;
  if (intro && seconds < introDuration * 0.63) {
    matrixIntro(c, design, seconds);
    return;
  }
  background(c, design, seconds, video);
  const { x, y, top, scale } = placement(
    w / unit,
    h / unit,
    layout,
    design.position,
  );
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
    color: string | CanvasGradient,
    max = 630,
  ) {
    c.font = weight + " " + size + "px FJGeist, Arial, sans-serif";
    c.fillStyle = color;
    c.fillText(text, 0, y, max);
  }
  c.shadowColor = "#000a";
  c.shadowBlur = 14;
  logo(c, -62, top, 0.8, design);
  c.save();
  c.translate(19, 0);
  line("FrontJournal", top, 21, 650, "#fff");
  c.restore();
  if (caption) line(caption, -top, 24, 550, "#fff", 600);

  const reveal = 1 - Math.pow(1 - Math.min(1, time / 0.55), 3);
  c.translate(x, y + 14 * (1 - reveal));
  c.scale(scale, scale);
  c.textAlign = layout.align;
  const left =
    layout.align === "right" ? -556 : layout.align === "left" ? 0 : -310;
  const right =
    layout.align === "left" ? 556 : layout.align === "right" ? 0 : 310;
  const paint = gradient(c, design, left, right);
  const hasCurve = design.graph && recap.curve.length > 2;
  if (layout.id === "card") {
    c.save();
    c.fillStyle = "#080b12de";
    c.beginPath();
    c.roundRect(-315, -174, 630, hasCurve ? 358 : 296, 28);
    c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = paint;
    c.globalAlpha = 0.58;
    c.lineWidth = 1.6;
    c.stroke();
    c.restore();
  }
  if (layout.id === "left" || layout.id === "right") {
    c.fillStyle = paint;
    c.fillRect(layout.id === "left" ? -21 : 16, -127, 5, 206);
  }
  if (layout.id === "top") {
    c.fillStyle = paint;
    c.fillRect(-210, 13, 420, 2);
  }
  c.globalAlpha = 0.78 + 0.22 * reveal;
  line(recap.kind + "   /   NET P&L", -119, 21, 650, "#edf5ff");
  const { amount, progress } = animatedResult(recap, time);
  const max = layout.id === "card" ? 556 : right - left;
  c.font = "750 " + layout.size + "px FJGeist, Arial, sans-serif";
  const amountWidth = Math.min(max, c.measureText(amount).width);
  const amountX =
    layout.align === "left"
      ? 0
      : layout.align === "right"
        ? -amountWidth
        : -amountWidth / 2;
  const ink = gradient(c, design, amountX, amountX + amountWidth);
  line(amount, -48, layout.size, 750, ink, max);
  line(recap.detail, 47, 23, 600, "#fff", max);
  line(recap.period, 84, 20, 450, "#e3e8f2", max);
  if (hasCurve) {
    const values = recap.curve;
    let high = 0,
      low = 0;
    for (const n of values) {
      high = Math.max(high, n);
      low = Math.min(low, n);
    }
    const cursor = progress * (values.length - 1);
    const point = (i: number, value: number) => {
      const px =
        layout.align === "left" ? 0 : layout.align === "right" ? -440 : -220;
      c.lineTo(
        px + (440 * i) / (values.length - 1),
        154 - (42 * (value - low)) / (high - low || 1),
      );
    };
    c.beginPath();
    const last = Math.floor(cursor);
    for (let i = 0; i <= last; i++) point(i, values[i]);
    if (cursor > last)
      point(
        cursor,
        values[last] + (values[last + 1] - values[last]) * (cursor - last),
      );
    c.strokeStyle = paint;
    c.lineWidth = 3;
    c.lineJoin = "round";
    c.lineCap = "round";
    c.stroke();
  }
  c.restore();
  if (intro) matrixIntro(c, design, seconds);
}
