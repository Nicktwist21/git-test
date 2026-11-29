const CACHE = "dojo-v13";
const FILES = ["/", "/index.html", "/app.js", "/challenges.js", "/enrich.js", "/more.js", "/foundry.js", "/checks.js", "/learn.js", "/labfiles.js", "/career.js", "/career2.js", "/model.js", "/career-ui.js", "/forgelab.js", "/labguide.js", "/labbuild.js", "/forge-worker.js", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  if (/\/(soljson|forge-engine)\.js$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(CACHE).then((c) => c.match(e.request).then((hit) => hit || fetch(e.request).then((r) => { c.put(e.request, r.clone()); return r; }))));
    return;
  }
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
