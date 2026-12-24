// Keep billing requests and customer data out of service worker storage.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith("atexra-static-")) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const [page] = await self.clients.matchAll({ type: "window" });
      if (page) return page.focus();
      return self.clients.openWindow("/");
    })(),
  );
});
