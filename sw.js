/* Stacking service worker: app opens from cache instantly, updates in the background. Data is live from Supabase. */
const CACHE = "mt-v110";
const SHELL = ["./", "index.html", "body-map.jpg", "body3d.bin", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];
const CDN = /^(https:\/\/cdn\.jsdelivr\.net\/npm\/(@supabase|@zxing|three@)|https:\/\/fonts\.(googleapis|gstatic)\.com|https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/leaflet|https:\/\/unpkg\.com\/maplibre-gl@)/;
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== "mt-cdn").map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  // versioned libraries and fonts: cache first, they never change
  if (CDN.test(e.request.url)) {
    e.respondWith(caches.open("mt-cdn").then(c => c.match(e.request).then(m => m || fetch(e.request).then(r => { if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; }))));
    return;
  }
  if (u.origin !== location.origin) return;
  // app shell: serve cached copy straight away, refresh it in the background
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: u.pathname.endsWith(".png") }).then(m => {
    const net = fetch(e.request, { cache: "no-cache" }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => m || c.match("index.html"));
    return m || net;
  })));
});
