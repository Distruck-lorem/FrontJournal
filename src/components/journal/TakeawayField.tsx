import { Bookmark, ImagePlus, X } from "lucide-react";
import { useRef } from "react";
import styles from "./Takeaways.module.css";

export function TakeawayField({
  enabled,
  toggle,
  note,
  change,
  shared,
  focus,
  photos,
  addPhotos,
  mixedNote,
  groupEdit,
}: {
  enabled: boolean;
  toggle: (enabled: boolean) => void;
  note: string;
  change: (note: string) => void;
  shared: boolean;
  focus?: boolean;
  photos: { id: string; url: string; remove: () => void }[];
  addPhotos: (files: FileList) => void;
  mixedNote?: boolean;
  groupEdit?: boolean;
}) {
  const picker = useRef<HTMLInputElement>(null);
  return (
    <section className={styles.field} data-takeaway={enabled || undefined}>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label="Important Takeaways"
        aria-describedby="takeaway-hint"
        onClick={() => toggle(!enabled)}
      >
        <Bookmark size={19} fill={enabled ? "currentColor" : "none"} />
        <span>
          <strong>Important Takeaways</strong>
          <small id="takeaway-hint">
            {enabled
              ? shared
                ? "Catatan dan foto berlaku untuk semua trade dalam grup ini."
                : "Trade ini akan muncul di halaman Takeaways."
              : photos.length || note.trim()
                ? "Catatan dan foto tersimpan tetap ada. Foto baru hanya diunggah jika aktif."
                : "Tandai untuk ditinjau lagi di halaman Takeaways."}
          </small>
        </span>
        <span className={styles.switchTrack} />
      </button>
      {enabled && (
        <div className={styles.editor}>
          <label>
            Pelajaran penting
            <textarea
              aria-label="Pelajaran penting"
              autoFocus={focus}
              className="liquid-input"
              rows={3}
              maxLength={4000}
              placeholder="Apa yang akan kamu ulangi atau ubah di trade berikutnya?"
              value={note}
              onChange={(e) => change(e.target.value)}
            />
            <small>
              {mixedNote
                ? "Pelajaran tiap entry berbeda. Biarkan kosong untuk mempertahankannya atau ketik untuk mengganti semua."
                : "Kosongkan untuk menggunakan catatan jurnal."}
            </small>
          </label>
          <div className={styles.upload}>
            <strong>Foto khusus Takeaways</strong>
            <input
              hidden
              ref={picker}
              type="file"
              multiple
              aria-label="Pilih foto takeaway"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={(event) => {
                if (event.target.files) addPhotos(event.target.files);
                event.target.value = "";
              }}
            />
            <button type="button" onClick={() => picker.current?.click()}>
              <ImagePlus size={16} /> Tambah foto
            </button>
            <small>
              Atau tekan Ctrl+V di kolom pelajaran.{" "}
              {groupEdit
                ? "Total 4 MB termasuk screenshot chart."
                : "Maks. 4 MB per foto."}{" "}
              Foto hanya tampil di Takeaways dan detail trade.
            </small>
            {photos.length > 0 && (
              <div className={styles.thumbs}>
                {photos.map((photo, i) => (
                  <div key={photo.id}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={photo.url} alt={"Foto takeaway " + (i + 1)} />
                    <button
                      type="button"
                      onClick={photo.remove}
                      aria-label={"Hapus foto takeaway " + (i + 1)}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
