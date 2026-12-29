// Use the same gain nodes for preview and recording. Only local media elements
// feed the graph, never the microphone or the system audio output.
export function createMixer() {
  const context = new AudioContext();
  const mix = context.createGain();
  const monitor = context.createGain();
  const output = context.createMediaStreamDestination();
  mix.connect(monitor).connect(context.destination);
  mix.connect(output);

  function channel() {
    const gain = context.createGain();
    gain.connect(mix);
    // Keep the element connected so its video clock continues during buffered playback.
    const live = context.createGain();
    live.connect(gain);
    let source: MediaElementAudioSourceNode | undefined;
    let playback: AudioBufferSourceNode | undefined;
    function stop() {
      if (!playback) return;
      playback.stop();
      playback.disconnect();
      playback = undefined;
      live.gain.value = 1;
    }
    return {
      stop,
      async prepare(file: File | undefined, seconds: number) {
        // Decode bounded inputs ahead of recording to avoid media element stalls
        // and gaps at loop boundaries. Stream long clips or unsupported containers.
        if (!file || file.size > 64 * 1024 * 1024 || seconds > 300) return null;
        try {
          return await context.decodeAudioData(await file.arrayBuffer());
        } catch {
          return null;
        }
      },
      start(buffer: AudioBuffer | null, offset: number) {
        stop();
        if (!buffer) return;
        live.gain.value = 0;
        playback = context.createBufferSource();
        playback.buffer = buffer;
        playback.loop = true;
        playback.connect(gain);
        playback.start(0, offset % buffer.duration);
      },
      attach(element: HTMLMediaElement | null) {
        if (element === source?.mediaElement) return;
        source?.disconnect();
        source = element
          ? context.createMediaElementSource(element)
          : undefined;
        source?.connect(live);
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
    monitor(enabled: boolean) {
      monitor.gain.value = enabled ? 1 : 0;
    },
    recordingTrack() {
      // The recorder stops its tracks on exit. Keep the mixer alive for retries.
      return output.stream.getAudioTracks()[0].clone();
    },
    close() {
      clip.stop();
      music.stop();
      clip.attach(null);
      music.attach(null);
      output.stream.getTracks().forEach((track) => track.stop());
      void context.close();
    },
  };
}

export function audioLabel(video: boolean, music: boolean) {
  if (video && music) return "Suara video + musik";
  if (video) return "Suara video";
  return music ? "Musik" : "Tanpa audio";
}
