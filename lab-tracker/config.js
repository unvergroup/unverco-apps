// Urun yapilandirmasi. Her urun bu dosyayi kopyalayip kendi degerlerini yazar.
// Demo ve tam surum ayni kod, farkli config.js ("mode") ile yayinlanir.
export default Object.freeze({
  appId: "unverco-lab-tracker",   // yedek dosyasinda uygulama kimligi
  appName: "Lab Results Tracker",
  mode: "full",                   // "demo" | "full"
  demoLimits: Object.freeze({ tests: 8 }), // demo: en fazla 8 tahlil (sonuc ve belirtec sayisi sinirsiz)
  storagePrefix: "unverco-lab-tracker",
  version: "1.0.1",
  released: "2026-12-09",         // surumun yayin tarihi (version.json "date")
  updateApp: "lab-tracker",       // version.json "app" alani (baska urunun dosyasi yanlislikla okunmasin)
  shortUrl: "app.unverco.com/labtracker", // alicinin gordugu kisa adres (diger UNVERCO uygulamalariyla ayni kalip)
  schemaVersion: 1,               // veri semasi; degisince store.js'e goc ekle
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/lab-tracker/version.json",
});
