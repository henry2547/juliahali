import { useEffect, useRef } from "react";
import { playChime } from "@/utils/notificationSound";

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
      playChime();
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
      if (document.hidden && unreadCount > 0 && titleFlashEnabled) {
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
  }, [unreadCount, titleFlashEnabled]);
};
