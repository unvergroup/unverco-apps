// Estate Office tercihleri (tema, birimler, kagit, etkin tekne, kapali bolumler). Kucuk ve senkron: localStorage.
import { MODULES } from "./defs.js";
import { regionOf } from "../core/settings.js";

export const THEMES = ["day", "dusk", "night"];
export const DEFAULT_PREFS = Object.freeze({ theme: "dusk", dist: "nm", vol: "L", paper: "a4", propertyId: "", off: [], sampleLoaded: false });
const MOD_IDS = new Set(MODULES.map((m) => m.id));

export function sanitizePrefs(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    theme: THEMES.includes(s.theme) ? s.theme : DEFAULT_PREFS.theme,
    dist: ["nm", "km", "mi"].includes(s.dist) ? s.dist : DEFAULT_PREFS.dist,
    vol: ["L", "gal"].includes(s.vol) ? s.vol : DEFAULT_PREFS.vol,
    paper: ["a4", "letter"].includes(s.paper) ? s.paper : DEFAULT_PREFS.paper,
    propertyId: typeof s.propertyId === "string" ? s.propertyId.slice(0, 80) : "",
    off: Array.isArray(s.off) ? [...new Set(s.off.filter((id) => MOD_IDS.has(id)))] : [],
    sampleLoaded: s.sampleLoaded === true,
  };
}

// Letter kagit kullanan ulkeler (ABD, Kanada ve Latin Amerika'nin bir bolumu, Filipinler).
const LETTER = new Set(["US", "CA", "MX", "PH", "CL", "CO", "VE", "PR", "DO", "CR", "PA", "GT"]);
/** Ilk acilista kagit ve hacim birimi cihazin bolgesinden: ABD -> Letter + US galon; Kanada -> Letter + litre; digerleri A4 + litre.
 *  Bolge bilinmiyorsa ABD olcusu (bkz. core/settings.js regionOf). */
export function firstRunPrefs(languages = globalThis.navigator?.languages) {
  const region = regionOf(languages);
  return sanitizePrefs({ paper: LETTER.has(region) ? "letter" : "a4", vol: region === "US" ? "gal" : "L" });
}

export function loadPrefs(storage, key, languages) {
  try {
    const raw = storage && storage.getItem(key);
    return raw ? sanitizePrefs(JSON.parse(raw)) : firstRunPrefs(languages);
  } catch {
    return sanitizePrefs(null);
  }
}

export function savePrefs(storage, key, prefs) {
  const clean = sanitizePrefs(prefs);
  try {
    if (storage) storage.setItem(key, JSON.stringify(clean));
  } catch {
    /* yazilamadiysa tercih oturumla sinirli kalir */
  }
  return clean;
}

export const isOn = (prefs, mod) => mod === "properties" || !prefs.off.includes(mod);
