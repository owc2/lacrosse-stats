// Cache only this app's shell/assets; never API calls, video files, or other domain paths.
const CACHE = "lacrosse-shell-v3";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/lacrosse/"])));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("lacrosse-shell-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (
    e.request.method !== "GET" ||
    u.origin !== self.location.origin ||
    !u.pathname.startsWith("/lacrosse/") ||
    u.pathname.startsWith("/lacrosse/api/") ||
    (!e.request.headers.get("Accept")?.includes("text/html") &&
      !u.pathname.includes("/assets/") &&
      u.pathname !== "/lacrosse/pages.css")
  )
    return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) {
          const copy = r.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return r;
      })
      .catch(async () => {
        const hit = await caches.match(e.request);
        return (
          hit ??
          (e.request.mode === "navigate" && u.pathname === "/lacrosse/"
            ? await caches.match("/lacrosse/")
            : undefined) ??
          Response.error()
        );
      }),
  );
});
