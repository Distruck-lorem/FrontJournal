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
