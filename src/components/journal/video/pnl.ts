import type { Design } from "./frame";
import { animatedResult } from "./recap";

const sans = "FJGeist, Arial, sans-serif";
const serif = '"Times New Roman", Georgia, serif';
const mono = '"SFMono-Regular", Consolas, "Courier New", monospace';

const wide = "FJPnlWide, " + sans;
export const ornaments = {
  star: "Bintang",
  diamond: "Berlian",
  orbit: "Orbit",
  slash: "Garis miring",
  line: "Garis tipis",
  dot: "Titik",
  ticks: "Skala",
  none: "Polos",
};
export const entrances = {
  auto: "Ikuti posisi",
  left: "Dari kiri",
  right: "Dari kanan",
  top: "Dari atas",
  bottom: "Dari bawah",
  zoom: "Zoom lembut",
  fade: "Pudar",
};
export const layouts = [
  {
    id: "air",
    ornament: "line",
    label: "Air",
    align: "center",
    position: 0,
    size: 144,
    face: "410",
    family: sans,
    prefix: 0.49,
    fraction: 0.56,
    tracking: -0.055,
  },
  {
    id: "muse",
    ornament: "star",
    label: "Muse",
    align: "center",
    position: -0.52,
    size: 128,
    face: "italic 400",
    family: serif,
    prefix: 0.74,
    fraction: 0.92,
    tracking: -0.028,
  },
  {
    id: "studio",
    ornament: "dot",
    label: "Studio",
    align: "left",
    position: 0.78,
    size: 120,
    face: "600",
    family: sans,
    prefix: 0.72,
    fraction: 0.46,
    tracking: -0.052,
  },
  {
    id: "mono",
    ornament: "ticks",
    label: "Mono",
    align: "right",
    position: -0.69,
    size: 103,
    face: "400",
    family: mono,
    prefix: 0.82,
    fraction: 0.82,
    tracking: -0.055,
  },
  {
    id: "glass",
    ornament: "none",
    label: "Glass",
    align: "center",
    position: 0.93,
    size: 106,
    face: "500",
    family: sans,
    prefix: 0.64,
    fraction: 0.68,
    tracking: -0.045,
  },
  {
    id: "lyra",
    label: "Lyra",
    ornament: "diamond",
    align: "left",
    position: -0.56,
    size: 126,
    face: "400",
    family: serif,
    prefix: 0.55,
    fraction: 0.68,
    tracking: -0.025,
  },
  {
    id: "apex",
    label: "Apex",
    ornament: "slash",
    align: "right",
    position: 0.63,
    size: 106,
    face: "700",
    family: wide,
    prefix: 0.45,
    fraction: 0.52,
    tracking: -0.045,
  },
  {
    id: "halo",
    label: "Halo",
    ornament: "orbit",
    align: "center",
    position: 0.36,
    size: 119,
    face: "280",
    family: sans,
    prefix: 0.7,
    fraction: 0.7,
    tracking: -0.034,
  },
  {
    id: "silk",
    label: "Silk",
    ornament: "star",
    align: "right",
    position: -0.35,
    size: 117,
    face: "italic 400",
    family: "Georgia, serif",
    prefix: 0.55,
    fraction: 0.55,
    tracking: -0.02,
  },
  {
    id: "noir",
    label: "Noir",
    ornament: "none",
    align: "left",
    position: 0.7,
    size: 132,
    face: "750",
    family: sans,
    prefix: 0.45,
    fraction: 0.44,
    tracking: -0.06,
  },
] as const;
type Layout = (typeof layouts)[number];
export const fonts = [
  ["Geist", sans],
  ["Unbounded", wide],
  ["Times New Roman", serif],
  ["Georgia", "Georgia, serif"],
  ["Mono", mono],
  ["Arial", "Arial, sans-serif"],
] as const;

export function defaultStyle(l: Layout) {
  return {
    alignment: "auto" as "auto" | Layout["align"],
    ornament: l.ornament as keyof typeof ornaments,
    entrance: "auto" as keyof typeof entrances,
    family: String(l.family),
    weight: Number(l.face.replace("italic ", "")),
    italic: l.face.startsWith("italic"),
    tracking: Number(l.tracking),
    fraction: Number(l.fraction),
    prefix: Number(l.prefix),
    x: l.align === "left" ? -1 : l.align === "right" ? 1 : 0,
    y: Number(l.position),
    scale: 1,
    opacity: 1,
    shadow: 9,
    solid: null as string | null,
    date: true,
  };
}
export type PnlStyle = ReturnType<typeof defaultStyle>;

