import {
  useState,
  useRef,
  useEffect,
  type PointerEvent as ReactPointer,
} from "react";
import {
  Film,
  Music2,
  Plus,
  Scissors,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  clamp,
  cutPoint,
  editClip,
  editMusic,
  fps,
  snapTime,
  splitMusic,
  type Clip,
  type Segment,
  type EditEdge,
  type MusicPiece,
} from "./timeline";
import { Filmstrip, Waveform, usePeaks } from "./TrackMedia";
import "./tracks.css";

type Props = {
  clips: Clip[];
  once: Segment[];
  duration: number;
  clock: number;
  playing: boolean;
  selected: number;
  select: (index: number) => void;
  activeSong: number | null;
  selectSong: (index: number | null) => void;
  pieces: MusicPiece[];
  song?: File;
  length: number;
  setPieces: (pieces: MusicPiece[]) => void;
  seek: (time: number) => void;
  move: (from: number, to: number) => void;
  trim: (index: number, start: number, end: number, showEnd: boolean) => void;
  split: (index: number, point: number) => void;
  remove: (index: number) => void;
  addVideo: () => void;
  addSong: () => void;
};
type Drag = {
  track: "video" | "music" | "time";
  index: number;
  edge: EditEdge;
  x: number;
  scale: number;
  scroll: number;
  max: number;
  initial: number;
  pieces: MusicPiece[];
  clip: Clip;
  target: number;
  shift: number;
};
function timestamp(time: number) {
  const ticks = Math.round(time * 100);
  return (
    [Math.floor(ticks / 6000), Math.floor(ticks / 100) % 60]
      .map((n) => String(n).padStart(2, "0"))
      .join(":") +
    "." +
    String(ticks % 100).padStart(2, "0")
  );
}
export function TrackEditor({
  clips,
  once,
  duration,
  clock,
  playing,
  selected,
  select,
  activeSong,
  selectSong,
  pieces,
  song,
  length,
  setPieces,
  seek,
  move,
  trim,
  split,
  remove,
  addVideo,
  addSong,
}: Props) {
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState<Drag | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const peaks = usePeaks(song, length);
  const last = pieces.at(-1);
  const extent =
    drag?.max ??
    Math.max(
      duration,
      (once.at(-1)?.stop ?? 0) / fps,
      last ? last.at + last.span : 0,
    );
  const percent = (t: number) => (t / extent) * 100 + "%";
  const at = (time: number) => clamp(snapTime(time), 0, duration);
  const musicSelected = activeSong !== null && !!pieces[activeSong];
  const point =
    once[selected] && cutPoint(clips[selected], once[selected], clock);
  const divided = musicSelected
    ? splitMusic(pieces, activeSong, clock)
    : pieces;
  const canSplit = musicSelected ? divided !== pieces : point != null;
  const track = musicSelected ? "musik" : "video";

  useEffect(() => {
    const box = view.current;
    if (!playing || !box || !board.current || drag) return;
    const x = (clock / extent) * board.current.clientWidth;
    if (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth)
      box.scrollLeft = Math.max(0, x - box.clientWidth * 0.25);
  }, [clock, extent, playing, drag]);
  function begin(
    e: ReactPointer,
    kind: Drag["track"],
    index = 0,
    edge: EditEdge = "body",
  ) {
    if (e.button !== 0 || drag) return;
    e.preventDefault();
    e.stopPropagation();
    const node = e.currentTarget.closest<HTMLElement>(".ft-board")!,
      box = node.parentElement!;
    node.setPointerCapture(e.pointerId);
    const rect = node.getBoundingClientRect();
    const scale = extent / rect.width;
    const initial = (e.clientX - rect.left) * scale;
    if (kind === "music") selectSong(index);
    if (kind === "video") {
      selectSong(null);
      select(index);
    }
    seek(at(initial));
    setDrag({
      track: kind,
      index,
      edge,
      x: e.clientX,
      scroll: box.scrollLeft,
      scale,
      max: extent,
      initial,
      pieces,
      clip: clips[index],
      target: index,
      shift: 0,
    });
  }
  function dragTo(e: ReactPointer) {
    if (!drag) return;
    const box = view.current!,
      rect = box.getBoundingClientRect();
    if (e.clientX > rect.right - 10) box.scrollLeft += 12;
    else if (e.clientX < rect.left + 10) box.scrollLeft -= 12;
    const dx = e.clientX - drag.x + box.scrollLeft - drag.scroll;
    const delta = dx * drag.scale;
    const { track, index, edge } = drag;
    const time = drag.initial + delta;
    if (track === "time") {
      seek(at(time));
      return;
    }
    if (track === "music") {
      const updated = editMusic(drag.pieces, index, edge, delta, duration);
      setPieces(updated);
      const p = updated[index];
      seek(at(edge === "right" ? p.at + p.span : p.at));
      return;
    }
    if (edge !== "body") {
      const range = editClip(drag.clip, edge, delta);
      trim(index, range.offset, range.end, edge === "right");
    } else {
      const target = once.findIndex(
        (p) => time < (p.stop - p.fadeOut / 2) / fps,
      );
      setDrag({
        ...drag,
        target: target < 0 ? once.length - 1 : target,
        shift: dx,
      });
    }
  }
  function finish(cancel = false) {
    if (
      !cancel &&
      drag?.track === "video" &&
      drag.edge === "body" &&
      Math.abs(drag.shift) > 4 &&
      drag.index !== drag.target
    )
      move(drag.index, drag.target);
    setDrag(null);
  }
  function divide() {
    if (musicSelected) {
      setPieces(divided);
      selectSong(activeSong + 1);
    } else if (point != null) split(selected, point);
    seek(clock);
  }
  function erase() {
    if (musicSelected) {
      const remaining = pieces.filter((_, i) => i !== activeSong);
      setPieces(remaining);
      selectSong(
        remaining.length ? Math.min(activeSong, remaining.length - 1) : null,
      );
    } else remove(selected);
  }
  function grips(kind: "music" | "video", index: number) {
    return (["left", "right"] as const).map((edge) => {
      const left = edge === "left";
      const name =
        "Pangkas " +
        (left ? "awal " : "akhir ") +
        (kind === "video" ? "video " : "musik ") +
        (index + 1);
      return (
        <button
          key={edge}
          type="button"
          className={"ft-grip ft-" + edge}
          aria-label={name}
          title={name + " · ← / →"}
          onPointerDown={(e) => begin(e, kind, index, edge)}
          onKeyDown={(e) => {
            if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
            e.preventDefault();
            const delta =
              (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 0.5 : 1 / fps);
            if (kind === "video") {
              const range = editClip(clips[index], edge, delta);
              selectSong(null);
              trim(index, range.offset, range.end, !left);
            } else {
              const updated = editMusic(pieces, index, edge, delta, duration);
              selectSong(index);
              setPieces(updated);
              seek(at(updated[index].at + (left ? 0 : updated[index].span)));
            }
          }}
        >
          <i />
        </button>
      );
    });
  }
  const step =
    extent / zoom > 35
      ? 5
      : extent / zoom > 15
        ? 2
        : extent / zoom > 5
          ? 1
          : 0.5;
  const ticks = Math.min(500, Math.ceil(extent / step));
  return (
    <section
      className="ft-editor"
      data-playing={playing}
      aria-label="Timeline video dan musik"
    >
      <div className="ft-tools">
        <strong>Timeline</strong>
        <time>
          {timestamp(clock)} <span>/ {timestamp(duration)}</span>
        </time>
        <button type="button" aria-label="Tambahkan video" onClick={addVideo}>
          <Plus />
          <Film />
        </button>
        <button type="button" aria-label="Tambahkan musik" onClick={addSong}>
          <Plus />
          <Music2 />
        </button>
        <button
          type="button"
          disabled={!canSplit}
          aria-label={"Pisah " + track}
          title={"Pisah " + track + " di garis putar"}
          onClick={divide}
        >
          <Scissors />
          <span>Pisah</span>
        </button>
        <button
          type="button"
          disabled={!musicSelected && !once.length}
          onClick={erase}
          aria-label={"Hapus potongan " + track}
        >
          <Trash2 />
        </button>
        <span className="ft-guide">
          Seret untuk memindahkan · Tarik tepi untuk memangkas
        </span>
        <div className="ft-scale">
          <button
            type="button"
            aria-label="Perkecil timeline"
            disabled={zoom <= 1}
            onClick={() => setZoom(Math.max(1, zoom / 2))}
          >
            <ZoomOut />
          </button>
          <output>{zoom}×</output>
          <button
            type="button"
            aria-label="Perbesar timeline"
            disabled={zoom >= 32}
            onClick={() => setZoom(Math.min(32, zoom * 2))}
          >
            <ZoomIn />
          </button>
        </div>
      </div>
      <div className="ft-scroll" ref={view}>
        <div
          className="ft-board"
          ref={board}
          style={{ width: zoom * 100 + "%" }}
          onPointerMove={dragTo}
          onPointerUp={() => finish()}
          onPointerCancel={() => finish(true)}
          onLostPointerCapture={() => setDrag(null)}
        >
          <div
            className="ft-ruler"
            aria-label="Penggaris waktu"
            onPointerDown={(e) => begin(e, "time")}
          >
            {Array.from({ length: ticks }, (_, i) => (
              <span key={i} style={{ left: percent(i * step) }}>
                {i * step}s
              </span>
            ))}
          </div>

          <div
            className="ft-row ft-video"
            onPointerDown={(e) => begin(e, "time")}
          >
            {!once.length ? (
              <button
                type="button"
                className="ft-empty"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={addVideo}
              >
                <Plus /> Tambah video
              </button>
            ) : (
              once.map((part, i) => {
                const clip = clips[i];
                const left = (part.start + part.fadeIn / 2) / fps,
                  right = (part.stop - part.fadeOut / 2) / fps;
                const dragging =
                  drag?.track === "video" && drag.edge === "body" ? drag : null;
                return (
                  <div
                    key={clip.url}
                    className="ft-item"
                    data-selected={!musicSelected && selected === i}
                    data-target={dragging?.target === i && dragging.index !== i}
                    style={{
                      left: percent(left),
                      width: percent(right - left),
                      transform:
                        dragging?.index === i
                          ? "translateX(" + dragging.shift + "px)"
                          : undefined,
                    }}
                  >
                    <button
                      className="ft-content"
                      type="button"
                      aria-label={"Video " + (i + 1) + " " + clip.file.name}
                      title={clip.file.name}
                      onPointerDown={(e) => begin(e, "video", i)}
                      onClick={(e) => {
                        if (e.detail === 0) {
                          selectSong(null);
                          select(i);
                          seek(at((left + right) / 2));
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                          e.preventDefault();
                          selectSong(null);
                          move(i, i + (e.key === "ArrowLeft" ? -1 : 1));
                        }
                      }}
                    >
                      <Filmstrip
                        url={clip.url}
                        start={clip.offset}
                        end={clip.end}
                      />
                      <span>
                        {i + 1} · {clip.file.name} ·{" "}
                        {(clip.end - clip.offset).toFixed(2)}s
                      </span>
                    </button>
                    {grips("video", i)}
                  </div>
                );
              })
            )}
            {once.length > 0 && once.at(-1)!.stop < duration * fps && (
              <span
                className="ft-repeat"
                style={{
                  left: percent(once.at(-1)!.stop / fps),
                  width: percent(duration - once.at(-1)!.stop / fps),
                }}
              >
                ↻ Ulang
              </span>
            )}
          </div>
          <div
            className="ft-row ft-audio"
            onPointerDown={(e) => begin(e, "time")}
          >
            {!song || !pieces.length ? (
              <button
                type="button"
                className="ft-empty"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={addSong}
              >
                <Plus /> Tambah musik
              </button>
            ) : (
              pieces.map((piece, i) => (
                <div
                  key={i}
                  className="ft-item"
                  data-selected={activeSong === i}
                  style={{
                    left: percent(piece.at),
                    width: percent(piece.span),
                  }}
                >
                  <button
                    className="ft-content"
                    type="button"
                    aria-label={"Musik " + (i + 1) + " " + song.name}
                    title={song.name}
                    onPointerDown={(e) => begin(e, "music", i)}
                    onClick={(e) => {
                      if (e.detail === 0) {
                        selectSong(i);
                        seek(at(piece.at + piece.span / 2));
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                        e.preventDefault();
                        selectSong(i);
                        const updated = editMusic(
                          pieces,
                          i,
                          "body",
                          (e.key === "ArrowLeft" ? -1 : 1) *
                            (e.shiftKey ? 0.5 : 1 / fps),
                          duration,
                        );
                        setPieces(updated);
                        seek(at(updated[i].at));
                      }
                    }}
                  >
                    <Waveform piece={piece} length={length} peaks={peaks} />
                    <span>
                      ♫ {song.name} · {piece.span.toFixed(2)}s
                    </span>
                  </button>
                  {grips("music", i)}
                </div>
              ))
            )}
          </div>
          {extent > duration && (
            <div className="ft-out" style={{ left: percent(duration) }}>
              <span>Batas ekspor</span>
            </div>
          )}
          <div
            className="ft-head"
            style={{ left: percent(Math.min(duration, clock)) }}
            onPointerDown={(e) => begin(e, "time")}
          />
        </div>
      </div>
    </section>
  );
}
