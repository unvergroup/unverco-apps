// Veri modeli yardimcilari: belirtec basina seri, birim donusumu, durum, fark. Saf islevler (DOM yok).
import { convert, displayUnit } from "./units.js";
import { hasRange, rangeStatus } from "./ranges.js";
import { familyOfMarker } from "./markers-data.js";

const num = (n) => (typeof n === "number" && Number.isFinite(n) ? n : null);

export function buildModel({ tests = [], markers = [], results = [], reminders = [], notes = [], ratios = [] }) {
  const testById = new Map(tests.map((x) => [x.id, x]));
  const markerById = new Map(markers.map((x) => [x.id, x]));
  const series = new Map();
  for (const r of results) {
    const t = testById.get(r.testId);
    if (!t || !markerById.has(r.markerId)) continue; // sahipsiz sonuc gosterilmez
    if (!series.has(r.markerId)) series.set(r.markerId, []);
    series.get(r.markerId).push({ result: r, test: t });
  }
  for (const list of series.values()) list.sort((a, b) => a.test.date.localeCompare(b.test.date) || String(a.result.createdAt).localeCompare(String(b.result.createdAt)));
  const sortedTests = [...tests].sort((a, b) => a.date.localeCompare(b.date));
  const sortedNotes = [...notes].sort((a, b) => a.date.localeCompare(b.date));
  return { tests: sortedTests, markers, results, reminders, notes: sortedNotes, ratios, testById, markerById, series };
}

// Bir belirtecin gosterim gorunumu: birim tercihine gore donusturulmus noktalar ve kullanicinin araligi.
export function markerView(model, marker, pref = "own") {
  const family = familyOfMarker(marker);
  const unit = displayUnit(marker.unit, family, pref);
  const conv = (v, from) => (num(v) === null ? null : convert(v, from, unit, family).value);
  // Iki aralik: "My target range" (rangeLow/High) girilmisse durum ona gore, yoksa "Lab reference range" (refLow/High) kullanilir.
  const targetLow = conv(marker.rangeLow, marker.unit), targetHigh = conv(marker.rangeHigh, marker.unit);
  const refLow = conv(marker.refLow, marker.unit), refHigh = conv(marker.refHigh, marker.unit);
  const useTarget = hasRange(targetLow, targetHigh);
  const low = useTarget ? targetLow : refLow;
  const high = useTarget ? targetHigh : refHigh;
  const rangeSource = useTarget ? "target" : hasRange(refLow, refHigh) ? "lab" : "none";
  const points = (model.series.get(marker.id) ?? []).map(({ result, test }) => {
    const c = convert(result.value, result.unit || marker.unit, unit, family);
    return {
      result, test,
      value: c.value,
      converted: c.ok && (result.unit || marker.unit) !== unit,
      enteredUnit: result.unit || marker.unit,
      reportLow: conv(result.rangeLow, result.unit || marker.unit),
      reportHigh: conv(result.rangeHigh, result.unit || marker.unit),
      status: rangeStatus(c.value, low, high),
    };
  });
  const latest = points.at(-1) ?? null;
  const prev = points.length > 1 ? points.at(-2) : null;
  const first = points.length > 1 ? points[0] : null;
  return {
    marker, unit, family, low, high, targetLow, targetHigh, refLow, refHigh, rangeSource, points, latest,
    status: latest ? latest.status : "none",
    sinceLast: latest && prev ? latest.value - prev.value : null,
    sinceFirst: latest && first ? latest.value - first.value : null,
  };
}

// Sonuc listesi olan belirtecler: son tahlil tarihine gore, sonra ada gore.
export function markersWithResults(model) {
  return model.markers.filter((m) => model.series.has(m.id));
}

export const todayIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (iso, n) => {
  const [y, m, d] = iso.split("-").map(Number);
  return todayIso(new Date(y, m - 1, d + n));
};
export const isIsoDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s + "T00:00:00").getTime()) && todayIso(new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))) === s;

// Tahlil / not tarihi: 1900-01-01 .. bugun (gelecek kabul edilmez). Hatirlatici bunun disindadir.
export const MIN_DATE = "1900-01-01";
export const isPastDate = (s, today = todayIso()) => isIsoDate(s) && s >= MIN_DATE && s <= today;
export const isReminderDate = (s) => isIsoDate(s) && s >= MIN_DATE;

// ---- Oran belirteci (A / B): kullanici tanimlar, hazir oran yoktur. Her belirtecin KENDI biriminde hesaplanir.
// Ayni tarihli (ayni gun) tahlillerde iki sonuc de varsa nokta olusur; B = 0 ise atlanir.
export function ratioView(model, ratio) {
  const a = model.markerById.get(ratio.numeratorId), b = model.markerById.get(ratio.denominatorId);
  if (!a || !b) return { ratio, a, b, points: [], latest: null, status: "none" };
  const own = (m, p) => convert(p.result.value, p.result.unit || m.unit, m.unit, familyOfMarker(m)).value;
  const bByDate = new Map();
  for (const p of model.series.get(b.id) ?? []) if (!bByDate.has(p.test.date)) bByDate.set(p.test.date, p);
  const points = [];
  for (const p of model.series.get(a.id) ?? []) {
    const q = bByDate.get(p.test.date);
    if (!q) continue;
    const av = own(a, p), bv = own(b, q);
    if (!Number.isFinite(av) || !Number.isFinite(bv) || bv === 0) continue;
    const value = av / bv;
    points.push({ test: p.test, a: av, b: bv, value, status: rangeStatus(value, num(ratio.rangeLow), num(ratio.rangeHigh)) });
  }
  const latest = points.at(-1) ?? null;
  return { ratio, a, b, low: num(ratio.rangeLow), high: num(ratio.rangeHigh), points, latest, status: latest ? latest.status : "none", sinceFirst: latest && points.length > 1 ? latest.value - points[0].value : null };
}

const dayNum = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
// Zaman cizelgesi notlari -> grafik uzerinde dikey isaret konumu (nokta indeksi cinsinden, kesirli). Aralik disindaki notlar cizilmez.
export function noteMarks(dates, notes) {
  if (dates.length < 2) return [];
  const out = [];
  for (const n of notes) {
    const d = dayNum(n.date);
    if (d < dayNum(dates[0]) || d > dayNum(dates.at(-1))) continue;
    let i = 0;
    while (i < dates.length - 2 && d > dayNum(dates[i + 1])) i++;
    const span = dayNum(dates[i + 1]) - dayNum(dates[i]);
    out.push({ pos: i + (span > 0 ? (d - dayNum(dates[i])) / span : 0), label: n.text, date: n.date });
  }
  return out;
}