export function alignment(
  style: Pick<PnlStyle, "alignment" | "x">,
): Layout["align"] {
  if (style.alignment !== "auto") return style.alignment;
  return style.x < -0.45 ? "left" : style.x > 0.45 ? "right" : "center";
}

export function amountFont(style: PnlStyle, px: number) {
  return (
    (style.italic ? "italic " : "") +
    style.weight +
    " " +
    px +
    "px " +
    style.family
  );
}

type PnlDesign = Pick<
  Design,
  | "layout"
  | "style"
  | "recap"
  | "startColor"
  | "accent"
  | "details"
  | "graph"
  | "background"
  | "countSeconds"
>;
type Ctx = CanvasRenderingContext2D;

export function amountParts(amount: string) {
  const [whole, fraction] = amount.split(".");
  const [sign, integer] = whole.split("$");
  return [sign.replace("-", "−") + "$", integer, "." + fraction] as const;
}
function axis(align: Layout["align"], width: number) {
  return align === "left" ? 0 : align === "right" ? -width : -width / 2;
}
function ink(c: Ctx, d: PnlDesign, left: number, right: number) {
  const color = c.createLinearGradient(left, 0, right, 0);
  color.addColorStop(0, d.startColor);
  color.addColorStop(1, d.accent);
  return color;
}
function amountLine(
  c: Ctx,
  d: PnlDesign,
  amount: string,
  y: number,
  max: number,
) {
  const l = { ...d.layout, ...d.style };
  const size = l.size;
  const parts = amountParts(amount);
  const ratios = [l.prefix, 1, l.fraction];
  const gap = size * (l.id === "mono" ? 0.008 : 0.052);
  const decimalGap = size * (l.id === "mono" ? 0 : 0.028);
  const font = (i: number) => {
    const px = size * ratios[i];
    c.font = amountFont(l, px);
    c.letterSpacing = px * l.tracking + "px";
  };
  // Assign equal advances to digits even on browsers using proportional
  // numerals. Punctuation keeps its natural width.
  c.save();
  c.textAlign = "center";
  c.textBaseline = "alphabetic";
  const final = amountParts(d.recap.amount);
  font(0);
  const prefix = c.measureText(parts[0]).width;
  const reserved = c.measureText(final[0]).width;
  font(1);
  const digit = c.measureText("0").width;
  const comma = c.measureText(",").width;
  font(2);
  const dot = c.measureText(".").width;
  const cent = c.measureText("0").width;
  function total(sign: number, integer: string) {
    const separators = Math.floor(integer.length / 4);
    return (
      sign +
      gap +
      (integer.length - separators) * digit +
      separators * comma +
      decimalGap +
      dot +
      2 * cent
    );
  }
  const current = total(prefix, parts[1]);
  const scale = Math.min(1, (max - 12) / total(reserved, final[1]));
  c.translate(0, y);
  c.scale(scale, scale);
  const left = axis(alignment(l), current);
  const color = ink(c, d, left, left + current);
  const base = size * (l.family === serif ? 0.325 : 0.35);
  c.fillStyle = l.solid ?? color;
  font(0);
  c.fillText(
    parts[0],
    left + prefix / 2,
    base - size * (l.id === "air" ? Math.min(0.315, 0.7 * (1 - l.prefix)) : 0),
  );
  let x = left + prefix + gap;
  font(1);
  for (const char of parts[1]) {
    const advance = char === "," ? comma : digit;
    c.fillText(char, x + advance / 2, base);
    x += advance;
  }
  font(2);
  x += decimalGap;
  const baseline =
    base -
    size * (l.id === "studio" ? Math.min(0.365, 0.7 * (1 - l.fraction)) : 0);
  for (const char of parts[2]) {
    const advance = char === "." ? dot : cent;
    c.fillText(char, x + advance / 2, baseline);
    x += advance;
  }
  c.restore();
}
function text(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  px: number,
  spacing: number,
  max: number,
  color = "#e7ecf5",
  align: CanvasTextAlign = c.textAlign,
) {
  c.save();
  c.textAlign = align;
  c.font = "500 " + px + "px " + sans;
  c.letterSpacing = spacing + "px";
  c.fillStyle = color;
  c.fillText(value, x, y, max);
  c.restore();
}
function rule(c: Ctx, x: number, y: number, width: number, color: string) {
  c.save();
  c.shadowBlur = 0;
  c.fillStyle = color;
  c.fillRect(x, y, width, 1.25);
  c.restore();
}
function glass(c: Ctx, height: number) {
  const g = c.createLinearGradient(-250, -height / 2, 200, height / 2);
  g.addColorStop(0, "#293343d9");
  g.addColorStop(0.6, "#0e141eda");
  g.addColorStop(1, "#131b27d9");
  c.save();
  c.beginPath();
  c.roundRect(-307, -height / 2, 614, height, 31);
  c.fillStyle = g;
  c.shadowColor = "#0004";
  c.shadowBlur = 24;
  c.fill();
  const rim = c.createLinearGradient(-200, -height / 2, 120, height / 2);
  rim.addColorStop(0, "#ffffff5c");
  rim.addColorStop(0.55, "#ffffff12");
  rim.addColorStop(1, "#ffffff30");
  c.shadowBlur = 0;
  c.strokeStyle = rim;
  c.lineWidth = 1.2;
  c.stroke();
  c.restore();
}
function sparkline(
  c: Ctx,
  d: PnlDesign,
  progress: number,
  x: number,
  y: number,
  width: number,
) {
  const values = d.recap.curve;
  let low = 0,
    high = 0;
  for (const v of values) {
    low = Math.min(low, v);
    high = Math.max(high, v);
  }
  const cursor = progress * (values.length - 1);
  const last = Math.floor(cursor);
  const point = (i: number, v: number) =>
    [
      x + (width * i) / (values.length - 1),
      y + 16 - (32 * (v - low)) / (high - low || 1),
    ] as const;
  c.save();
  c.beginPath();
  let end = point(0, 0);
  for (let i = 0; i <= last; i++) {
    end = point(i, values[i]);
    c.lineTo(...end);
  }
  if (cursor > last) {
    end = point(
      cursor,
      values[last] + (values[last + 1] - values[last]) * (cursor - last),
    );
    c.lineTo(...end);
  }
  c.strokeStyle = ink(c, d, x, x + width);
  c.lineWidth = 2.6;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.stroke();
  c.beginPath();
  c.arc(...end, 4.2, 0, Math.PI * 2);
  c.fillStyle = d.accent;
  c.fill();
  c.restore();
}

