// Kullanici ayarlari (para birimi, yerel ayar, tema). Kucuk ve senkron: localStorage.
import { CURRENCIES, LOCALES } from "./i18n.js";

export const THEMES = ["system", "light", "dark"];
export const DEFAULT_SETTINGS = Object.freeze({ currency: "EUR", locale: "en-GB", theme: "system" });

export function sanitizeSettings(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    currency: CURRENCIES.includes(s.currency) ? s.currency : DEFAULT_SETTINGS.currency,
    locale: LOCALES.some((l) => l.id === s.locale) ? s.locale : DEFAULT_SETTINGS.locale,
    theme: THEMES.includes(s.theme) ? s.theme : DEFAULT_SETTINGS.theme,
  };
}

// Ilk acilista (kayitli ayar yokken) dil ve para birimi cihazin dilinden secilir: Almanca telefonda Almanca acilir.
// Kullanici sonra Ayarlar'dan degistirebilir; kayitli ayar her zaman once gelir.
const FIRST_RUN_CURRENCY = { "en-US": "USD", "en-GB": "GBP", "en-AU": "AUD" };
export function firstRunSettings(languages = globalThis.navigator?.languages) {
  for (const raw of Array.isArray(languages) ? languages : []) {
    const want = String(raw || "");
    const exact = LOCALES.find((l) => l.id.toLowerCase() === want.toLowerCase());
    const primary = want.toLowerCase().split("-")[0];
    const match = exact || LOCALES.find((l) => l.id.toLowerCase().split("-")[0] === primary);
    if (match) return sanitizeSettings({ locale: match.id, currency: FIRST_RUN_CURRENCY[match.id] });
  }
  return sanitizeSettings(null);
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
