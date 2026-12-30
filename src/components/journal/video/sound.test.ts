import { describe, expect, it } from "vitest";
import { applyAudioFades, continuousAudio } from "./record";
import { edgeLevel, followMedia, fps, type EdgeFades } from "./timeline";

const fades: EdgeFades = { duration: 4, start: 1, end: 0.5, target: "both" };

function createBuffer(count: number, length: number, sampleRate: number) {
  const channels = Array.from(
    { length: count },
    () => new Float32Array(length),
  );
  return {
    numberOfChannels: count,
    length,
    sampleRate,
    getChannelData: (channel: number) => channels[channel],
  } as AudioBuffer;
}

describe("Story preview and MP4 sound", () => {
  it("follows small offsets without jumps or rewinding the clock", () => {
    expect(followMedia(2, 0.005, 1 / fps)).toBe(2);
    expect(followMedia(2, 0.08, 1 / fps)).toBeCloseTo(2.002);
    expect(followMedia(2, -0.2, 1 / fps)).toBeCloseTo(1.998);
    expect(followMedia(2, -1, 1 / fps)).toBe(2);
  });
  it("uses the actual final frame for video and keeps each edge optional", () => {
    expect(edgeLevel(fades, 0, "video")).toBe(0);
    expect(edgeLevel(fades, 0.5, "video")).toBe(0.5);
    expect(edgeLevel(fades, 4 - 1 / fps, "video")).toBeCloseTo(0);
    expect(edgeLevel({ ...fades, start: 0 }, 0, "audio")).toBe(1);
    expect(edgeLevel({ ...fades, end: 0 }, 4, "video")).toBe(1);
    expect(edgeLevel({ ...fades, target: "audio" }, 0, "video")).toBe(1);
  });
  it("fades both channels of the final mix without changing video-only audio", () => {
    const stereo = createBuffer(2, 192000, 48000);
    for (const ch of [0, 1]) stereo.getChannelData(ch).fill(1);
    applyAudioFades(stereo, { ...fades, target: "video" });
    expect(stereo.getChannelData(0)[0]).toBe(1);
    applyAudioFades(stereo, fades);
    for (const ch of [0, 1]) {
      const samples = stereo.getChannelData(ch);
      expect(samples[0]).toBe(0);
      expect(samples[24000]).toBe(0.5);
      expect(samples[96000]).toBe(1);
      expect(samples[180000]).toBe(0.5);
      expect(samples.at(-1)).toBeCloseTo(0, 6);
    }
  });
  it("stitches jittery packets on their native sample grid while retaining real gaps", async () => {
    async function* packets() {
      for (const timestamp of [0, 0.021, 0.039, 0.08]) {
        const buffer = createBuffer(1, 882, 44100);
        buffer.getChannelData(0).fill(1);
        yield { timestamp, buffer };
      }
    }
    const joined = await continuousAudio(
      { createBuffer } as BaseAudioContext,
      packets(),
      0.01,
      0.08,
      new AbortController().signal,
    );
    const pcm = joined!.getChannelData(0);
    expect(pcm.length).toBe(3528);
    expect(pcm.slice(0, 2205).every((s) => s === 1)).toBe(true);
    expect(pcm.slice(2205, 3087).every((s) => s === 0)).toBe(true);
    expect(pcm.slice(3087).every((s) => s === 1)).toBe(true);
  });
});
