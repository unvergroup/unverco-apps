// Subscription Finder cevrimdisi onbellek. Surum config.js ile ayni olmali (tests/files.test.mjs denetler).
// Strateji: once onbellek; yoksa ag; yalniz ayni kaynak GET istekleri. Uygulama hicbir yere veri gondermez.
const PRODUCT = "unverco-subscription-finder";
const VERSION = "1.2.0";
const CACHE = PRODUCT + "-v" + VERSION;
const PRECACHE = [
  "./",
  "LICENSES.txt",
  "app.css",
  "app.js",
  "apple-touch-icon-180.png",
  "boot-guard.js",
  "config.js",
  "core/anim.js",
  "core/backup.js",
  "core/click-guard.js",
  "core/dates.js",
  "core/files.js",
  "core/i18n.js",
  "core/icons.js",
  "core/money.js",
  "core/palette.js",
  "core/pdf.js",
  "core/print.js",
  "core/pwa.js",
  "core/sanitize.js",
  "core/sha256.js",
  "core/share.js",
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
  "modules/finder/csv.js",
  "modules/finder/data.js",
  "modules/finder/engine.js",
  "modules/finder/qr-web.js",
  "modules/finder/report.js",
  "modules/finder/sample.js",
  "modules/finder/schema.js",
  "modules/finder/share.js",
  "modules/finder/views/common.js",
  "modules/finder/views/dialogs.js",
  "modules/finder/views/found.js",
  "modules/finder/views/help.js",
  "modules/finder/views/import.js",
  "modules/finder/views/report.js",
  "modules/finder/views/settings.js",
  "modules/finder/views/upcoming.js",
  "modules/refund/chain.js",
  "modules/refund/data.js",
  "modules/refund/defaults.js",
  "modules/refund/dispute-model.js",
  "modules/refund/dispute-paint.js",
  "modules/refund/engine.js",
  "modules/refund/format.js",
  "modules/refund/ics.js",
  "modules/refund/image-tools.js",
  "modules/refund/letters.js",
  "modules/refund/migrate.js",
  "modules/refund/png.js",
  "modules/refund/proof-store.js",
  "modules/refund/refund.css",
  "modules/refund/sample.js",
  "modules/refund/views/band.js",
  "modules/refund/views/case.js",
  "modules/refund/views/dialogs.js",
  "modules/refund/views/dispute.js",
  "modules/refund/views/proof.js",
  "modules/refund/views/record.js",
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
