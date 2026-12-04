export default Object.freeze({
  appId: "unvercohsp",
  appName: "UNVERCO Homeschool Planner",
  mode: "full",
  demoLimits: Object.freeze({}),
  storagePrefix: "unvercohsp",
  fileSlug: "homeschool-planner", // indirilen dosya adlarinda kullanilir (CSV, yedek, PDF); appId ic kimliktir
  version: "1.2.1",
  released: "2026-12-04", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,
  preview: false,
  updateApp: "homeschool", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start here PDF'inde yazili; QR bu adresi semasiyla birlikte tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/homeschool",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/homeschool-planner/version.json",
});
