import { describe, expect, it } from "vitest";
import {
  cropVideo,
  exportSizes,
  fps,
  sequence,
  fitDuration,
  animationTiming,
  parseDuration,
  maxDuration,
  layersAt,
  sampleTimes,
} from "./timeline";
describe("Story MP4 timeline", () => {
  it("exports Full HD independently of the preview", () => {
    expect(exportSizes).toEqual({
      "9:16": [1080, 1920],
      "16:9": [1920, 1080],
      "1:1": [1080, 1080],
    });
    expect(fps).toBe(60);
  });
  it.each([
    ["12,5", 12.5],
    ["1:30", 90],
    ["00:03.25", 3.25],
    ["1.01", 61 / 60],
    ["5:00", 300],
    ["1", 1],
  ] as const)(
    "accepts custom length %s on the video frame grid",
    (value, expected) => {
      expect(parseDuration(value)).toBe(expected);
    },
  );
  it.each([
    "",
    "1:60",
    "0",
    "0.95",
    "300.01",
    "-4",
    "12s",
    "1:",
    "2:3",
    "1.234",
    "NaN",
  ])("rejects invalid duration %s", (value) => {
    expect(parseDuration(value)).toBeNull();
  });
  it("keeps the end amount readable with or without an intro", () => {
    for (const duration of [1, 1.25, 2, 3.5, 8, 90, 300])
      for (const intro of [true, false]) {
        const t = animationTiming(duration, intro, 3, 300);
        expect(t.introTime + t.countSeconds + 0.5).toBeLessThanOrEqual(
          duration + 1e-8,
        );
        expect(t.countSeconds).toBeGreaterThanOrEqual(0.2);
        if (!intro) expect(t.introTime).toBe(0);
      }
    expect(animationTiming(8, true, 0.9, 2)).toMatchObject({
      introTime: 0.9,
      countSeconds: 2,
    });
  });
  it("fits a short trim or a long clip, including the supported bounds", () => {
    for (const [end, expected] of [
      [0.5, 1],
      [3.5, 3.5],
      [95, 95],
      [600, maxDuration],
    ]) {
      expect(fitDuration(sequence([{ offset: 0, end }], 0))).toBe(expected);
    }
  });
  it.each([1, 3.25, 5, 8, 10, 12.5, 15, 30, 60, 90, 300])(
    "uses exactly 60 frames per second over %i seconds",
    (duration) => {
      const frames = Array.from(
        sampleTimes(
          sequence([{ offset: 0, end: maxDuration }], 0)[0],
          0,
          0,
          duration * fps,
        ),
      );
      expect(frames).toHaveLength(duration * 60);
      expect(frames[0]).toBe(0);
      expect(frames.at(-1)).toBeCloseTo(duration - 1 / 60, 10);
    },
  );
  it("loops only the trimmed interval in the single clip editor", () => {
    const parts = sequence([{ offset: 1, end: 3 }], 0.5, 5);
    const times = parts.flatMap((p) => Array.from(sampleTimes(p, 1, 0, 300)));
    expect(times).toHaveLength(300);
    expect(times[120]).toBe(1);
    expect(times[121]).toBeCloseTo(1 + 1 / 60);
  });
  it("aligns sound, picture and trim offsets through the join", () => {
    const clips = [
      { offset: 1, end: 4 },
      { offset: 2, end: 5 },
    ];
    const parts = sequence(clips, 0.5);
    expect(fitDuration(parts)).toBe(5.5);
    expect(parts.map((p) => p.start)).toEqual([0, 150]);
    const pair = layersAt(parts, 165);
    expect(pair.map((l) => l.gain)).toEqual([0.5, 0.5]);
    expect(pair[1].mix).toBe(0.5);
    expect(pair.map((l) => clips[l.part.index].offset + l.time)).toEqual([
      3.75, 2.25,
    ]);
    expect(layersAt(parts, 180)).toHaveLength(1);
    expect(layersAt(sequence(clips, 0), 180)[0].part.index).toBe(1);
  });
  it("limits overlaps and repeats in order with no gaps or triple layers", () => {
    const clips = [
      { offset: 1.1, end: 1.3 },
      { offset: 0.2, end: 0.8 },
      { offset: 0, end: 2 },
    ];
    const parts = sequence(clips, 2, 8);
    expect(parts.slice(0, 5).map((p) => p.index)).toEqual([0, 1, 2, 0, 1]);
    for (let i = 0; i < 480; i++) {
      const layers = layersAt(parts, i);
      expect(layers.length).toBeLessThanOrEqual(2);
      expect(layers.reduce((s, l) => s + l.gain, 0)).toBeCloseTo(1);
      for (const { part, time } of layers)
        expect(time + clips[part.index].offset).toBeLessThan(
          clips[part.index].end,
        );
    }
    expect(sequence([], 1, 10)).toEqual([]);
    expect(fitDuration(sequence(clips, 1))).toEqual(2.4);
    expect(fitDuration(sequence([{ offset: 0, end: 61 }], 1))).toEqual(61);
  });
  it("uses the same zoom and pan at preview and export sizes", () => {
    for (const scale of [1, 1.5]) {
      expect(
        cropVideo(720 * scale, 1280 * scale, 1920, 1080, 2, 1, -1),
      ).toEqual({ left: 1616, top: 0, width: 304, height: 540 });
    }
  });
});
