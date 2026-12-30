import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  canEncodeAudio,
  canEncodeVideo,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  VideoSampleSink,
} from "mediabunny";
import { drawFrame, type Design, type formats } from "./frame";
import { exportSizes, fps, frameTimes } from "./timeline";

type Media = {
  file: File;
  offset: number;
  length: number;
  end?: number;
  volume: number;
};
type Options = {
  design: Design;
  ratio: keyof typeof formats;
  duration: number;
  clip: Media | null;
  music: Media | null;
  signal: AbortSignal;
  progress: (time: number, frame: HTMLCanvasElement) => void;
};

const sampleRate = 48000;
const audioConfig = { numberOfChannels: 2, sampleRate, bitrate: 192000 };

// Decode only the part used in the edit, even for a long source clip.
async function scheduleAudio(
  ctx: OfflineAudioContext,
  input: Input,
  media: Media,
  signal: AbortSignal,
) {
  if (!media.volume) return false;
  const track = await input.getPrimaryAudioTrack();
  if (!track) return false;
  const gain = ctx.createGain();
  gain.gain.value = media.volume / 100;
  gain.connect(ctx.destination);
  const play = (
    buffer: AudioBuffer,
    time: number,
    offset: number,
    duration: number,
    loop = false,
  ) => {
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.loop = loop;
    if (loop && media.end != null) {
      node.loopStart = media.offset;
      node.loopEnd = Math.min(media.end, buffer.duration);
    }
    node.connect(gain);
    node.start(time, offset, duration);
  };
  const length = ctx.length / ctx.sampleRate;
  const start = media.offset % media.length;
  const stop = media.end ?? media.length;
  if (media.length <= 90 && media.file.size <= 48 * 1024 * 1024) {
    let decoded: AudioBuffer | null = null;
    try {
      decoded = await ctx.decodeAudioData(await media.file.arrayBuffer());
    } catch {
      /* Some video containers require demuxing first. */
    }
    signal.throwIfAborted();
    if (
      decoded &&
      (media.end == null || decoded.duration >= media.end - 0.025)
    ) {
      play(decoded, 0, start % decoded.duration, length, true);
      return true;
    }
  }
  if (!(await track.canDecode()))
    throw new Error(
      "Format audio klip tidak didukung. Coba MP3, WAV, atau AAC.",
    );
  const sink = new AudioBufferSink(track);
  let offset = start;
  for (let at = 0; at < length; ) {
    const span = Math.min(stop - offset, length - at);
    if (span < 1e-7) break;
    for await (const { buffer, timestamp, duration } of sink.buffers(
      offset,
      offset + span,
    )) {
      signal.throwIfAborted();
      const from = Math.max(timestamp, offset),
        end = Math.min(timestamp + duration, offset + span);
      if (end > from)
        play(buffer, at + from - offset, from - timestamp, end - from);
    }
    at += span;
    offset = media.end != null ? start : 0;
  }
  return true;
}

function open(media: Media) {
  return new Input({
    source: new BlobSource(media.file),
    formats: ALL_FORMATS,
  });
}

export async function recordVideo({
  design,
  ratio,
  duration,
  clip,
  music,
  signal,
  progress,
}: Options) {
  const [width, height] = exportSizes[ratio];
  const bitrate = width === height ? 9_000_000 : 15_000_000;
  if (
    !(await canEncodeVideo("avc", { width, height, frameRate: fps, bitrate }))
  ) {
    throw new Error(
      "Perangkat ini belum mendukung ekspor MP4 H.264 1080p 60 fps. Coba Chrome atau Edge terbaru di komputer.",
    );
  }
  signal.throwIfAborted();
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const target = new BufferTarget();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: "in-memory" }),
    target,
  });
  let packets = 0;
  const video = new CanvasSource(canvas, {
    codec: "avc",
    bitrate,
    keyFrameInterval: 2,
    onEncodedPacket: () => {
      packets++;
    },
  });
  output.addVideoTrack(video, { frameRate: fps });
  const source = clip ? open(clip) : null;
  const song = music ? open(music) : null;
  let frames: ReturnType<VideoSampleSink["samplesAtTimestamps"]> | undefined;
  try {
    if (source && clip) {
      const track = await source.getPrimaryVideoTrack();
      if (!track || !(await track.canDecode()))
        throw new Error(
          "Klip gagal dibaca untuk ekspor. Coba MP4 H.264 atau WebM.",
        );
      const first = await track.getFirstTimestamp();
      frames = new VideoSampleSink(track).samplesAtTimestamps(
        frameTimes(duration, clip.offset, clip.end ?? clip.length, first),
      );
    }
    let mixed: AudioBuffer | undefined;
    let audio: AudioBufferSource | undefined;
    if (clip?.volume || music) {
      const ctx = new OfflineAudioContext(2, duration * sampleRate, sampleRate);
      const original =
        source && clip && (await scheduleAudio(ctx, source, clip, signal));
      const soundtrack =
        song && music && (await scheduleAudio(ctx, song, music, signal));
      if (music && !soundtrack)
        throw new Error("Musik tidak terbaca. Pilih file audio lain.");
      if (original || soundtrack) {
        if (!(await canEncodeAudio("aac", audioConfig))) {
          const { registerAacEncoder } = await import(
            "@mediabunny/aac-encoder"
          );
          registerAacEncoder();
        }
        audio = new AudioBufferSource({
          codec: "aac",
          bitrate: audioConfig.bitrate,
        });
        output.addAudioTrack(audio);
        mixed = await ctx.startRendering();
      }
    }
    signal.throwIfAborted();
    await output.start();
    if (audio && mixed) {
      await audio.add(mixed);
      audio.close();
    }
    // The video clock depends only on the frame index. Rendering may take
    // longer than playback, without dropping frames or drifting from audio.
    let lastUpdate = 0;
    const total = duration * fps;
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted();
      const t = i / fps;
      const sample = frames ? (await frames.next()).value : null;
      if (frames && !sample)
        throw new Error("Ada frame klip yang tidak terbaca. Coba klip lain.");
      try {
        drawFrame(canvas, design, t, sample || null);
        await video.add(t, 1 / fps);
      } finally {
        if (sample) sample.close();
      }
      if (performance.now() - lastUpdate > 100 || i === total - 1) {
        progress((i + 1) / fps, canvas);
        lastUpdate = performance.now();
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
    video.close();
    signal.throwIfAborted();
    await output.finalize();
    signal.throwIfAborted();
    if (!target.buffer || packets !== total)
      throw new Error("Jumlah frame MP4 tidak lengkap. Coba ekspor ulang.");
    return {
      blob: new Blob([target.buffer], { type: "video/mp4" }),
      hasAudio: !!mixed,
    };
  } finally {
    if (output.state === "started") await output.cancel().catch(() => {});
    await frames?.return().catch(() => {});
    source?.dispose();
    song?.dispose();
    canvas.width = canvas.height = 0;
  }
}
