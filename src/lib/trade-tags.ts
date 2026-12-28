import type { JournalTag } from "@/types/journal";

export const tagCategories = {
  confluence: "Confluence",
  mistake: "Kesalahan",
  psychology: "Psikologi",
};
type Category = keyof typeof tagCategories;
const extra: Record<Category, string[]> = {
  confluence: [
    "Market Structure Shift (MSS)",
    "Displacement",
    "FVG Retest",
    "Inversion FVG (iFVG)",
    "Breaker Block",
    "Optimal Trade Entry (OTE)",
    "PDH / PDL Sweep",
    "Equal Highs / Lows",
    "Premium / Discount",
    "Silver Bullet Window",
  ],
  mistake: [
    "Entry Terlalu Cepat",
    "Entry Terlambat",
    "Entry Tanpa Konfirmasi",
    "Melawan Bias HTF",
    "Overtrading",
    "Averaging Down",
    "Risiko Melebihi Batas",
    "Trading Saat News",
    "Terlambat Cut Loss",
    "Geser Take Profit",
  ],
  psychology: [
    "Percaya Diri",
    "Disiplin Sesuai Rencana",
    "Menerima Loss",
    "Takut Rugi",
    "Takut Profit Berkurang",
    "Terlalu Percaya Diri",
    "Emosi Setelah Loss",
    "Tertekan Target",
    "Lelah / Kurang Tidur",
    "Terdistraksi",
  ],
};

export function tagKey(tag: Pick<JournalTag, "category" | "label">) {
  return (
    tag.category.trim().toLowerCase() +
    "::" +
    tag.label.trim().toLowerCase().replace(/\s+/g, " ")
  );
}

// The picker can display presets before they exist in this user's tag collection.
const presets = (Object.keys(extra) as Category[]).flatMap((category) =>
  extra[category].map((label) => ({
    category,
    label,
    id: "preset:" + tagKey({ category, label }),
    color: { confluence: "#3b82f6", mistake: "#ef4444", psychology: "#10b981" }[
      category
    ],
  })),
);

export function availableTags(saved: JournalTag[]) {
  const byKey = new Map<string, JournalTag>();
  for (const tag of [...saved, ...presets]) {
    const key = tagKey(tag);
    if (!byKey.has(key)) byKey.set(key, tag);
  }
  return Array.from(byKey.values());
}

// Never treat client-provided labels or foreign IDs as a user's saved tags.
export function planTagSelection(saved: JournalTag[], ids: unknown[]) {
  const byId = new Map(saved.map((t) => [t.id, t]));
  const byKey = new Map(saved.map((t) => [tagKey(t), t]));
  const options = new Map(presets.map((t) => [t.id, t]));
  const existing = new Set<string>();
  const missing: Omit<JournalTag, "id">[] = [];
  for (const id of new Set(ids)) {
    if (typeof id !== "string") return null;
    const preset = options.get(id);
    const match = preset ? byKey.get(tagKey(preset)) : byId.get(id);
    if (match) existing.add(match.id);
    else if (preset)
      missing.push({
        label: preset.label,
        category: preset.category,
        color: preset.color,
      });
    else return null;
  }
  return { existing: [...existing], missing };
}
