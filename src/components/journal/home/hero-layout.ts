export const defaultImage = "/obsidian/gallery/911-graphite.webp";
export const minPhotoSize = 50;
export const maxPhotoSize = 150;

export function photoSizeKey(image: string) {
  if (!image.startsWith("data:")) return "size:" + (image || defaultImage);
  // Keep uploaded data URLs out of storage keys. Identify the encoded content once per upload.
  let hash = 2166136261;
  for (let i = 0; i < image.length; i++)
    hash = Math.imul(hash ^ image.charCodeAt(i), 16777619);
  return "size:upload:" + image.length + ":" + (hash >>> 0).toString(36);
}

export function validPhotoSize(value: number) {
  return Number.isInteger(value) &&
    value >= minPhotoSize &&
    value <= maxPhotoSize
    ? value
    : 100;
}

// Fit the visible subject, leaving room for the title, reflection and pointer movement.
export function heroLayout(w: number, h: number, ratio: number, zoom = 1) {
  const compact = w / h < 1.8;
  const cw = Math.min(
    w * (w < 670 ? 0.95 : compact ? 0.9 : 0.81),
    h * 0.76 * ratio,
    h * 2.2,
    1850,
  );
  const ch = cw / ratio;
  const baseline = h * 0.89;
  const y = compact
    ? Math.min(baseline - ch, h * 0.54 - ch * 0.42)
    : baseline - ch;
  // Zoom around the subject's centre. Keep it inside the stage until it exceeds the frame.
  const height = ch * zoom;
  const top = y + (ch - height) / 2;
  return {
    cw: cw * zoom,
    ch: height,
    x: (w - cw * zoom) / 2,
    y: height > h ? (h - height) / 2 : Math.max(0, Math.min(h - height, top)),
    compact,
  };
}
