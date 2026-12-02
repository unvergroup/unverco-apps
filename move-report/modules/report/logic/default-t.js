// Dil verilmediginde (testler, ilk yukleme oncesi) varsayilan metin: Ingilizce (locales/en.js). Kodda baska sabit metin yoktur.
import en from "../../../locales/en.js";
import { createNamer } from "./templates.js";

export const tEn = (key, params = {}) => String(en[key] ?? key).replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
export const enNamer = createNamer({ en }, "en");
