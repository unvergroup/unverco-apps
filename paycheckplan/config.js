// ÜNVERCO PaycheckPlan (eski adiyla Daily Budget Planner): tek kaynak kimlik. Yalniz tam surum.
// appId / storagePrefix DEGISMEZ (1.x kullanicilarinin verisi ve yedekleri 2.0'da acilir).
export default Object.freeze({
  appId: "unverco-daily-budget",
  appName: "ÜNVERCO PaycheckPlan",
  mode: "full",
  storagePrefix: "unverco-daily-budget",
  fileSlug: "paycheckplan", // indirilen dosya adlarinda (CSV, yedek, PDF)
  version: "2.0.1",
  released: "2026-11-28", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,
  preview: false,
  updateApp: "paycheckplan", // version.json "app" alani
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/paycheckplan/version.json",
});
