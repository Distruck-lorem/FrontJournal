import { memo, useEffect, useRef, useState } from "react";
import type { MusicPiece } from "./timeline";

// Sample on a separate muted element. Seeking thumbnails must never move
// the preview or play the original soundtrack.
export const Filmstrip = memo(function Filmstrip({
  url,
  start,
  end,
}: {
  url: string;
  start: number;
  end: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    const ctx = canvas.getContext("2d")!;
    let index = 0;
    const cols = Math.min(16, Math.max(3, Math.ceil(canvas.clientWidth / 50)));
    const sheet = document.createElement("canvas");
    sheet.width = cols * 80;
    sheet.height = 64;
    const draw = sheet.getContext("2d")!;
    function paint() {
      if (!index) return;
      const count = Math.max(
        1,
        Math.min(96, Math.round(canvas.clientWidth / 65)),
      );
      const width = Math.min(
        7680,
        Math.max(
          1,
          Math.ceil(
            (canvas.clientWidth * 64) / Math.max(canvas.clientHeight, 1),
          ),
        ),
      );
      if (canvas.width !== width) canvas.width = width;
      for (let i = 0; i < count; i++) {
        const frame = Math.min(
          index - 1,
          Math.floor(((i + 0.5) * cols) / count),
        );
        const x = Math.round((i * width) / count);
        const size = Math.round(((i + 1) * width) / count) - x;
        if (!size) continue;
        const scale = Math.max(1, size / 80),
          w = size / scale,
          h = 64 / scale;
        ctx.drawImage(
          sheet,
          frame * 80 + (80 - w) / 2,
          (64 - h) / 2,
          w,
          h,
          x,
          0,
          size,
          64,
        );
      }
    }
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    const seek = () => {
      video.currentTime = start + ((end - start) * (index + 0.5)) / cols;
    };
    function sample() {
      if (video.readyState < 2 || index >= cols) return;
      const w = video.videoWidth,
        h = video.videoHeight;
      const scale = Math.max(80 / w, 64 / h);
      draw.drawImage(
        video,
        (w - 80 / scale) / 2,
        (h - 64 / scale) / 2,
        80 / scale,
        64 / scale,
        index * 80,
        0,
        80,
        64,
      );
      index++;
      paint();
      if (index < cols) seek();
      else release();
    }
    function release() {
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.removeAttribute("src");
      video.load();
    }
    video.onloadedmetadata = seek;
    video.onseeked = sample;
    const timer = setTimeout(() => {
      video.src = url;
    }, 160);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      release();
    };
  }, [url, start, end]);
  return <canvas ref={ref} width={960} height={64} aria-hidden="true" />;
});

export function usePeaks(file: File | undefined, length: number) {
  const [data, setData] = useState<{ file: File; peaks: Float32Array } | null>(
    null,
  );
  useEffect(() => {
    if (!file || !length || length > 1800 || file.size > 48 * 1024 * 1024)
      return;
    let cancelled = false;
    async function extract(source: File) {
      const bytes = await source.arrayBuffer();
      if (cancelled) return;
      const buffer = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(
        bytes,
      );
      if (cancelled) return;
      const peaks = new Float32Array(
        Math.min(60000, Math.ceil(buffer.duration * 80)),
      );
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const channel = buffer.getChannelData(ch);
        for (let i = 0; i < channel.length; i += 2) {
          const idx = Math.floor((i * peaks.length) / channel.length);
          peaks[idx] = Math.max(peaks[idx], Math.abs(channel[i]));
        }
      }
      setData({ file: source, peaks });
    }
    void extract(file).catch(() => {}); // Editing still works without waveform support.
    return () => {
      cancelled = true;
    };
  }, [file, length]);
  return data && file === data.file ? data.peaks : null;
}
export const Waveform = memo(function Waveform({
  piece,
  length,
  peaks,
}: {
  piece: MusicPiece;
  length: number;
  peaks: Float32Array | null;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    function paint() {
      const w = (canvas.width = Math.max(
        1,
        Math.min(4096, canvas.clientWidth),
      ));
      ctx.fillStyle = "#87c4ff";
      if (!peaks || !length) {
        ctx.fillRect(0, 20, w, 1);
        return;
      }
      const scale = Math.max(
        0.01,
        peaks.reduce((a, b) => Math.max(a, b), 0),
      );
      for (let x = 0; x < w; x += 3) {
        const t = (piece.offset + (x / w) * piece.span) % length;
        const y =
          1 +
          (17 * (peaks[Math.floor((t / length) * peaks.length)] || 0)) / scale;
        ctx.fillRect(x, 20 - y, 2, 2 * y);
      }
    }
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [piece, length, peaks]);
  return <canvas ref={ref} height={40} aria-hidden="true" />;
});
