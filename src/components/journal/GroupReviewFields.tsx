import { createContext, useContext } from "react";
import type {
  JournalTrade,
  JournalTag,
  JournalPlaybook,
} from "@/types/journal";
import { emotions, type GroupReview } from "@/lib/import-group";
import { TradeTagPicker } from "./TradeTagPicker";

export const GroupOptions = createContext<{
  playbooks: JournalPlaybook[];
  tags: JournalTag[];
}>({ playbooks: [], tags: [] });

export function GroupReviewFields({
  rows,
  review,
  change,
  busy,
}: {
  rows: JournalTrade[];
  review: GroupReview;
  change: (value: GroupReview) => void;
  busy: boolean;
}) {
  const { playbooks, tags } = useContext(GroupOptions);
  const book = rows.every((t) => t.playbookId === rows[0].playbookId)
    ? (rows[0].playbookId ?? "")
    : "mixed";
  const emotion = rows.every((t) => t.emotionState === rows[0].emotionState)
    ? (rows[0].emotionState ?? "")
    : "mixed";
  const counts = new Map<string, number>();
  for (const t of rows)
    for (const id of t.tagIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  const added = new Set(review.addTags),
    removed = new Set(review.removeTags);
  const selected = [...counts.keys()]
    .filter((id) => counts.get(id) === rows.length && !removed.has(id))
    .concat([...added]);
  const partial = [...counts.keys()].filter(
    (id) =>
      counts.get(id) !== rows.length && !added.has(id) && !removed.has(id),
  );
  function toggle(id: string) {
    const nextAdded = new Set(added);
    const nextRemoved = new Set(removed);
    if (nextAdded.delete(id)) {
      if (counts.has(id)) nextRemoved.add(id);
    } else if (!nextRemoved.delete(id)) {
      if (selected.includes(id)) nextRemoved.add(id);
      else nextAdded.add(id);
    }
    change({
      ...review,
      addTags: nextAdded.size ? [...nextAdded] : undefined,
      removeTags: nextRemoved.size ? [...nextRemoved] : undefined,
    });
  }
  return (
    <>
      <div className="ig-review">
        <label>
          Playbook
          <select
            aria-label="Playbook"
            className="liquid-input"
            value={
              review.playbookId === undefined ? book : (review.playbookId ?? "")
            }
            onChange={(e) =>
              change({
                ...review,
                playbookId:
                  e.target.value === book ? undefined : e.target.value || null,
              })
            }
          >
            {book === "mixed" && (
              <option value="mixed">Pertahankan tiap entry</option>
            )}
            <option value="">Tanpa Playbook</option>
            {playbooks.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Kondisi Emosi
          <select
            aria-label="Kondisi Emosi"
            className="liquid-input"
            value={review.emotionState ?? emotion}
            onChange={(e) =>
              change({
                ...review,
                emotionState:
                  e.target.value === emotion
                    ? undefined
                    : (e.target.value as keyof typeof emotions),
              })
            }
          >
            {!Object.hasOwn(emotions, emotion) && (
              <option value={emotion}>
                {emotion === "mixed"
                  ? "Pertahankan tiap entry"
                  : emotion || "Belum diisi"}
              </option>
            )}
            {Object.entries(emotions).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {review.playbookId !== undefined && (
        <small>
          Checklist direset hanya untuk entry yang berganti playbook.
        </small>
      )}
      <details className="ig-tag-picker">
        <summary>
          Tag psikologi &amp; setup · {selected.length} bersama
          {partial.length ? " · " + partial.length + " sebagian" : ""}
        </summary>
        <TradeTagPicker
          tags={tags}
          selected={selected}
          partial={partial}
          toggle={toggle}
          disabled={busy}
        />
      </details>
    </>
  );
}
