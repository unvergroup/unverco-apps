// Yacht Office tercihleri (tema, birimler, kagit, etkin tekne, kapali bolumler). Kucuk ve senkron: localStorage.
import { MODULES } from "./defs.js";

export const THEMES = ["day", "dusk", "night"];
export const DEFAULT_PREFS = Object.freeze({ theme: "dusk", dist: "nm", vol: "L", paper: "a4", vesselId: "", off: [], sampleLoaded: false });
const MOD_IDS = new Set(MODULES.map((m) => m.id));

export function sanitizePrefs(raw) {
  const s = raw && typeof raw === "object" ? raw : {};
  return {
    theme: THEMES.includes(s.theme) ? s.theme : DEFAULT_PREFS.theme,
    dist: ["nm", "km", "mi"].includes(s.dist) ? s.dist : DEFAULT_PREFS.dist,
    vol: ["L", "gal"].includes(s.vol) ? s.vol : DEFAULT_PREFS.vol,
    paper: ["a4", "letter"].includes(s.paper) ? s.paper : DEFAULT_PREFS.paper,
    vesselId: typeof s.vesselId === "string" ? s.vesselId.slice(0, 80) : "",
    off: Array.isArray(s.off) ? [...new Set(s.off.filter((id) => MOD_IDS.has(id)))] : [],
    sampleLoaded: s.sampleLoaded === true,
  };
}

/** Ilk acilista kagit boyutu cihaz dilinden: ABD / Kanada Letter, digerleri A4. */
export function firstRunPrefs(languages = globalThis.navigator?.languages) {
  const first = String((Array.isArray(languages) ? languages[0] : "") || "").toLowerCase();
  const us = first === "en-us" || first === "en-ca" || first === "es-us";
  return sanitizePrefs({ paper: us ? "letter" : "a4", vol: first === "en-us" ? "gal" : "L" });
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

export const isOn = (prefs, mod) => mod === "vessels" || !prefs.off.includes(mod);
