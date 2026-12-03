// Urun yapilandirmasi. Demo ve tam surum ayni kod, farkli config.js ("mode") ile yayinlanir.
// Bu surum "full": demo siniri kapali, ama mekanizma (core/edition.js) yerinde duruyor.
export default Object.freeze({
  appId: "claimtag",              // yedek dosyasinda uygulama kimligi ve dosya adi onegi
  appName: "Claimtag",            // calisma adi; arayuzdeki gorunen ad i18n "app.title" anahtarindadir (en: Claimtag, tr: Claimtag · Tamir Defteri)
  mode: "full",                   // "demo" | "full"
  demoLimits: Object.freeze({}),  // demo'da koleksiyon basina kayit siniri (full'de kullanilmaz)
  storagePrefix: "claimtag",
  version: "1.1.0",
  released: "2026-12-03",         // version.json "date"
  updateApp: "claimtag",          // version.json "app" alani (baska urunun dosyasi yanlislikla okunmasin)
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start here PDF'inde yazili; QR bu adresi semasiyla tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/claimtag",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/claimtag/version.json",
  schemaVersion: 1,               // veri semasi; degisince store.js'e goc ekle
  preview: false,
});
