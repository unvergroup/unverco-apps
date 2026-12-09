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

// First open (no saved settings): the interface follows the browser language when it is one of the six (rule 28);
// otherwise English (US). en-GB keeps its own entry; any zh-* uses Simplified Chinese (zh-CN).
const BROWSER_LANG = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", zh: "zh-CN", tr: "tr-TR" };
export function localeFromBrowser(langs) {
  for (const raw of Array.isArray(langs) ? langs : []) {
    const s = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
    if (s === "en-gb") return "en-GB";
    const hit = BROWSER_LANG[s.split("-")[0]];
    if (hit) return hit;
  }
  return DEFAULT_SETTINGS.locale;
}

export function loadSettings(storage, key, browserLangs) {
  const first = () => sanitizeSettings({ locale: localeFromBrowser(browserLangs) });
  try {
    const raw = storage && storage.getItem(key);
    return raw ? sanitizeSettings(JSON.parse(raw)) : first();
  } catch {
    return first();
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
