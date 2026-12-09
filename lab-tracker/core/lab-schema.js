// Yedek dosyasi semasi: yalniz bilinen 7 koleksiyon; alan basina tip ve uzunluk. Bilinmeyen koleksiyon ya da alan -> dosya reddedilir.
// Kural: tum denetimler onay penceresinden ONCE yapilir (parseBackup); bozuk dosyada mevcut veri degismez.
import { isIsoDate } from "./model.js";

const str = (max) => (v) => typeof v === "string" && v.length <= max;
const strOrNull = (max) => (v) => v === null || str(max)(v);
const num = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= 1e9; // uygulamadaki sayi siniri (numbers.js MAX_ABS)
const numOrNull = (v) => v === null || num(v);
const bool = (v) => typeof v === "boolean";
const date = (v) => isIsoDate(v);
const id = (v) => typeof v === "string" && v.length > 0 && v.length <= 120;
const COMMON = { id, profileId: id, createdAt: str(40), updatedAt: str(40) };

export const LAB_SCHEMA = Object.freeze({
  tests: { fields: { ...COMMON, date, lab: str(120), note: str(2000), sample: bool }, required: ["id", "date"] },
  markers: { fields: { ...COMMON, preset: strOrNull(40), name: str(120), unit: str(40), group: str(40), refLow: numOrNull, refHigh: numOrNull, rangeLow: numOrNull, rangeHigh: numOrNull, custom: bool }, required: ["id", "name"] },
  results: { fields: { ...COMMON, testId: id, markerId: id, value: num, unit: str(40), rangeLow: numOrNull, rangeHigh: numOrNull, note: str(2000) }, required: ["id", "testId", "markerId", "value"] },
  reminders: { fields: { ...COMMON, title: str(120), date }, required: ["id", "title", "date"] },
  profiles: { fields: { ...COMMON, name: str(120), auto: bool }, required: ["id", "name"] },
  notes: { fields: { ...COMMON, date, text: str(200) }, required: ["id", "date", "text"] },
  ratios: { fields: { ...COMMON, name: str(120), numeratorId: id, denominatorId: id, rangeLow: numOrNull, rangeHigh: numOrNull }, required: ["id", "name", "numeratorId", "denominatorId"] },
});

// Gecerliyse null, degilse kisa neden (yalniz gelistirici icin; kullaniciya sabit ileti gosterilir).
export function schemaProblem(data, schema = LAB_SCHEMA) {
  for (const [name, list] of Object.entries(data)) {
    const spec = Object.hasOwn(schema, name) ? schema[name] : null;
    if (!spec) return `unknown collection ${name}`;
    for (const rec of list) {
      for (const [k, v] of Object.entries(rec)) {
        if (!Object.hasOwn(spec.fields, k)) return `${name}: unknown field ${k}`;
        if (!spec.fields[k](v)) return `${name}.${k}: bad value`;
      }
      for (const k of spec.required) if (!Object.hasOwn(rec, k)) return `${name}: missing ${k}`;
    }
  }
  return integrityProblem(data);
}

// Referans butunlugu: result -> test + marker, oran -> belirtec, profileId -> profil (profil listesi bossa yalniz "main").
function integrityProblem(data) {
  const ids = (c) => new Set((data[c] ?? []).map((r) => r.id));
  const tests = ids("tests"), markers = ids("markers"), profiles = ids("profiles");
  const okProfile = (p) => p === undefined || profiles.has(p) || (profiles.size === 0 && p === "main");
  for (const [c, list] of Object.entries(data)) {
    const seen = new Set();
    for (const r of list) {
      if (seen.has(r.id)) return `${c}: duplicate id`;
      seen.add(r.id);
      if (c !== "profiles" && !okProfile(r.profileId)) return `${c}: unknown profile`;
    }
  }
  for (const r of data.results ?? []) { if (!tests.has(r.testId)) return "results: unknown test"; if (!markers.has(r.markerId)) return "results: unknown marker"; }
  for (const r of data.ratios ?? []) if (!markers.has(r.numeratorId) || !markers.has(r.denominatorId)) return "ratios: unknown marker";
  return null;
}
