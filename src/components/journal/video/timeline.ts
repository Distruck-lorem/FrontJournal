import type { formats } from "./frame";

export const fps = 60;
export const exportSizes = {
  "9:16": [1080, 1920],
  "1:1": [1080, 1080],
  "16:9": [1920, 1080],
} as const satisfies Record<keyof typeof formats, readonly [number, number]>;

// Loop only the chosen interval, in preview and in the exported clip.
export function clipTime(time: number, start: number, end: number) {
  const span = end - start;
  if (!(span > 0)) return start;
  const phase = time % span;
  return start + (span - phase < 1e-8 ? 0 : phase);
}

export function* frameTimes(
  duration: number,
  offset: number,
  end: number,
  first: number,
) {
  for (let i = 0; i < duration * fps; i++) {
    yield Math.max(first, clipTime(i / fps, offset, end));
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
