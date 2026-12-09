// Hazir belirtec listesi: yalniz AD (sozluk anahtari "marker.<key>") ve yaygin BIRIM. ARALIK HAZIR GELMEZ.
export const GROUPS = ["lipids", "bloodSugar", "vitamins", "thyroid", "inflammation", "bloodCount", "liver", "kidney", "hormones", "other"];

// [key, group, unit, family|null]
const LIST = [
  ["totalChol", "lipids", "mg/dL", "cholesterol"],
  ["ldl", "lipids", "mg/dL", "cholesterol"],
  ["hdl", "lipids", "mg/dL", "cholesterol"],
  ["triglycerides", "lipids", "mg/dL", "triglycerides"],
  ["apoB", "lipids", "mg/dL", null],
  ["glucose", "bloodSugar", "mg/dL", "glucose"],
  ["hba1c", "bloodSugar", "%", "hba1c"],
  ["insulin", "bloodSugar", "µIU/mL", null],
  ["vitD", "vitamins", "ng/mL", "vitaminD"],
  ["b12", "vitamins", "pg/mL", null],
  ["folate", "vitamins", "ng/mL", null],
  ["tsh", "thyroid", "mIU/L", null],
  ["freeT4", "thyroid", "ng/dL", null],
  ["freeT3", "thyroid", "pg/mL", null],
  ["crp", "inflammation", "mg/L", null],
  ["esr", "inflammation", "mm/hr", null],
  ["homocysteine", "inflammation", "µmol/L", null],
  ["wbc", "bloodCount", "10³/µL", null],
  ["rbc", "bloodCount", "10⁶/µL", null],
  ["hemoglobin", "bloodCount", "g/dL", null],
  ["hematocrit", "bloodCount", "%", null],
  ["platelets", "bloodCount", "10³/µL", null],
  ["ferritin", "bloodCount", "ng/mL", null],
  ["iron", "bloodCount", "µg/dL", null],
  ["alt", "liver", "U/L", null],
  ["ast", "liver", "U/L", null],
  ["alp", "liver", "U/L", null],
  ["ggt", "liver", "U/L", null],
  ["bilirubin", "liver", "mg/dL", null],
  ["albumin", "liver", "g/dL", null],
  ["creatinine", "kidney", "mg/dL", "creatinine"],
  ["bun", "kidney", "mg/dL", null],
  ["egfr", "kidney", "mL/min/1.73 m²", null],
  ["uricAcid", "kidney", "mg/dL", null],
  ["testosterone", "hormones", "ng/dL", null],
  ["estradiol", "hormones", "pg/mL", null],
  ["cortisol", "hormones", "µg/dL", null],
  ["dheas", "hormones", "µg/dL", null],
  ["sodium", "other", "mmol/L", null],
  ["potassium", "other", "mmol/L", null],
  ["calcium", "other", "mg/dL", null],
  ["magnesium", "other", "mg/dL", null],
];

export const PRESETS = LIST.map(([key, group, unit, family]) => Object.freeze({ key, group, unit, family }));
export const PRESET_BY_KEY = Object.fromEntries(PRESETS.map((p) => [p.key, p]));
// Profil kimligi: ilk profil "main" (kimlikler p-<anahtar>), digerlerinde p-<anahtar>@<profil> (belirtecler profile ozel).
export const DEFAULT_PROFILE = "main";
export const presetId = (key, profileId = DEFAULT_PROFILE) => (profileId === DEFAULT_PROFILE ? `p-${key}` : `p-${key}@${profileId}`);

// Panel sablonlari: yalniz belirtec adi + varsayilan birim (belirtec kaydindan); ARALIK YOK.
export const PANELS = {
  lipid: ["totalChol", "ldl", "hdl", "triglycerides", "apoB"],
  metabolic: ["glucose", "sodium", "potassium", "calcium", "creatinine", "bun", "albumin", "alt", "ast", "alp", "bilirubin"],
  cbc: ["wbc", "rbc", "hemoglobin", "hematocrit", "platelets"],
  thyroid: ["tsh", "freeT4", "freeT3"],
  hormones: ["testosterone", "estradiol", "cortisol", "dheas"],
  vitamins: ["vitD", "b12", "folate", "iron", "ferritin", "magnesium"],
};
export const familyOfMarker = (m) => (m && m.preset && PRESET_BY_KEY[m.preset] ? PRESET_BY_KEY[m.preset].family : null);

// Bos kayit olarak tohumlanan belirtecler (ad sozluk anahtarindan gelir; "name" Ingilizce kanonik ad).
// rangeLow / rangeHigh = "My target range" (kullanici); refLow / refHigh = "Lab reference range" (laboratuvarin yazdigi).
export function presetRecords(nameOf, profileId = DEFAULT_PROFILE) {
  return PRESETS.map((p) => ({ id: presetId(p.key, profileId), profileId, preset: p.key, name: nameOf(p.key), unit: p.unit, group: p.group, refLow: null, refHigh: null, rangeLow: null, rangeHigh: null, custom: false }));
}
