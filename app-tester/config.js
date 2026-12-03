// UNVERCO App Tester: tek kaynak kimlik. appId / storagePrefix DEGISMEZ (kullanicilarin gecmisi guncellemede acilir).
export default Object.freeze({
  appId: "unverco-app-tester",
  appName: "UNVERCO App Tester",
  mode: "full",
  storagePrefix: "unverco-app-tester",
  fileSlug: "app-tester", // indirilen dosya adlarinda (disa aktarim, yazdirma)
  version: "1.1.0",
  released: "2026-12-03", // surumun yayin tarihi (dist-web/version.json "date")
  schemaVersion: 1,
  updateApp: "app-tester", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start Here PDF'inde yazili; QR bu adresi semasiyla tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/apptester",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/app-tester/version.json",
});
