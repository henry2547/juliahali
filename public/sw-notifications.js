/* Julia — notification service worker.
 *
 * Lets the app raise real OS notifications through a service worker, which is
 * what mobile Chrome needs (a page can't construct `new Notification()` there)
 * and what keeps the notification alive when the user switches to another app.
 * Clicking a notification focuses the app and opens the room it came from.
 */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  const target = new URL(data.url || "/rooms", self.location.origin).href;
  event.notification.close();

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (!client.url.startsWith(self.location.origin)) continue;
        await client.focus();
        try {
          await client.navigate(target);
        } catch {
          // fall through to opening a new window below
        }
        return;
      }
      await self.clients.openWindow(target);
    })()
  );
});
