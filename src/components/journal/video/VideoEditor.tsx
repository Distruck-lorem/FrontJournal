"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  AudioLines,
  Download,
  Film,
  Pause,
  Play,
  RotateCcw,
  Upload,
  Music2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { JournalAccount, JournalTrade } from "@/types/journal";
import { formatUsd } from "../formatters";
import { videoRecap, videoSources } from "./recap";
import {
  drawFrame,
  drawClipPreview,
  formats,
  layouts,
  palettes,
  placement,
  introDuration,
  type Design,
} from "./frame";
import { audioLabel, createMixer } from "./audio";
import {
  exportSizes,
  fps,
  sequence,
  fitDuration,
  animationTiming,
  maxDuration,
  parseDuration,
  snapTime,
  layersAt,
  followMedia,
  edgeLevel,
  type FadeTarget,
  type Clip,
  type Transition,
  musicWindows,
  type MusicPiece,
} from "./timeline";
import { TrackEditor } from "./TrackEditor";
import { amountFont, defaultStyle, drawPnl, type PnlStyle } from "./pnl";
import { PnlControls, useLocalFonts } from "./PnlControls";
import { ClipList } from "./ClipList";
import "./video.css";

function positionMedia(el: HTMLMediaElement | null, time: number) {
  if (el && Number.isFinite(el.duration) && el.duration > 0)
    el.currentTime = time % el.duration;
}

const defaultFraming = { zoom: 1, panX: 0, panY: 0 };
type MediaFile = { url: string; name: string; file: File; extracted?: boolean };

function useVolume(initial: number) {
  const [level, setLevel] = useState(initial);
  const [last, setLast] = useState(initial);
  function change(value: number) {
    if (value) setLast(value);
    setLevel(value);
  }
  return [level, change, last] as const;
}

function Volume({
  label,
  volume,
  change,
  restore,
}: {
  label: string;
  volume: number;
  change: (value: number) => void;
  restore: number;
}) {
  return (
    <div className="fv-volume">
      <button
        type="button"
        aria-label={(volume ? "Bisukan " : "Aktifkan ") + label.toLowerCase()}
        onClick={() => change(volume ? 0 : restore)}
      >
        {volume ? <Volume2 size={15} /> : <VolumeX size={15} />}
      </button>
      <label>
        {label}
        <input
          type="range"
          min={0}
          max={100}
          value={volume}
          aria-label={"Volume " + label.toLowerCase()}
          aria-valuetext={volume + "%"}
          onChange={(e) => change(e.target.valueAsNumber)}
        />
      </label>
      <output>{volume}%</output>
    </div>
  );
}

function TemplateSample({
  design,
  layout,
}: {
  design: Pick<Design, "recap" | "accent" | "startColor">;
  layout: Design["layout"];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const paint = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(0.5, 0.5);
      ctx.translate(
        layout.align === "left" ? 32 : layout.align === "right" ? 608 : 320,
        160,
      );
      drawPnl(
        ctx,
        {
          ...design,
          countSeconds: 1,
          background: "glow",
          layout,
          style: defaultStyle(layout),
          graph: false,
          details: false,
        },
        2,
        1,
      );
      ctx.restore();
    };
    paint();
    let active = true;
    void document.fonts.ready.then(() => {
      if (active) paint();
    });
    return () => {
      active = false;
    };
  }, [design, layout]);
  return (
    <canvas
      ref={ref}
      className="fv-sample"
      width={320}
      height={160}
      aria-hidden="true"
    />
  );
}

