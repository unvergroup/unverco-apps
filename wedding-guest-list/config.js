// Urun yapilandirmasi. Her urun bu dosyayi kopyalayip kendi degerlerini yazar.
// Demo ve tam surum ayni kod, farkli config.js ("mode") ile yayinlanir.
// Tek kaynak: depo oneki "mode" ve "appId"den turetilir (elle yazilmaz). Yalniz mode degisince onek de degisir: full -> "unverco-guests",
// demo -> "unverco-guests-demo". sw.js `PRODUCT` ayni degerdir (tests/guests.tur4.test.js T4-N2 uc degerin tutarliligini sinar).
const config = {
  appId: "unverco-guests",        // yedek dosyasinda uygulama kimligi ve depo onekinin koku
  appName: "Wedding Guest List to Print",
  mode: "full",                   // "demo" | "full"
  demoLimits: Object.freeze({ guests: 12, tables: 2 }), // demo'da koleksiyon basina kayit siniri
  version: "1.1.2",
  released: "2026-12-09",         // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,               // veri semasi; degisince store.js'e goc ekle
  updateApp: "wedding-guest-list", // version.json "app" alani (baska urunun dosyasi yanlislikla okunmasin)
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start here PDF'inde yazili; QR bu adresi semasiyla birlikte tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/wedding",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/wedding-guest-list/version.json",
};
// Demo and full copy may share one origin: each mode keeps its own store (IndexedDB name, keys, sync channel, seeded flag).
// The demo prefix ends in "-demo"; the full one never does.
export default Object.freeze({ ...config, storagePrefix: config.mode === "full" ? config.appId : config.appId + "-demo" });
