type Bounds = Pick<DOMRect, "left" | "top" | "width" | "height">;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function matrixPointer() {
  let tx = 0.5,
    ty = 0.5,
    active = false;
  const cursor = {
    x: 0.5,
    y: 0.5,
    a: 0,
    move(clientX: number, clientY: number, rect: Bounds) {
      // The field can receive input before the image has decoded or while
      // the backing canvases are still being resized. Use the visible bounds.
      if (rect.width <= 0 || rect.height <= 0) return;
      const x = (clientX - rect.left) / rect.width;
      const y = (clientY - rect.top) / rect.height;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      tx = clamp(x);
      ty = clamp(y);
      if (cursor.a < 0.001) {
        cursor.x = tx;
        cursor.y = ty;
      }
      active = true;
    },
    reset() {
      active = false;
    },
    advance(seconds: number) {
      // Fade in at the entry point and fade out in place on leave.
      const follow = 1 - Math.exp(-seconds * 25);
      cursor.x += (tx - cursor.x) * follow;
      cursor.y += (ty - cursor.y) * follow;
      cursor.a += (Number(active) - cursor.a) * (1 - Math.exp(-seconds * 14));
      if (!active && cursor.a < 0.001) cursor.a = 0;
    },
  };
  return cursor;
}
