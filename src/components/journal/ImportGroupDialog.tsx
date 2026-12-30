import { useEffect, useRef, useState } from "react";
import { ImagePlus, Layers, X } from "lucide-react";
import type { ParsedImportTrade } from "@/lib/csv-importers";
import type { JournalTrade } from "@/types/journal";
import { formatUsd, formatNyTime } from "./formatters";
import { tradeBatch } from "@/lib/trade-batch";
import { photoUrl } from "@/lib/takeaways";
import "./import-group.css";

type Props = {
  accountId: string;
  name: string;
  close: () => void;
  saved: (id: string) => Promise<void>;
} & (
  | { mode: "existing"; rows: JournalTrade[] }
  | { mode: "edit"; rows: JournalTrade[] }
  | { mode: "new"; rows: ParsedImportTrade[] }
);

export function ImportGroupDialog(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const urls = useRef(new Set<string>());
  const editing = props.mode === "edit";
  const originals = editing ? props.rows : [];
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
  function add(files: FileList) {
    if (busy) return;
    const next = Array.from(files);
    if (
      next.some((f) => !/^image\/(jpeg|png|webp|gif)$/.test(f.type) || !f.size)
    )
      return setError("Pilih gambar PNG, JPG, WebP atau GIF.");
    if (
      photos.length + next.length > 12 ||
      [...photos.map((p) => p.file), ...next].reduce(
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
        return { file, stage, url };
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
        stages: photos.map((p) => p.stage),
        ...(props.mode === "new"
          ? { trades: props.rows }
          : { ids: props.rows.map((t) => t.id) }),
        ...(editing && {
          batch: tradeBatch(originals[0]),
          changeNotes,
          remove,
        }),
      }),
    );
    for (const photo of photos) form.append("screenshot", photo.file);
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
          add(e.clipboardData.files);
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
                <span>{formatNyTime(t.entryTime)} ET</span>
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
          {!!photos.length && (
            <div className="ig-thumbs">
              {photos.map(({ stage, url }, i) => (
                <div key={url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={stage} />
                  <span>{stage}</span>
                  <button
                    type="button"
                    aria-label={"Hapus screenshot " + (i + 1)}
                    onClick={() => {
                      URL.revokeObjectURL(url);
                      urls.current.delete(url);
                      setPhotos(photos.filter((p) => p.url !== url));
                      setError("");
                    }}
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
            (editing && !changeNotes && !photos.length && !remove.length)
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
