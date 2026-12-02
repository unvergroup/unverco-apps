// Move-In Move-Out Report cevrimdisi onbellek. Surum config.js ile ayni olmali (tests/files.test.mjs denetler).
// Strateji: once onbellek; yoksa ag; yalniz ayni kaynak GET istekleri. Uygulama hicbir yere veri gondermez.
const PRODUCT = "unverco-move-report";
const VERSION = "1.1.0";
const CACHE = PRODUCT + "-v" + VERSION;
const PRECACHE = [
  "./",
  "LICENSES.txt",
  "app.css",
  "app.js",
  "apple-touch-icon-180.png",
  "boot-guard.js",
  "config.js",
  "core/boot-file.js",
  "core/click-guard.js",
  "core/dates.js",
  "core/files.js",
  "core/i18n.js",
  "core/icons.js",
  "core/money.js",
  "core/number-input.js",
  "core/pdf.js",
  "core/print.js",
  "core/pwa.js",
  "core/sanitize.js",
  "core/store.js",
  "core/sync.js",
  "core/ui.js",
  "core/update.js",
  "favicon-32.png",
  "icon-192.png",
  "icon-512-maskable.png",
  "icon-512.png",
  "icons/app-icon-96.png",
  "icons/unverco-logo-altin.png",
  "icons/unverco-logo-mavi.png",
  "index.html",
  "locales/de.js",
  "locales/en.js",
  "locales/es.js",
  "locales/fr.js",
  "locales/tr.js",
  "locales/zh.js",
  "manifest.webmanifest",
  "modules/report/logic/actions.js",
  "modules/report/logic/backup.js",
  "modules/report/logic/compare.js",
  "modules/report/logic/constants.js",
  "modules/report/logic/dates.js",
  "modules/report/logic/default-t.js",
  "modules/report/logic/filename.js",
  "modules/report/logic/fingerprint.js",
  "modules/report/logic/image.js",
  "modules/report/logic/migrate.js",
  "modules/report/logic/model.js",
  "modules/report/logic/photos.js",
  "modules/report/logic/plural.js",
  "modules/report/logic/sample.js",
  "modules/report/logic/sha256.js",
  "modules/report/logic/templates.js",
  "modules/report/photo-process.js",
  "modules/report/print/compare.js",
  "modules/report/print/doc.js",
  "modules/report/print/paint.js",
  "modules/report/print/report.js",
  "modules/report/qr-web.js",
  "modules/report/views/common.js",
  "modules/report/views/compare.js",
  "modules/report/views/dialogs.js",
  "modules/report/views/help.js",
  "modules/report/views/home.js",
  "modules/report/views/placeholders.js",
  "modules/report/views/report.js",
  "modules/report/views/room.js",
  "modules/report/views/settings.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })))));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PRODUCT + "-v") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

// Calisma aninda onbellege YALNIZ PRECACHE listesindeki ve kapsam (scope) icindeki dosyalar yazilir; baska hicbir yanit saklanmaz.
const SCOPE = new URL(self.registration.scope);
const ALLOWED = new Set(PRECACHE.map((u) => new URL(u, SCOPE).href));
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE.href)) return;
  if (url.pathname.endsWith("/version.json")) return; // guncelleme denetimi her zaman agdan okur; onbellege ASLA girmez
  const key = url.origin + url.pathname;
  event.respondWith(
    caches.match(req, { ignoreSearch: req.mode === "navigate" }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && ALLOWED.has(key)) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => (req.mode === "navigate" ? caches.match("index.html") : Response.error()));
    })
  );
});
