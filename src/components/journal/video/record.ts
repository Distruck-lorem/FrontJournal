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
import { browserFrame } from "./browserFrame";
import { drawFrame, type VideoLayer, type Design, type formats } from "./frame";
import {
  exportSizes,
  fps,
  layersAt,
  sampleTimes,
  ease,
  edgeLevel,
  type EdgeFades,
  type Clip,
  type MusicPiece,
  type Segment,
} from "./timeline";

type Media = {
  file: File;
  offset: number;
  length: number;
  volume: number;
};
type Options = {
  design: Design;
  ratio: keyof typeof formats;
  duration: number;
  clips: Clip[];
  previews: HTMLVideoElement[];
  onCompatibility: (message: string) => void;
  parts: Segment[];
  clipVolume: number;
  music: (Media & { windows: MusicPiece[] }) | null;
  signal: AbortSignal;
  progress: (time: number, frame: HTMLCanvasElement) => void;
};

const sampleRate = 48000;
const audioConfig = { numberOfChannels: 2, sampleRate, bitrate: 192000 };

// Keep one resampler running per edit instead of restarting it at every
// compressed packet boundary (especially audible with 44.1 -> 48 kHz).
export async function continuousAudio(
  context: BaseAudioContext,
  packets: AsyncIterable<{ buffer: AudioBuffer; timestamp: number }>,
  offset: number,
  span: number,
  signal: AbortSignal,
) {
  let joined: AudioBuffer | undefined;
  let cursor: number | undefined;
  for await (const { buffer, timestamp } of packets) {
    signal.throwIfAborted();
    const rate = buffer.sampleRate;
    joined ??= context.createBuffer(
      buffer.numberOfChannels,
      Math.max(1, Math.round(span * rate)),
      rate,
    );
    if (
      rate !== joined.sampleRate ||
      buffer.numberOfChannels !== joined.numberOfChannels
    )
      throw new Error("Format audio berubah di tengah klip.");
    const position = Math.round((timestamp - offset) * rate);
    // Some containers report times in whole milliseconds. Absorb rounding
    // jitter, but keep actual gaps and the exact start of a trimmed window.
    const start: number =
      cursor !== undefined && Math.abs(position - cursor) <= rate * 0.002
        ? cursor
        : position;
    cursor = start + buffer.length;
    const from = Math.max(0, -start);
    const to = Math.min(buffer.length, joined.length - start);
    if (to <= from) continue;
    for (let ch = 0; ch < joined.numberOfChannels; ch++) {
      joined
        .getChannelData(ch)
        .set(buffer.getChannelData(ch).subarray(from, to), start + from);
    }
  }
  return joined;
}

export function applyAudioFades(buffer: AudioBuffer, fades: EdgeFades) {
  if (fades.target === "video" || !(fades.start || fades.end)) return;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  );
  const firstEnd = Math.ceil(fades.start * buffer.sampleRate);
  const lastStart = Math.floor(
    (fades.duration - fades.end) * buffer.sampleRate,
  );
  function apply(from: number, to: number) {
    for (let i = from; i < to; i++) {
      const level = edgeLevel(fades, i / buffer.sampleRate, "audio");
      for (const samples of channels) samples[i] *= level;
    }
  }
  apply(0, Math.min(firstEnd, buffer.length));
  apply(Math.max(firstEnd, lastStart), buffer.length);
}

// Decode only the part used in the edit, even for a long source clip.
async function scheduleAudio(
  ctx: OfflineAudioContext,
  input: Input,
  media: Media,
  signal: AbortSignal,
  segments?: Segment[],
  windows?: MusicPiece[],
) {
  if (!media.volume) return false;
  const track = await input.getPrimaryAudioTrack();
  if (!track) return false;
  const length = ctx.length / ctx.sampleRate;
  const start = media.offset % media.length;
  let decoded: AudioBuffer | null = null;
  if (media.length <= 90 && media.file.size <= 48 * 1024 * 1024) {
    try {
      decoded = await ctx.decodeAudioData(await media.file.arrayBuffer());
    } catch {
      /* Some video containers require demuxing first. */
    }
    signal.throwIfAborted();
  }
  if (!decoded && !(await track.canDecode()))
    throw new Error(
      "Format audio klip tidak didukung. Coba MP3, WAV, atau AAC.",
    );
  const sink = decoded ? null : new AudioBufferSink(track);
  const volume = media.volume / 100;
  const schedule = async (
    at: number,
    offset: number,
    span: number,
    part?: Segment,
  ) => {
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.value = volume;
    if (part) {
      const fade = (frame: number, count: number, incoming: boolean) => {
        if (!count) return;
        gain.gain.setValueAtTime(incoming ? 0 : volume, frame / fps);
        for (let i = 1; i <= count; i++) {
          const level = ease(i / count);
          gain.gain.linearRampToValueAtTime(
            volume * (incoming ? level : 1 - level),
            (frame + i) / fps,
          );
        }
      };
      fade(part.start, part.fadeIn, true);
      fade(part.stop - part.fadeOut, part.fadeOut, false);
    }
    function play(
      buffer: AudioBuffer,
      time: number,
      from: number,
      duration: number,
    ) {
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(gain);
      node.start(time, from, duration);
    }
    if (decoded) {
      if (offset < decoded.duration) play(decoded, at, offset, span);
    } else if (sink) {
      const joined = await continuousAudio(
        ctx,
        sink.buffers(offset, offset + span),
        offset,
        span,
        signal,
      );
      if (joined) play(joined, at, 0, span);
    }
  };
  if (segments) {
    for (const p of segments) {
      const at = p.start / fps;
      await schedule(at, start, Math.min(p.stop / fps, length) - at, p);
    }
  } else if (windows) {
    for (const window of windows) {
      signal.throwIfAborted();
      await schedule(window.at, window.offset, window.span);
    }
  }
  return true;
}

