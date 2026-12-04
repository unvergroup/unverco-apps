// UNVERCO Move-In Move-Out Report: tek kaynak kimlik. Tam surum. Demo derlemesi (scripts/web-paket.py --demo) bu dosyanin KOPYASINI degistirir, kaynak degismez.
// appId / storagePrefix DEGISMEZ (kullanicilarin verisi ve yedekleri guncellemede acilir).
export default Object.freeze({
  appId: "unverco-move-report",
  appName: "UNVERCO Move-In Move-Out Report",
  mode: "full",
  storagePrefix: "unverco-move-report",
  fileSlug: "move-report", // 1.0 kimligi; 1.1.0'dan beri indirilen dosya adlari arayuz dilinde (locales file.app / file.backup)
  version: "1.1.2",
  released: "2026-12-04", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 2,
  preview: false,
  updateApp: "move-report", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start here PDF'inde yazili; QR bu adresi semasiyla birlikte tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/move",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/move-report/version.json",
});
