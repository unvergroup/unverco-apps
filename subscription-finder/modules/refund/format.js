// Refund Ready tutarlari: kaydin KENDI para birimiyle gosterilir (spec §7.5). Uygulamanin o anki para birimi (money.js / money()) KULLANILMAZ:
// SF'de para birimi degisimi yalniz etiketi degistirir; dosya USD ile kaydedildiyse hep USD gorunur.
export const formatIn = (ctx, minor, currency) => ctx.i18n.formatCurrency(minor, currency);
