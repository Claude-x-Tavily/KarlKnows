// Karl Knows service worker. Bump VERSION to drop old caches.
const VERSION = "v2";
const STATIC = `karl-static-${VERSION}`;
const PAGES = `karl-pages-${VERSION}`;
const MAP = `karl-map-${VERSION}`; // map library, styles, sprites
const TILES = `karl-tiles-${VERSION}`; // tiles and fonts for places already viewed
const MAP_MAX = 40;
const TILES_MAX = 400;

// The 3D map's files live on other sites. Returns which cache a request belongs in, or null.
function mapCache(url) {
  if (url.hostname === "unpkg.com") return url.pathname.startsWith("/maplibre-gl@4.7.1/") ? [MAP, MAP_MAX] : null;
  if (url.hostname !== "tiles.openfreemap.org") return null;
  return /\.(pbf|mvt)$|^\/natural_earth\//.test(url.pathname) ? [TILES, TILES_MAX] : [MAP, MAP_MAX];
}

// Oldest entries go first: storing a URL again moves it to the back of the list.
async function trim(cache, max) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - max)).map((k) => cache.delete(k)));
}

// Answer from the cache at once and refresh it in the background.
function staleWhileRevalidate(e, [name, max]) {
  const req = e.request;
  const opened = caches.open(name);
  const hit = opened.then((c) => c.match(req.url));
  // Ask with CORS even for <script>/<link> requests: an opaque copy can't be checked and counts
  // as several megabytes of storage.
  const live = fetch(req.url, { mode: "cors", credentials: "omit" });
  e.waitUntil(
    live
      .then(async (res) => {
        if (res.status !== 200) return;
        const copy = res.clone();
        const c = await opened;
        await c.put(req.url, copy);
        await trim(c, max);
      })
      .catch(() => {}) // offline or storage full: keep what we have
  );
  e.respondWith(hit.then((cached) => cached || live.then((res) => res.clone())));
}

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.add("/")).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => ![STATIC, PAGES, MAP, TILES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET") return;
  if (url.origin !== location.origin) {
    const where = mapCache(url);
    if (where) staleWhileRevalidate(e, where);
    return;
  }
  // /api is handled by the app's own localStorage cache.
  if (url.pathname.startsWith("/api/")) return;

  // Hashed build assets and icons: cache-first.
  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico)$/.test(url.pathname)) {
    e.respondWith(
      caches.open(STATIC).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      })
    );
    return;
  }

  // Pages: network-first, fall back to the last copy (offline).
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) caches.open(PAGES).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match("/")) || Response.error())
    );
  }
});
