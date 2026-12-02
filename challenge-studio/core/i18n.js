export const LANGS = ["en", "de", "fr", "es", "zh", "tr"];
export const LANG_NAMES = { en: "English", de: "Deutsch", fr: "Français", es: "Español", zh: "中文", tr: "Türkçe" };
const LOCALE = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", zh: "zh-CN", tr: "tr-TR" };

export function matchLang(navLang) {
  const p = String(navLang ?? "").toLowerCase().split(/[-_]/)[0];
  return LANGS.includes(p) ? p : null;
}

const cache = new Map();
export async function loadMessages(lang) {
  if (!LANGS.includes(lang)) lang = "en";
  for (const l of lang === "en" ? ["en"] : ["en", lang]) {
    if (!cache.has(l)) {
      const mod = await import(`../locales/${l}.js`);
      cache.set(l, mod.default);
    }
  }
  return cache.get(lang);
}
export function getMessages(lang) {
  const en = cache.get("en") ?? {};
  return lang === "en" ? en : { ...en, ...(cache.get(lang) ?? {}) };
}

export function createI18n({ lang = "en", messages } = {}) {
  if (!LANGS.includes(lang)) lang = "en";
  const locale = LOCALE[lang];
  const intl = `${locale}-u-nu-latn`;
  const en = messages?.en ?? cache.get("en") ?? {};
  const own = lang === "en" ? {} : messages?.[lang] ?? cache.get(lang) ?? {};
  const dict = { ...en, ...own };
  const t = (key, params = {}) => {
    const s = dict[key];
    if (s === undefined) return key;
    return s.replace(/\{(\w+)\}/g, (m, n) => (n in params ? String(params[n]) : m));
  };
  const plural = new Intl.PluralRules(intl);
  const tn = (key, n, params = {}) => t(dict[`${key}.one`] !== undefined && plural.select(n) === "one" ? `${key}.one` : key, { n, ...params });
  const dateOf = (iso) => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d, 12); };
  const fmt = (opts) => new Intl.DateTimeFormat(intl, opts);
  const formatDate = (iso, opts = { dateStyle: "medium" }) => fmt(opts).format(typeof iso === "string" ? dateOf(iso) : iso);
  const formatNumber = (n, opts) => new Intl.NumberFormat(intl, opts).format(n);
  const pct = (p) => (p === null || p === undefined ? "—" : new Intl.NumberFormat(intl, { style: "percent", maximumFractionDigits: 0 }).format(Math.round(p) / 100));
  const monthsLong = Array.from({ length: 12 }, (_, m) => fmt({ month: "long" }).format(new Date(2027, m, 1, 12)));
  const monthsShort = Array.from({ length: 12 }, (_, m) => fmt({ month: "short" }).format(new Date(2027, m, 1, 12)).replace(/\.$/, ""));
  const weekdayLong = Array.from({ length: 7 }, (_, i) => fmt({ weekday: "long" }).format(new Date(2027, 0, 3 + i, 12)));
  const weekdayShort = Array.from({ length: 7 }, (_, i) => fmt({ weekday: "short" }).format(new Date(2027, 0, 3 + i, 12)).replace(/\.$/, ""));
  const weekdayNarrow = Array.from({ length: 7 }, (_, i) => fmt({ weekday: "narrow" }).format(new Date(2027, 0, 3 + i, 12)));
  const cap = (s) => s.charAt(0).toLocaleUpperCase(locale) + s.slice(1);
  return { lang, locale, t, tn, formatDate, formatNumber, pct, monthsLong: monthsLong.map(cap), monthsShort: monthsShort.map(cap), weekdayLong: weekdayLong.map(cap), weekdayShort: weekdayShort.map(cap), weekdayNarrow: weekdayNarrow.map((s) => s.toLocaleUpperCase(locale)), cap };
}

export function defaultWeekStart(navLang = globalThis.navigator?.language ?? "en-US") {
  try {
    const loc = new Intl.Locale(navLang);
    const wi = typeof loc.getWeekInfo === "function" ? loc.getWeekInfo() : loc.weekInfo;
    if (wi && Number.isInteger(wi.firstDay)) return wi.firstDay === 7 ? 0 : wi.firstDay === 1 ? 1 : 1;
  } catch { }
  const region = String(navLang).split(/[-_]/)[1]?.toUpperCase();
  return ["US", "CA", "BR", "MX", "JP", "PH", "IL"].includes(region) ? 0 : 1;
}
