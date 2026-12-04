export default Object.freeze({
  appId: "unverco-habit-2027",
  appName: "UNVERCO 2027 Habit Tracker",
  mode: "full",
  storagePrefix: "unverco-habit-2027",
  fileSlug: "habit-tracker", // indirilen dosya adlarinda (yedek, CSV, PDF)
  version: "1.1.1",
  released: "2026-12-03", // surumun yayin tarihi (dist-web/version.json "date")
  schemaVersion: 1,
  updateApp: "habit-tracker-2027", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start here PDF'inde yazili; QR bu adresi semasiyla tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/habit",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/habit-tracker-2027/version.json",
});
