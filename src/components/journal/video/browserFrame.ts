// Playback and WebCodecs can support different codecs (especially HEVC).
// Seek the already loaded, paused preview element, never the playback clock.
export async function browserFrame(
  video: HTMLVideoElement,
  seconds: number,
  signal: AbortSignal,
  description: string,
) {
  signal.throwIfAborted();
  const fail = () =>
    new Error(
      description +
        " tidak dapat dibaca oleh browser. Gunakan salinan MP4 H.264 dengan audio AAC.",
    );
  if (!video || video.error || !Number.isFinite(video.duration)) throw fail();
  const target = Math.max(0, Math.min(seconds, video.duration - 0.001));
  if (
    !video.seeking &&
    video.readyState >= 2 &&
    Math.abs(video.currentTime - target) < 0.0001
  )
    return video;
  await new Promise<void>((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      video.removeEventListener("seeked", ready);
      video.removeEventListener("loadeddata", ready);
      video.removeEventListener("error", error);
    }
    function ready() {
      if (video.seeking || video.readyState < 2) return;
      cleanup();
      resolve();
    }
    function error() {
      cleanup();
      reject(fail());
    }
    function abort() {
      cleanup();
      reject(signal.reason);
    }
    const timer = setTimeout(error, 12000);
    signal.addEventListener("abort", abort, { once: true });
    video.addEventListener("error", error, { once: true });
    video.addEventListener("seeked", ready);
    video.addEventListener("loadeddata", ready);
    try {
      video.currentTime = target;
    } catch {
      error();
    }
  });
  return video;
}
