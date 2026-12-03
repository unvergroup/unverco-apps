export default Object.freeze({
  appId: "unvercopbt",
  appName: "UNVERCO Pet Business Tracker",
  mode: "full",
  demoLimits: Object.freeze({}),
  storagePrefix: "unvercopbt",
  fileSlug: "pet-business-tracker", // indirilen dosya adlarinda kullanilir (CSV, yedek); appId ic kimliktir
  version: "1.4.0",
  released: "2026-12-03", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 2,
  preview: false,
  updateApp: "pet-business-tracker", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start Here PDF'inde yazili; QR bu adresi semasiyla birlikte tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/pet",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/pet-business-tracker/version.json",
});
