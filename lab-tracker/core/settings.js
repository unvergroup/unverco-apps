// Kullanici ayarlari (arayuz dili, birim tercihi, ilk acilis bayragi). Kucuk ve senkron: localStorage.
import { LANGS, matchLang } from "./i18n.js";
import { UNIT_PREFS } from "./units.js";

export const DEFAULT_SETTINGS = Object.freeze({ lang: "en", units: "own", welcomed: false });

// navLang: tarayici dili; kayitli dil yoksa ondan secilir (yoksa en).
export function sanitizeSettings(raw, navLang = "en") {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    lang: LANGS.includes(s.lang) ? s.lang : matchLang(navLang) ?? DEFAULT_SETTINGS.lang,
    units: UNIT_PREFS.includes(s.units) ? s.units : DEFAULT_SETTINGS.units,
    welcomed: s.welcomed === true,
  };
}

export function loadSettings(storage, key, navLang) {
  try {
    const raw = storage && storage.getItem(key);
    return sanitizeSettings(raw ? JSON.parse(raw) : null, navLang);
  } catch {
    return sanitizeSettings(null, navLang);
  }
}

export function saveSettings(storage, key, settings, navLang) {
  const clean = sanitizeSettings(settings, navLang);
  try {
    if (storage) storage.setItem(key, JSON.stringify(clean));
  } catch {
    /* yazilamadiysa ayar oturumla sinirli kalir */
  }
  return clean;
}
