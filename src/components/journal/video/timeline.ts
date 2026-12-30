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
  cutFrom?: string;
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
  clips: (Pick<Clip, "offset" | "end" | "cutFrom"> & { url?: string })[],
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
      prev &&
      sizes.length > 1 &&
      !(clips[index].cutFrom && clips[index].cutFrom === clips[prev.index].url)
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
// MP4 and the stereo mix are buffered in memory until export completes.
export const maxDuration = 300;
export function fitDuration(parts: Segment[]) {
  return clamp((parts.at(-1)?.stop ?? 0) / fps, 1, maxDuration);
}
export function parseDuration(value: string) {
  const match = /^(?:(\d+):([0-5]\d)|([0-9]+))(?:[.,](\d{1,2}))?$/.exec(
    value.trim(),
  );
  if (!match) return null;
  const seconds =
    Number(match[3] ?? match[2]) +
    Number(match[1] ?? 0) * 60 +
    Number("0." + (match[4] ?? "0"));
  return seconds >= 1 && seconds <= maxDuration ? snapTime(seconds) : null;
}

export function animationTiming(
  duration: number,
  intro: boolean,
  requestedIntro: number,
  requestedCount: number,
) {
  // Keep a short hold after the 200 ms count-in, even in a one-second video.
  const tenths = Math.floor(duration * 10);
  const introMax = Math.min(30, tenths - 7) / 10;
  const introSeconds = Math.min(requestedIntro, introMax);
  const introTime = intro ? introSeconds : 0;
  const countMax = (tenths - Math.round(introTime * 10) - 5) / 10;
  return {
    introMax,
    introSeconds,
    introTime,
    countMax,
    countSeconds: Math.min(requestedCount, countMax),
  };
}
export function ease(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

export type FadeTarget = "both" | "video" | "audio";
export type EdgeFades = {
  start: number;
  end: number;
  duration: number;
  target: FadeTarget;
};

// The last video frame starts one frame before the end of the audio track.
export function edgeLevel(
  fades: EdgeFades,
  t: number,
  track: "video" | "audio",
) {
  if (fades.target !== "both" && fades.target !== track) return 1;
  const remaining = fades.duration - t - (track === "video" ? 1 / fps : 0);
  return Math.min(
    fades.start ? ease(t / fades.start) : 1,
    fades.end ? ease(remaining / fades.end) : 1,
  );
}

// Follow the playing source gently instead of jumping the audio to match
// a delayed animation frame. Never pull the playhead across a cut or seek.
export function followMedia(time: number, drift: number, delta: number) {
  if (Math.abs(drift) > 0.25 || Math.abs(drift) < 0.012) return time;
  return time + clamp(drift * 0.12, -delta * 0.12, delta * 0.12);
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

export type MusicPiece = { at: number; offset: number; span: number };
export type EditEdge = "left" | "right" | "body";
export const snapTime = (seconds: number) => Math.round(seconds * fps) / fps;
export const clamp = (x: number, min: number, max: number) =>
  Math.max(min, Math.min(x, max));

export function editMusic(
  pieces: MusicPiece[],
  index: number,
  edge: EditEdge,
  delta: number,
  duration: number,
) {
  const p = pieces[index],
    prev = pieces[index - 1],
    next = pieces[index + 1];
  const start = prev ? prev.at + prev.span : 0;
  const stop = next?.at ?? Math.max(duration, p.at + p.span);
  const min = Math.min(0.2, p.span);
  const end = p.at + p.span;
  const changed = { ...p };
  if (edge === "left") {
    changed.at = clamp(
      snapTime(p.at + delta),
      Math.max(start, p.at - p.offset),
      end - min,
    );
    changed.offset = Math.max(0, p.offset + changed.at - p.at);
    changed.span = end - changed.at;
  } else if (edge === "right") {
    changed.span = clamp(snapTime(end + delta), p.at + min, stop) - p.at;
  } else {
    // Preserve the whole selection when sliding beyond the export boundary.
    changed.at = clamp(
      snapTime(p.at + delta),
      start,
      next ? next.at - p.span : Math.max(p.at, duration - min),
    );
  }
  return pieces.map((piece, i) => (i === index ? changed : piece));
}
export function splitMusic(pieces: MusicPiece[], index: number, time: number) {
  const p = pieces[index],
    span = snapTime(time) - p.at;
  if (span < 0.199999 || p.span - span < 0.199999) return pieces;
  return [
    ...pieces.slice(0, index),
    { ...p, span },
    { at: p.at + span, offset: p.offset + span, span: p.span - span },
    ...pieces.slice(index + 1),
  ];
}
// Both the MP4 renderer and the preview consume the same source windows,
// including intentional gaps, repeats and music extending past the export.
export function musicWindows(
  pieces: MusicPiece[],
  length: number,
  duration: number,
) {
  const windows: MusicPiece[] = [];
  if (length <= 0 || !Number.isFinite(length)) return windows;
  for (const p of pieces) {
    let at = p.at,
      offset = p.offset % length;
    const end = Math.min(duration, p.at + p.span);
    while (at < end - 1e-7) {
      const span = Math.min(end - at, length - offset);
      windows.push({ at, offset, span });
      at += span;
      offset = 0;
    }
  }
  return windows;
}
export function editClip(
  clip: Pick<Clip, "length" | "offset" | "end">,
  edge: "left" | "right",
  delta: number,
) {
  const { length, offset, end } = clip;
  const min = Math.min(0.2, length);
  return edge === "left"
    ? { offset: clamp(snapTime(offset + delta), 0, end - min), end }
    : { offset, end: clamp(snapTime(end + delta), offset + min, length) };
}
export function cutPoint(
  clip: Pick<Clip, "offset" | "end">,
  part: Segment,
  time: number,
) {
  const frame = Math.round(time * fps);
  const point = clip.offset + (frame - part.start) / fps;
  // Keep enough footage for the transition at either end after a split.
  if (
    frame - part.start < Math.max(12, 2 * part.fadeIn) ||
    part.stop - frame < Math.max(12, 2 * part.fadeOut)
  )
    return null;
  return point;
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
