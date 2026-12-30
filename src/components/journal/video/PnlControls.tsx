import { useEffect, useRef, useState } from "react";
import {
  AlignLeft,
  AlignCenter,
  AlignRight,
  Play,
  Italic,
  RotateCcw,
  Upload,
} from "lucide-react";
import { alignment, entrances, ornaments, fonts, type PnlStyle } from "./pnl";

type LocalFont = { name: string; family: string };
export function useLocalFonts() {
  const [local, setLocal] = useState<LocalFont[]>([]);
  const loaded = useRef(new Set<FontFace>());
  useEffect(() => {
    const faces = loaded.current;
    return () => {
      for (const face of faces) document.fonts.delete(face);
      faces.clear();
    };
  }, []);
  async function add(file: File, signal: AbortSignal) {
    const family = "FJLocal" + crypto.randomUUID().replaceAll("-", "");
    const face = new FontFace(family, await file.arrayBuffer());
    await face.load();
    signal.throwIfAborted();
    document.fonts.add(face);
    loaded.current.add(face);
    setLocal((prev) => [...prev, { name: file.name, family }]);
    return family;
  }
  return { local, add };
}

type Change = (patch: Partial<PnlStyle>) => void;
function Range({
  label,
  value,
  min,
  max,
  onChange,
  unit = "%",
  step = 1,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  unit?: string;
  step?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
      <output>
        {value}
        {unit}
      </output>
    </label>
  );
}

