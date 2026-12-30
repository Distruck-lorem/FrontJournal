import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import {
  MAX_MERGE_PAIRS,
  tradeSource,
  type journalDuplicates,
} from "@/lib/trade-duplicates";
import { tradeBatch } from "@/lib/trade-batch";
import { useJournalTime } from "./JournalTime";
import { formatUsd } from "./formatters";
import type { JournalAccount } from "@/types/journal";
type Matches = ReturnType<typeof journalDuplicates>;

export function mergeCandidates(matches: Matches) {
  return matches.flatMap(({ a, b, reason }) => {
    if (tradeSource(a) === tradeSource(b)) return [];
    const [manual, csv] = tradeSource(a) === "Manual" ? [a, b] : [b, a];
    const batch = tradeBatch(manual);
    const conflict =
      batch &&
      csv.importGroupId &&
      (batch.kind !== "csv" || batch.id !== csv.importGroupId);
    return [
      {
        manual,
        csv,
        reason,
        blocked: conflict
          ? "Beda grup. Pisahkan grup CSV dulu."
          : csv.entryPrice == null || csv.exitPrice == null
            ? "Harga CSV belum lengkap."
            : "",
      },
    ];
  });
}

export function MergeDuplicates({
  candidates,
  total,
  accounts,
  close,
  showDelete,
  save,
}: {
  candidates: ReturnType<typeof mergeCandidates>;
  total: number;
  accounts: JournalAccount[];
  close: () => void;
  showDelete: () => void;
  save: (pairs: { manualId: string; csvId: string }[]) => Promise<void>;
}) {
  const { formatTime, zone } = useJournalTime();
  const dialog = useRef<HTMLDialogElement>(null);
  const names = new Map(accounts.map((a) => [a.id, a.name]));
  const [mode, setMode] = useState<"combine" | "review">("combine");
  const [pairKeys, setPairKeys] = useState<string[]>([]);
  const reviewing = mode === "review";
  const available = candidates.filter((p) => !p.blocked);
  const keyOf = (p: (typeof candidates)[number]) =>
    p.manual.id + ":" + p.csv.id;
  const checkedPairs = available.filter((p) => pairKeys.includes(keyOf(p)));
  const netCsv =
    checkedPairs.reduce((sum, p) => sum + Math.round(p.csv.netPnl * 100), 0) /
    100;
  const netBoth =
    netCsv +
    checkedPairs.reduce(
      (sum, p) => sum + Math.round(p.manual.netPnl * 100),
      0,
    ) /
      100;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  async function combine() {
    if (
      busy ||
      !reviewing ||
      !checkedPairs.length ||
      checkedPairs.length !== pairKeys.length
    )
      return;
    setBusy(true);
    try {
      await save(
        checkedPairs.map(({ manual, csv }) => ({
          manualId: manual.id,
          csvId: csv.id,
        })),
      );
      close();
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Gagal menggabungkan trade.");
    }
  }

  return (
    <dialog
      ref={dialog}
      className="ig-modal jb-index ig-bulk ig-merge"
      aria-label="Gabungkan manual + CSV"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) {
          if (reviewing) setMode("combine");
          else close();
        }
      }}
    >
      <header>
        <div>
          <h3>
            {reviewing
              ? "Gabungkan " + checkedPairs.length + " pasang?"
              : "Gabungkan manual + CSV"}
          </h3>
          <small>
            {reviewing
              ? "Setelah isi jurnal dipindahkan, salinan manual dihapus permanen."
              : "Cek jam, arah dan kontrak sebelum memilih pasangan."}
          </small>
        </div>
        <button
          type="button"
          aria-label="Tutup pilihan"
          onClick={close}
          disabled={busy}
        >
          <X size={17} />
        </button>
      </header>
      {!reviewing && (
        <div className="ig-pick-tools ig-pair-actions">
          <button
            type="button"
            onClick={() =>
              setPairKeys(
                pairKeys.length
                  ? []
                  : available.slice(0, MAX_MERGE_PAIRS).map(keyOf),
              )
            }
            disabled={!available.length}
          >
            {pairKeys.length
              ? "Kosongkan"
              : available.length > MAX_MERGE_PAIRS
                ? "Pilih " + MAX_MERGE_PAIRS + " pertama"
                : "Pilih semua (" + available.length + ")"}
          </button>
          <button type="button" onClick={showDelete}>
            Tinjau penghapusan · {total} pasang
          </button>
        </div>
      )}
      <div key={mode} className="ig-compare ig-pairs">
        <p>
          <b>CSV</b> menentukan entry, exit, arah, kontrak, biaya dan P&amp;L.
          Alasan entry, screenshot, playbook, tag, emosi dan Takeaways dari{" "}
          <b>jurnal manual</b> tetap tersimpan.
        </p>
        {(reviewing ? checkedPairs : candidates).map((pair) => {
          const { manual, csv, reason, blocked } = pair;
          const key = keyOf(pair),
            checked = pairKeys.includes(key);
          return (
            <label key={key} className="ig-pair">
              <span className="ig-pair-head">
                {!reviewing && (
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={
                      !!blocked ||
                      (!checked && pairKeys.length >= MAX_MERGE_PAIRS)
                    }
                    onChange={() =>
                      setPairKeys(
                        checked
                          ? pairKeys.filter((k) => k !== key)
                          : [...pairKeys, key],
                      )
                    }
                  />
                )}
                <strong>
                  {manual.symbol} · {names.get(manual.accountId)}
                </strong>
                <small>{blocked || reason}</small>
              </span>
              {[manual, csv].map((t) => (
                <span key={t.id} className="ig-pair-data">
                  <span>
                    {tradeSource(t)}
                    {tradeBatch(t) && <small>#{tradeBatch(t)?.order}</small>}
                  </span>
                  <span>
                    {formatTime(t.entryTime)} {zone} · {t.direction} ×
                    {t.contracts}
                    {t.entryPrice != null && (
                      <small>
                        {t.entryPrice} → {t.exitPrice}
                        {t.exitTime &&
                          " · " + formatTime(t.exitTime) + " " + zone}
                      </small>
                    )}
                  </span>
                  <b>{formatUsd(t.netPnl, true)}</b>
                </span>
              ))}
              {manual.notes && (
                <small className="ig-pair-note">{manual.notes}</small>
              )}
              <small>
                {[
                  manual.screenshots.length > 0 &&
                    manual.screenshots.length + " foto",
                  manual.playbookId && "Playbook",
                  manual.tagIds.length > 0 && manual.tagIds.length + " tag",
                  manual.importantTakeaway && "Takeaways",
                  !!manual.takeawayPhotos?.length &&
                    manual.takeawayPhotos.length + " foto Takeaways",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </label>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="ig-warning">
          {error}
        </p>
      )}
      <footer>
        <span aria-live="polite">
          {checkedPairs.length} pasang dipilih
          {!!checkedPairs.length && (
            <small>
              Net pilihan {formatUsd(netBoth, true)} → {formatUsd(netCsv, true)}
            </small>
          )}
        </span>
        {reviewing && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setError("");
              setMode("combine");
            }}
          >
            Kembali
          </button>
        )}
        <button
          key={mode}
          className="liquid-cta"
          type="button"
          disabled={
            !checkedPairs.length ||
            checkedPairs.length !== pairKeys.length ||
            busy
          }
          onClick={(e) => {
            if (!reviewing) setMode("review");
            else if (e.detail < 2) void combine();
          }}
        >
          {busy
            ? "Menggabungkan…"
            : reviewing
              ? "Gabungkan " + checkedPairs.length + " pasang"
              : "Tinjau gabungan"}
        </button>
      </footer>
    </dialog>
  );
}
