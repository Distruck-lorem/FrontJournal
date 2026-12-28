"use client";
import { Sections } from "./Sections";

import { useMemo, useState } from "react";
import { StrategyPanel } from "./StrategyPanel";
import { Brain, Plus, Trash2 } from "lucide-react";
import type {
  JournalPlaybook,
  JournalTag,
  JournalTrade,
} from "@/types/journal";
import { formatUsd } from "./formatters";
import { LiquidSelect } from "@/components/ui/LiquidSelect";

interface PlaybooksPsychologyTabProps {
  playbooks: JournalPlaybook[];
  tags: JournalTag[];
  trades: JournalTrade[];
  onRefresh: () => Promise<void>;
}

export function PlaybooksPsychologyTab({
  playbooks,
  tags,
  trades,
  onRefresh,
}: PlaybooksPsychologyTabProps) {
  const [tagFilter, setTagFilter] = useState("ALL");
  const [tagLabel, setTagLabel] = useState("");
  const [tagCategory, setTagCategory] = useState("mistake");
  const [tagColor, setTagColor] = useState("#ef4444");
  const [savingTag, setSavingTag] = useState(false);

  const tagStats = useMemo(() => {
    const map = new Map<string, { count: number; netPnl: number }>();
    for (const t of trades) {
      if (t.status === "OPEN") continue;
      for (const tid of t.tagIds) {
        const cur = map.get(tid) ?? { count: 0, netPnl: 0 };
        cur.count++;
        cur.netPnl += t.netPnl;
        map.set(tid, cur);
      }
    }
    return map;
  }, [trades]);

  const filteredTags = useMemo(() => {
    if (tagFilter === "ALL") return tags;
    return tags.filter((t) => t.category === tagFilter);
  }, [tags, tagFilter]);

  async function handleCreateTag(e: React.FormEvent) {
    e.preventDefault();
    if (!tagLabel.trim()) return;
    setSavingTag(true);
    try {
      await fetch("/api/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: tagLabel,
          category: tagCategory,
          color: tagColor,
        }),
      });
      setTagLabel("");
      await onRefresh();
    } finally {
      setSavingTag(false);
    }
  }

  async function handleDeleteTag(id: string) {
    if (!window.confirm("Hapus tag ini dari jurnal?")) return;
    await fetch(`/api/tags?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await onRefresh();
  }

  return (
    <Sections
      paired
      label="Strategi"
      panels={[
        {
          label: "Strategi",
          content: (
            <StrategyPanel
              playbooks={playbooks}
              trades={trades}
              onRefresh={onRefresh}
            />
          ),
        },
        {
          label: "Psikologi & tag",
          content: (
            <>
              {" "}
              {/* Psychology & Tag Matrix (Clean Single Liquid Glass Card) */}
              <div className="lg:col-span-5 space-y-6">
                <div className="liquid-glass p-5 sm:p-7">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="liquid-glass-subtle h-10 w-10 rounded-xl! flex items-center justify-center shrink-0 text-[var(--accent-cobalt)]">
                      <Brain className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
                        Dampak Psikologi & Tag
                      </h2>
                      <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                        Korelasi emosi & kesalahan terhadap Net PnL
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mb-4 p-1 rounded-2xl liquid-glass-subtle">
                    {[
                      ["ALL", "Semua"],
                      ["mistake", "Mistake"],
                      ["psychology", "Psikologi"],
                      ["confluence", "Confluence"],
                    ].map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setTagFilter(val)}
                        className={`py-1.5 px-1.5 rounded-xl text-[11px] font-semibold text-center truncate transition cursor-pointer ${
                          tagFilter === val
                            ? "bg-white text-slate-950 shadow-sm"
                            : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {filteredTags.map((tag) => {
                      const st = tagStats.get(tag.id) ?? {
                        count: 0,
                        netPnl: 0,
                      };
                      return (
                        <div
                          key={tag.id}
                          className="liquid-glass-subtle px-3.5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--glass-bg-hover)]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{
                                backgroundColor: tag.color,
                                filter: "grayscale(1)",
                              }}
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[var(--ink-primary)] truncate">
                                {tag.label}
                              </div>
                              <div className="text-[10px] uppercase tracking-wide font-medium text-[var(--ink-muted)] mt-0.5">
                                {tag.category} • {st.count} trade
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span
                              className="text-xs font-mono tabular-nums font-bold"
                              style={{
                                color:
                                  st.netPnl > 0
                                    ? "var(--pnl-pos)"
                                    : st.netPnl < 0
                                      ? "var(--pnl-neg)"
                                      : "var(--ink-muted)",
                              }}
                            >
                              {formatUsd(st.netPnl, true)}
                            </span>
                            <button
                              type="button"
                              aria-label={`Hapus tag ${tag.label}`}
                              onClick={() => void handleDeleteTag(tag.id)}
                              className="h-7 w-7 rounded-full liquid-pill inline-flex items-center justify-center text-[var(--ink-muted)] hover:text-rose-400 transition cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <form
                  onSubmit={handleCreateTag}
                  className="liquid-glass p-5 sm:p-7 space-y-3.5"
                >
                  <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                    + Buat Tag Baru
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Nama Tag (mis: Overtrade)"
                      value={tagLabel}
                      onChange={(e) => setTagLabel(e.target.value)}
                      className="liquid-input px-4 py-2.5 rounded-2xl text-xs placeholder:text-[var(--ink-muted)]"
                    />
                    <LiquidSelect
                      ariaLabel="Kategori tag"
                      value={tagCategory}
                      onChange={(cat) => {
                        setTagCategory(cat);
                        if (cat === "mistake") setTagColor("#ef4444");
                        else if (cat === "psychology") setTagColor("#10b981");
                        else setTagColor("#3b82f6");
                      }}
                      triggerClassName="liquid-input px-4 py-2.5 rounded-2xl text-xs font-semibold"
                      options={[
                        { value: "mistake", label: "Mistake (Kesalahan)" },
                        { value: "psychology", label: "Psychology (Emosi)" },
                        { value: "confluence", label: "Confluence (Teknikal)" },
                      ]}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingTag}
                    className="liquid-cta px-5 py-2.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Tag
                  </button>
                </form>
              </div>
            </>
          ),
        },
      ]}
    />
  );
}
