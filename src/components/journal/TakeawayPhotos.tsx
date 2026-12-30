import { useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { photoUrl } from "@/lib/takeaways";
import type { JournalScreenshot } from "@/types/journal";
import styles from "./Takeaways.module.css";

export function TakeawayContent({
  photos,
  children,
}: {
  photos: JournalScreenshot[];
  children: ReactNode;
}) {
  if (!photos.length) return children;
  return (
    <div className={styles.lesson}>
      <Gallery photos={photos} />
      <div>{children}</div>
    </div>
  );
}

function Gallery({ photos }: { photos: JournalScreenshot[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const current = Math.min(index, photos.length - 1);
  const photo = photos[current];
  const move = (step: number) =>
    setIndex((current + step + photos.length) % photos.length);
  const controls = photos.length > 1 && (
    <div className={styles.controls}>
      <button
        type="button"
        aria-label="Foto sebelumnya"
        onClick={() => move(-1)}
      >
        <ChevronLeft size={16} />
      </button>
      <span aria-live="polite">
        {current + 1} / {photos.length}
      </span>
      <button
        type="button"
        aria-label="Foto berikutnya"
        onClick={() => move(1)}
      >
        <ChevronRight size={16} />
      </button>
    </div>
  );
  const image = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      key={photo.id}
      src={photoUrl(photo)}
      alt={photo.caption || "Foto takeaway " + (current + 1)}
      loading="lazy"
      onError={(event) => {
        // Presigned URLs can expire while the journal stays open.
        if (photo.url && event.currentTarget.getAttribute("src") === photo.url)
          event.currentTarget.src = photoUrl({ ...photo, url: null });
      }}
    />
  );
  return (
    <div className={styles.gallery}>
      <button
        type="button"
        className={styles.enlarge}
        aria-label="Perbesar foto takeaway"
        onClick={() => dialog.current?.showModal()}
      >
        {image}
        <Maximize2 size={15} />
      </button>
      {controls}
      <dialog
        ref={dialog}
        className={styles.viewer}
        aria-label="Foto Important Takeaways"
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") move(-1);
          if (event.key === "ArrowRight") move(1);
        }}
      >
        {image}
        {controls}
        <button
          type="button"
          aria-label="Tutup foto"
          onClick={() => dialog.current?.close()}
        >
          <X size={20} />
        </button>
      </dialog>
    </div>
  );
}
