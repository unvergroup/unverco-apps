// Kullanici ayarlari (para birimi, yerel ayar, tema). Kucuk ve senkron: localStorage.
import { CURRENCIES, LOCALES } from "./i18n.js";

export const THEMES = ["system", "light", "dark"];
export const DEFAULT_SETTINGS = Object.freeze({ currency: "USD", locale: "en-US", theme: "system" });

export function sanitizeSettings(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    currency: CURRENCIES.includes(s.currency) ? s.currency : DEFAULT_SETTINGS.currency,
    locale: LOCALES.some((l) => l.id === s.locale) ? s.locale : DEFAULT_SETTINGS.locale,
    theme: THEMES.includes(s.theme) ? s.theme : DEFAULT_SETTINGS.theme,
  };
}

// Ilk acilista (kayitli ayar yokken) tarih bicimi ve para birimi cihazin ILK dilinin bolgesinden secilir.
// Bolge bilinmiyorsa ABD olcusu varsayilir (Murat, 30.12.2026: "Amerika standartlarinda olsun").
// Kullanici sonra Ayarlar'dan degistirebilir; kayitli ayar her zaman once gelir.
const REGION = {
  US: ["en-US", "USD"], CA: ["en-US", "CAD"], GB: ["en-GB", "GBP"], IE: ["en-GB", "EUR"], AU: ["en-AU", "AUD"], NZ: ["en-AU", "NZD"],
  CH: ["en-GB", "CHF"], TR: ["en-GB", "TRY"], SE: ["en-GB", "SEK"], NO: ["en-GB", "NOK"], DK: ["en-GB", "DKK"], AE: ["en-GB", "AED"],
};
const EURO = new Set(["DE", "FR", "ES", "IT", "NL", "BE", "AT", "PT", "GR", "FI", "HR", "MT", "CY", "SI", "SK", "EE", "LV", "LT", "LU", "MC"]);
const LANG_REGION = { tr: "TR", de: "DE", fr: "FR", es: "ES", it: "IT", nl: "NL", el: "GR", pt: "PT", fi: "FI", hr: "HR", sv: "SE", nb: "NO", no: "NO", da: "DK" };
/** Cihazin ilk dilinden bolge kodu: "en-US" -> US, "tr" -> TR, "en" ya da bilinmeyen -> US. */
export function regionOf(languages = globalThis.navigator?.languages) {
  const first = String((Array.isArray(languages) ? languages[0] : "") || "");
  const m = /^([a-z]{2,3})(?:[-_][A-Za-z]{4})?(?:[-_]([A-Za-z]{2}))?/.exec(first);
  if (!m) return "US";
  return (m[2] && m[2].toUpperCase()) || LANG_REGION[m[1].toLowerCase()] || "US";
}
export function firstRunSettings(languages = globalThis.navigator?.languages) {
  const region = regionOf(languages);
  // Listede olmayan bolge: gun-once tarih; avro bolgesinde EUR, digerlerinde USD (yat islerinde ortak para).
  const [locale, currency] = REGION[region] ?? ["en-GB", EURO.has(region) ? "EUR" : "USD"];
  return sanitizeSettings({ locale, currency });
}

export function loadSettings(storage, key, languages) {
  try {
    const raw = storage && storage.getItem(key);
    return raw ? sanitizeSettings(JSON.parse(raw)) : firstRunSettings(languages);
  } catch {
    return sanitizeSettings(null);
  }
}

export function saveSettings(storage, key, settings) {
  const clean = sanitizeSettings(settings);
  try {
    if (storage) storage.setItem(key, JSON.stringify(clean));
  } catch {
    /* yazilamadiysa ayar oturumla sinirli kalir */
  }
  return clean;
}
