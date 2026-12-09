export default Object.freeze({
  appId: "unvercobpo",
  appName: "UNVERCO Bakery Pricing & Orders",
  mode: "full",
  demoLimits: Object.freeze({}),
  storagePrefix: "unvercobpo",
  fileSlug: "bakery-pricing-orders", // indirilen dosya adlarinda kullanilir (CSV, yedek); appId ic kimliktir
  version: "1.1.2",
  released: "2026-12-09", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,
  preview: false,
  updateApp: "bakery-pricing", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start here PDF'inde yazili; QR bu adresi semasiyla birlikte tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/bakery",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). Tek dosya paketinin CSP connect-src'i bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/bakery-pricing/version.json",
});