export function PnlControls({
  style: s,
  maxScale,
  change,
  replay,
  reset,
  custom,
}: {
  style: PnlStyle;
  maxScale: number;
  change: Change;
  replay: () => void;
  reset: () => void;
  custom: ReturnType<typeof useLocalFonts>;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  useEffect(() => () => pending.current?.abort(), []);
  async function load(file: File) {
    const controller = new AbortController();
    pending.current = controller;
    setLoading(true);
    setError("");
    try {
      const family = await custom.add(file, controller.signal);
      change({ family });
    } catch {
      if (!controller.signal.aborted)
        setError(
          "Font gagal dibuka. Pilih file TTF, OTF, WOFF atau WOFF2 yang valid.",
        );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }
  const pct = (n: number) => Math.round(n * 100);
  const horizontal = ["kiri", "tengah", "kanan"];
  const vertical = ["atas", "tengah", "bawah"];
  return (
    <section className="fv-typography" aria-label="Kustomisasi angka">
      <div className="fv-intro">
        <strong>Font & posisi</strong>
        <button
          type="button"
          onClick={() => {
            reset();
            setError("");
          }}
        >
          <RotateCcw size={13} />
          Reset gaya
        </button>
      </div>
      <div className="fv-align" role="group" aria-label="Perataan komposisi">
        <button
          type="button"
          aria-pressed={s.alignment === "auto"}
          onClick={() => change({ alignment: "auto" })}
        >
          Otomatis
        </button>
        {(["left", "center", "right"] as const).map((side, i) => {
          const Icon = [AlignLeft, AlignCenter, AlignRight][i];
          return (
            <button
              type="button"
              key={side}
              aria-pressed={s.alignment === side}
              data-current={alignment(s) === side}
              aria-label={"Rata " + horizontal[i]}
              onClick={() => change({ alignment: side, x: i - 1 })}
            >
              <Icon size={15} />
              {horizontal[i]}
            </button>
          );
        })}
      </div>
      <div className="fv-ornaments">
        <label>
          Ornamen
          <select
            value={s.ornament}
            aria-label="Ornamen"
            onChange={(e) =>
              change({ ornament: e.target.value as PnlStyle["ornament"] })
            }
          >
            {Object.entries(ornaments).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Animasi masuk
          <select
            value={s.entrance}
            aria-label="Animasi masuk"
            onChange={(e) => {
              change({ entrance: e.target.value as PnlStyle["entrance"] });
              replay();
            }}
          >
            {Object.entries(entrances).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={replay}
          aria-label="Coba animasi masuk"
          title="Coba animasi masuk"
        >
          <Play size={14} />
        </button>
      </div>
      <div className="fv-typeface">
        <select
          aria-label="Font angka"
          value={s.family}
          onChange={(e) => change({ family: e.target.value })}
        >
          {fonts.map(([name, family]) => (
            <option key={family} value={family}>
              {name}
            </option>
          ))}
          {custom.local.map(({ name, family }) => (
            <option key={family} value={family}>
              {name}
            </option>
          ))}
        </select>
        <button
          type="button"
          title="Miring"
          aria-label="Miring"
          aria-pressed={s.italic}
          onClick={() => change({ italic: !s.italic })}
        >
          <Italic size={15} />
        </button>
        <button
          type="button"
          disabled={loading}
          title="TTF, OTF, WOFF, WOFF2 · hanya di sesi ini"
          onClick={() => picker.current?.click()}
        >
          <Upload size={14} />
          {loading ? "Memuat…" : "Font lokal"}
        </button>
        <input
          hidden
          type="file"
          accept=".ttf,.otf,.woff,.woff2"
          ref={picker}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void load(file);
          }}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="fv-sliders">
        <Range
          label="Ketebalan"
          min={100}
          max={900}
          step={10}
          unit=""
          value={s.weight}
          onChange={(weight) => change({ weight })}
        />
        <Range
          label="Ukuran"
          min={40}
          max={pct(maxScale)}
          value={pct(Math.min(s.scale, maxScale))}
          onChange={(v) => change({ scale: v / 100 })}
        />
      </div>
      <div className="fv-place">
        <div className="fv-anchors" role="group" aria-label="Posisi cepat">
          {vertical.map((row, j) =>
            horizontal.map((col, i) => (
              <button
                key={row + col}
                type="button"
                aria-label={"Posisi " + row + " " + col}
                aria-pressed={s.x === i - 1 && s.y === j - 1}
                onClick={() =>
                  change({ x: i - 1, y: j - 1, alignment: "auto" })
                }
              />
            )),
          )}
        </div>
        <div className="fv-sliders">
          <Range
            label="X"
            min={-100}
            max={100}
            value={pct(s.x)}
            onChange={(v) => change({ x: v / 100 })}
          />
          <Range
            label="Y"
            min={-100}
            max={100}
            value={pct(s.y)}
            onChange={(v) => change({ y: v / 100 })}
          />
        </div>
      </div>
      <p>
        Geser angka di pratinjau. Dalam mode otomatis, ornamen dan teks
        mengikuti posisi angka.
      </p>
      <details>
        <summary>Detail angka & warna</summary>
        <div className="fv-sliders">
          <Range
            label="Jarak digit"
            min={-8}
            max={12}
            step={0.1}
            value={Number((s.tracking * 100).toFixed(1))}
            onChange={(v) => change({ tracking: v / 100 })}
          />
          <Range
            label="Tanda & $"
            min={35}
            max={100}
            value={pct(s.prefix)}
            onChange={(v) => change({ prefix: v / 100 })}
          />
          <Range
            label="Desimal"
            min={35}
            max={100}
            value={pct(s.fraction)}
            onChange={(v) => change({ fraction: v / 100 })}
          />
          <Range
            label="Opasitas"
            min={20}
            max={100}
            value={pct(s.opacity)}
            onChange={(v) => change({ opacity: v / 100 })}
          />
          <Range
            label="Bayangan"
            min={0}
            max={28}
            unit=" px"
            value={s.shadow}
            onChange={(shadow) => change({ shadow })}
          />
        </div>
        <div className="fv-data">
          <label>
            <input
              type="checkbox"
              checked={s.date}
              onChange={(e) => change({ date: e.target.checked })}
            />
            Tanggal
          </label>
          <label>
            <input
              type="checkbox"
              checked={!!s.solid}
              onChange={(e) =>
                change({ solid: e.target.checked ? "#ffffff" : null })
              }
            />
            Warna solid
          </label>
          {s.solid && (
            <input
              type="color"
              aria-label="Warna angka"
              value={s.solid}
              onChange={(e) => change({ solid: e.target.value })}
            />
          )}
        </div>
      </details>
    </section>
  );
}
