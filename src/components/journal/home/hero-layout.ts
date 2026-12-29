// Fit the visible subject, leaving room for the title, reflection and pointer movement.
export function heroLayout(w: number, h: number, ratio: number) {
  const compact = w / h < 1.8;
  const cw = Math.min(
    w * (w < 670 ? 0.95 : compact ? 0.9 : 0.81),
    h * 0.76 * ratio,
    h * 2.2,
    1850,
  );
  const ch = cw / ratio;
  const x = (w - cw) / 2;
  const baseline = h * 0.89;
  const y = compact
    ? Math.min(baseline - ch, h * 0.54 - ch * 0.42)
    : baseline - ch;
  return { cw, ch, x, y, compact };
}
