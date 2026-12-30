import { useEffect, useRef, useState } from "react";
import { ImagePlus, Layers, X } from "lucide-react";
import type { ParsedImportTrade } from "@/lib/csv-importers";
import type { JournalTrade } from "@/types/journal";
import { useJournalTime } from "./JournalTime";
import { formatUsd } from "./formatters";
import { tradeBatch } from "@/lib/trade-batch";
import { photoUrl, TAKEAWAY_STAGE } from "@/lib/takeaways";
import type { GroupReview } from "@/lib/import-group";
import { GroupReviewFields } from "./GroupReviewFields";
import { TakeawayField } from "./TakeawayField";
import "./import-group.css";

type Props = {
  accountId: string;
  name: string;
  close: () => void;
  saved: (id: string) => Promise<void>;
} & (
  | { mode: "existing"; rows: JournalTrade[] }
  | { mode: "edit"; rows: JournalTrade[] }
  | {
      mode: "new";
      rows: ParsedImportTrade[];
      sourceTime?: { zone: string; formatTime: (iso: string) => string };
    }
);

export function ImportGroupDialog(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const report = useJournalTime();
  const { zone, formatTime } =
    props.mode === "new" && props.sourceTime ? props.sourceTime : report;
  const editing = props.mode === "edit";
  const originals = editing ? props.rows : [];
  const [review, setReview] = useState<GroupReview>({});
  const allMarked = editing && originals.every((t) => t.importantTakeaway);
  const someMarked = !allMarked && originals.some((t) => t.importantTakeaway);
  const marked = review.importantTakeaway ?? allMarked;
  const oldLesson = originals[0]?.takeawayNote ?? "";
  const mixedLesson = originals.some(
    (t) => (t.takeawayNote ?? "") !== oldLesson,
  );
  const lesson = mixedLesson ? "" : oldLesson;
  const oldPhotos = originals.flatMap((t) => t.takeawayPhotos ?? []);
  const uniquePhotos = [
    ...new Map(
      oldPhotos.map((p) => [p.storageKey.split("/").pop() ?? p.id, p]),
    ).entries(),
  ];
  const previous = originals[0]?.notes ?? "";
  const mixed = originals.some((t) => (t.notes ?? "") !== previous);
  const [notes, setNotes] = useState(mixed ? "" : previous);
  const [replaceNotes, setReplaceNotes] = useState(false);
  const changeNotes = mixed ? replaceNotes : notes !== previous;
  const [remove, setRemove] = useState<string[]>([]);
  const existing = originals.flatMap((t) => t.screenshots);
  const previews = [
    ...new Map(existing.map((s) => [s.storageKey, s])).values(),
  ];
  const [stage, setStage] = useState("ENTRY");
  const [photos, setPhotos] = useState<
    { file: File; stage: string; url: string }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const charts = photos.filter((p) => p.stage !== TAKEAWAY_STAGE);
  const pending = marked ? photos : charts;
  const hasReview = Object.values(review).some((v) => v !== undefined);
  function discard(url: string) {
    URL.revokeObjectURL(url);
    urls.current.delete(url);
    setPhotos(photos.filter((p) => p.url !== url));
    setError("");
  }
  const [error, setError] = useState("");
  const { rows, accountId, close, saved } = props;
  useEffect(() => {
    const modal = dialog.current!;
    const live = urls.current;
    modal.showModal();
    return () => {
      modal.close();
      live.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);
  function add(files: FileList, targetStage = stage) {
    if (busy) return;
    const next = Array.from(files);
    if (
      next.some((f) => !/^image\/(jpeg|png|webp|gif)$/.test(f.type) || !f.size)
    )
      return setError("Pilih gambar PNG, JPG, WebP atau GIF.");
    if (
      pending.length + next.length > 12 ||
      [...pending.map((p) => p.file), ...next].reduce(
        (sum, f) => sum + f.size,
        0,
      ) > 4194304
    )
      return setError("Maksimal 12 screenshot dengan total ukuran 4 MB.");
    setError("");
    setPhotos([
      ...photos,
      ...next.map((file) => {
        const url = URL.createObjectURL(file);
        urls.current.add(url);
        return { file, stage: targetStage, url };
      }),
    ]);
  }
  async function submit() {
    if (busy) return;
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append(
      "group",
      JSON.stringify({
        accountId,
        notes: editing && !changeNotes ? "" : notes,
        mode: props.mode,
        stages: pending.map((p) => p.stage),
        ...(props.mode === "new"
          ? { trades: props.rows }
          : { ids: props.rows.map((t) => t.id) }),
        ...(editing && {
          batch: tradeBatch(originals[0]),
          review: {
            ...review,
            importantTakeaway:
              marked &&
              (review.takeawayNote !== undefined ||
                review.removePhotos?.length ||
                pending.length > charts.length)
                ? true
                : review.importantTakeaway,
          },
          changeNotes,
          remove,
        }),
      }),
    );
    for (const photo of pending) form.append("screenshot", photo.file);
    try {
      const response = await fetch("/api/trades/import/group", {
        method: "POST",
        body: form,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Gagal menyimpan grup.");
      await saved(data.importGroupId).catch(() =>
        window.alert(
          "Grup sudah disimpan. Muat ulang jurnal untuk melihat perubahan.",
        ),
      );
      close();
    } catch (e) {
      setBusy(false);
      setError(e instanceof Error ? e.message : "Cek koneksi dan coba lagi.");
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-label={editing ? "Edit Multi Trade" : "Gabungkan Multi Trade"}
      className="ig-modal"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onPaste={(e) => {
        if (e.clipboardData.files.length) {
          e.preventDefault();
          add(
            e.clipboardData.files,
            (e.target as Element).closest("[data-takeaway]")
              ? TAKEAWAY_STAGE
              : stage,
          );
        }
      }}
    >
      <header>
        <div>
          <h3>
            <Layers size={18} /> {editing ? "Edit Multi Trade" : "Multi Trade"}
          </h3>
          <small>
            {props.name} · {rows.length} entry
          </small>
        </div>
        <strong className="fj-net-amount">
          {formatUsd(
            rows.reduce((s, t) => s + t.netPnl, 0),
            true,
          )}
        </strong>
        <button
          type="button"
          aria-label="Tutup grup"
          disabled={busy}
          onClick={close}
        >
          <X size={18} />
        </button>
      </header>
      <div className="ig-scroll">
        <fieldset disabled={busy}>
          <div className="ig-rows">
            {rows.map((t) => (
              <div key={t.externalHash}>
                <span>
                  {formatTime(t.entryTime)} {zone}
                </span>
                <b>
                  {t.symbol} · {t.direction} ×{t.contracts}
                </b>
                <strong>{formatUsd(t.netPnl, true)}</strong>
              </div>
            ))}
          </div>
          {mixed && (
            <label className="ig-consent">
              <input
                type="checkbox"
                checked={replaceNotes}
                onChange={(e) => setReplaceNotes(e.target.checked)}
              />
              Catatan tiap entry berbeda. Ganti semua catatan dengan alasan yang
              sama.
            </label>
          )}
          <label>
            Alasan entry bersama
            <textarea
              disabled={mixed && !replaceNotes}
              className="liquid-input"
              rows={3}
              maxLength={20000}
              value={notes}
              placeholder={
                mixed && !replaceNotes
                  ? "Catatan lama tetap disimpan."
                  : "Tulis satu alasan untuk semua entry yang dipilih…"
              }
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          {editing && (
            <>
              <GroupReviewFields
                rows={originals}
                review={review}
                change={setReview}
                busy={busy}
              />
              {someMarked && (
                <label>
                  Status Important Takeaways
                  <select
                    className="liquid-input w-full"
                    value={String(review.importantTakeaway)}
                    onChange={(e) =>
                      setReview({
                        ...review,
                        importantTakeaway:
                          e.target.value === "undefined"
                            ? undefined
                            : e.target.value === "true",
                        takeawayNote: undefined,
                        removePhotos: undefined,
                      })
                    }
                  >
                    <option value="undefined">Pertahankan tiap entry</option>
                    <option value="true">Aktifkan semua</option>
                    <option value="false">Nonaktifkan semua</option>
                  </select>
                </label>
              )}
              {(!someMarked || review.importantTakeaway !== undefined) && (
                <TakeawayField
                  groupEdit
                  shared
                  mixedNote={mixedLesson}
                  enabled={marked}
                  toggle={(value) =>
                    setReview({
                      ...review,
                      importantTakeaway:
                        !someMarked && value === allMarked ? undefined : value,
                      takeawayNote: undefined,
                      removePhotos: undefined,
                    })
                  }
                  note={
                    review.takeawayNote === undefined
                      ? lesson
                      : (review.takeawayNote ?? "")
                  }
                  change={(value) =>
                    setReview({
                      ...review,
                      takeawayNote:
                        value === lesson ? undefined : value || null,
                    })
                  }
                  addPhotos={(files) => add(files, TAKEAWAY_STAGE)}
                  photos={[
                    ...uniquePhotos
                      .filter(([, p]) => !review.removePhotos?.includes(p.id))
                      .map(([key, p]) => ({
                        id: p.id,
                        url: photoUrl(p),
                        remove: () =>
                          setReview({
                            ...review,
                            removePhotos: [
                              ...(review.removePhotos ?? []),
                              ...oldPhotos
                                .filter(
                                  (s) =>
                                    (s.storageKey.split("/").pop() ?? s.id) ===
                                    key,
                                )
                                .map((s) => s.id),
                            ],
                          }),
                      })),
                    ...photos
                      .filter((p) => p.stage === TAKEAWAY_STAGE)
                      .map((p) => ({
                        id: p.url,
                        url: p.url,
                        remove: () => discard(p.url),
                      })),
                  ]}
                />
              )}
              {marked && !!review.removePhotos?.length && (
                <button
                  type="button"
                  onClick={() =>
                    setReview({ ...review, removePhotos: undefined })
                  }
                >
                  Batalkan penghapusan foto Takeaways
                </button>
              )}
            </>
          )}
          {existing.length > 0 && (
            <>
              <div className="ig-photos">
                <b>Screenshot saat ini</b>
                <button
                  type="button"
                  onClick={() =>
                    setRemove(remove.length ? [] : existing.map((s) => s.id))
                  }
                >
                  {remove.length
                    ? "Batalkan penghapusan"
                    : "Hapus semua foto lama"}
                </button>
              </div>
              <div className="ig-thumbs">
                {previews.map((s, i) => {
                  const copies = existing.filter(
                    (p) => p.storageKey === s.storageKey,
                  );
                  const marked = remove.includes(s.id);
                  return (
                    <div key={s.id} data-removed={marked}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={photoUrl(s)} alt={s.stage} />
                      <span>
                        {marked
                          ? "Akan dihapus"
                          : s.stage + " · " + copies.length + " entry"}
                      </span>
                      <button
                        type="button"
                        aria-label={
                          (marked ? "Pulihkan" : "Hapus") +
                          " foto lama " +
                          (i + 1)
                        }
                        onClick={() => {
                          const ids = copies.map((p) => p.id);
                          setRemove(
                            marked
                              ? remove.filter((id) => !ids.includes(id))
                              : [...remove, ...ids],
                          );
                        }}
                      >
                        {marked ? "Pulihkan" : <X size={14} />}
                      </button>
                    </div>
                  );
                })}
              </div>
              <small>
                Untuk mengganti foto, tandai foto lama lalu tambahkan yang baru.
                Foto Takeaways tetap tersimpan.
              </small>
            </>
          )}
          <div className="ig-photos">
            <b>Screenshot bersama</b>
            <select
              aria-label="Tahap screenshot"
              className="liquid-input"
              value={stage}
              onChange={(e) => setStage(e.target.value)}
            >
              <option value="ENTRY">Entry</option>
              <option value="EXIT">Exit</option>
              <option value="HTF_BIAS">HTF Bias</option>
              <option value="REVIEW">Review</option>
            </select>
            <button type="button" onClick={() => input.current?.click()}>
              <ImagePlus size={15} /> Tambah
            </button>
            <input
              hidden
              ref={input}
              type="file"
              multiple
              aria-label="Pilih screenshot bersama"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(e) => {
                if (e.target.files) add(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          <small>
            Tempel gambar dengan Ctrl+V atau pilih file. Total maksimal 4 MB.
          </small>
          {!!charts.length && (
            <div className="ig-thumbs">
              {charts.map(({ stage, url }, i) => (
                <div key={url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={stage} />
                  <span>{stage}</span>
                  <button
                    type="button"
                    aria-label={"Hapus screenshot " + (i + 1)}
                    onClick={() => discard(url)}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
          <small>
            {editing
              ? "Perubahan berlaku untuk seluruh grup. " +
                (remove.length ? remove.length + " lampiran akan dihapus." : "")
              : "Jurnal menampilkan satu kartu. Statistik tetap menghitung tiap entry."}
            {props.mode === "existing" &&
              " Catatan dan screenshot lama tetap ada."}
          </small>
          {error && <p role="alert">{error}</p>}
        </fieldset>
      </div>
      <footer>
        <button type="button" disabled={busy} onClick={close}>
          Batal
        </button>
        <button
          type="button"
          disabled={
            busy ||
            (editing &&
              !hasReview &&
              !changeNotes &&
              !pending.length &&
              !remove.length)
          }
          className="liquid-cta"
          onClick={submit}
        >
          {busy
            ? "Menyimpan…"
            : editing
              ? "Simpan perubahan"
              : "Simpan Multi Trade"}
        </button>
      </footer>
    </dialog>
  );
}
