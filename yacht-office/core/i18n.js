// Metin sozlugu (6 dil, yedek: en) ve Intl ile sayi / para / tarih bicimi.
// Para birimi ve yerel ayar kullanici ayarindan gelir.
import { FILE_NOTES, openedFromFile } from "./boot-file.js";
import en from "../locales/en.js";

export const CURRENCIES = ["EUR", "USD", "GBP", "CHF", "AUD", "NZD", "CAD", "TRY", "SEK", "NOK", "DKK", "AED"]; // hepsi iki ondalikli: tutarlar tam sayi kurus olarak saklanir
// Yacht Office yalniz Ingilizce (urun karari, 29.12.2026): kullanici isterse tarayicinin cevirisini kullanir.
// Yerel ayar yalniz tarih ve sayi BICIMINI secer.
export const LOCALES = [
  { id: "en-GB", label: "Day first: 8 June (United Kingdom style)" },
  { id: "en-US", label: "Month first: June 8 (United States style)" },
  { id: "en-AU", label: "Day first: 8 June (Australia style)" },
];
export const LANGS = ["en"];
export const MESSAGES = { en };

export const langFor = (locale) => {
  const l = String(locale || "").toLowerCase().split("-")[0];
  return LANGS.includes(l) ? l : "en";
};

export function createI18n({ locale = "en-US", currency = "USD", extra = {} } = {}) {
  const lang = langFor(locale);
  // Once Ingilizce (yedek), ustune secili dil: cekirdek + modul metinleri.
  const dict = { ...MESSAGES.en, ...(extra.en ?? {}), ...(lang === "en" ? {} : { ...MESSAGES[lang], ...(extra[lang] ?? {}) }) };

  const t = (key, params = {}) => {
    let s = dict[key];
    if (s === undefined) return key;
    // Dosyadan (file://) acilinca gizlilik satirina "veri bu dosyaya bagli, yedek al" notu eklenir (core/boot-file.js).
    if (FILE_NOTES[key] && openedFromFile(globalThis.location) && dict[FILE_NOTES[key]]) s = `${s} ${dict[FILE_NOTES[key]]}`;
    return s.replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
  };

  const formatNumber = (n, opts = {}) => {
    if (typeof n !== "number" || !Number.isFinite(n)) return "";
    return new Intl.NumberFormat(locale, opts).format(n);
  };

  // minor: en kucuk birimin (kurus / cent) TAMSAYISI; her para biriminde 2 ondalik gosterilir
  // (ayni sayi, saklanan 1/100 birimle birebir; satirlar ve toplam hep tutar).
  const formatCurrency = (minor, cur = currency) => {
    if (typeof minor !== "number" || !Number.isFinite(minor)) return "";
    const n = Math.round(minor) / 100;
    const two = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    try {
      return new Intl.NumberFormat(locale, { style: "currency", currency: cur, ...two }).format(n);
    } catch {
      return `${formatNumber(n, two)} ${cur}`;
    }
  };

  // "YYYY-MM-DD" yerel gun olarak okunur (saat dilimi kaymasi olmaz).
  const formatDate = (value, opts = { dateStyle: "medium" }) => {
    let d;
    if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
      const [y, m, day] = value.split("-").map(Number);
      d = new Date(y, m - 1, day);
    } else {
      d = value instanceof Date ? value : new Date(value);
    }
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat(locale, opts).format(d);
  };

  return { lang, locale, currency, t, formatNumber, formatCurrency, formatDate };
}
