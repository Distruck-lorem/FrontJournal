export function recordingFormat(withAudio = false, webmOnly = false) {
  if (
    typeof MediaRecorder === "undefined" ||
    !HTMLCanvasElement.prototype.captureStream
  )
    return null;
  const mp4 = withAudio
    ? ["video/mp4;codecs=avc1.42E01F,mp4a.40.2"]
    : ["video/mp4;codecs=avc1.42E01F", "video/mp4"];
  const webm = withAudio
    ? ["video/webm;codecs=vp8,opus"]
    : ["video/webm;codecs=vp8", "video/webm"];
  return (
    [...(webmOnly ? [] : mp4), ...webm].find((type) =>
      MediaRecorder.isTypeSupported(type),
    ) ?? null
  );
}

// Capture the canvas plus a fresh mix track for each recording attempt.
export async function recordVideo(
  canvas: HTMLCanvasElement,
  mimeType: string,
  duration: number,
  render: (seconds: number) => void,
  signal: AbortSignal,
  audioTrack?: () => MediaStreamTrack,
  onStart?: () => void,
) {
  const stream = canvas.captureStream(30);
  const track = stream.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack;
  let frame = 0;
  try {
    if (audioTrack) stream.addTrack(audioTrack());
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
    const chunks: Blob[] = [];
    return await new Promise<Blob>((resolve, reject) => {
      const cancel = () => {
        window.clearTimeout(frame);
        if (recorder.state !== "inactive") recorder.stop();
        reject(new Error("Ekspor dibatalkan."));
      };
      signal.addEventListener("abort", cancel, { once: true });
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      recorder.onerror = (event) =>
        reject("error" in event ? event.error : new Error("Perekaman gagal."));
      recorder.onstop = () => {
        signal.removeEventListener("abort", cancel);
        if (chunks.length)
          resolve(new Blob(chunks, { type: mimeType.split(";")[0] }));
        else reject(new Error("Hasil video kosong. Coba ekspor lagi."));
      };
      recorder.start();
      onStart?.();
      const start = performance.now();
      function tick() {
        if (signal.aborted || recorder.state === "inactive") return;
        const t = (performance.now() - start) / 1000;
        try {
          render(Math.min(t, duration));
          track.requestFrame?.();
          if (t >= duration) recorder.stop();
          else {
            const next = start + (Math.floor(t * 30) + 1) * (1000 / 30);
            frame = window.setTimeout(
              tick,
              Math.max(1, Math.ceil(next - performance.now())),
            );
          }
        } catch (e) {
          if (recorder.state === "recording") recorder.stop();
          reject(e);
        }
      }
      tick();
    });
  } finally {
    window.clearTimeout(frame);
    stream.getTracks().forEach((track) => track.stop());
  }
}

// Chromium can drop frames inside the H.264 encoder even while the canvas
// keeps painting. Inspect only the first fragment produced by MediaRecorder.
// Unknown layouts are left alone so working MP4 exports stay available.
export async function hasIntroGap(blob: Blob) {
  const header = new DataView(await blob.slice(0, 65536).arrayBuffer());
  const text = new TextDecoder();
  function* boxes(view: DataView, name: string) {
    for (let pos = 0; pos + 8 <= view.byteLength; ) {
      const size = view.getUint32(pos);
      if (size < 8 || pos + size > view.byteLength) return;
      const data = view.byteOffset + pos + 8;
      if (text.decode(new Uint8Array(view.buffer, data - 4, 4)) === name)
        yield new DataView(view.buffer, data, size - 8);
      pos += size;
    }
  }
  function child(
    view: DataView | undefined,
    name: string,
  ): DataView | undefined {
    if (!view) return undefined;
    for (const box of boxes(view, name)) return box;
    return undefined;
  }
  const moov = child(header, "moov");
  const moof = child(header, "moof");
  if (!moov || !moof) return false;
  for (const track of boxes(moov, "trak")) {
    const media = child(track, "mdia");
    const handler = child(media, "hdlr");
    if (
      !handler ||
      handler.byteLength < 12 ||
      handler.getUint32(8) !== 0x76696465
    )
      continue; // vide
    const readField = (box?: DataView) => {
      if (!box || !box.byteLength) return 0;
      const offset = box.getUint8(0) === 1 ? 20 : 12;
      return box.byteLength >= offset + 4 ? box.getUint32(offset) : 0;
    };
    const trackId = readField(child(track, "tkhd"));
    const scale = readField(child(media, "mdhd"));
    if (!scale || !trackId) continue;
    for (const fragment of boxes(moof, "traf")) {
      const info = child(fragment, "tfhd");
      if (!info || info.byteLength < 8 || info.getUint32(4) !== trackId)
        continue;
      for (const run of boxes(fragment, "trun")) {
        if (run.byteLength < 8) continue;
        const flags = run.getUint32(0);
        if (!(flags & 0x100)) continue; // no per-sample durations
        let pos = 8 + (flags & 1 ? 4 : 0) + (flags & 4 ? 4 : 0);
        const stride =
          4 +
          (flags & 0x200 ? 4 : 0) +
          (flags & 0x400 ? 4 : 0) +
          (flags & 0x800 ? 4 : 0);
        const count = run.getUint32(4);
        if (pos + count * stride > run.byteLength) continue;
        let elapsed = 0;
        for (let i = 0; i < count && elapsed < 3.2; i++, pos += stride) {
          const seconds = run.getUint32(pos) / scale;
          if (seconds > 0.3) return true;
          elapsed += seconds;
        }
      }
    }
  }
  return false;
}