// A side-aligned motif starts at the same edge as the text and only
// extends inward. The centered version has two matching rules.
function ornament(c: Ctx, d: PnlDesign, align: Layout["align"]) {
  const shape = d.style.ornament;
  c.save();
  c.translate(align === "left" ? 13 : align === "right" ? -13 : 0, -108);
  c.fillStyle = d.accent;
  c.strokeStyle = d.accent;
  c.lineWidth = 2;
  c.beginPath();
  if (shape === "star") {
    c.moveTo(0, -13);
    c.quadraticCurveTo(1, 0, 12, 0);
    c.quadraticCurveTo(1, 0, 0, 13);
    c.quadraticCurveTo(-1, 0, -12, 0);
    c.quadraticCurveTo(-1, 0, 0, -13);
    c.fill();
  } else if (shape === "diamond") {
    c.moveTo(0, -12);
    c.lineTo(10, 0);
    c.lineTo(0, 12);
    c.lineTo(-10, 0);
    c.closePath();
    c.stroke();
    c.fillRect(-2, -2, 4, 4);
  } else {
    c.arc(0, 0, 10, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(8, -6, 4, 0, Math.PI * 2);
    c.fill();
  }
  if (align !== "left") rule(c, -90, 0, 66, "#ffffff54");
  if (align !== "right") rule(c, 24, 0, 66, "#ffffff54");
  c.restore();
}

// Everything except the logo and caption lives within ±185 design units.
export function drawPnl(
  c: Ctx,
  d: PnlDesign,
  time: number,
  detailAlpha: number,
) {
  const { recap, layout: l } = d;
  const { amount, progress } = animatedResult(recap, time, d.countSeconds);
  const card = l.id === "glass";
  const graph = d.graph && recap.curve.length > 2;
  const more = (d.details ? 36 : 0) + (graph ? 53 : 0);
  const width = card ? 536 : l.align === "center" ? 600 : 548;
  const align = alignment(d.style);
  const left = axis(align, width);
  const shape = d.style.ornament;
  const date = recap.period.replace(/\s+/g, " ").toUpperCase();
  const label = "NET P&L";
  c.save();
  c.globalAlpha *= d.style.opacity;
  // Placement reserves a safe rectangle. Re-anchor all its contents as a unit.
  c.translate(axis(l.align, width) - left, 0);
  c.textAlign = align;
  c.textBaseline = "middle";
  if (!card && d.background !== "glow") {
    c.save();
    c.shadowBlur = 0;
    c.translate(left + width / 2, 0);
    c.scale(1, 0.62);
    const dim = c.createRadialGradient(0, 0, 0, 0, 0, 440);
    dim.addColorStop(0, "#02050a94");
    dim.addColorStop(0.58, "#02050a64");
    dim.addColorStop(1, "#02050a00");
    c.fillStyle = dim;
    c.fillRect(-440, -440, 880, 880);
    c.restore();
  }
  if (card) {
    c.save();
    c.translate(left + width / 2, 0);
    glass(c, (["star", "diamond", "orbit"].includes(shape) ? 270 : 246) + more);
    c.restore();
  }
  c.translate(0, -more / 2);
  c.shadowColor = "#0009";
  c.shadowBlur = d.style.shadow;
  let period = d.style.date ? date : "";
  let ay = card ? -3 : 0;
  const heading = label + "    /    " + recap.kind;
  switch (shape) {
    case "line": {
      if (align !== "left")
        rule(c, align === "right" ? -221 : -151, -96, 66, "#ffffff59");
      if (align !== "right")
        rule(c, align === "left" ? 155 : 85, -96, 66, "#ffffff59");
      text(c, label, 0, -96, 19, 5, 150);
      period = d.style.date ? recap.kind + "   ·   " + date : recap.kind;
      break;
    }
    case "star":
    case "diamond":
    case "orbit":
      ornament(c, d, align);
      text(c, heading, 0, -63, 17, 3.3, width);
      ay = 12;
      break;
    case "dot":
    case "slash": {
      const slash = shape === "slash";
      const indent = slash ? 43 : 26;
      const dir = align === "right" ? -1 : 1;
      if (align !== "center") {
        c.fillStyle = d.accent;
        if (slash) {
          c.save();
          c.translate(dir * 15, -85);
          c.transform(1, 0, -0.38, 1, 0, 0);
          for (let i = -1; i <= 1; i++) c.fillRect(i * 8 - 2, -9, 4, 18);
          c.restore();
        } else {
          c.beginPath();
          c.arc(dir * 5, -85, 5, 0, Math.PI * 2);
          c.fill();
        }
      } else if (slash) {
        c.save();
        c.translate(0, -115);
        c.transform(1, 0, -0.38, 1, 0, 0);
        c.fillStyle = d.accent;
        for (let i = -1; i <= 1; i++) c.fillRect(i * 8 - 2, -9, 4, 18);
        c.restore();
      } else {
        c.beginPath();
        c.arc(0, -112, 5, 0, Math.PI * 2);
        c.fillStyle = d.accent;
        c.fill();
      }
      text(
        c,
        heading,
        align === "center" ? 0 : dir * indent,
        -85,
        19,
        2.8,
        width - indent,
      );
      ay = -3;
      rule(c, left, 65, width, "#ffffff42");
      break;
    }
    case "ticks":
      text(c, recap.kind + "    ·    " + label, 0, -81, 18, 3.1, width);
      c.save();
      c.shadowBlur = 0;
      c.fillStyle = d.accent;
      for (let i = 0; i <= 20; i++)
        c.fillRect(axis(align, 182) + i * 9, 54, 1.6, i % 5 === 0 ? 12 : 5);
      c.restore();
      break;
    case "none":
      if (card && align === "center") {
        text(c, label, left, -78, 18, 3, 180, "#f4f7ff", "left");
        text(c, recap.kind, -left, -78, 17, 2.2, 340, "#d1dceb", "right");
      } else text(c, heading, 0, -82, 17, 3, width);
      break;
  }
  amountLine(c, d, amount, ay, width);
  c.globalAlpha *= detailAlpha;
  const meta = ["dot", "slash", "ticks"].includes(shape)
    ? 96
    : card && shape === "none"
      ? 78
      : 90;
  c.translate(0, 8 * (1 - detailAlpha));
  if (period) text(c, period, 0, meta, 18, 1.8, width, "#e3e9f3");
  else c.translate(0, -32);
  if (d.details)
    text(
      c,
      recap.detail.replace(/\s+\/\s+/g, "   ·   "),
      0,
      meta + 36,
      20,
      1.1,
      width,
      "#ffffff",
    );
  if (graph) {
    const span = l.id === "air" || l.id === "muse" ? 332 : width;
    sparkline(
      c,
      d,
      progress,
      axis(align, span),
      meta + (d.details ? 36 : 0) + 49,
      span,
    );
  }
  c.restore();
}
