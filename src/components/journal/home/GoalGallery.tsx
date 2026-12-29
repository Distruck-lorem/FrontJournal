import { useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import { Check, Upload } from "lucide-react";
import gallery from "./gallery.json";

const root = "/obsidian/gallery/";
const url = (id: string) => root + id + ".webp";
const paths = new Set(gallery.map((art) => url(art.id)));
export function validImage(path: string) {
  return paths.has(path);
}

export function GoalGallery({
  item,
  saved,
  busy,
  onSubmit,
}: {
  item: { name: string; goal: number; image: string };
  saved: string;
  busy: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const [art, setArt] = useState(item.image || url(gallery[0].id));
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState("Semua");
  const [upload, setUpload] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const selected = gallery.find((p) => url(p.id) === art);
  const credit = selected?.credit;
  const filtered = gallery.filter(
    (t) => category === "Semua" || category === t.category,
  );
  return (
    <form onSubmit={onSubmit} className="goal-editor">
      <div className="goal-library">
        <div className="goal-filters" role="group" aria-label="Kategori gambar">
          {["Semua", "Mobil", "Mansion", "Jam"].map((c) => (
            <button
              type="button"
              key={c}
              aria-pressed={c === category}
              onClick={() => setCategory(c)}
            >
              {c}
              {c === "Semua" ? " " + gallery.length : ""}
            </button>
          ))}
        </div>
        <div key={category} className="goal-grid" aria-label="Galeri target">
          {filtered.map((p) => (
            <button
              type="button"
              key={p.id}
              aria-label={p.name}
              title={p.name}
              aria-pressed={!upload && art === url(p.id)}
              onClick={() => {
                setArt(url(p.id));
                setName(p.name);
                setUpload("");
                if (input.current) input.current.value = "";
              }}
            >
              <Image
                src={root + "thumbs/" + p.id + ".webp"}
                alt=""
                unoptimized
                width={320}
                height={190}
                className={!p.credit || p.category === "Jam" ? "fit" : ""}
              />
              <span>{p.name}</span>
              {!upload && art === url(p.id) && (
                <i>
                  <Check />
                </i>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="goal-config">
        {selected && !upload && (
          <div className="goal-preview">
            <Image
              src={root + "thumbs/" + selected.id + ".webp"}
              alt={selected.name}
              unoptimized
              width={360}
              height={220}
            />
            {credit ? (
              <small>
                <a href={credit.link} target="_blank" rel="noopener noreferrer">
                  {credit.by} · Wikimedia Commons
                </a>
                {" · "}
                {credit.license ? (
                  <a
                    href={credit.license}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {credit.lic}
                  </a>
                ) : (
                  credit.lic
                )}
                {" · "}
                <a
                  href="/obsidian/gallery/credits.txt"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Kredit
                </a>
              </small>
            ) : (
              <small>Visual transparan · FrontJournal</small>
            )}
          </div>
        )}
        <input type="hidden" name="art" value={selected ? art : item.image} />
        <label>
          Nama item
          <input
            required
            name="name"
            maxLength={45}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          Target ($)
          <input
            type="number"
            name="goal"
            required
            min="1"
            max="999999999"
            step="0.01"
            defaultValue={item.goal}
          />
        </label>
        <p className="note">
          Payout cair seluruh akun <b>{saved}</b>. Progres mengikuti Prop Hub
          sepanjang waktu.
        </p>
        <input
          hidden
          ref={input}
          aria-label="Ganti gambar"
          name="file"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => setUpload(e.currentTarget.files?.[0]?.name || "")}
        />
        <button
          type="button"
          className="goal-upload"
          onClick={() => input.current?.click()}
        >
          <Upload />
          <span>
            {upload ||
              (!selected ? "Ganti gambar pribadi" : "Unggah gambar sendiri")}
          </span>
        </button>
        <small>
          PNG, JPG, WebP hingga 12 MB. Pilihan gambar dan target disimpan di
          browser ini.
        </small>
        <button type="submit" disabled={busy} className="primary">
          {busy ? "Memuat…" : "Simpan target"}
        </button>
      </div>
    </form>
  );
}
