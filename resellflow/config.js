export default Object.freeze({
  appId: "unvercorf",
  appName: "UNVERCO ResellFlow",
  mode: "full",
  demoLimits: Object.freeze({}),
  storagePrefix: "unvercorf",
  fileSlug: "resellflow", // indirilen dosya adlarinda kullanilir (CSV, yedek, PDF); appId ic kimliktir
  version: "1.0.0",
  released: "2026-12-07", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,
  preview: false,
  updateApp: "resellflow", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar ve Yardim'da yazili; QR bu adresi semasiyla birlikte tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/resellflow",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/resellflow/version.json",
});
