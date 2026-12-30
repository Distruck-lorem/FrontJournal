import { describe, expect, it } from "vitest";
import {
  cutPoint,
  editClip,
  editMusic,
  musicWindows,
  sequence,
  splitMusic,
  fps,
} from "./timeline";
describe("direct timeline editing", () => {
  const clips = [
    { url: "one", offset: 1, end: 5 },
    { url: "two", offset: 0, end: 3 },
  ];
  it("splits at the cursor, preserves total length and avoids adding an extra transition", () => {
    const part = sequence(clips, 0.5)[0];
    const point = cutPoint(clips[0], part, 2)!;
    expect(point).toBe(3);
    const split = sequence(
      [
        { ...clips[0], end: point },
        { url: "new", cutFrom: "one", offset: point, end: 5 },
        clips[1],
      ],
      0.5,
    );
    expect(split.map((p) => p.fadeIn)).toEqual([0, 0, 30]);
    expect(split.at(-1)?.stop).toBe(6.5 * fps);
    expect(cutPoint(clips[0], part, 3.9)).toBeNull();
  });
  it("keeps draggable edges on the source and prevents crossing", () => {
    const clip = { length: 8, offset: 1, end: 4 };
    expect(editClip(clip, "left", -4)).toEqual({ offset: 0, end: 4 });
    expect(editClip(clip, "right", -8)).toEqual({ offset: 1, end: 1.2 });
    expect(editClip(clip, "left", 1 / fps).offset).toBeCloseTo(1 + 1 / fps);
  });
  it("trims the audio source and slides it without changing the selected part", () => {
    const original = [{ at: 0, offset: 0, span: 8 }];
    const left = editMusic(original, 0, "left", 1, 8);
    const right = editMusic(left, 0, "right", -2, 8);
    const moved = editMusic(right, 0, "body", 1, 8);
    expect(moved).toEqual([{ at: 2, offset: 1, span: 5 }]);
    expect(musicWindows(moved, 3, 8)).toEqual([
      { at: 2, offset: 1, span: 2 },
      { at: 4, offset: 0, span: 3 },
    ]);
    expect(musicWindows(moved, 3, 3)).toEqual([{ at: 2, offset: 1, span: 1 }]);
  });
  it("preserves gaps, clamps overlapping edits, and cuts audio without restarting", () => {
    const split = splitMusic([{ at: 1, offset: 1, span: 5 }], 0, 3);
    expect(split[1]).toEqual({ at: 3, offset: 3, span: 3 });
    expect(editMusic(split, 1, "body", -1, 8)).toEqual(split);
    const shifted = editMusic(split, 1, "body", 1, 8);
    expect(musicWindows(shifted, 10, 8)).toEqual([
      { at: 1, offset: 1, span: 2 },
      { at: 4, offset: 3, span: 3 },
    ]);
    expect(splitMusic(split, 1, 3.01)).toBe(split);
  });
});
