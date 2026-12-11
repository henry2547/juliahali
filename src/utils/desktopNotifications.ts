/**
 * OS-level notifications through the app's service worker.
 *
 * A service worker registration can show notifications while the tab is in the
 * background (user in another app) and on mobile Chrome, where the page-level
 * `new Notification()` constructor throws. Every call is best-effort: if the
 * worker or permission is unavailable we fall back to the page constructor and
 * never throw into the caller.
 */

const SW_URL = "/sw-notifications.js";

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

const getRegistration = (): Promise<ServiceWorkerRegistration | null> => {
  if (registrationPromise) return registrationPromise;

  registrationPromise = (async () => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
    try {
      const existing = await navigator.serviceWorker.getRegistration("/");
      if (existing) return existing;
      return await navigator.serviceWorker.register(SW_URL, { scope: "/" });
    } catch (error) {
      console.warn("Notification service worker unavailable:", error);
      return null;
    }
  })();

  return registrationPromise;
};

export interface DesktopNotificationInput {
  title: string;
  body: string;
  /** Room opened when the notification is clicked. */
  roomId?: string;
  /** Explicit in-app route opened on click (overrides `roomId`). */
  url?: string;
  /** Notifications sharing a tag replace each other instead of stacking. */
  tag?: string;
  /** Keep the notification on screen until dismissed (mentions). */
  requireInteraction?: boolean;
  /** When the message arrived, shown in the tray entry. */
  timestamp?: number;
}

export const canShowDesktopNotifications = (): boolean =>
  typeof window !== "undefined" &&
  "Notification" in window &&
  Notification.permission === "granted";

export const showDesktopNotification = async ({
  title,
  body,
  roomId,
  url,
  tag,
  requireInteraction,
  timestamp,
}: DesktopNotificationInput): Promise<boolean> => {
  if (!canShowDesktopNotifications()) return false;

  const options: NotificationOptions & { renotify?: boolean; timestamp?: number } = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/favicon-32.png",
    tag,
    // Without this the banner shows for a few seconds and then only the tray
    // entry is left — exactly what a chat notification should do.
    requireInteraction: requireInteraction ?? false,
    // Re-alert when a room's notification is replaced, otherwise Chrome swaps
    // the tray entry silently and no banner is ever seen.
    renotify: Boolean(tag),
    timestamp: timestamp ?? Date.now(),
    data: { url: url ?? (roomId ? `/room/${roomId}` : "/rooms") },
  };

  const registration = await getRegistration();
  if (registration) {
    try {
      await registration.showNotification(title, options);
      return true;
    } catch (error) {
      console.warn("Service worker notification failed:", error);
    }
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
};
