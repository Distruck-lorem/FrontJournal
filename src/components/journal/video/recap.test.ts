import {
  formats,
  layouts,
  placement,
  introDuration,
  introMotion,
  entranceMotion,
} from "./frame";
import {
  alignment,
  entrances,
  amountFont,
  defaultStyle,
  amountParts,
} from "./pnl";
import { describe, expect, it } from "vitest";
import { animatedResult, videoRecap, videoSources } from "./recap";
const row = {
  id: "1",
  accountId: "a",
  symbol: "MNQ",
  direction: "LONG",
  status: "WIN",
  entryTime: "2026-12-11T23:45:00Z",
  netPnl: 120.37,
} as const;
const loss = {
  ...row,
  id: "2",
  entryTime: "2026-12-12T03:15:00Z",
  status: "LOSS",
  netPnl: -60.14,
} as const;
const accounts = [
  { id: "a", accountType: "prop_eval" },
  { id: "b", accountType: "demo" },
];
describe("Profit video", () => {
  it("groups by New York day, omits open trades and sums net results chronologically", () => {
    const { closed, days } = videoSources([
      row,
      loss,
      { ...row, status: "OPEN" },
      { ...row, entryTime: "invalid" },
    ]);
    expect(days.size).toBe(1);
    expect(closed).toEqual([loss, row]);
    expect(videoRecap(closed, accounts)).toMatchObject({
      kind: "EVAL",
      amount: "+$60.23",
      curve: [0, 12037, 6023],
    });
  });
  it("excludes breakeven trades from win rate as in the journal", () => {
    const even = { ...row, id: "3", netPnl: 0, status: "BREAKEVEN" as const };
    expect(videoRecap([even, loss, row], accounts)?.detail).toContain(
      "50% WIN RATE",
    );
  });
  it("preserves losses and labels mixed practice data", () => {
    expect(videoRecap([loss], accounts)?.amount).toEqual("-$60.14");
    expect(
      videoRecap([{ ...loss, accountId: "b" }, row], accounts)?.kind,
    ).toEqual("MIXED / EVAL / SIM");
    expect(videoRecap([], accounts)).toBeNull();
  });
  it.each([
    [302.86, "+$151.43", "+$302.86"],
    [-675, "-$337.50", "-$675.00"],
    [0, "$0.00", "$0.00"],
    [1000.02, "+$500.01", "+$1,000.02"],
  ] as const)(
    "counts from zero to %s and holds the exact result",
    (netPnl, halfway, end) => {
      const recap = videoRecap([{ ...row, netPnl }], accounts)!;
      expect(animatedResult(recap, 0)).toEqual({
        progress: 0,
        amount: "$0.00",
      });
      expect(animatedResult(recap, 1.2)).toEqual({
        progress: 0.5,
        amount: halfway,
      });
      expect(animatedResult(recap, 2.2)).toEqual({ progress: 1, amount: end });
      expect(animatedResult(recap, 15).amount).toBe(end);
      expect(animatedResult(recap, 0.1).amount).toBe("$0.00");
    },
  );
  it("can extend the intro and count independently", () => {
    const recap = videoRecap([row], accounts)!;
    expect(animatedResult(recap, 10.2, 20).progress).toBeCloseTo(0.5);
    expect(animatedResult(recap, 20.3, 20).amount).toBe(recap.amount);
    expect(introMotion(1.5, -521, true, 3).wordY).toBeCloseTo(
      introMotion(0.45, -521, true).wordY,
    );
  });
  it("excludes account identifiers, names and notes from the render data", () => {
    const secret = {
      ...row,
      accountId: "PRIVATE_ACCOUNT",
      notes: "PRIVATE_NOTE",
    };
    expect(JSON.stringify(videoRecap([secret], accounts))).not.toContain(
      "PRIVATE",
    );
  });
});

