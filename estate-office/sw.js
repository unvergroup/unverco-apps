// Cevrimdisi onbellek. Surum numarasi config.js ile ayni olmali (test kontrol eder).
// Strateji: once onbellek; yoksa ag; yalniz ayni kaynak (origin) GET istekleri.
const PRODUCT = "unverco-estate-office";
const VERSION = "1.0.2";
const CACHE = PRODUCT + "-v" + VERSION;
const PRECACHE = [
  "./",
  "index.html",
  "app.css",
  "app.js",
  "config.js",
  "manifest.webmanifest",
  "boot-guard.js",
  "locales/en.js",
  "core/backup.js",
  "core/boot-file.js",
  "core/canvas-doc.js",
  "core/click-guard.js",
  "core/data-actions.js",
  "core/files.js",
  "core/i18n.js",
  "core/money.js",
  "core/pdf.js",
  "core/print.css",
  "core/print.js",
  "core/pwa.js",
  "core/safe.js",
  "core/settings.js",
  "core/store.js",
  "core/sync.js",
  "core/ui.js",
  "core/update.js",
  "eo/defs.js",
  "eo/engine.js",
  "eo/fit.js",
  "eo/fmt.js",
  "eo/hooks.js",
  "eo/icons.js",
  "eo/logic.js",
  "eo/page-a4.css",
  "eo/page-letter.css",
  "eo/prefs.js",
  "eo/reports.js",
  "eo/sample.js",
  "eo/screen-bridge.js",
  "eo/screen-docs.js",
  "eo/screen-misc.js",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
];

self.addEventListener("install", (event) => {
  // skipWaiting burada YOK: yeni surum, kullanici "Refresh" deyince devreye girer.
  // cache: "reload" -> HTTP onbellegini atla; eski dosya yeni surume girmesin.
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" }))))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(PRODUCT + "-v") && k !== CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim()) // ilk oturum da hemen denetlensin (cevrimdisi garanti)
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

const LISTED = new Set(PRECACHE.map((p) => String(p).replace(/^\.\//, "") || "index.html"));
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: req.mode === "navigate" }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          // Yalniz on bellek listesindeki dosyalar saklanir; listede olmayan adres kalici on bellege girmez.
          if (res && res.ok && LISTED.has(new URL(req.url).pathname.slice(new URL(self.registration.scope).pathname.length) || "index.html")) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          req.mode === "navigate" ? caches.match("index.html") : Response.error()
        );
    })
  );
});
