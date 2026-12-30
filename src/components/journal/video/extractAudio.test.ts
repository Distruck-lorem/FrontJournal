import {
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  MovOutputFormat,
  Output,
  Input,
  BlobSource,
  ALL_FORMATS,
} from "mediabunny";
import { expect, it } from "vitest";
import { extractAudio } from "./extractAudio";

async function sourceClip() {
  const target = new BufferTarget();
  const output = new Output({ format: new MovOutputFormat(), target });
  const audio = new AudioSampleSource({ codec: "pcm-s16" });
  output.addAudioTrack(audio);
  await output.start();
  const sample = new AudioSample({
    data: new Int16Array(48000),
    format: "s16",
    numberOfChannels: 1,
    sampleRate: 48000,
    timestamp: 0,
  });
  await audio.add(sample);
  sample.close();
  await output.finalize();
  return new File([target.buffer!], "source.mov");
}

it("creates a reusable, trimmed WAV from the source audio track", async () => {
  const file = await extractAudio(
    await sourceClip(),
    { start: 0.25, end: 0.75 },
    new AbortController().signal,
    () => {},
  );
  expect(file.name).toBe("source-audio.wav");
  expect(file.type).toBe("audio/wav");
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    expect(await input.computeDuration()).toBeCloseTo(0.5, 3);
    expect(await input.getPrimaryAudioTrack()).toBeTruthy();
    expect(await input.getPrimaryVideoTrack()).toBeNull();
  } finally {
    input.dispose();
  }
});
it("cancels before producing a replacement track", async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(
    extractAudio(await sourceClip(), undefined, controller.signal, () => {}),
  ).rejects.toMatchObject({ name: "AbortError" });
});
