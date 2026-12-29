"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Download,
  Film,
  Pause,
  Play,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import type { JournalAccount, JournalTrade } from "@/types/journal";
import { formatUsd } from "../formatters";
import { videoRecap, videoSources } from "./recap";
import { drawFrame, formats, type Design } from "./frame";
import { recordingFormat, recordVideo } from "./record";
import "./video.css";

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
  const [accent, setAccent] = useState("#9bcbff");
  const [graph, setGraph] = useState(true);
  const [position, setPosition] = useState(0);
  const [shade, setShade] = useState(45);
  const [background, setBackground] = useState<Design["background"]>("matrix");
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const [length, setLength] = useState(0);
  const [offset, setOffset] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [clock, setClock] = useState(0);
  const [error, setError] = useState("");
  const [recording, setRecording] = useState(false);
  const [result, setResult] = useState("");
  const [mime, setMime] = useState(() => recordingFormat());
  const ext = mime?.includes("mp4") ? "mp4" : "webm";
  const dialog = useRef<HTMLDialogElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    clip = useRef<HTMLVideoElement>(null);
  const elapsed = useRef(0),
    job = useRef<AbortController | null>(null);
  const custom = background === "video";
  const ready = !custom || length > 0;
  const design = useMemo(
    () =>
      recap && { recap, caption, accent, graph, position, shade, background },
    [recap, caption, accent, graph, position, shade, background],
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

  function seek(time: number, start = offset) {
    elapsed.current = time;
    setClock(time);
    if (clip.current && length)
      clip.current.currentTime = (start + time) % length;
  }

  useEffect(() => {
    const target = canvas.current;
    if (!design || !target || recording || result || !ready) return;
    const video = custom ? clip.current : null;
    let token = 0,
      last = performance.now(),
      active = true,
      tenth = -1;
    function paint() {
      if (target && design) drawFrame(target, design, elapsed.current, video);
    }
    function tick(now: number) {
      if (now - last < 30) {
        token = requestAnimationFrame(tick);
        return;
      }
      elapsed.current += (now - last) / 1000;
      last = now;
      if (elapsed.current >= duration) {
        elapsed.current = 0;
        if (video) video.currentTime = offset;
      }
      if (Math.floor(elapsed.current * 10) !== tenth) {
        tenth = Math.floor(elapsed.current * 10);
        setClock(elapsed.current);
      }
      paint();
      token = requestAnimationFrame(tick);
    }
    paint();
    video?.addEventListener("seeked", paint);
    if (playing) {
      video?.play().catch(() => {
        if (active) {
          setPlaying(false);
          setError("Video ini tidak dapat diputar. Coba MP4 atau WebM lain.");
        }
      });
      token = requestAnimationFrame(tick);
    }
    return () => {
      active = false;
      cancelAnimationFrame(token);
      video?.removeEventListener("seeked", paint);
      video?.pause();
    };
  }, [
    design,
    custom,
    offset,
    duration,
    ratio,
    ready,
    playing,
    recording,
    result,
  ]);

  async function exportClip() {
    const target = canvas.current;
    if (!target || !design || !mime || !ready || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setRecording(true);
    setPlaying(false);
    setError("");
    seek(0);
    const video = custom ? clip.current : null;
    try {
      // Allow the preview effect to release the media element before recording.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      if (controller.signal.aborted) return;
      const render = async (type: string) => {
        if (video) {
          seek(0);
          await video.play();
        }
        controller.signal.throwIfAborted();
        let tenth = -1;
        return recordVideo(
          target,
          type,
          duration,
          (t) => {
            drawFrame(target, design, t, video);
            if (Math.floor(t * 10) !== tenth) {
              tenth = Math.floor(t * 10);
              setClock(t);
            }
          },
          controller.signal,
        );
      };
      let blob: Blob;
      try {
        blob = await render(mime);
      } catch (failure) {
        // Some browsers advertise MP4 but cannot start a hardware H.264 encoder.
        const fallback = recordingFormat(true);
        if (controller.signal.aborted || !mime.includes("mp4") || !fallback)
          throw failure;
        setMime(fallback);
        blob = await render(fallback);
      }
      if (!controller.signal.aborted) setResult(URL.createObjectURL(blob));
    } catch (failure) {
      if (!controller.signal.aborted) {
        console.warn("Video export failed", failure);
        setError(
          "Ekspor gagal. Coba klip lain atau browser yang mendukung perekaman video.",
        );
      }
    } finally {
      video?.pause();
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
                muted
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
            {!result && (
              <div className="fv-transport">
                <button
                  disabled={recording || !ready}
                  aria-label={playing ? "Jeda pratinjau" : "Putar pratinjau"}
                  onClick={() => setPlaying(!playing)}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <button
                  disabled={recording || !ready}
                  aria-label="Ulangi pratinjau"
                  onClick={() => {
                    seek(0);
                    setPlaying(true);
                  }}
                >
                  <RotateCcw />
                </button>
                <progress value={clock} max={duration} />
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
                  {width} × {height} · {duration} detik · {ext.toUpperCase()} ·
                  Tanpa audio
                </p>
                <a
                  className="fv-export"
                  href={result}
                  download={
                    "FrontJournal-" +
                    new Date().toISOString().slice(0, 10) +
                    "." +
                    ext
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
                        onClick={() => setSource(key)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {source === "day" && (
                    <select
                      aria-label="Hari trading New York"
                      value={day}
                      onChange={(e) => setDay(e.target.value)}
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
                      onChange={(e) => setId(e.target.value)}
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
                  <h3>Latar video</h3>
                  <div className="fv-row">
                    <button
                      aria-pressed={background === "matrix"}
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
                          setError("");
                          setBackground("video");
                          setPlaying(true);
                          seek(0);
                          setFile({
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
                      <label>
                        Mulai klip · {offset.toFixed(1)}s
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0, length - 0.1)}
                          step={0.1}
                          value={offset}
                          onChange={(e) => {
                            setOffset(+e.target.value);
                            seek(0, +e.target.value);
                          }}
                        />
                      </label>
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
                      <p>Klip mengisi layar dan diulang jika lebih pendek.</p>
                    </>
                  )}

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
                    <select
                      aria-label="Durasi video"
                      value={duration}
                      onChange={(e) => {
                        setDuration(+e.target.value);
                        seek(0);
                      }}
                    >
                      {[5, 8, 10, 15, 30].map((d) => (
                        <option value={d} key={d}>
                          {d} dtk
                        </option>
                      ))}
                    </select>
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
                    <input
                      type="color"
                      aria-label="Warna aksen"
                      value={accent}
                      onChange={(e) => setAccent(e.target.value)}
                    />
                  </div>
                  <label>
                    Posisi P&L
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={position}
                      onChange={(e) => setPosition(+e.target.value)}
                    />
                  </label>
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
                      ? "Biarkan tab ini terbuka sampai selesai."
                      : mime
                        ? width +
                          " × " +
                          height +
                          " · Tanpa audio · Diproses di perangkatmu"
                        : "Browser ini belum mendukung ekspor video."}
                  </p>
                  {error && <p role="alert">{error}</p>}
                  {recording ? (
                    <button onClick={close}>
                      Batalkan ekspor · {Math.round((clock / duration) * 100)}%
                    </button>
                  ) : (
                    <button
                      className="fv-export"
                      disabled={!mime || !ready}
                      onClick={exportClip}
                    >
                      <Download size={17} /> Ekspor video{" "}
                      {mime && ext.toUpperCase()}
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