describe("Video templates", () => {
  it.each([
    ["+$1,234.05", ["+$", "1,234", ".05"]],
    ["-$675.00", ["−$", "675", ".00"]],
    ["$0.00", ["$", "0", ".00"]],
    ["+$0.01", ["+$", "0", ".01"]],
  ] as const)("keeps the sign, grouping and cents for %s", (value, parts) => {
    expect(amountParts(value)).toEqual(parts);
  });
  it("preserves the font and position of each template until customized", () => {
    for (const layout of layouts) {
      const style = defaultStyle(layout);
      expect(amountFont(style, 120)).toBe(
        layout.face + " 120px " + layout.family,
      );
      expect(style.y).toBe(layout.position);
      expect(style.x).toBe(
        layout.align === "left" ? -1 : layout.align === "right" ? 1 : 0,
      );
    }
  });
  it.each(Object.entries(formats))(
    "keeps the result and graph inside the safe area at %s",
    (_, [width, height]) => {
      const unit = Math.min(width, height) / 720;
      const w = width / unit,
        h = height / unit;
      expect(layouts).toHaveLength(10);
      for (const layout of layouts) {
        for (const zoom of [0.4, 1, 1.6])
          for (const horizontal of [-1, 0, 1])
            for (const pos of [-1, layout.position, 1]) {
              const { x, y, top, scale, limitX, limitY } = placement(
                w,
                h,
                layout,
                { scale: zoom, x: horizontal, y: pos },
              );
              expect(limitX).toBeGreaterThan(0);
              expect(limitY).toBeGreaterThan(0);
              expect(y).toBe(limitY * pos);
              expect(Math.abs(y) + 185 * scale).toBeLessThan(-top - 29);
              const start =
                layout.align === "left"
                  ? x
                  : x - (layout.align === "right" ? 556 : 315) * scale;
              const end =
                layout.align === "right"
                  ? x
                  : x + (layout.align === "left" ? 556 : 315) * scale;
              expect(start).toBeGreaterThan(-w / 2 + 25);
              expect(end).toBeLessThan(w / 2 - 25);
            }
      }
    },
  );
});

describe("Aligned P&L entrances", () => {
  it("anchors Muse to the selected edge and lets the entrance override it", () => {
    const style = defaultStyle(layouts[1]);
    expect(style.ornament).toBe("star");
    expect(alignment(style)).toBe("center");
    for (const sign of [-1, 1]) {
      const side = { ...style, x: sign };
      expect(alignment(side)).toBe(sign < 0 ? "left" : "right");
      expect(entranceMotion(side, 0).x * sign).toBeGreaterThan(0);
      expect(entranceMotion({ ...side, entrance: "left" }, 0).x).toBeLessThan(
        0,
      );
      expect(alignment({ ...side, alignment: "center" })).toBe("center");
    }
  });
  it("ends all motions at the selected coordinates with no scale drift", () => {
    for (const entrance of Object.keys(
      entrances,
    ) as (keyof typeof entrances)[]) {
      const motion = entranceMotion(
        { ...defaultStyle(layouts[1]), entrance },
        1,
      );
      expect(Math.abs(motion.x) + Math.abs(motion.y)).toBe(0);
      expect(motion.scale).toBe(1);
    }
  });
});

describe("Matrix-to-header transition", () => {
  it.each([-521, -293])(
    "keeps one continuous upward wordmark at header height %s",
    (top) => {
      const frames = Array.from({ length: 91 }, (_, i) =>
        introMotion(i / 100, top, true),
      );
      for (let i = 1; i < frames.length; i++) {
        const a = frames[i - 1],
          b = frames[i];
        expect(b.wordY).toBeLessThanOrEqual(a.wordY);
        expect(a.wordY - b.wordY).toBeLessThan(16);
        if (i > 24) expect(b.opacity).toBe(1);
        // The mark must clear the word before both settle on the same baseline.
        if (b.wordY - b.logoY < 32)
          expect(b.wordX - b.logoX).toBeGreaterThan(90);
      }
      const header = introMotion(introDuration, top, true);
      expect(header).toMatchObject({
        wordY: top,
        logoY: top,
        wordScale: 1,
        backdrop: 0,
        opacity: 1,
      });
      expect(introMotion(0, top, false)).toEqual(header);
      expect(introMotion(1.3, top, true)).toMatchObject({
        reveal: 1,
        detail: 1,
      });
    },
  );
});
