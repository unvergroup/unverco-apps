// UNVERCO Subscription Finder: tek kaynak kimlik. mode: full (satilan surum) ya da demo (scripts/web-paket.py --demo yalniz dist-demo icinde degistirir).
export default Object.freeze({
  appId: "unverco-subscription-finder",
  appName: "UNVERCO Subscription Finder",
  mode: "full",
  storagePrefix: "unverco-subscription-finder",
  fileSlug: "subscription-finder", // indirilen dosya adlarinda (CSV, yedek, PDF, kart)
  version: "1.1.0",
  released: "2026-12-02", // surumun yayin tarihi (dist-web/version.json "date"; ayni girdi -> ayni bayt)
  schemaVersion: 1,
  updateApp: "subscription-finder", // version.json "app" alani
  // Telefonda ac: kisa adres (Ayarlar, Yardim ve Start here PDF'inde yazili; QR bu adresi semasiyla birlikte tasir, scripts/qr-uret.py). Yonlendirme canlida.
  shortUrl: "app.unverco.com/subscriptions",
  // Guncelleme denetiminin TEK dis adresi (yalniz "Check for updates" dokunusunda; GET, veri gonderilmez). CSP connect-src bunu izinler.
  updateUrl: "https://unvergroup.github.io/unverco-apps/subscription-finder/version.json",
  // Demo derlemesinde kisitli yerlerdeki "Get the full version on Etsy" dugmesinin hedefi (kural 18: tek tanitim adresi).
  etsyUrl: "https://unverco.etsy.com",
  demoVisible: 3, // demo: ilk 3 abonelik acik, gerisi bulanik
});
