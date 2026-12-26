const cache = "krik-3";
self.oninstall = (e) =>
  e.waitUntil(
    caches
      .open(cache)
      .then((c) =>
        c.addAll([
          "/",
          "/app.js",
          "/style.css",
          "/manifest.webmanifest",
          "/icon.svg",
        ]),
      ),
  );
self.onfetch = (e) => {
  const url = new URL(e.request.url);
  if (
    url.origin !== location.origin ||
    url.pathname.startsWith("/api/") ||
    e.request.method !== "GET"
  )
    return;
  e.respondWith(
    fetch(e.request)
      .then(async (r) => {
        if (r.ok) await (await caches.open(cache)).put(e.request, r.clone());
        return r;
      })
      .catch(() => caches.match(e.request)),
  );
};
self.onactivate = e => e.waitUntil(caches.delete("krik-2"));
