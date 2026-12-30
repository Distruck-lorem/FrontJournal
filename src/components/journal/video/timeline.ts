import type { formats } from "./frame";

export const fps = 60;
export const exportSizes = {
  "9:16": [1080, 1920],
  "1:1": [1080, 1080],
  "16:9": [1920, 1080],
} as const satisfies Record<keyof typeof formats, readonly [number, number]>;

export type Framing = { zoom: number; panX: number; panY: number };
export type Clip = {
  file: File;
  url: string;
  length: number;
  offset: number;
  end: number;
  framing: Framing;
  muted: boolean;
};
export type Transition = "fade" | "slide" | "cut";
export type Segment = {
  index: number;
  start: number;
  stop: number;
  fadeIn: number;
  fadeOut: number;
};

// Quantize cuts to output frames. Each join uses at most half of either
// adjacent clip so even very short clips never produce triple overlaps.
export function sequence(
  clips: Pick<Clip, "offset" | "end">[],
  overlapSeconds: number,
  duration?: number,
) {
  const sizes = clips.map((c) =>
    Math.max(1, Math.floor((c.end - c.offset) * fps + 1e-7)),
  );
  const parts: Segment[] = [];
  const limit = duration === undefined ? Infinity : Math.round(duration * fps);
  if (!sizes.length) return parts;
  // No time limit means exactly one pass. Otherwise repeat to fill the edit.
  for (let i = 0; duration !== undefined || i < sizes.length; i++) {
    const index = i % sizes.length;
    const prev = parts.at(-1);
    const fade =
      prev && sizes.length > 1
        ? Math.min(
            Math.round(overlapSeconds * fps),
            Math.floor(sizes[prev.index] / 2),
            Math.floor(sizes[index] / 2),
          )
        : 0;
    const start = prev ? prev.stop - fade : 0;
    if (start >= limit || (prev && prev.stop >= limit)) break;
    if (prev) prev.fadeOut = fade;
    parts.push({
      index,
      start,
      stop: start + sizes[index],
      fadeIn: fade,
      fadeOut: 0,
    });
  }
  return parts;
}
export function fitDuration(parts: Segment[]) {
  return Math.min(60, Math.max(5, (parts.at(-1)?.stop ?? 0) / fps));
}
export function ease(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}
export function layersAt(parts: Segment[], frame: number) {
  return parts
    .filter((p) => p.start <= frame && frame < p.stop)
    .map((p) => {
      const mix = p.fadeIn ? ease((frame - p.start) / p.fadeIn) : 1;
      const gain = p.fadeOut ? mix * ease((p.stop - frame) / p.fadeOut) : mix;
      return { part: p, time: (frame - p.start) / fps, mix, gain };
    });
}
export function* sampleTimes(
  part: Segment,
  offset: number,
  first: number,
  total: number,
) {
  for (let frame = part.start; frame < Math.min(total, part.stop); frame++) {
    yield Math.max(first, offset + (frame - part.start) / fps);
  }
}

// Cover the destination at every zoom level without exposing black borders.
export function cropVideo(
  w: number,
  h: number,
  sourceWidth: number,
  sourceHeight: number,
  zoom: number,
  panX: number,
  panY: number,
) {
  const scale = Math.max(w / sourceWidth, h / sourceHeight) * zoom;
  const width = Math.max(1, Math.round(w / scale)),
    height = Math.max(1, Math.round(h / scale));
  return {
    left: Math.round(((sourceWidth - width) * (panX + 1)) / 2),
    top: Math.round(((sourceHeight - height) * (panY + 1)) / 2),
    width,
    height,
  };
}