type Props = {
  trades: JournalTrade[];
  accounts: JournalAccount[];
  onClose: () => void;
};
export function VideoEditor({ trades, accounts, onClose }: Props) {
  const sources = useMemo(() => videoSources(trades), [trades]);
  const [source, setSource] = useState("day");
  const [day, setDay] = useState(() => sources.days.keys().next().value ?? "");
  const [id, setId] = useState(sources.closed[0]?.id ?? "");
  const recap = useMemo(
    () =>
      videoRecap(
        source === "day"
          ? (sources.days.get(day) ?? [])
          : source === "trade"
            ? sources.closed.filter((t) => t.id === id)
            : sources.closed,
        accounts,
      ),
    [source, day, id, sources, accounts],
  );
  const [ratio, setRatio] = useState<keyof typeof formats>("9:16");
  const [background, setBackground] = useState<Design["background"]>("glow");
  const custom = background === "video";
  const [clips, setClips] = useState<Clip[]>([]);
  const [selected, setSelected] = useState(0);
  const [transition, setTransition] = useState<Transition>("fade");
  const [fade, setFade] = useState(0.5);
  const [fadeIn, setFadeIn] = useState(0);
  const [fadeOut, setFadeOut] = useState(0);
  const [fadeTarget, setFadeTarget] = useState<FadeTarget>("both");
  const [manual, setManual] = useState<number | "clips" | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const invalidDuration = draft !== null && parseDuration(draft) === null;
  const file = clips[selected];
  const {
    length = 0,
    offset = 0,
    end = 0,
    framing = defaultFraming,
  } = file ?? {};
  const overlap = transition === "cut" ? 0 : fade;
  const loaded = clips.length > 0 && clips.every((c) => c.length > 0);
  const once = useMemo(
    () => (loaded ? sequence(clips, overlap) : []),
    [clips, loaded, overlap],
  );
  const auto =
    custom && (manual === "clips" || (clips.length > 1 && manual === null));
  const duration =
    auto && loaded
      ? fitDuration(once)
      : typeof manual === "number"
        ? manual
        : 8;
  const fadeLimit = Math.min(5, Math.floor(duration * 5) / 10);
  const fades = useMemo(
    () => ({
      start: Math.min(fadeIn, fadeLimit),
      end: Math.min(fadeOut, fadeLimit),
      target: fadeTarget,
      duration,
    }),
    [fadeIn, fadeOut, fadeTarget, fadeLimit, duration],
  );
  function changeDuration(value: number | "clips") {
    setDraft(null);
    setManual(value);
    seek(0);
  }
  const parts = useMemo(
    () => (custom && loaded ? sequence(clips, overlap, duration) : []),
    [custom, loaded, clips, overlap, duration],
  );
  const natural = (once.at(-1)?.stop ?? 0) / fps;
  const videos = useRef<HTMLDivElement>(null);
  const urls = useRef(new Set<string>());
  const [trimTime, setTrimTime] = useState<number | null>(null);
  const trimPreview = trimTime !== null;
  const [caption, setCaption] = useState("");
  const [layout, setLayout] = useState<Design["layout"]>(layouts[0]);
  const [intro, setIntro] = useState(true);
  const [requestedIntro, setIntroSeconds] = useState(introDuration);
  const [countLength, setCountLength] = useState(2);
  const { introMax, introSeconds, introTime, countMax, countSeconds } =
    animationTiming(duration, intro, requestedIntro, countLength);

  const [startColor, setStartColor] = useState<string>(palettes[0][1]);
  const [accent, setAccent] = useState<string>(palettes[0][2]);
  const [graph, setGraph] = useState(false);
  const [details, setDetails] = useState(false);
  const [styles, setStyles] = useState<
    Partial<Record<Design["layout"]["id"], PnlStyle>>
  >({});
  const style = useMemo(
    () => styles[layout.id] ?? defaultStyle(layout),
    [layout, styles],
  );
  const customFonts = useLocalFonts();
  const drag = useRef<{
    id: number;
    left: number;
    top: number;
    x: number;
    y: number;
    dx: number;
    dy: number;
  } | null>(null);
  const [shade, setShade] = useState(45);
  const [song, setSong] = useState<MediaFile | null>(null);
  const extraction = useRef<AbortController | null>(null);
  const [percent, setPercent] = useState<number | null>(null);
  const extracting = percent !== null;
  const [songLength, setSongLength] = useState(0);
  const [songStart, setSongStart] = useState(0);
  const [edits, setEdits] = useState<MusicPiece[] | null>(null);
  const [activeSong, setActiveSong] = useState<number | null>(null);
  const videoPicker = useRef<HTMLInputElement>(null);
  const songPicker = useRef<HTMLInputElement>(null);
  const pieces = useMemo(
    () =>
      song && songLength > 0
        ? (edits ?? [{ at: 0, offset: songStart, span: duration }])
        : [],
    [song, songLength, edits, songStart, duration],
  );
  const windows = useMemo(
    () => musicWindows(pieces, songLength, duration),
    [pieces, songLength, duration],
  );
  const lastEdit = edits?.at(-1);
  const musicEnd = snapTime(
    lastEdit ? lastEdit.at + lastEdit.span : songLength - songStart,
  );
  const [clipVolume, setClipVolume, restoreClip] = useVolume(80);
  const [songVolume, setSongVolume, restoreSong] = useVolume(50);
  const mixer = useRef<ReturnType<typeof createMixer> | null>(null);
  const music = useRef<HTMLAudioElement>(null);
  const [clipEnabled, setClipEnabled] = useState(true);

  const [playing, setPlaying] = useState(true);
  const [clock, setClock] = useState(0);
  const [error, setError] = useState("");
  const [compatibility, setCompatibility] = useState("");
  const [recording, setRecording] = useState(false);
  const [result, setResult] = useState("");
  const [resultSound, setResultSound] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const elapsed = useRef(0),
    job = useRef<AbortController | null>(null);
  const reposition = useRef(false);
  const lastSync = useRef(
    new WeakMap<HTMLMediaElement, { target: number; adjusted: number }>(),
  );
  const useClipAudio =
    custom && clipEnabled && clipVolume > 0 && clips.some((c) => !c.muted);
  const useMusic = !!song && songVolume > 0 && windows.length > 0;
  const withAudio = useClipAudio || useMusic;
  const sound = audioLabel(useClipAudio, useMusic);
  const ready = (!custom || loaded) && (!song || songLength > 0);
  const [outputWidth, outputHeight] = exportSizes[ratio];
  const quality =
    outputWidth + " × " + outputHeight + " · " + fps + " fps · MP4";
  const design = useMemo(
    () =>
      recap && {
        recap,
        caption,
        accent,
        graph,
        details,
        style,
        shade,
        background,
        layout,
        intro,
        introSeconds,
        countSeconds,
        transition,
        fades,
        startColor,
      },
    [
      recap,
      caption,
      accent,
      graph,
      details,
      style,
      shade,
      background,
      layout,
      intro,
      introSeconds,
      countSeconds,
      transition,
      fades,
      startColor,
    ],
  );
  // Keep the thumbnails stable while dragging the overlay.
  const sampleDesign = useMemo(
    () => recap && { recap, accent, startColor },
    [recap, accent, startColor],
  );
  const [width, height] = formats[ratio];
  const unit = Math.min(width, height) / 720;
  const bounds = placement(width / unit, height / unit, layout, style);
  const font = amountFont(style, layout.size);
  function updateStyle(patch: Partial<PnlStyle>) {
    setStyles((prev) => ({
      ...prev,
      [layout.id]: { ...(prev[layout.id] ?? defaultStyle(layout)), ...patch },
    }));
    if (!patch.entrance && (trimPreview || elapsed.current < introTime + 0.35))
      seek(introTime + countSeconds + 0.25);
  }
  function startDrag(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!ready || recording || result || !event.isPrimary || event.button !== 0)
      return;
    const target = event.currentTarget;
    const box = target.getBoundingClientRect();
    const pixels = Math.min(box.width, box.height) / 720;
    target.setPointerCapture(event.pointerId);
    drag.current = {
      id: event.pointerId,
      left: event.clientX,
      top: event.clientY,
      x: style.x,
      y: style.y,
      dx: bounds.limitX * pixels,
      dy: bounds.limitY * pixels,
    };
    setPlaying(false);
    if (trimPreview || elapsed.current < introTime + 0.35)
      seek(introTime + countSeconds + 0.25);
  }
  function movePnl(event: React.PointerEvent<HTMLCanvasElement>) {
    const d = drag.current;
    if (!d || d.id !== event.pointerId || recording) return;
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    updateStyle({
      x: clamp(d.x + (event.clientX - d.left) / d.dx),
      y: clamp(d.y + (event.clientY - d.top) / d.dy),
    });
  }

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    function interrupt() {
      if (document.hidden && job.current) {
        job.current.abort();
        setError("Ekspor terhenti. Biarkan tab ini terbuka selama ekspor.");
      }
    }
    document.addEventListener("visibilitychange", interrupt);
    return () => {
      document.removeEventListener("visibilitychange", interrupt);
      extraction.current?.abort();
      job.current?.abort();
      job.current = null;
      mixer.current?.close();
      mixer.current = null;
      node.close();
    };
  }, []);
  useEffect(() => {
    const live = urls.current;
    return () => {
      for (const url of live) URL.revokeObjectURL(url);
      live.clear();
    };
  }, []);
  function addClips(files: File[]) {
    if (!files.length) return;
    const added = files.map((file) => {
      const url = URL.createObjectURL(file);
      urls.current.add(url);
      return {
        file,
        url,
        length: 0,
        offset: 0,
        end: 0,
        framing: defaultFraming,
        muted: !!song?.extracted,
      };
    });
    setError("");
    if (!prepareAudio()) setClipEnabled(false);
    setActiveSong(null);
    setSelected(clips.length);
    setClips([...clips, ...added]);
    setBackground("video");
    setPlaying(true);
    seek(0);
  }
  function attachSong(next: File, extracted = false, at = 0, span?: number) {
    seek(at);
    setSongLength(0);
    setSongStart(0);
    setEdits(span !== undefined ? [{ at, offset: 0, span }] : null);
    setActiveSong(0);
    setSongVolume(songVolume || 50);
    setSong({
      file: next,
      url: URL.createObjectURL(next),
      name: next.name,
      extracted,
    });
    setPlaying(true);
  }

  async function separate(source: File, clip?: Clip) {
    if (extraction.current || job.current) return;
    if (
      song &&
      !window.confirm(
        "Ganti trek musik dan potongannya dengan audio dari video ini?",
      )
    )
      return;
    if (!prepareAudio()) return;
    const controller = new AbortController();
    extraction.current = controller;
    const { signal } = controller;
    setPlaying(false);
    setError("");
    setPercent(0);
    try {
      const { extractAudio } = await import("./extractAudio");
      signal.throwIfAborted();
      const trim = clip ? { start: clip.offset, end: clip.end } : undefined;
      const wav = await extractAudio(source, trim, signal, setPercent);
      signal.throwIfAborted();
      if (clip) patch(selected, { muted: true });
      else if (clips.length) setClipEnabled(false);
      const start = (once[selected]?.start ?? 0) / fps;
      if (clip && clips.length > 1 && start < duration) {
        attachSong(wav, true, start, clip.end - clip.offset);
      } else attachSong(wav, true);
    } catch (error) {
      if (!signal.aborted)
        setError(
          error instanceof Error
            ? error.message
            : "Audio gagal dipisahkan. Coba video lain.",
        );
    } finally {
      extraction.current = null;
      setPercent(null);
    }
  }

  function patch(index: number, changes: Partial<Clip>) {
    setClips((prev) =>
      prev.map((c, i) => (i === index ? { ...c, ...changes } : c)),
    );
  }
  function splitClip(index: number, point: number) {
    const clip = clips[index];
    const url = URL.createObjectURL(clip.file);
    urls.current.add(url);
    const next = clips.slice();
    const right = { ...clip, url, offset: point, cutFrom: clip.url };
    next.splice(index, 1, { ...clip, end: point }, right);
    if (next[index + 2]?.cutFrom === clip.url)
      next[index + 2] = { ...next[index + 2], cutFrom: url };
    if (clips.length === 1 && manual === null) setManual(duration);
    setSelected(index + 1);
    setClips(next);
  }
  function move(from: number, to: number) {
    if (from === to || !clips[from] || !clips[to]) return;
    const next = clips.slice();
    next.splice(to, 0, ...next.splice(from, 1));
    setClips(next);
    setSelected(to);
    setActiveSong(null);
    seek(0);
  }
  function remove(index: number) {
    const next = clips.filter((_, i) => i !== index);
    const url = clips[index].url;
    URL.revokeObjectURL(url);
    urls.current.delete(url);
    if (auto && song?.extracted) setManual(duration);
    setClips(next);
    setSelected(
      Math.max(
        0,
        index === selected
          ? Math.min(index, next.length - 1)
          : next.indexOf(file),
      ),
    );
    if (!next.length) setBackground("glow");
    setError("");
    seek(0);
  }
  function selectClip(index: number) {
    setActiveSong(null);
    setSelected(index);
    setPlaying(false);
    seek(0);
    setTrimTime(clips[index].offset);
  }
  useEffect(
    () => () => {
      if (result) URL.revokeObjectURL(result);
    },
    [result],
  );

  useEffect(
    () => () => {
      if (song) URL.revokeObjectURL(song.url);
    },
    [song],
  );

  function prepareAudio() {
    try {
      mixer.current ??= createMixer();
      void mixer.current
        .resume()
        .catch(() =>
          setError("Tekan Putar pratinjau untuk mengaktifkan audio."),
        );
      return true;
    } catch {
      setError("Audio belum tersedia di browser ini. Coba Chrome atau Edge.");
      return false;
    }
  }

  useEffect(() => {
    const graph = mixer.current;
    if (!graph) return;
    graph.sync(Array.from(videos.current?.querySelectorAll("video") ?? []));
    graph.music.attach(music.current);
  }, [clips, song]);

  useEffect(() => {
    mixer.current?.music.volume(songVolume);
  }, [songVolume, song, clips]);

  function seek(time: number) {
    reposition.current = true;
    setTrimTime(null);
    elapsed.current = time;
    setClock(time);
  }

  function trim(
    start: number,
    stop: number,
    showEnd = false,
    index = selected,
  ) {
    patch(index, { offset: start, end: stop });
    setActiveSong(null);
    setSelected(index);
    setPlaying(false);
    const next = sequence(
      clips.map((c, i) =>
        i === index ? { ...c, offset: start, end: stop } : c,
      ),
      overlap,
    );
    const boundary = showEnd ? next[index].stop : next[index].start;
    seek(Math.min(auto ? fitDuration(next) : duration, boundary / fps));
    setTrimTime(showEnd ? Math.max(start, stop - 1 / fps) : start);
  }
  function playFrom(time: number) {
    if (withAudio) prepareAudio();
    seek(time);
    setPlaying(true);
  }
  function replay() {
    playFrom(0);
  }

  const paintPreview = useEffectEvent(() => {
    if (!canvas.current || !design) return;
    const media = videos.current?.querySelectorAll("video");
    if (custom && trimPreview && media?.[selected])
      return drawClipPreview(canvas.current, design, media[selected], framing);
    const frame = Math.min(
      Math.round(duration * fps) - 1,
      elapsed.current * fps,
    );
    const layers = media
      ? layersAt(parts, frame).map(({ part, mix }) => ({
          video: media[part.index],
          mix,
          framing: clips[part.index].framing,
        }))
      : [];
    // Keep the last frame while the browser decodes a new seek target.
    if (layers.some(({ video }) => video.readyState < 2)) return;
    drawFrame(canvas.current, design, elapsed.current, layers);
  });
  useEffect(() => {
    if (!recording && !result && ready) paintPreview();
  }, [design, ratio, recording, result, ready, trimTime]);
  useEffect(() => {
    if (!ready || recording || result) return;
    let active = true;
    void document.fonts
      .load(font, "0123456789")
      .then(() => {
        if (active) paintPreview();
      })
      .catch(() => {
        if (active) setError("Font gagal dimuat. Coba pilih font lain.");
      });
    return () => {
      active = false;
    };
  }, [font, ready, recording, result]);

  // Keep one transport alive during edits. Gain, crop and fade changes should
  // never cause pause()/play() or a fresh seek on either soundtrack.
  const updatePreview = useEffectEvent(
    (delta: number, play: (media: HTMLMediaElement) => void) => {
      const jump = reposition.current;
      reposition.current = false;
      let time = elapsed.current + (jump ? 0 : delta);
      if (playing && time >= duration) time %= duration;
      time = Math.min(time, duration);
      let followed = false;
      function syncMedia(media: HTMLMediaElement, target: number) {
        const drift = media.currentTime - target;
        const now = performance.now();
        const previous = lastSync.current.get(media);
        let adjusted = previous?.adjusted ?? -Infinity;
        const cut =
          previous && Math.abs(target - previous.target - delta) > 0.025;
        if (jump || cut || !playing || media.paused || media.ended) {
          if (Math.abs(drift) > 0.002) {
            positionMedia(media, target);
            adjusted = now;
          }
        } else if (!media.seeking && media.readyState >= 2) {
          if (Math.abs(drift) > 0.25 && now - adjusted > 1000) {
            positionMedia(media, target);
            adjusted = now;
          } else if (!followed) {
            time = Math.min(duration, followMedia(time, drift, delta));
            followed = true;
          }
        }
        lastSync.current.set(media, { target, adjusted });
        if (playing && media.paused) play(media);
      }
      const audio = music.current;
      if (audio) {
        const part =
          useMusic &&
          playing &&
          windows.find((w) => time >= w.at && time < w.at + w.span);
        if (part) syncMedia(audio, part.offset + time - part.at);
        else if (!audio.paused) audio.pause();
      }
      const frame = Math.min(Math.round(duration * fps) - 1, time * fps);
      const layers = layersAt(parts, frame);
      videos.current?.querySelectorAll("video").forEach((video, index) => {
        const layer = layers.find((x) => x.part.index === index);
        const clip = clips[index];
        mixer.current?.level(
          video,
          useClipAudio && !clip.muted && playing && layer
            ? clipVolume * layer.gain
            : 0,
        );
        if (trimTime !== null || !layer) {
          if (!video.paused) video.pause();
          const next =
            trimTime !== null && index === selected ? trimTime : clip.offset;
          if (
            (jump || !video.seeking) &&
            Math.abs(video.currentTime - next) > 0.002
          )
            positionMedia(video, next);
          return;
        }
        syncMedia(video, clip.offset + layer.time);
      });
      mixer.current?.fade(edgeLevel(fades, time, "audio"));
      const changed =
        Math.floor(time * 10) !== Math.floor(elapsed.current * 10);
      elapsed.current = time;
      if (changed) setClock(time);
      paintPreview();
    },
  );

  const hasRecap = !!recap;
  const previewActive = hasRecap && !recording && !result && ready;
  const pausedTime = playing ? 0 : clock;
  useEffect(() => {
    if (!previewActive || playing) return;
    const container = videos.current;
    const repaint = () => paintPreview();
    container?.addEventListener("seeked", repaint, true);
    updatePreview(0, () => {});
    return () => container?.removeEventListener("seeked", repaint, true);
  }, [
    previewActive,
    playing,
    pausedTime,
    parts,
    windows,
    selected,
    trimTime,
    fades,
  ]);

  useEffect(() => {
    if (!previewActive || !playing) return;
    let active = true;
    let token = 0;
    let last = performance.now();
    let lastFrame = -1;
    const start = last;
    function play(media: HTMLMediaElement) {
      void media.play().catch((err) => {
        if (!active || err.name === "AbortError") return;
        setPlaying(false);
        setError(
          "Tekan Putar pratinjau untuk mencoba lagi atau pilih file lain.",
        );
      });
    }
    function tick(now: number) {
      const frame = Math.floor(((now - start) * fps) / 1000);
      if (frame > lastFrame) {
        lastFrame = frame;
        updatePreview(Math.max(0, now - last) / 1000, play);
        last = now;
      }
      token = requestAnimationFrame(tick);
    }
    updatePreview(0, play);
    token = requestAnimationFrame(tick);
    const container = videos.current;
    return () => {
      active = false;
      cancelAnimationFrame(token);
      container?.querySelectorAll("video").forEach((v) => v.pause());
    };
  }, [previewActive, playing]);
  useEffect(() => {
    const audio = music.current;
    if (!playing || !previewActive || !audio) return;
    return () => audio.pause();
  }, [previewActive, playing, song]);
  async function exportClip() {
    const target = canvas.current;
    if (!target || !design || !ready || job.current || extraction.current)
      return;
    const controller = new AbortController();
    job.current = controller;
    setCompatibility("");
    setRecording(true);
    setPlaying(false);
    setError("");
    seek(0);
    videos.current?.querySelectorAll("video").forEach((v) => v.pause());
    music.current?.pause();
    try {
      const [{ recordVideo }] = await Promise.all([
        import("./record"),
        document.fonts.load(font, "0123456789"),
      ]);
      controller.signal.throwIfAborted();
      const { blob, hasAudio } = await recordVideo({
        design,
        ratio,
        duration,
        signal: controller.signal,
        clips: custom ? clips : [],
        previews: Array.from(videos.current?.querySelectorAll("video") ?? []),
        onCompatibility: setCompatibility,
        parts,
        clipVolume: useClipAudio ? clipVolume : 0,
        music:
          useMusic && song
            ? {
                file: song.file,
                length: songLength,
                offset: songStart,
                windows,
                volume: songVolume,
              }
            : null,
        progress: (time, frame) => {
          if (controller.signal.aborted) return;
          target
            .getContext("2d")
            ?.drawImage(frame, 0, 0, target.width, target.height);
          setClock(time);
        },
      });
      if (!controller.signal.aborted) {
        setResultSound(hasAudio ? sound : "Tanpa audio");
        setResult(URL.createObjectURL(blob));
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        console.warn("Video export failed", failure);
        setError(
          failure instanceof Error &&
            /^(Perangkat|Klip|Ada frame|Jumlah frame|Musik|Format audio)/.test(
              failure.message,
            )
            ? failure.message
            : "Ekspor MP4 gagal. Coba lagi di Chrome atau Edge dengan tab tetap terbuka.",
        );
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setRecording(false);
        seek(0);
      }
    }
  }
  function close() {
    if (recording) job.current?.abort();
    else onClose();
  }
  return (
    <dialog
      ref={dialog}
      className="fj-video"
      aria-labelledby="video-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id="video-title">
          <Film size={19} /> Editor video
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={recording ? "Batalkan ekspor" : "Tutup editor video"}
        >
          <X size={19} />
        </button>
      </header>
      {!recap ? (
        <p className="fv-empty">
          Belum ada trade tertutup. Pilih akun atau filter jurnal lain untuk
          membuat video.
        </p>
      ) : (
        <div
          className={"fv-body" + (!result && !recording ? " fv-editing" : "")}
        >
          <div className="fv-monitor">
            <div className="fv-stage">
              <canvas
                ref={canvas}
                width={width}
                height={height}
                hidden={!!result}
                style={{
                  cursor: recording ? "default" : "move",
                  touchAction: "none",
                }}
                onPointerDown={startDrag}
                onPointerMove={movePnl}
                onLostPointerCapture={(e) => {
                  if (drag.current?.id === e.pointerId) drag.current = null;
                }}
                aria-label={"Pratinjau " + recap.kind + " " + recap.amount}
              />
              {result && (
                <video
                  controls
                  playsInline
                  src={result}
                  aria-label="Hasil ekspor"
                />
              )}
            </div>
            <div hidden ref={videos}>
              {clips.map((c, i) => (
                <video
                  key={c.url}
                  src={c.url}
                  playsInline
                  muted={!useClipAudio || c.muted}
                  preload="auto"
                  onLoadedData={(e) => {
                    const v = e.currentTarget;
                    if (
                      !v.videoWidth ||
                      !Number.isFinite(v.duration) ||
                      v.duration <= 0
                    ) {
                      patch(i, { length: -1 });
                      return;
                    }
                    if (c.length === 0)
                      patch(i, { length: v.duration, end: v.duration });
                  }}
                  onError={() => {
                    job.current?.abort();
                    patch(i, { length: -1 });
                    setError(
                      "Klip tidak bisa diputar di browser ini. Jika MP4 memakai HEVC/H.265, gunakan salinan H.264 dengan audio AAC.",
                    );
                  }}
                />
              ))}
            </div>
            {song && (
              <audio
                key={song.url}
                ref={music}
                src={song.url}
                preload="auto"
                loop
                onLoadedData={(e) => {
                  const seconds = e.currentTarget.duration;
                  if (Number.isFinite(seconds) && seconds > 0)
                    setSongLength(seconds);
                  else {
                    setSong(null);
                    setActiveSong(null);
                    setError("Durasi musik tidak terbaca. Pilih file lain.");
                  }
                }}
                onError={() => {
                  job.current?.abort();
                  setSong(null);
                  setActiveSong(null);
                  setSongLength(0);
                  setError(
                    "Musik tidak bisa dibaca. Coba MP3, WAV, atau M4A lain.",
                  );
                }}
              />
            )}
            {!result && (
              <div className="fv-transport">
                <button
                  disabled={recording || !ready}
                  aria-label={playing ? "Jeda pratinjau" : "Putar pratinjau"}
                  onClick={() => {
                    if (!playing && withAudio) prepareAudio();
                    setTrimTime(null);
                    setPlaying(!playing);
                  }}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <button
                  disabled={recording || !ready}
                  aria-label="Ulangi pratinjau"
                  onClick={replay}
                >
                  <RotateCcw />
                </button>
                {recording ? (
                  <progress value={clock} max={duration} />
                ) : (
                  <input
                    type="range"
                    aria-label="Posisi pratinjau"
                    min={0}
                    max={duration}
                    step={0.01}
                    value={clock}
                    onChange={(e) => {
                      const t = +e.target.value;
                      setPlaying(false);
                      seek(t);
                    }}
                  />
                )}

                <span>
                  {clock.toFixed(1)} / {+duration.toFixed(2)}s
                </span>
              </div>
            )}
          </div>
          {!result && !recording && (
            <div style={{ display: "contents" }} inert={extracting}>
              <TrackEditor
                clips={custom ? clips : []}
                once={custom ? once : []}
                duration={duration}
                clock={clock}
                playing={playing}
                selected={selected}
                select={setSelected}
                activeSong={activeSong}
                selectSong={setActiveSong}
                pieces={pieces}
                song={song?.file}
                length={songLength}
                setPieces={(items) => {
                  if (!items.length) {
                    setSong(null);
                    setSongStart(0);
                    setSongLength(0);
                    setEdits(null);
                    setActiveSong(null);
                  } else setEdits(items);
                }}
                seek={(time) => {
                  setPlaying(false);
                  seek(time);
                }}
                move={move}
                trim={(index, start, end, showEnd) =>
                  trim(start, end, showEnd, index)
                }
                split={splitClip}
                remove={remove}
                addVideo={() => videoPicker.current?.click()}
                addSong={() => songPicker.current?.click()}
              />
            </div>
          )}
          <section className="fv-controls">
            {result ? (
              <div className="fv-done">
                <h3>Video siap</h3>
                <p>
                  {quality} · {+duration.toFixed(2)} detik · {resultSound}
                </p>
                <a
                  className="fv-export"
                  href={result}
                  download={
                    "FrontJournal-" +
                    new Date().toISOString().slice(0, 10) +
                    ".mp4"
                  }
                >
                  <Download size={17} /> Unduh video
                </a>
                <button
                  onClick={() => {
                    setResult("");
                    setPlaying(true);
                  }}
                >
                  Kembali mengedit
                </button>
              </div>
            ) : (
              <>
                <fieldset disabled={recording || extracting}>
                  <h3>Hasil jurnal</h3>
                  <div className="fv-row">
                    {Object.entries({
                      day: "Harian",
                      trade: "Satu trade",
                      all: "Semua",
                    }).map(([key, label]) => (
                      <button
                        key={key}
                        aria-pressed={source === key}
                        onClick={() => {
                          if (source !== key) {
                            setSource(key);
                            seek(0);
                          }
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {source === "day" && (
                    <select
                      aria-label="Hari trading New York"
                      value={day}
                      onChange={(e) => {
                        setDay(e.target.value);
                        seek(0);
                      }}
                    >
                      {[...sources.days].map(([date, rows]) => (
                        <option key={date} value={date}>
                          {date} · {rows.length} trade ·{" "}
                          {formatUsd(
                            rows.reduce(
                              (s, t) => s + Math.round(t.netPnl * 100),
                              0,
                            ) / 100,
                            true,
                          )}
                        </option>
                      ))}
                    </select>
                  )}
                  {source === "trade" && (
                    <select
                      aria-label="Pilih trade"
                      value={id}
                      onChange={(e) => {
                        setId(e.target.value);
                        seek(0);
                      }}
                    >
                      {sources.options.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <p>
                    Trade tertutup sesuai pilihan akun dan filter jurnal.
                    Tanggal mengikuti waktu entry New York.
                  </p>
                  <section
                    className="fv-duration"
                    aria-label="Pengaturan durasi"
                  >
                    <div className="fv-intro">
                      <label htmlFor="fv-length">Durasi video</label>
                      <div className="fv-length">
                        <button
                          type="button"
                          aria-label="Kurangi satu detik"
                          disabled={duration <= 1}
                          onClick={() =>
                            changeDuration(Math.max(1, snapTime(duration - 1)))
                          }
                        >
                          −
                        </button>
                        <input
                          type="text"
                          inputMode="decimal"
                          id="fv-length"
                          aria-describedby="fv-duration-tip"
                          aria-invalid={invalidDuration}
                          value={draft ?? String(+duration.toFixed(2))}
                          onFocus={(e) => e.currentTarget.select()}
                          onChange={(e) => {
                            const value = e.target.value;
                            const seconds = parseDuration(value);
                            setDraft(value);
                            if (seconds !== null) {
                              setManual(seconds);
                              seek(0);
                            }
                          }}
                          onBlur={() => {
                            if (!invalidDuration) setDraft(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !invalidDuration)
                              e.currentTarget.blur();
                            if (e.key === "Escape") {
                              e.preventDefault();
                              e.stopPropagation();
                              setDraft(null);
                              e.currentTarget.blur();
                            }
                          }}
                        />
                        <span>dtk</span>
                        <button
                          type="button"
                          aria-label="Tambah satu detik"
                          disabled={duration >= maxDuration}
                          onClick={() =>
                            changeDuration(
                              Math.min(maxDuration, snapTime(duration + 1)),
                            )
                          }
                        >
                          +
                        </button>
                      </div>
                    </div>
                    <div className="fv-row">
                      {[5, 10, 15, 30, 60].map((n) => (
                        <button
                          type="button"
                          key={n}
                          aria-pressed={
                            !invalidDuration && !auto && duration === n
                          }
                          onClick={() => changeDuration(n)}
                        >
                          {n} dtk
                        </button>
                      ))}
                    </div>
                    {((custom && loaded) || (song && musicEnd > 0)) && (
                      <div className="fv-row">
                        {custom && loaded && (
                          <button
                            type="button"
                            aria-pressed={auto}
                            onClick={() => changeDuration("clips")}
                          >
                            Ikuti klip · {+fitDuration(once).toFixed(2)} dtk
                          </button>
                        )}
                        {song && musicEnd >= 1 && musicEnd <= maxDuration && (
                          <button
                            type="button"
                            onClick={() => changeDuration(musicEnd)}
                          >
                            Samakan musik · {+musicEnd.toFixed(2)} dtk
                          </button>
                        )}
                      </div>
                    )}
                    <p
                      id="fv-duration-tip"
                      role={invalidDuration ? "alert" : undefined}
                    >
                      {invalidDuration
                        ? "Masukkan 1–300 detik, misalnya 12,5 atau 1:30."
                        : auto
                          ? "Durasi mengikuti potongan dan transisi klip. Ketik angka untuk mengatur sendiri."
                          : "Ketik detik atau menit:detik, misalnya 12,5 atau 1:30. Maks. 5 menit."}
                    </p>
                    {duration > 60 && (
                      <p>
                        Ekspor panjang membutuhkan lebih banyak memori. Biarkan
                        tab tetap terbuka.
                      </p>
                    )}
                  </section>
                  <section
                    className="fv-timing fv-fades"
                    aria-label="Fade awal dan akhir"
                  >
                    <div className="fv-intro">
                      <h3>Fade awal & akhir</h3>
                      <select
                        aria-label="Terapkan fade pada"
                        value={fadeTarget}
                        onChange={(event) =>
                          setFadeTarget(event.target.value as FadeTarget)
                        }
                      >
                        <option value="both">Video + audio</option>
                        <option value="video">Video saja</option>
                        <option value="audio">Audio saja</option>
                      </select>
                    </div>
                    {(
                      [
                        ["Fade in", fades.start, setFadeIn],
                        ["Fade out", fades.end, setFadeOut],
                      ] as const
                    ).map(([name, seconds, change]) => (
                      <label key={name}>
                        {name}
                        <input
                          type="range"
                          aria-label={name}
                          min={0}
                          max={fadeLimit}
                          step={0.1}
                          value={seconds}
                          aria-valuetext={
                            seconds ? seconds.toFixed(1) + " detik" : "Mati"
                          }
                          onChange={(event) =>
                            change(event.target.valueAsNumber)
                          }
                        />
                        <output>
                          {seconds ? seconds.toFixed(1) + " dtk" : "Mati"}
                        </output>
                      </label>
                    ))}
                    <div className="fv-row">
                      <button type="button" onClick={replay} disabled={!ready}>
                        <Play size={12} /> Coba awal
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          playFrom(Math.max(0, duration - fades.end - 1))
                        }
                        disabled={!ready}
                      >
                        <Play size={12} /> Coba akhir
                      </button>
                    </div>
                  </section>
                  <h3>Gaya angka P&L</h3>
                  <div
                    role="group"
                    aria-label="Template video"
                    className="fv-layouts"
                  >
                    {layouts.map((option) => (
                      <button
                        type="button"
                        key={option.id}
                        aria-pressed={layout.id === option.id}
                        onClick={() => {
                          setLayout(option);
                          seek(
                            playing
                              ? introTime
                              : introTime + countSeconds + 0.25,
                          );
                        }}
                      >
                        {sampleDesign && (
                          <TemplateSample
                            design={sampleDesign}
                            layout={option}
                          />
                        )}
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <div className="fv-data">
                    <label>
                      <input
                        type="checkbox"
                        checked={details}
                        onChange={(e) => setDetails(e.target.checked)}
                      />
                      Detail trade
                    </label>
                    {recap.curve.length > 2 && (
                      <label>
                        <input
                          type="checkbox"
                          checked={graph}
                          onChange={(e) => setGraph(e.target.checked)}
                        />
                        Grafik P&L
                      </label>
                    )}
                  </div>
                  <PnlControls
                    key={layout.id}
                    style={style}
                    maxScale={bounds.maxScale}
                    change={updateStyle}
                    replay={replay}
                    reset={() => updateStyle(defaultStyle(layout))}
                    custom={customFonts}
                  />
                  <div className="fv-intro">
                    <label>
                      <input
                        type="checkbox"
                        checked={intro}
                        onChange={(e) => {
                          setIntro(e.target.checked);
                          replay();
                        }}
                      />
                      Intro Matrix
                    </label>
                    <button
                      type="button"
                      onClick={replay}
                      aria-label="Putar dari awal"
                    >
                      <RotateCcw size={13} />
                      Putar
                    </button>
                  </div>
                  <div className="fv-timing">
                    {intro && (
                      <label>
                        Durasi intro
                        <input
                          type="range"
                          aria-label="Durasi intro"
                          min={Math.min(0.5, introMax)}
                          max={introMax}
                          step={0.1}
                          value={introSeconds}
                          onChange={(e) => {
                            setIntroSeconds(+e.target.value);
                            seek(0);
                          }}
                        />
                        <output>{introSeconds.toFixed(1)} dtk</output>
                      </label>
                    )}
                    <label>
                      Animasi P&L
                      <input
                        type="range"
                        aria-label="Durasi animasi P&L"
                        min={Math.min(1, countMax)}
                        max={countMax}
                        step={0.1}
                        value={countSeconds}
                        onChange={(e) => {
                          setCountLength(+e.target.value);
                          seek(introTime);
                        }}
                      />
                      <output>{countSeconds.toFixed(1)} dtk</output>
                    </label>
                  </div>
                  <h3>Gradasi warna</h3>
                  <div
                    className="fv-palette"
                    role="group"
                    aria-label="Gradasi warna"
                  >
                    {palettes.map(([name, a, b]) => (
                      <button
                        key={name}
                        type="button"
                        title={name}
                        aria-label={"Gradasi " + name}
                        aria-pressed={startColor === a && accent === b}
                        onClick={() => {
                          setStartColor(a);
                          setAccent(b);
                        }}
                      >
                        <span
                          style={{
                            background:
                              "linear-gradient(110deg," + a + "," + b + ")",
                          }}
                        />
                      </button>
                    ))}
                  </div>
                  <div className="fv-colors">
                    <label>
                      Awal
                      <input
                        type="color"
                        aria-label="Warna awal"
                        value={startColor}
                        onChange={(e) => setStartColor(e.target.value)}
                      />
                    </label>
                    <span
                      style={{
                        background:
                          "linear-gradient(90deg," +
                          startColor +
                          "," +
                          accent +
                          ")",
                      }}
                    />
                    <label>
                      Akhir
                      <input
                        type="color"
                        aria-label="Warna akhir"
                        value={accent}
                        onChange={(e) => setAccent(e.target.value)}
                      />
                    </label>
                  </div>
                  <h3>Latar video</h3>
                  <div className="fv-row">
                    <button
                      aria-pressed={background === "matrix"}
                      title="Gunakan Matrix sepanjang video"
                      onClick={() => {
                        setTrimTime(null);
                        setBackground("matrix");
                        setError("");
                      }}
                    >
                      Matrix
                    </button>
                    <button
                      aria-pressed={background === "glow"}
                      onClick={() => {
                        setTrimTime(null);
                        setBackground("glow");
                        setError("");
                      }}
                    >
                      Glow
                    </button>
                    {file && (
                      <button
                        aria-pressed={custom}
                        onClick={() => setBackground("video")}
                      >
                        Klip
                      </button>
                    )}
                    <label className="fv-file">
                      <Upload size={15} />
                      {file ? "Tambah" : "Pilih video"}
                      <input
                        type="file"
                        ref={videoPicker}
                        accept="video/*"
                        multiple
                        aria-label="Pilih video latar"
                        onChange={(e) => {
                          addClips(Array.from(e.target.files ?? []));
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  {!file && <p>Pilih satu atau beberapa video sekaligus.</p>}
                  {custom && file && (
                    <ClipList
                      clips={clips}
                      selected={selected}
                      select={selectClip}
                      move={move}
                      remove={remove}
                      mute={(i) => patch(i, { muted: !clips[i].muted })}
                      transition={transition}
                      changeTransition={(t) => {
                        setTransition(t);
                        replay();
                      }}
                      fade={fade}
                      changeFade={(v) => {
                        setFade(v);
                        seek(0);
                      }}
                      parts={parts}
                      natural={natural}
                      duration={duration}
                      auto={auto}
                      preview={playFrom}
                      fit={() => changeDuration("clips")}
                      clock={clock}
                    />
                  )}
                  {custom && file && length > 0 && (
                    <>
                      <div className="fv-intro">
                        <h3>Potong & atur klip {selected + 1}</h3>
                        <button
                          type="button"
                          onClick={() => {
                            trim(0, length);
                            patch(selected, { framing: defaultFraming });
                          }}
                        >
                          Reset klip
                        </button>
                      </div>
                      <div className="fv-timing">
                        <label>
                          Mulai
                          <input
                            type="range"
                            aria-label="Mulai klip"
                            min={0}
                            max={Math.max(0, end - 0.2)}
                            step={0.1}
                            value={offset}
                            onChange={(e) => trim(+e.target.value, end)}
                          />
                          <output>{offset.toFixed(1)} dtk</output>
                        </label>
                        <label>
                          Akhir
                          <input
                            type="range"
                            aria-label="Akhir klip"
                            min={Math.min(length, offset + 0.2)}
                            max={length}
                            step={0.1}
                            value={end}
                            onChange={(e) =>
                              trim(offset, +e.target.value, true)
                            }
                          />
                          <output>{end.toFixed(1)} dtk</output>
                        </label>
                        {(["zoom", "panX", "panY"] as const).map((key) => {
                          const label = {
                            zoom: "Zoom",
                            panX: "Geser X",
                            panY: "Geser Y",
                          }[key];
                          return (
                            <label key={key}>
                              {label}
                              <input
                                type="range"
                                aria-label={label}
                                min={key === "zoom" ? 1 : -1}
                                max={key === "zoom" ? 3 : 1}
                                step={0.01}
                                value={framing[key]}
                                onChange={(e) =>
                                  patch(selected, {
                                    framing: {
                                      ...framing,
                                      [key]: +e.target.value,
                                    },
                                  })
                                }
                              />
                              <output>{Math.round(framing[key] * 100)}%</output>
                            </label>
                          );
                        })}
                      </div>
                      <label>
                        Redupkan · {shade}%
                        <input
                          type="range"
                          min={0}
                          max={90}
                          value={shade}
                          onChange={(e) => setShade(+e.target.value)}
                        />
                      </label>
                      {trimPreview && (
                        <button
                          type="button"
                          onClick={() =>
                            playFrom((parts[selected]?.start ?? 0) / fps)
                          }
                        >
                          <Play size={13} />
                          Putar hasil potongan
                        </button>
                      )}
                      <p>
                        Bagian terpilih · {(end - offset).toFixed(1)} dtk.{" "}
                        {clips.length === 1
                          ? "Klip diulang jika lebih pendek dari video."
                          : "Gunakan panah atau seret klip untuk mengurutkan."}
                      </p>
                    </>
                  )}

                  <div className="fv-audio-head">
                    <h3>Audio</h3>
                    <label className="fv-file">
                      <Music2 size={15} />
                      {song ? "Ganti musik" : "Pilih musik"}
                      <input
                        type="file"
                        ref={songPicker}
                        accept="audio/*"
                        aria-label="Pilih musik"
                        onChange={(e) => {
                          const next = e.target.files?.[0];
                          e.target.value = "";
                          if (!next) return;
                          setError("");
                          if (!prepareAudio()) return;
                          attachSong(next);
                        }}
                      />
                    </label>
                  </div>
                  <div className="fv-row fv-extract">
                    {custom && file && (
                      <button
                        type="button"
                        disabled={!loaded}
                        onClick={() => separate(file.file, file)}
                      >
                        <AudioLines size={15} />
                        Pisahkan audio
                      </button>
                    )}
                    <label className="fv-file">
                      <Upload size={14} />
                      {custom ? "Dari video lain" : "Ambil audio dari video"}
                      <input
                        type="file"
                        accept="video/*"
                        aria-label="Ambil audio dari video"
                        onChange={(e) => {
                          const source = e.target.files?.[0];
                          e.target.value = "";
                          if (source) void separate(source);
                        }}
                      />
                    </label>
                  </div>
                  {custom && file && (
                    <p>
                      Pisahkan suara klip {selected + 1} sesuai potongan. Klip
                      ini otomatis dibisukan agar suara tidak dobel.
                    </p>
                  )}
                  {custom && (
                    <>
                      <label className="fv-sound-switch">
                        <input
                          type="checkbox"
                          role="switch"
                          aria-label="Suara asli video"
                          checked={useClipAudio}
                          onChange={(e) => {
                            const on = e.target.checked;
                            if (on && !prepareAudio()) return;
                            if (on && !clipVolume) setClipVolume(restoreClip);
                            if (on && clips.every((c) => c.muted))
                              patch(selected, { muted: false });
                            setClipEnabled(on);
                          }}
                        />
                        Suara asli video{" "}
                        <b>{useClipAudio ? "Aktif" : "Mati"}</b>
                      </label>
                      {clipEnabled && clips.some((c) => !c.muted) && (
                        <Volume
                          label="Suara video"
                          volume={clipVolume}
                          change={setClipVolume}
                          restore={restoreClip}
                        />
                      )}
                    </>
                  )}
                  {song && (
                    <>
                      <div className="fv-song">
                        <span title={song.name}>{song.name}</span>
                        <button
                          type="button"
                          aria-label="Hapus musik"
                          onClick={() => {
                            setSong(null);
                            setEdits(null);
                            setActiveSong(null);
                            setSongStart(0);
                            setSongLength(0);
                            setError("");
                          }}
                        >
                          <X size={15} />
                        </button>
                      </div>
                      {song.extracted && (
                        <div className="fv-wav">
                          <p>
                            Audio tetap ada saat video dihapus. Suara klip baru
                            otomatis mati.
                          </p>
                          <a
                            download={song.name}
                            href={song.url}
                            title="Unduh audio hasil pemisahan sebelum edit timeline"
                          >
                            <Download size={14} />
                            Unduh WAV
                          </a>
                        </div>
                      )}
                      <Volume
                        label="Musik"
                        volume={songVolume}
                        change={setSongVolume}
                        restore={restoreSong}
                      />
                      {songLength > 0 && pieces.length > 0 && (
                        <>
                          <label>
                            Mulai musik ·{" "}
                            {(
                              (pieces[activeSong ?? 0]?.offset ?? 0) %
                              songLength
                            ).toFixed(1)}
                            s
                            <input
                              type="range"
                              aria-label="Mulai musik"
                              min={0}
                              max={Math.max(0, songLength - 0.1)}
                              step={0.1}
                              value={
                                (pieces[activeSong ?? 0]?.offset ?? 0) %
                                songLength
                              }
                              onChange={(e) => {
                                const value = +e.target.value;
                                if (edits)
                                  setEdits(
                                    pieces.map((p, i) =>
                                      i === (activeSong ?? 0)
                                        ? { ...p, offset: value }
                                        : p,
                                    ),
                                  );
                                else setSongStart(value);
                                seek(pieces[activeSong ?? 0]?.at ?? 0);
                              }}
                            />
                          </label>
                          {edits && (
                            <button
                              type="button"
                              onClick={() => {
                                setEdits(null);
                                setActiveSong(0);
                                setSongStart(0);
                                seek(0);
                              }}
                            >
                              Reset potongan musik
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}
                  <p>
                    {song
                      ? "Geser musik di timeline. Jika sumbernya pendek, musik diulang sampai ujung potongan."
                      : custom
                        ? "Atur suara asli klip atau campur dengan musik."
                        : "Tambahkan musik dari perangkatmu."}
                  </p>

                  <h3>Tampilan</h3>
                  <div className="fv-row">
                    {Object.keys(formats).map((f) => (
                      <button
                        key={f}
                        aria-pressed={ratio === f}
                        onClick={() => setRatio(f as keyof typeof formats)}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  <div className="fv-row">
                    <input
                      type="text"
                      aria-label="Caption"
                      placeholder="Caption opsional"
                      maxLength={48}
                      value={caption}
                      onChange={(e) => setCaption(e.target.value)}
                    />
                  </div>
                </fieldset>
                <div className="fv-bottom">
                  {extracting && (
                    <div className="fv-intro">
                      <span role="status">Memisahkan audio · {percent}%</span>
                      <button
                        type="button"
                        onClick={() => extraction.current?.abort()}
                      >
                        Batalkan
                      </button>
                    </div>
                  )}
                  <p>
                    {recording
                      ? compatibility ||
                        "Merender MP4 60 fps. Biarkan tab ini terbuka."
                      : invalidDuration
                        ? "Perbaiki durasi video sebelum ekspor."
                        : quality + " · " + sound + " · Lokal"}
                  </p>
                  {error && <p role="alert">{error}</p>}
                  {recording ? (
                    <button onClick={close}>
                      Batalkan ekspor · {Math.round((clock / duration) * 100)}%
                    </button>
                  ) : (
                    <button
                      className="fv-export"
                      disabled={!ready || extracting || invalidDuration}
                      onClick={exportClip}
                    >
                      <Download size={17} /> Ekspor video MP4
                    </button>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </dialog>
  );
}
