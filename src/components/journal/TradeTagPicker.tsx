import { useMemo, useState } from "react";
import { Check, Minus, Search, X } from "lucide-react";
import type { JournalTag } from "@/types/journal";
import { availableTags, tagCategories } from "@/lib/trade-tags";
import styles from "./TradeTagPicker.module.css";

type Props = {
  tags: JournalTag[];
  selected: string[];
  partial?: string[];
  toggle: (id: string) => void;
  disabled: boolean;
};

export function TradeTagPicker({
  tags,
  selected,
  toggle,
  disabled,
  partial,
}: Props) {
  const [category, select] = useState(partial ? "psychology" : "confluence");
  const [query, search] = useState("");
  const choices = useMemo(() => availableTags(tags), [tags]);
  const groups = new Map<string, string>(Object.entries(tagCategories));
  for (const tag of choices)
    if (!groups.has(tag.category)) groups.set(tag.category, tag.category);
  const active = new Set(selected);
  const picked = choices.filter((t) => active.has(t.id));
  const terms = query.toLowerCase().trim().split(/\s+/);
  const searching = Boolean(query.trim());
  const visible = choices.filter((t) =>
    searching
      ? terms.every((term) =>
          [t.label, t.category, groups.get(t.category)]
            .join(" ")
            .toLowerCase()
            .includes(term),
        )
      : t.category === category,
  );
  return (
    <fieldset className={styles.picker} disabled={disabled}>
      <legend>Tag Psikologi, Kesalahan & Confluence</legend>
      <div className={styles.tools}>
        <div className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label="Cari semua tag"
            placeholder="Cari semua tag…"
            autoComplete="off"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
        </div>
        <small role="status">
          {partial
            ? picked.length +
              " di semua entry · " +
              partial.length +
              " di sebagian entry"
            : picked.length + " dipilih · " + choices.length + " tag"}
        </small>
      </div>
      {!!partial?.length && (
        <small>
          Tanda − berarti tag hanya ada di sebagian entry. Klik untuk menerapkan
          ke semua, klik lagi untuk melepas.
        </small>
      )}
      {picked.length > 0 && (
        <div role="group" aria-label="Tag terpilih" className={styles.chips}>
          {picked.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={"Lepas " + t.label + " · " + groups.get(t.category)}
              className="liquid-cta"
              onClick={() => toggle(t.id)}
            >
              {t.label}
              <X size={13} />
            </button>
          ))}
        </div>
      )}
      <div
        className={styles.categories}
        role="group"
        aria-label="Kategori tag trade"
      >
        {Array.from(groups, ([key, label]) => {
          const items = choices.filter((t) => t.category === key);
          if (!items.length) return null;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={!searching && key === category}
              onClick={() => {
                select(key);
                search("");
              }}
            >
              {label}
              <span>{items.length}</span>
            </button>
          );
        })}
      </div>
      {searching && (
        <small>
          {visible.length
            ? visible.length + " hasil dari semua kategori"
            : "Tidak ada tag yang cocok. Coba kata lain atau pilih kategori."}
        </small>
      )}
      <div
        className={styles.chips}
        key={category}
        role="group"
        aria-label={
          searching ? "Hasil pencarian tag" : "Tag " + groups.get(category)
        }
      >
        {visible.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={partial?.includes(t.id) ? "mixed" : active.has(t.id)}
            className="liquid-pill"
            onClick={() => toggle(t.id)}
          >
            {partial?.includes(t.id) ? (
              <Minus size={14} />
            ) : active.has(t.id) ? (
              <Check size={14} />
            ) : (
              <i aria-hidden="true" />
            )}
            {t.label}
            {searching && <span>{groups.get(t.category)}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
