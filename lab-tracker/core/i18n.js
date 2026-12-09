// Metin sozlugu (6 dil: en ana dil, de, fr, es, zh, tr; kural 28) ve Intl ile sayi / tarih bicimi.
// Metinler locales/<kod>.js dosyalarindadir; bunlar scripts/dil-uret.py ile URETILIR (kural 36), elle duzenlenmez.
// Eksik anahtar Ingilizceye duser; o da yoksa anahtarin kendisi gorunur (test bunu yakalar).

export const LANGS = ["en", "de", "fr", "es", "zh", "tr"];
export const LANG_NAMES = { en: "English", de: "Deutsch", fr: "Français", es: "Español", zh: "中文", tr: "Türkçe" };
export const LANG_LOCALES = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", zh: "zh-CN", tr: "tr-TR" };

// Tarayici dili ("de-AT", "zh_Hans_CN") -> desteklenen dil kodu; eslesmezse null.
export function matchLang(navLang) {
  const primary = String(navLang ?? "").toLowerCase().split(/[-_]/)[0];
  return LANGS.includes(primary) ? primary : null;
}

const cache = new Map();
export async function loadDict(lang) {
  const l = LANGS.includes(lang) ? lang : "en";
  if (!cache.has(l)) cache.set(l, (await import(`../locales/${l}.js`)).default);
  return cache.get(l);
}

export function createI18n({ lang = "en", dict = {}, fallback = {} } = {}) {
  const locale = LANG_LOCALES[lang] ?? "en-US";
  const t = (key, params = {}) => {
    const s = dict[key] ?? fallback[key];
    if (s === undefined) return key;
    return s.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
  };
  const has = (key) => (dict[key] ?? fallback[key]) !== undefined;
  // Cogul: n === 1 ise "<anahtar>.one" varsa o kullanilir. {n} otomatik eklenir.
  const tp = (key, n, params = {}) => t(n === 1 && has(`${key}.one`) ? `${key}.one` : key, { n: formatNumber(n), ...params });

  function formatNumber(n, opts = {}) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "";
    const v = Math.abs(n) < 1e-9 ? 0 : n;
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, ...opts }).format(v);
  }
  // Fark: isaretli ("+3", "-24"); yuvarlayinca 0 olursa "0".
  const formatDelta = (n) => {
    if (typeof n !== "number" || !Number.isFinite(n)) return "";
    const r = Math.round(n * 100) / 100;
    if (r === 0) return formatNumber(0);
    return (r > 0 ? "+" : "-") + formatNumber(Math.abs(r));
  };
  // "YYYY-MM-DD" yerel gun olarak okunur (saat dilimi kaymasi olmaz).
  const toDate = (value) => {
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, d] = value.split("-").map(Number);
      return new Date(y, m - 1, d);
    }
    return value instanceof Date ? value : new Date(value);
  };
  const fmtDate = (value, opts) => {
    const d = toDate(value);
    return Number.isNaN(d.getTime()) ? "" : new Intl.DateTimeFormat(locale, opts).format(d);
  };
  const formatDate = (value, opts = { dateStyle: "medium" }) => fmtDate(value, opts);
  const formatMonthYear = (value) => fmtDate(value, { month: "long", year: "numeric" });
  const formatShortDate = (value) => fmtDate(value, { month: "short", year: "numeric" });
  // Grafik ekseni: "Dec 2026"; ayni ay icinde birden cok nokta varsa o noktalar "Dec 3, 2026" (yil belirsizligi yok).
  const formatAxisDates = (dates) => {
    const month = (v) => (typeof v === "string" ? v.slice(0, 7) : "");
    const count = new Map();
    for (const v of dates) count.set(month(v), (count.get(month(v)) ?? 0) + 1);
    return dates.map((v) => (count.get(month(v)) > 1 ? fmtDate(v, { month: "short", day: "numeric", year: "numeric" }) : formatShortDate(v)));
  };

  return { lang, locale, t, tp, has, formatNumber, formatDelta, formatDate, formatMonthYear, formatShortDate, formatAxisDates };
}
