// "Add a test" formunun saf mantigi: satirlari dogrular, BOS sonucu kaydetmez, ondalik virgul / nokta kabul eder.
import { limitReason, parseDecimal, parseOptional } from "./numbers.js";
import { convert } from "./units.js";

// rows: [{ markerId, value: "5,5", unit, low: "", high: "", note }]
// Doner: { entries: [...], errors: [{ index, field: "value"|"low"|"high"|"range" }], skippedEmpty }
export function collectEntries(rows) {
  const entries = [];
  const errors = [];
  let skippedEmpty = 0;
  rows.forEach((row, index) => {
    const raw = String(row.value ?? "").trim();
    if (!raw) { skippedEmpty++; return; } // bos deger: satir kaydedilmez (0 olarak da degil)
    const value = parseDecimal(raw);
    const low = parseOptional(row.low);
    const high = parseOptional(row.high);
    let bad = false;
    const lim = (v) => limitReason(v);
    if (!Number.isFinite(value)) { errors.push({ index, field: "value", ...(lim(raw) ? { limit: lim(raw) } : {}) }); bad = true; }
    if (Number.isNaN(low)) { errors.push({ index, field: "low", ...(lim(row.low) ? { limit: lim(row.low) } : {}) }); bad = true; }
    if (Number.isNaN(high)) { errors.push({ index, field: "high", ...(lim(row.high) ? { limit: lim(row.high) } : {}) }); bad = true; }
    if (!bad && low !== null && high !== null && low > high) { errors.push({ index, field: "range" }); bad = true; }
    if (bad) return;
    entries.push({ markerId: row.markerId, value, unit: String(row.unit ?? "").trim(), rangeLow: low, rangeHigh: high, note: String(row.note ?? "").trim() });
  });
  return { entries, errors, skippedEmpty, negative: entries.some((e) => e.value < 0) };
}

// Bu tahlilin araligi belirtecin "Lab reference range" degeri olur mu? Belirtecin lab araligi bossa ya da bu tahlil en yeniyse evet.
export function shouldAdoptRange(marker, thisDate, otherDates) {
  const set = (n) => n !== null && n !== undefined;
  const hasOwn = set(marker.refLow) || set(marker.refHigh);
  if (!hasOwn) return true;
  return otherDates.every((d) => thisDate >= d);
}

// Girilen araligi belirtecin birimine cevirir (ayni birim ya da donusum yoksa aynen).
export function rangeInMarkerUnit(entry, marker, family) {
  const conv = (v) => (v === null ? null : convert(v, entry.unit || marker.unit, marker.unit, family).value);
  return { refLow: conv(entry.rangeLow), refHigh: conv(entry.rangeHigh) };
}
