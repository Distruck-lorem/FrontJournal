import { describe, expect, it } from "vitest";
import {
  defaultImage,
  heroLayout,
  photoSizeKey,
  validPhotoSize,
} from "./hero-layout";

describe("Dashboard artwork", () => {
  it("gives the P1 more height without shrinking the wide 911", () => {
    const p1 = heroLayout(2400, 760, 2.097);
    const porsche = heroLayout(2400, 760, 3.314);
    expect(p1.cw).toBeGreaterThan(760 * 0.59 * 2.097 * 1.25);
    expect(porsche.cw).toBeGreaterThanOrEqual(760 * 0.64 * 3.314);
    expect(p1.cw / porsche.cw).toBeGreaterThan(0.7);
    expect(p1.y + p1.ch).toBeCloseTo(porsche.y + porsche.ch);
  });

  it.each([
    [320, 360],
    [390, 260],
    [820, 490],
    [1440, 480],
    [2560, 900],
  ])("keeps portrait and landscape subjects in frame at %i x %i", (w, h) => {
    for (const ratio of [0.52, 1, 1.6, 2.097, 3.314, 4]) {
      const { cw, ch, x, y } = heroLayout(w, h, ratio);
      expect(cw / ch).toBeCloseTo(ratio);
      expect(x * 2 + cw).toBeCloseTo(w);
      expect(x).toBeGreaterThan(w * 0.016);
      expect(y).toBeGreaterThan(h * 0.12);
      expect(y + ch).toBeLessThan(h * 0.9);
    }
  });
});

describe("Per-image sizing", () => {
  it("shares the default 911 preference with the gallery selection", () => {
    expect(photoSizeKey("")).toEqual(photoSizeKey(defaultImage));
    expect(photoSizeKey("")).not.toEqual(
      photoSizeKey("/obsidian/gallery/hillside.webp"),
    );
  });

  it("distinguishes uploads without storing their data in the key", () => {
    const prefix = "data:image/webp;base64," + "ABCD".repeat(500);
    const key = photoSizeKey(prefix + "a");
    expect(key).toBe(photoSizeKey(prefix + "a"));
    expect(key).not.toBe(photoSizeKey(prefix + "b"));
    expect(key).not.toContain("data:");
    expect(key.length).toBeLessThan(50);
  });

  it("ignores invalid stored sizes", () => {
    for (const n of [49, 151, NaN, Infinity, 80.5])
      expect(validPhotoSize(n)).toBe(100);
    for (const n of [50, 93, 150]) expect(validPhotoSize(n)).toBe(n);
  });

  it.each([0.5, 0.87, 1.15, 1.5])(
    "applies %sx to both dimensions and keeps the subject centered",
    (zoom) => {
      for (const [w, h, ratio] of [
        [1280, 404, 2.097],
        [390, 290, 3.314],
        [900, 500, 0.6],
      ]) {
        const base = heroLayout(w, h, ratio);
        const scaled = heroLayout(w, h, ratio, zoom);
        expect(scaled.cw).toBeCloseTo(base.cw * zoom);
        expect(scaled.ch).toBeCloseTo(base.ch * zoom);
        expect(scaled.x * 2 + scaled.cw).toBeCloseTo(w);
        if (scaled.ch > h) expect(scaled.y * 2 + scaled.ch).toBeCloseTo(h);
        else {
          expect(scaled.y).toBeGreaterThanOrEqual(0);
          expect(scaled.y + scaled.ch).toBeLessThanOrEqual(h);
        }
      }
    },
  );
});
