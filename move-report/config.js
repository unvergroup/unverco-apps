// UNVERCO Move-In Move-Out Report: tek kaynak kimlik. Tam surum. Demo derlemesi (scripts/web-paket.py --demo) bu dosyanin KOPYASINI degistirir, kaynak degismez.
// appId / storagePrefix DEGISMEZ (kullanicilarin verisi ve yedekleri guncellemede acilir).
export default Object.freeze({
  appId: "unverco-move-report",
  appName: "UNVERCO Move-In Move-Out Report",
  mode: "full",
  storagePrefix: "unverco-move-report",
  fileSlug: "move-report", // indirilen dosya adlarinda (yedek, PDF)
  version: "1.0.0",
  released: "2026-12-01", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,
  preview: false,
  updateApp: "move-report", // version.json "app" alani
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/move-report/version.json",
});
