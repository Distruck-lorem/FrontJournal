// Monitoring is live. The MP4 renderer mixes the same levels on its own timeline.
export function createMixer() {
  const context = new AudioContext();
  function channel() {
    const gain = context.createGain();
    gain.connect(context.destination);
    let source: MediaElementAudioSourceNode | undefined;
    return {
      attach(element: HTMLMediaElement | null) {
        if (element === source?.mediaElement) return;
        source?.disconnect();
        source = element
          ? context.createMediaElementSource(element)
          : undefined;
        source?.connect(gain);
      },
      volume(percent: number) {
        gain.gain.setTargetAtTime(percent / 100, context.currentTime, 0.008);
      },
    };
  }
  const music = channel();
  const clips = new Map<HTMLVideoElement, ReturnType<typeof channel>>();
  function sync(elements: HTMLVideoElement[]) {
    for (const [video, ch] of clips) {
      if (!elements.includes(video)) {
        ch.attach(null);
        clips.delete(video);
      }
    }
    for (const video of elements) {
      if (clips.has(video)) continue;
      const ch = channel();
      ch.attach(video);
      ch.volume(0);
      clips.set(video, ch);
    }
  }
  return {
    sync,
    level(video: HTMLVideoElement, percent: number) {
      clips.get(video)?.volume(percent);
    },
    music,
    resume: () => context.resume(),
    close() {
      sync([]);
      music.attach(null);
      void context.close();
    },
  };
}

export function audioLabel(video: boolean, music: boolean) {
  if (video && music) return "Suara video + musik";
  if (video) return "Suara video";
  return music ? "Musik" : "Tanpa audio";
}
