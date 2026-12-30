const CACHE_NAME = "gestor-facturas-v3";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./db.js",
  "./app.js",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map((a) => new Request(a, { cache: "reload" }))))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(redPrimero(event));
});

// Network-first: intenta la red y usa la caché solo si falla (offline)
async function redPrimero(event) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const res = await fetch(event.request, { cache: "no-cache" });
    if (res.ok) event.waitUntil(cache.put(event.request, res.clone()));
    return res;
  } catch (err) {
    const guardada = await cache.match(event.request, { ignoreSearch: true });
    if (guardada) return guardada;
    throw err;
  }
}
