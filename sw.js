/* Parts PV Scanner - offline cache (v1.3, 09-Dec-2026).
   Keeps the page, the libraries and the barcode reader on the phone after the first visit,
   so counting works in a parts store with no signal. Change CACHE whenever any of these files change. */
const CACHE = "partspv-v1.3";
const FILES = [
  "./", "index.html",
  "lib/xlsx.full.min.js", "lib/jszip.min.js", "lib/zxing-reader.js", "lib/zxing_reader.wasm"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("partspv-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).origin !== self.location.origin) return;
  const path = new URL(req.url).pathname;
  const isPage = req.mode === "navigate" || /\/(index\.html)?$/.test(path);
  if (isPage) {
    // the page (small, changes often): network first to pick up updates, phone copy if no signal
    e.respondWith(
      Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 4000))])
        .then(res => { if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put("index.html", copy)); return res; } throw new Error("bad response"); })
        .catch(() => caches.match("index.html", { ignoreSearch: true }).then(r => r || caches.match("./")))
    );
    return;
  }
  // libraries and the reader: the copy on the phone first, the network only if it isn't cached yet
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }))
  );
});
