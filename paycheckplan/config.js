// UNVERCO PaycheckPlan (eski adiyla Daily Budget Planner): tek kaynak kimlik. Yalniz tam surum.
// appId / storagePrefix DEGISMEZ (1.x kullanicilarinin verisi ve yedekleri 2.0'da acilir).
export default Object.freeze({
  appId: "unverco-daily-budget",
  appName: "UNVERCO PaycheckPlan",
  mode: "full",
  storagePrefix: "unverco-daily-budget",
  fileSlug: "paycheckplan", // indirilen dosya adlarinda (CSV, yedek, PDF)
  version: "2.1.0",
  released: "2026-12-03", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,
  preview: false,
  updateApp: "paycheckplan", // version.json "app" alani
  // Aliciya gosterilen TEK adres (Ayarlar telefon karti, Yardim, QR, Start Here). "alan/yol", semasiz; canlida web uygulamasina yonlendirir.
  shortUrl: "app.unverco.com/paycheckplan",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  // KALICI: satilmis 2.0.x kopyalari bu adresi okur; DEGISTIRME (gorunen metin degildir, aliciya kisa adres gosterilir).
  updateUrl: "https://unvergroup.github.io/unverco-apps/paycheckplan/version.json",
});
