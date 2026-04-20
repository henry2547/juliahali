import { useEffect, useRef } from "react";

// Generate a soft "ding" using WebAudio (no asset needed)
const playSoftDing = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peak = 0.12) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0, now + start);
      gain.gain.linearRampToValueAtTime(peak, now + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + duration + 0.05);
    };

    // Two-note soft chime
    playTone(880, 0, 0.35);
    playTone(1320, 0.08, 0.4, 0.08);

    setTimeout(() => ctx.close().catch(() => {}), 800);
  } catch {
    /* ignore */
  }
};

interface UseBackgroundNotifierOptions {
  unreadCount: number;
  trigger: number; // increments when a new background message arrives
  soundEnabled?: boolean;
  titleFlashEnabled?: boolean;
}

/**
 * Plays a soft sound and flashes the page title with unread count
 * when the tab is hidden. Restores original title when tab becomes visible
 * or unreadCount returns to 0.
 */
export const useBackgroundNotifier = ({
  unreadCount,
  trigger,
  soundEnabled = true,
  titleFlashEnabled = true,
}: UseBackgroundNotifierOptions) => {
  const originalTitleRef = useRef<string>(typeof document !== "undefined" ? document.title : "");
  const intervalRef = useRef<number | null>(null);
  const lastTriggerRef = useRef(0);

  // Capture original title once
  useEffect(() => {
    originalTitleRef.current = document.title.replace(/^\(\d+\)\s*•?\s*/, "");
  }, []);

  // Play sound on each new background message
  useEffect(() => {
    if (trigger === 0 || trigger === lastTriggerRef.current) return;
    lastTriggerRef.current = trigger;
    if (document.hidden && soundEnabled) {
      playSoftDing();
    }
  }, [trigger, soundEnabled]);

  // Flash title while hidden + unread > 0
  useEffect(() => {
    const clearFlash = () => {
      if (intervalRef.current !== null) {
        window.clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      document.title = originalTitleRef.current;
    };

    const startFlash = () => {
      if (intervalRef.current !== null) return;
      let toggle = false;
      const base = originalTitleRef.current;
      const alert = `(${unreadCount}) 💬 New message${unreadCount > 1 ? "s" : ""}`;
      document.title = alert;
      intervalRef.current = window.setInterval(() => {
        toggle = !toggle;
        document.title = toggle ? base : `(${unreadCount}) 💬 New message${unreadCount > 1 ? "s" : ""}`;
      }, 1200);
    };

    const update = () => {
      if (document.hidden && unreadCount > 0) {
        // Restart so the count stays current
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        startFlash();
      } else {
        clearFlash();
      }
    };

    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      clearFlash();
    };
  }, [unreadCount]);
};
