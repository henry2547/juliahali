// Soft three-note chime generated with WebAudio, so no audio asset is needed.
// One shared AudioContext is reused: creating a new context per message hits
// the browser's per-page context limit and some browsers refuse to start them.

let audioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === "undefined") return null;
  const AudioCtx =
    window.AudioContext ||
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    if (!audioContext) audioContext = new AudioCtx();
    // Browsers start the context suspended until a user gesture; resume is
    // safe to call repeatedly and is a no-op once running.
    if (audioContext.state === "suspended") {
      void audioContext.resume().catch(() => {});
    }
    return audioContext;
  } catch {
    return null;
  }
};

/** Short double-pulse haptic that matches the chime. No-op where unsupported. */
export const vibrateNotification = () => {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([90, 60, 90]);
    }
  } catch {
    /* haptics are a nice-to-have; never break the notification path */
  }
};

export const playChime = () => {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const notes = [
      { freq: 1046.5, start: 0, duration: 0.18, peak: 0.16 },
      { freq: 1318.5, start: 0.12, duration: 0.22, peak: 0.13 },
      { freq: 1568.0, start: 0.26, duration: 0.35, peak: 0.09 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = note.freq;
      gain.gain.setValueAtTime(0, now + note.start);
      gain.gain.linearRampToValueAtTime(note.peak, now + note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.05);
    }
  } catch {
    /* audio is a nice-to-have; never break the notification path */
  }
};
