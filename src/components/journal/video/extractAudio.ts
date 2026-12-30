import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Output,
  WavOutputFormat,
} from "mediabunny";

// Give the music track its own file so it survives revoking the video URL.
export async function extractAudio(
  file: File,
  trim: { start: number; end: number } | undefined,
  signal: AbortSignal,
  progress: (percent: number) => void,
) {
  const input = new Input({
    formats: ALL_FORMATS,
    source: new BlobSource(file),
  });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("Video ini tidak memiliki trek audio.");
    signal.throwIfAborted();
    const target = new BufferTarget();
    const output = new Output({ format: new WavOutputFormat(), target });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: "primary",
      video: { discard: true },
      audio: { codec: "pcm-s16", sampleRate: 48000, numberOfChannels: 2 },
      trim,
      showWarnings: false,
    });
    if (!conversion.isValid)
      throw new Error(
        "Format audio tidak didukung. Coba video MP4 dengan audio AAC.",
      );
    signal.throwIfAborted();
    const cancel = () => void conversion.cancel();
    signal.addEventListener("abort", cancel, { once: true });
    try {
      conversion.onProgress = (ratio) => progress(Math.round(ratio * 100));
      await conversion.execute();
      signal.throwIfAborted();
      if (!target.buffer || target.buffer.byteLength <= 80)
        throw new Error("Tidak ada audio pada potongan ini.");
      const name = file.name.replace(/\.[^.]+$/, "") + "-audio.wav";
      return new File([target.buffer], name, { type: "audio/wav" });
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  } finally {
    input.dispose();
  }
}
