import { Bookmark } from "lucide-react";
import styles from "./Takeaways.module.css";

export function TakeawayField({
  enabled,
  toggle,
  note,
  change,
  shared,
  focus,
}: {
  enabled: boolean;
  toggle: (enabled: boolean) => void;
  note: string;
  change: (note: string) => void;
  shared: boolean;
  focus?: boolean;
}) {
  return (
    <section className={styles.field}>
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
                ? "Satu catatan untuk semua trade dalam grup ini."
                : "Trade ini akan muncul di halaman Takeaways."
              : note.trim()
                ? "Catatan tetap tersimpan saat penanda dimatikan."
                : "Tandai untuk ditinjau lagi di halaman Takeaways."}
          </small>
        </span>
        <span className={styles.switchTrack} />
      </button>
      {enabled && (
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
          <small>Kosongkan untuk menggunakan catatan jurnal.</small>
        </label>
      )}
    </section>
  );
}