function open(media: Pick<Media, "file">) {
  return new Input({
    source: new BlobSource(media.file),
    formats: ALL_FORMATS,
  });
}

export async function recordVideo({
  design,
  ratio,
  duration,
  clips,
  previews,
  onCompatibility,
  parts,
  clipVolume,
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
  const inputs = new Map<number, Input>();
  const song = music ? open(music) : null;
  const total = Math.round(duration * fps);
  const decoders = new Map<
    Segment,
    ReturnType<VideoSampleSink["samplesAtTimestamps"]>
  >();
  const compatibility = new Map<number, string>();
  async function read(part: Segment, time: number) {
    const { index } = part;
    const clip = clips[index];
    let description = compatibility.get(index);
    if (!description) {
      let frames = decoders.get(part);
      try {
        if (!frames) {
          const track = await inputs.get(index)!.getPrimaryVideoTrack();
          if (track && (await track.canDecode())) {
            const first = await track.getFirstTimestamp();
            frames = new VideoSampleSink(track).samplesAtTimestamps(
              sampleTimes(part, clip.offset, first, total),
            );
            decoders.set(part, frames);
          }
        }
        const sample = (await frames?.next())?.value;
        if (sample) return sample;
      } catch (error) {
        signal.throwIfAborted();
        console.warn(
          "Decoder video tidak tersedia, mencoba pemutar browser.",
          error,
        );
      }
      if (frames) {
        await frames.return().catch(() => {});
        decoders.delete(part);
      }
      const codec = await inputs
        .get(index)!
        .getPrimaryVideoTrack()
        .then((t) => t?.getCodec())
        .catch(() => null);
      description =
        "Klip " +
        (index + 1) +
        (codec
          ? " (" + (codec === "hevc" ? "HEVC/H.265" : codec.toUpperCase()) + ")"
          : "");
      compatibility.set(index, description);
      onCompatibility(
        description + " memakai pemutar browser. Ekspor bisa lebih lama.",
      );
    }
    return browserFrame(
      previews[index],
      clip.offset + time,
      signal,
      description,
    );
  }
  try {
    for (const { index } of parts)
      if (!inputs.has(index)) inputs.set(index, open(clips[index]));
    let mixed: AudioBuffer | undefined;
    let audio: AudioBufferSource | undefined;
    if (clipVolume || music) {
      const ctx = new OfflineAudioContext(
        2,
        Math.round(duration * sampleRate),
        sampleRate,
      );
      let original = false;
      if (clipVolume) {
        for (const [index, input] of inputs) {
          const clip = clips[index];
          if (clip.muted) continue;
          signal.throwIfAborted();
          const added = await scheduleAudio(
            ctx,
            input,
            { ...clip, volume: clipVolume },
            signal,
            parts.filter((p) => p.index === index),
          );
          original = original || added;
        }
      }
      const soundtrack =
        song &&
        music &&
        (await scheduleAudio(
          ctx,
          song,
          music,
          signal,
          undefined,
          music.windows,
        ));
      if (music && !soundtrack)
        throw new Error("Musik tidak terbaca. Pilih file audio lain.");
      if (original || soundtrack) {
        if (!(await canEncodeAudio("aac", audioConfig))) {
          const { registerAacEncoder } =
            await import("@mediabunny/aac-encoder");
          registerAacEncoder();
        }
        audio = new AudioBufferSource({
          codec: "aac",
          bitrate: audioConfig.bitrate,
        });
        output.addAudioTrack(audio);
        mixed = await ctx.startRendering();
        applyAudioFades(mixed, design.fades);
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
    for (let i = 0; i < total; i++) {
      signal.throwIfAborted();
      const t = i / fps;
      const layers: VideoLayer[] = [];
      try {
        for (const { part, mix, time } of layersAt(parts, i)) {
          const sample = await read(part, time);
          layers.push({
            video: sample,
            framing: clips[part.index].framing,
            mix,
          });
        }
        drawFrame(canvas, design, t, layers);
        await video.add(t, 1 / fps);
      } finally {
        for (const { video: sample } of layers)
          if ("close" in sample) sample.close();
      }
      for (const [part, frames] of decoders) {
        if (i + 1 === part.stop) {
          await frames.return();
          decoders.delete(part);
        }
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
    for (const frames of decoders.values())
      await frames.return().catch(() => {});
    for (const input of inputs.values()) input.dispose();
    song?.dispose();
    canvas.width = canvas.height = 0;
  }
}
