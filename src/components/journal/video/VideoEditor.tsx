"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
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
  introDuration,
  type Design,
} from "./frame";
import { audioLabel, createMixer } from "./audio";
import { clipTime, exportSizes, fps } from "./timeline";
import "./video.css";

function positionMedia(el: HTMLMediaElement | null, time: number) {
  if (el && Number.isFinite(el.duration) && el.duration > 0)
    el.currentTime = time % el.duration;
}

function syncClip(video: HTMLVideoElement | null, time: number) {
  if (!video || video.seeking || !video.duration) return;
  const drift = Math.abs(video.currentTime - (time % video.duration));
  if (Math.min(drift, video.duration - drift) > 0.14)
    positionMedia(video, time);
}

type MediaFile = { url: string; name: string; file: File };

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
  const [duration, setDuration] = useState(8);
  const [caption, setCaption] = useState("");
  const [layout, setLayout] = useState<Design["layout"]>(layouts[0]);
  const [intro, setIntro] = useState(true);
  const [introSeconds, setIntroSeconds] = useState(introDuration);
  const [countLength, setCountLength] = useState(2);
  const introTime = intro ? introSeconds : 0;
  const countMax = Math.round((duration - introTime - 0.6) * 10) / 10;
  const countSeconds = Math.min(countLength, countMax);
  const [framing, setFraming] = useState({ zoom: 1, panX: 0, panY: 0 });
  const [startColor, setStartColor] = useState<string>(palettes[0][1]);
  const [accent, setAccent] = useState<string>(palettes[0][2]);
  const [graph, setGraph] = useState(true);
  const [position, setPosition] = useState(0);
  const [shade, setShade] = useState(45);
  const [background, setBackground] = useState<Design["background"]>("glow");
  const [file, setFile] = useState<MediaFile | null>(null);
  const [song, setSong] = useState<MediaFile | null>(null);
  const [songLength, setSongLength] = useState(0);
  const [songStart, setSongStart] = useState(0);
  const [clipVolume, setClipVolume, restoreClip] = useVolume(80);
  const [songVolume, setSongVolume, restoreSong] = useVolume(50);
  const mixer = useRef<ReturnType<typeof createMixer> | null>(null);
  const music = useRef<HTMLAudioElement>(null);
  const [length, setLength] = useState(0);
  const [offset, setOffset] = useState(0);
  const [trimEnd, setTrimEnd] = useState<number | null>(null);
  const end = trimEnd ?? length;
  const [clipEnabled, setClipEnabled] = useState(true);
  const [trimPreview, setTrimPreview] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [clock, setClock] = useState(0);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [result, setResult] = useState("");
  const [resultSound, setResultSound] = useState("");
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    clip = useRef<HTMLVideoElement>(null);
  const elapsed = useRef(0),
    job = useRef<AbortController | null>(null);
  const custom = background === "video";
  const useClipAudio = custom && clipEnabled && clipVolume > 0;
  const useMusic = !!song && songVolume > 0;
  const withAudio = useClipAudio || useMusic;
  const sound = audioLabel(useClipAudio, useMusic);
  const ready = (!custom || length > 0) && (!useMusic || songLength > 0);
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
        position,
        shade,
        background,
        layout,
        intro,
        introSeconds,
        countSeconds,
        framing,
        startColor,
      },
    [
      recap,
      caption,
      accent,
      graph,
      position,
      shade,
      background,
      layout,
      intro,
      introSeconds,
      countSeconds,
      framing,
      startColor,
    ],
  );
  const [width, height] = formats[ratio];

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
      job.current?.abort();
      job.current = null;
      mixer.current?.close();
      mixer.current = null;
      node.close();
    };
  }, []);
  useEffect(
    () => () => {
      if (file) URL.revokeObjectURL(file.url);
    },
    [file],
  );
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
    graph.clip.attach(clip.current);
    graph.music.attach(music.current);
  }, [file, song]);

  useEffect(() => {
    mixer.current?.clip.volume(useClipAudio ? clipVolume : 0);
    mixer.current?.music.volume(songVolume);
  }, [useClipAudio, clipVolume, songVolume, file, song]);

  function seek(time: number, start = offset, musicStart = songStart) {
    setTrimPreview(false);
    elapsed.current = time;
    setClock(time);
    positionMedia(clip.current, clipTime(time, start, end));
    positionMedia(music.current, musicStart + time);
  }

  function trim(start: number, stop: number, showEnd = false) {
    setOffset(start);
    setTrimEnd(stop);
    setPlaying(false);
    seek(0, start);
    setTrimPreview(true);
    if (showEnd) positionMedia(clip.current, Math.max(start, stop - 1 / 60));
  }

  function replay() {
    if (withAudio) prepareAudio();
    seek(0);
    setPlaying(true);
  }

  const paintPreview = useEffectEvent(() => {
    if (!canvas.current || !design) return;
    if (trimPreview && custom && clip.current)
      return drawClipPreview(canvas.current, design, clip.current);
    drawFrame(
      canvas.current,
      design,
      elapsed.current,
      custom ? clip.current : null,
    );
  });
  useEffect(() => {
    if (!recording && !result && ready) paintPreview();
  }, [design, ratio, recording, result, ready, trimPreview]);

  const hasRecap = !!recap;
  useEffect(() => {
    const target = canvas.current;
    if (!hasRecap || !target || recording || result || !ready) return;
    const video = custom ? clip.current : null;
    const audio = useMusic ? music.current : null;
    let token = 0,
      last = performance.now(),
      active = true,
      tenth = -1;
    function paint() {
      paintPreview();
    }
    function tick(now: number) {
      // Use the display cadence for the intro and ease back to 30 fps afterward.
      const minInterval = elapsed.current < introTime + 0.4 ? 15 : 30;
      if (now - last < minInterval) {
        token = requestAnimationFrame(tick);
        return;
      }
      elapsed.current += (now - last) / 1000;
      last = now;
      if (elapsed.current >= duration) {
        elapsed.current = 0;
        positionMedia(video, offset);
        positionMedia(audio, songStart);
      }
      if (Math.floor(elapsed.current * 10) !== tenth) {
        tenth = Math.floor(elapsed.current * 10);
        setClock(elapsed.current);
      }
      if (video) {
        const sourceTime = clipTime(elapsed.current, offset, end);
        if (
          !video.seeking &&
          (video.currentTime >= end || video.currentTime < offset)
        )
          positionMedia(video, sourceTime);
        else syncClip(video, sourceTime);
      }
      paint();
      token = requestAnimationFrame(tick);
    }
    paint();
    video?.addEventListener("seeked", paint);
    if (playing) {
      positionMedia(video, clipTime(elapsed.current, offset, end));
      positionMedia(audio, songStart + elapsed.current);
      Promise.all([video?.play(), audio?.play()]).catch(() => {
        if (active) {
          setPlaying(false);
          setError(
            "Tekan Putar pratinjau untuk mencoba lagi atau pilih file lain.",
          );
        }
      });
      token = requestAnimationFrame(tick);
    }
    return () => {
      active = false;
      cancelAnimationFrame(token);
      video?.removeEventListener("seeked", paint);
      video?.pause();
      audio?.pause();
    };
  }, [
    hasRecap,
    custom,
    offset,
    end,
    introTime,
    duration,
    length,
    useMusic,
    songLength,
    songStart,
    ready,
    playing,
    recording,
    result,
  ]);

  async function exportClip() {
    const target = canvas.current;
    if (!target || !design || !ready || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setRecording(true);
    setPlaying(false);
    setError("");
    seek(0);
    clip.current?.pause();
    music.current?.pause();
    try {
      const { recordVideo } = await import("./record");
      controller.signal.throwIfAborted();
      const { blob, hasAudio } = await recordVideo({
        design,
        ratio,
        duration,
        signal: controller.signal,
        clip:
          custom && file
            ? {
                file: file.file,
                length,
                offset,
                end,
                volume: useClipAudio ? clipVolume : 0,
              }
            : null,
        music:
          useMusic && song
            ? {
                file: song.file,
                length: songLength,
                offset: songStart,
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
        <div className="fv-body">
          <div className="fv-monitor">
            <div className="fv-stage">
              <canvas
                ref={canvas}
                width={width}
                height={height}
                hidden={!!result}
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
            {file && (
              <video
                key={file.url}
                hidden
                ref={clip}
                src={file.url}
                playsInline
                muted={!useClipAudio}
                loop
                preload="auto"
                onLoadedData={(e) => {
                  const v = e.currentTarget;
                  if (
                    !v.videoWidth ||
                    !Number.isFinite(v.duration) ||
                    v.duration <= 0
                  ) {
                    setError("Durasi video tidak terbaca. Pilih video lain.");
                    return;
                  }
                  setLength(v.duration);
                }}
                onError={() => {
                  job.current?.abort();
                  setLength(0);
                  setError(
                    "File video tidak bisa dibaca. Coba MP4 atau WebM lain.",
                  );
                }}
              />
            )}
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
                    setError("Durasi musik tidak terbaca. Pilih file lain.");
                  }
                }}
                onError={() => {
                  job.current?.abort();
                  setSong(null);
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
                    setTrimPreview(false);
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
                      if (canvas.current && design)
                        drawFrame(
                          canvas.current,
                          design,
                          t,
                          custom ? clip.current : null,
                        );
                    }}
                  />
                )}

                <span>
                  {clock.toFixed(1)} / {duration}s
                </span>
              </div>
            )}
          </div>
          <section className="fv-controls">
            {result ? (
              <div className="fv-done">
                <h3>Video siap</h3>
                <p>
                  {quality} · {duration} detik · {resultSound}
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
                <fieldset disabled={recording}>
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
                  <h3>Template</h3>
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
                          setPosition(option.position);
                          seek(
                            playing
                              ? introTime
                              : introTime + countSeconds + 0.25,
                          );
                        }}
                      >
                        <span
                          aria-hidden="true"
                          className="fv-sample"
                          data-design={option.id}
                        >
                          <span
                            style={{
                              background:
                                "linear-gradient(105deg," +
                                startColor +
                                "," +
                                accent +
                                ")",
                            }}
                          />
                        </span>
                        {option.label}
                      </button>
                    ))}
                  </div>
                  <label>
                    Posisi P&L
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.01}
                      value={position}
                      onChange={(e) => setPosition(+e.target.value)}
                    />
                  </label>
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
                    <label>
                      Durasi video
                      <select
                        aria-label="Durasi video"
                        value={duration}
                        onChange={(e) => {
                          setDuration(+e.target.value);
                          seek(0);
                        }}
                      >
                        {Array.from({ length: 56 }, (_, i) => i + 5).map(
                          (d) => (
                            <option value={d} key={d}>
                              {d} dtk
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    {intro && (
                      <label>
                        Durasi intro
                        <input
                          type="range"
                          aria-label="Durasi intro"
                          min={0.5}
                          max={3}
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
                        min={1}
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
                        setBackground("matrix");
                        setError("");
                      }}
                    >
                      Matrix
                    </button>
                    <button
                      aria-pressed={background === "glow"}
                      onClick={() => {
                        setTrimPreview(false);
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
                      {file ? "Ganti" : "Pilih video"}
                      <input
                        type="file"
                        accept="video/*"
                        aria-label="Pilih video latar"
                        onChange={(e) => {
                          const next = e.target.files?.[0];
                          e.target.value = "";
                          if (!next) return;
                          setLength(0);
                          setOffset(0);
                          setTrimEnd(null);
                          setFraming({ zoom: 1, panX: 0, panY: 0 });
                          setClipEnabled(true);
                          setError("");
                          if (!prepareAudio()) setClipVolume(0);
                          setBackground("video");
                          setPlaying(true);
                          seek(0);
                          setFile({
                            file: next,
                            url: URL.createObjectURL(next),
                            name: next.name,
                          });
                        }}
                      />
                    </label>
                  </div>
                  {custom && file && (
                    <>
                      <p className="fv-name">
                        {file.name} ·{" "}
                        {length
                          ? length.toFixed(1) + " detik"
                          : "Menunggu video"}
                      </p>
                      <div className="fv-intro">
                        <h3>Potong & atur klip</h3>
                        <button
                          type="button"
                          onClick={() => {
                            trim(0, length);
                            setFraming({ zoom: 1, panX: 0, panY: 0 });
                            setShade(45);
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
                                  setFraming({
                                    ...framing,
                                    [key]: +e.target.value,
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
                        <button type="button" onClick={replay}>
                          <Play size={13} />
                          Putar hasil potongan
                        </button>
                      )}
                      <p>
                        Bagian terpilih · {(end - offset).toFixed(1)} dtk. Klip
                        diulang jika lebih pendek dari video.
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
                        accept="audio/*"
                        aria-label="Pilih musik"
                        onChange={(e) => {
                          const next = e.target.files?.[0];
                          e.target.value = "";
                          if (!next) return;
                          setError("");
                          if (!prepareAudio()) return;
                          seek(0);
                          setSongLength(0);
                          setSongStart(0);
                          setSongVolume(songVolume || 50);
                          setSong({
                            file: next,
                            url: URL.createObjectURL(next),
                            name: next.name,
                          });
                          setPlaying(true);
                        }}
                      />
                    </label>
                  </div>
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
                            setClipEnabled(on);
                          }}
                        />
                        Suara asli video{" "}
                        <b>{useClipAudio ? "Aktif" : "Mati"}</b>
                      </label>
                      {clipEnabled && (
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
                            setSongStart(0);
                            setSongLength(0);
                            setError("");
                          }}
                        >
                          <X size={15} />
                        </button>
                      </div>
                      <Volume
                        label="Musik"
                        volume={songVolume}
                        change={setSongVolume}
                        restore={restoreSong}
                      />
                      {songLength > 0 && (
                        <label>
                          Mulai musik · {songStart.toFixed(1)}s
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0, songLength - 0.1)}
                            step={0.1}
                            value={songStart}
                            onChange={(e) => {
                              setSongStart(+e.target.value);
                              seek(0, offset, +e.target.value);
                            }}
                          />
                        </label>
                      )}
                    </>
                  )}
                  <p>
                    {song
                      ? "Musik yang lebih pendek akan diulang."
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
                  {recap.curve.length > 2 && (
                    <label>
                      <input
                        type="checkbox"
                        checked={graph}
                        onChange={(e) => setGraph(e.target.checked)}
                      />{" "}
                      Grafik P&L kumulatif
                    </label>
                  )}
                </fieldset>
                <div className="fv-bottom">
                  <p>
                    {recording
                      ? "Merender MP4 60 fps. Biarkan tab ini terbuka."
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
                      disabled={!ready}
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
