// Cevrimdisi onbellek. Surum numarasi config.js ile ayni olmali (test kontrol eder).
// Strateji: once onbellek; yoksa ag; yalniz ayni kaynak (origin) GET istekleri.
const PRODUCT = "unverco-lab-tracker";
const VERSION = "1.0.1";
const CACHE = PRODUCT + "-v" + VERSION;
const PRECACHE = [
  "./",
  "app.css",
  "app.js",
  "brand/unverco-logo-altin.svg",
  "brand/unverco-logo-siyah.svg",
  "config.js",
  "core/backup-reminder.js",
  "core/backup.js",
  "core/chart.js",
  "core/csv-import.js",
  "core/data-actions.js",
  "core/edition.js",
  "core/files.js",
  "core/i18n.js",
  "core/lab-schema.js",
  "core/markers-data.js",
  "core/model.js",
  "core/numbers.js",
  "core/print.css",
  "core/print.js",
  "core/pwa.js",
  "core/ranges.js",
  "core/repo.js",
  "core/safe.js",
  "core/sample-data.js",
  "core/settings.js",
  "core/store.js",
  "core/sync.js",
  "core/test-form.js",
  "core/ui.js",
  "core/units.js",
  "core/update.js",
  "fonts/Poppins-Bold.ttf",
  "fonts/Poppins-Medium.ttf",
  "fonts/manrope-latin-400-normal.woff2",
  "fonts/manrope-latin-700-normal.woff2",
  "fonts/manrope-latin-800-normal.woff2",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-192.png",
  "icons/maskable-512.png",
  "index.html",
  "locales/de.js",
  "locales/en.js",
  "locales/es.js",
  "locales/fr.js",
  "locales/tr.js",
  "locales/zh.js",
  "manifest.webmanifest",
  "modules/lab/common.js",
  "modules/lab/import.js",
  "modules/lab/markers.js",
  "modules/lab/notes.js",
  "modules/lab/overview.js",
  "modules/lab/ratios.js",
  "modules/lab/reminders.js",
  "modules/lab/settings.js",
  "modules/lab/summary.js",
  "modules/lab/tests.js",
  "modules/lab/welcome.js",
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

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).origin !== self.location.origin) return;
  if (new URL(req.url).pathname.endsWith("/version.json")) return; // guncelleme denetimi hep agdan okur; onbellege girmez
  event.respondWith(
    caches.match(req, { ignoreSearch: req.mode === "navigate" }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res && res.ok) {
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
