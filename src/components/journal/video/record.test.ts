import { describe, expect, it } from "vitest";
import { clipTime, cropVideo, exportSizes, fps, frameTimes } from "./timeline";
describe("Story MP4 timeline", () => {
  it("exports Full HD independently of the preview", () => {
    expect(exportSizes).toEqual({
      "9:16": [1080, 1920],
      "16:9": [1920, 1080],
      "1:1": [1080, 1080],
    });
    expect(fps).toBe(60);
  });
  it.each([5, 8, 10, 15, 30, 60])(
    "uses exactly 60 frames per second over %i seconds",
    (duration) => {
      const frames = Array.from(frameTimes(duration, 0, 80, 0));
      expect(frames).toHaveLength(duration * 60);
      expect(frames[0]).toBe(0);
      expect(frames.at(-1)).toBeCloseTo(duration - 1 / 60, 10);
    },
  );
  it("loops only the trimmed clip", () => {
    const frames = Array.from(frameTimes(5, 1, 3, 0.005));
    expect(frames[0]).toBe(1);
    expect(frames[120]).toBe(1);
    expect(frames[121]).toBeCloseTo(1 + 1 / 60);
    expect(clipTime(1.2, 0.1, 0.4)).toBeCloseTo(0.1);
    for (const time of frameTimes(5, 0.1, 0.4, 0))
      expect(time >= 0.1 && time < 0.4).toBe(true);
  });
  it("uses the same zoom and pan at preview and export sizes", () => {
    for (const scale of [1, 1.5]) {
      expect(
        cropVideo(720 * scale, 1280 * scale, 1920, 1080, 2, 1, -1),
      ).toEqual({ left: 1616, top: 0, width: 304, height: 540 });
    }
  });
});
