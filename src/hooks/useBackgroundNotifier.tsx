import { useEffect, useRef } from "react";

interface UseBackgroundNotifierOptions {
  unreadCount: number;
  titleFlashEnabled?: boolean;
}

/**
 * Flashes the page title with unread count when the tab is hidden. Restores
 * the original title when the tab becomes visible or unreadCount returns to 0.
 * Sound and the message banner are raised app-wide by MessageNotifications.
 */
export const useBackgroundNotifier = ({
  unreadCount,
  titleFlashEnabled = true,
}: UseBackgroundNotifierOptions) => {
  const originalTitleRef = useRef<string>(typeof document !== "undefined" ? document.title : "");
  const intervalRef = useRef<number | null>(null);

  // Capture original title once
  useEffect(() => {
    originalTitleRef.current = document.title.replace(/^\(\d+\)\s*•?\s*/, "");
  }, []);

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
