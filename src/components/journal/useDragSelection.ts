import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

// Recompute from the initial set so reversing the drag also undoes its tail.
export function selectRange<T>(
  rows: T[],
  initial: T[],
  start: number,
  end: number,
  max: number,
  accept: (row: T, first: T) => boolean,
) {
  const next = new Set(initial);
  const adding = !next.has(rows[start]);
  const step = start <= end ? 1 : -1;
  for (let i = start; ; i += step) {
    const row = rows[i];
    if (!adding) next.delete(row);
    else if (next.size < max && accept(row, initial[0] ?? rows[start]))
      next.add(row);
    if (i === end) break;
  }
  return [...next];
}

export function useDragSelection<T>(
  rows: T[],
  picked: T[],
  change: (items: T[]) => void,
  max = Infinity,
  accept: (row: T, first: T) => boolean = () => true,
) {
  const stop = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  useEffect(() => () => stop.current?.(), []);
  function down(e: PointerEvent<HTMLElement>) {
    const list = e.currentTarget;
    const target = e.target as HTMLElement;
    const row = target.closest<HTMLElement>("[data-pick]");
    if (!row || row.matches(":disabled") || !e.isPrimary || e.button !== 0)
      return;
    dragged.current = false;
    if (e.pointerType === "touch" && !target.closest(".jb-check, input"))
      return;
    const start = Number(row.dataset.pick);
    let end = start;
    let y = e.clientY;
    let frame = 0;
    const pointer = e.pointerId;
    const elements = Array.from(
      list.querySelectorAll<HTMLElement>("[data-pick]"),
    );
    const bounds = list.getBoundingClientRect();
    function update() {
      frame = 0;
      const edge = y < bounds.top + 22 ? -1 : y > bounds.bottom - 22 ? 1 : 0;
      let index = end;
      while (
        index < elements.length - 1 &&
        y > elements[index].getBoundingClientRect().bottom
      )
        index++;
      while (index > 0 && y < elements[index].getBoundingClientRect().top)
        index--;
      if (index !== end) {
        end = index;
        dragged.current = true;
        change(selectRange(rows, picked, start, end, max, accept));
      }
      if (edge && dragged.current) {
        const before = list.scrollTop;
        list.scrollTop += edge * 8;
        if (before !== list.scrollTop) frame = requestAnimationFrame(update);
      }
    }
    function move(event: globalThis.PointerEvent) {
      if (event.pointerId !== pointer) return;
      y = event.clientY;
      cancelAnimationFrame(frame);
      update();
    }
    function finish() {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      window.removeEventListener("blur", finish);
      stop.current = null;
    }
    stop.current?.();
    stop.current = finish;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    window.addEventListener("blur", finish);
  }
  return {
    onPointerDown: down,
    onClickCapture(e: MouseEvent<HTMLElement>) {
      if (!dragged.current || !e.detail) return;
      dragged.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
