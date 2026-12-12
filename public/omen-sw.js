// Only precache the tiny offline screen. Never serve old Next.js application
// bundles or scenes after a rollout; they may not match the current build.
const OFFLINE_CACHE = "workshop-omen-offline-v1";
const OFFLINE = "/pwa/offline.html";

self.addEventListener("install", event => {
  event.waitUntil(caches.open(OFFLINE_CACHE).then(cache => cache.add(new Request(OFFLINE,{cache:"reload"}))));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith("workshop-omen-offline-") && key !== OFFLINE_CACHE)
      .map(key => caches.delete(key)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET" || event.request.mode !== "navigate" ||
    new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request,{cache:"no-store"}).catch(async () => {
    const fallback = await caches.open(OFFLINE_CACHE).then(cache => cache.match(OFFLINE)).catch(() => undefined);
    return fallback ?? new Response("Workshop Omen sedang offline.", {
      status: 503, headers: {"content-type":"text/plain; charset=utf-8"},
    });
  }));
});
