// Ornek veri (arayuz dilinde yazilir; kural 27 / 28): 9 belirtec, 6 tahlil, Mart 2024 - Kasim 2026.
// Aralıklar, ornek raporlardan "kullanicinin girdigi" aralıklar gibi kaydedilir; uygulama hazir aralik icermez.
import { DEFAULT_PROFILE, presetId } from "./markers-data.js";
import { addDays } from "./model.js";

const DATES = ["2024-03-12", "2024-09-10", "2025-03-11", "2025-09-09", "2026-04-14", "2026-11-03"];
const LABS = ["Northside Lab", "Northside Lab", "City Medical Lab", "Northside Lab", "Riverside Clinic Lab", "Northside Lab"];
// [preset, low, high, [6 degerler]]
const SERIES = [
  ["ldl", 0, 130, [142, 138, 131, 127, 122, 118]],
  ["hdl", 40, 90, [46, 48, 51, 50, 54, 56]],
  ["triglycerides", 0, 150, [168, 160, 149, 152, 139, 131]],
  ["hba1c", 4, 5.6, [5.8, 5.7, 5.7, 5.6, 5.5, 5.5]],
  ["glucose", 70, 99, [104, 101, 98, 99, 96, 94]],
  ["vitD", 30, 80, [19, 24, 27, 33, 29, 28]],
  ["ferritin", 30, 300, [88, 92, 104, 97, 110, 115]],
  ["tsh", 0.4, 4, [2.1, 2.4, 2.2, 2.6, 2.3, 2.2]],
  ["crp", 0, 3, [3.6, 3.1, 2.4, 2.8, 1.9, 1.6]],
];
const VITD_NOTES = [null, "sample.note.walk", null, "sample.note.summer", null, "sample.note.winter"];

// Doner { tests, results, reminders, markerRanges } ; markerRanges: preset -> [low, high]
export function buildSample({ t, idGen, today, presetUnit, profileId = DEFAULT_PROFILE }) {
  const tests = DATES.map((date, i) => ({ id: idGen(), date, lab: LABS[i], note: i === 5 ? t("sample.note.fasted") : "", sample: true, profileId }));
  const results = [];
  const markerRanges = {};
  for (const [preset, low, high, vals] of SERIES) {
    markerRanges[preset] = [low, high];
    vals.forEach((value, i) => {
      const reportHigh = preset === "vitD" && i === 2 ? 100 : high; // ucuncu laboratuvarin raporunda ust uc 100
      const note = preset === "vitD" && VITD_NOTES[i] ? t(VITD_NOTES[i]) : "";
      results.push({ id: idGen(), testId: tests[i].id, markerId: presetId(preset, profileId), profileId, value, unit: presetUnit(preset), rangeLow: low, rangeHigh: reportHigh, note });
    });
  }
  const reminders = [
    { id: idGen(), title: t("sample.reminder.annual"), date: addDays(today, 93), profileId },
    { id: idGen(), title: t("sample.reminder.vitd"), date: addDays(today, 42), profileId },
  ];
  const notes = [{ id: idGen(), date: "2024-05-01", text: t("sample.timeline.walk"), profileId }, { id: idGen(), date: "2025-12-20", text: t("sample.timeline.travel"), profileId }];
  return { tests, results, reminders, notes, markerRanges };
}
