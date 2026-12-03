export default Object.freeze({
  appId: "unvercoiet",
  appName: "UNVERCO Income & Expense Tracker",
  mode: "full",
  demoLimits: Object.freeze({}),
  storagePrefix: "unvercoiet",
  fileSlug: "income-expense-tracker", // indirilen dosya adlarinda kullanilir (CSV, yedek, PDF); appId ic kimliktir
  version: "1.1.0",
  released: "2026-12-03", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,
  preview: false,
  updateApp: "income-expense-tracker", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar ve Yardim'da yazili; QR bu adresi semasiyla birlikte tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/income",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/income-expense-tracker/version.json",
});
