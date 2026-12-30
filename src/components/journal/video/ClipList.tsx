import {
  ChevronUp,
  ChevronDown,
  GripVertical,
  Play,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useRef } from "react";
import { fps, type Clip, type Transition, type Segment } from "./timeline";

export function ClipList({
  clips,
  selected,
  select,
  move,
  remove,
  mute,
  transition,
  changeTransition,
  fade,
  changeFade,
  parts,
  natural,
  duration,
  auto,
  fit,
  preview,
  clock,
}: {
  clips: Clip[];
  selected: number;
  select: (index: number) => void;
  move: (from: number, to: number) => void;
  remove: (index: number) => void;
  mute: (index: number) => void;
  transition: Transition;
  changeTransition: (value: Transition) => void;
  fade: number;
  changeFade: (value: number) => void;
  parts: Segment[];
  natural: number;
  duration: number;
  auto: boolean;
  fit: () => void;
  preview: (time: number) => void;
  clock: number;
}) {
  const dragged = useRef<number | null>(null);
  const multi = clips.length > 1;
  const next = Math.min(selected + 1, clips.length - 1);
  const join = parts[next];
  const ready = clips.every((c) => c.length > 0);
  return (
    <section className="fv-sequence" aria-label="Urutan klip">
      <div className="fv-intro">
        <h3>Urutan klip · {clips.length}</h3>
        {ready && <span>{natural.toFixed(2)} dtk</span>}
      </div>
      <ol>
        {clips.map((c, index) => {
          const n = index + 1;
          const active = parts.some(
            (p) =>
              p.index === index &&
              p.start <= clock * fps &&
              p.stop > clock * fps,
          );
          return (
            <li
              key={c.url}
              data-selected={selected === index}
              data-active={active}
              draggable={multi}
              onDragStart={(e) => {
                dragged.current = index;
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", String(n));
              }}
              onDragOver={(e) => {
                if (dragged.current !== null) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (dragged.current !== null) move(dragged.current, index);
                dragged.current = null;
              }}
              onDragEnd={() => {
                dragged.current = null;
              }}
            >
              <button
                className="fv-choose"
                type="button"
                aria-pressed={selected === index}
                aria-label={"Edit klip " + n + " " + c.file.name}
                onClick={() => select(index)}
              >
                {multi && <GripVertical size={13} />}
                <b>{String(n).padStart(2, "0")}</b>
                <span>
                  <strong title={c.file.name}>{c.file.name}</strong>
                  <small>
                    {c.length < 0
                      ? "Tidak terbaca"
                      : !c.length
                        ? "Memuat…"
                        : c.offset.toFixed(1) +
                          " – " +
                          c.end.toFixed(1) +
                          " dtk"}
                  </small>
                </span>
              </button>
              {multi && (
                <>
                  <button
                    type="button"
                    title="Geser ke atas"
                    aria-label={"Naikkan klip " + n}
                    disabled={!index}
                    onClick={() => move(index, index - 1)}
                  >
                    <ChevronUp />
                  </button>
                  <button
                    type="button"
                    title="Geser ke bawah"
                    aria-label={"Turunkan klip " + n}
                    disabled={n === clips.length}
                    onClick={() => move(index, index + 1)}
                  >
                    <ChevronDown />
                  </button>
                  <button
                    type="button"
                    title={c.muted ? "Aktifkan suara" : "Bisukan klip"}
                    aria-label={
                      (c.muted ? "Aktifkan suara klip " : "Bisukan klip ") + n
                    }
                    onClick={() => mute(index)}
                  >
                    {c.muted ? <VolumeX /> : <Volume2 />}
                  </button>
                </>
              )}
              <button
                type="button"
                title="Hapus dari editor"
                aria-label={"Hapus klip " + n}
                onClick={() => remove(index)}
              >
                <X />
              </button>
            </li>
          );
        })}
      </ol>
      {multi && (
        <>
          <div className="fv-intro">
            <h3>Transisi</h3>
            <button
              type="button"
              onClick={fit}
              aria-pressed={auto}
              title="Sesuaikan durasi dengan rangkaian klip"
            >
              Durasi otomatis
            </button>
          </div>
          <div className="fv-row" role="group" aria-label="Transisi antarklip">
            {(["fade", "slide", "cut"] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={transition === t}
                onClick={() => changeTransition(t)}
              >
                {{ fade: "Crossfade", slide: "Geser", cut: "Langsung" }[t]}
              </button>
            ))}
          </div>
          {transition !== "cut" && (
            <label>
              Durasi transisi
              <input
                aria-label="Durasi transisi"
                type="range"
                min={0.1}
                max={2}
                step={0.1}
                value={fade}
                onChange={(e) => changeFade(+e.target.value)}
              />
              <output>{fade.toFixed(1)} dtk</output>
            </label>
          )}
          {join && (
            <button
              type="button"
              onClick={() => preview(Math.max(0, join.start / fps - 0.75))}
            >
              <Play size={13} />
              Coba transisi {next} → {next + 1}
            </button>
          )}
          {ready && (
            <p>
              Hasil {duration.toFixed(2)} dtk.{" "}
              {natural > duration
                ? "Bagian setelah batas durasi tidak ikut diekspor."
                : natural < duration
                  ? "Urutan klip diulang hingga durasi terpenuhi."
                  : "Semua klip diputar sekali."}
            </p>
          )}
        </>
      )}
    </section>
  );
}
