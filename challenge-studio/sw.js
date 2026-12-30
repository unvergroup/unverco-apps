const PRODUCT = "unverco-challenge";
const VERSION = "1.0.6";
const CACHE = PRODUCT + "-v" + VERSION;
const PRECACHE = [
  "./",
  "index.html",
  "app.css",
  "app.js",
  "boot-guard.js",
  "config.js",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "icon-512-maskable.png",
  "apple-touch-icon-180.png",
  "favicon-32.png",
  "app-icon-320.webp",
  "unverco-logo-altin.png",
  "LICENSES.txt",
  "core/print.css",
  "core/backup.js",
  "core/boot-file.js",
  "core/canvas-doc.js",
  "core/click-guard.js",
  "core/files.js",
  "core/frame.js",
  "core/i18n.js",
  "core/icons.js",
  "core/pdf.js",
  "core/print.js",
  "core/pwa.js",
  "core/route.js",
  "core/safe.js",
  "core/sanitize.js",
  "core/store.js",
  "core/sync.js",
  "core/ui.js",
  "core/update-notice.js",
  "core/update.js",
  "fonts/bricolage-700.woff",
  "fonts/inter-400.woff",
  "fonts/inter-600.woff",
  "fonts/inter-700.woff",
  "modules/challenges/backup-flow.js",
  "modules/challenges/card.js",
  "modules/challenges/celebrate.js",
  "modules/challenges/defaults.js",
  "modules/challenges/detail.js",
  "modules/challenges/dialogs.js",
  "modules/challenges/fx.js",
  "modules/challenges/library-screen.js",
  "modules/challenges/model.js",
  "modules/challenges/photo-codec.js",
  "modules/challenges/photos.js",
  "modules/challenges/qr-web.js",
  "modules/challenges/share-screen.js",
  "modules/challenges/today.js",
  "modules/challenges/ui.js",
  "locales/de.js",
  "locales/en.js",
  "locales/es.js",
  "locales/fr.js",
  "locales/zh.js",
  "locales/tr.js",
  "modules/challenges/print/dialogs.js",
  "modules/challenges/print/docs.js",
  "modules/challenges/print/logo-path.js",
  "modules/challenges/logic/active.js",
  "modules/challenges/logic/backup-schema.js",
  "modules/challenges/logic/badges.js",
  "modules/challenges/logic/dates.js",
  "modules/challenges/logic/engine.js",
  "modules/challenges/logic/lib-index.js",
  "modules/challenges/logic/library.js",
  "modules/challenges/logic/photo.js",
  "modules/challenges/logic/validate.js",
];

const SCOPE = new Set(PRECACHE);

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PRODUCT + "-v") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/version.json")) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: req.mode === "navigate" }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          const rel = url.pathname.slice(new URL(self.registration.scope).pathname.length) || "./";
          if (res && res.ok && SCOPE.has(rel)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => (req.mode === "navigate" ? caches.match("index.html") : Response.error()));
    })
  );
});
