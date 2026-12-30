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
  const clip = channel(),
    music = channel();
  return {
    clip,
    music,
    resume: () => context.resume(),
    close() {
      clip.attach(null);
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
