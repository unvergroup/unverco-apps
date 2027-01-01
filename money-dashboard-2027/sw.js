const CACHE = "unverco-money-1.1.0";
const FILES = ["./", "index.html", "app.js", "calc.js", "report.js", "print.js", "canvas-doc.js", "pdf.js", "files.js", "lang.js", "config.js", "app.css", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith("unverco-money-") && x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.endsWith("version.json")) return;
  if (u.pathname.endsWith("/config.js")) {
    e.respondWith(fetch(e.request, { cache: "no-store" }).then(r => {
      if (!r.ok) throw new Error("config");
      const copy = r.clone();
      return caches.open(CACHE).then(c => c.put("config.js", copy)).then(() => r);
    }).catch(() => caches.match("config.js")));
    return;
  }
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
