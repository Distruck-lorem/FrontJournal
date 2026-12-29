import { describe, expect, it } from "vitest";
import { heroLayout } from "./hero-layout";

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
