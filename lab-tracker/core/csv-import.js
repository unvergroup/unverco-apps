// CSV ice aktarma: ayristirma, sutun eslesmesi tahmini, satirlari belirteclere baglama.
// Tarih sutunu varsa her tarih ayri tahlil olur (groupByDate); yoksa dosya = bir tahlil. Bos ya da sayi olmayan sonuc satiri KAYDEDILMEZ (sayilir, kullaniciya soylenir).
import { parseDecimal, parseOptional } from "./numbers.js";
import { isPastDate } from "./model.js";

const stripBom = (s) => (s.charCodeAt(0) === 0xfeff ? s.slice(1) : s);

function detectDelimiter(text) {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? "";
  let best = ",", bestN = 0;
  for (const d of [",", ";", "\t"]) {
    let n = 0, q = false;
    for (const ch of first) { if (ch === '"') q = !q; else if (ch === d && !q) n++; }
    if (n > bestN) { best = d; bestN = n; }
  }
  return best;
}

// RFC 4180: tirnakli alanlar, "" kacisi, alan icinde satir sonu. Tamamen bos satirlar atilir.
export function parseCsv(input) {
  const text = stripBom(String(input ?? ""));
  const delim = detectDelimiter(text);
  const rows = [];
  let row = [], field = "", q = false, i = 0;
  const endField = () => { row.push(field); field = ""; };
  const endRow = () => { endField(); if (row.some((c) => c.trim() !== "")) rows.push(row); row = []; };
  while (i < text.length) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) endField();
    else if (ch === "\n") endRow();
    else if (ch === "\r") { if (text[i + 1] === "\n") i++; endRow(); }
    else field += ch;
    i++;
  }
  if (field !== "" || row.length) endRow();
  return { rows, delimiter: delim };
}

const norm = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9一-鿿]+/g, "");

const HEADER_HINTS = {
  marker: /marker|analyte|biomarker|component|parameter|test|name|belirte|ad$|bezeichnung|parametre|marqueur|nombre|analyse|项目|名称/i,
  value: /result|value|ergebnis|resultat|resultado|sonuc|deger|wert|valor|结果|数值/i,
  unit: /unit|einheit|unite|unidad|birim|单位/i,
  low: /low|min|lower|from|untere|desde|下限/i,
  high: /high|max|upper|to$|obere|hasta|上限/i,
  range: /range|referen|bereich|plage|rango|aralik|参考/i,
  date: /date|datum|fecha|tarih|日期|drawn|collected|entnahme|prelevement/i,
};

// Ilk satir baslik ise sutunlari tahmin eder; bulunamayan alan -1.
export function guessMapping(header) {
  const m = { marker: -1, value: -1, unit: -1, low: -1, high: -1, range: -1, date: -1 };
  const taken = new Set();
  const cols = header.map((h) => norm(h));
  for (const key of ["date", "value", "unit", "low", "high", "range", "marker"]) {
    const i = cols.findIndex((c, idx) => !taken.has(idx) && c && HEADER_HINTS[key].test(c));
    if (i >= 0) { m[key] = i; taken.add(i); }
  }
  if (m.marker < 0) { const i = cols.findIndex((c, idx) => !taken.has(idx)); if (i >= 0) m.marker = i; }
  return m;
}

// Tarih: 2026-11-03, 2026/11/03, 11/3/2026 (ABD: ay/gun), 3.11.2026 ve 3-11-2026 (gun once), "Nov 3, 2026", 2026年11月3日 -> "YYYY-MM-DD" ya da null.
export function parseDate(input) {
  const s = String(input ?? "").trim();
  if (!s) return null;
  const pad = (n) => String(n).padStart(2, "0");
  const ok = (y, m, d) => { const iso = `${y}-${pad(m)}-${pad(d)}`; return isPastDate(iso) ? iso : null; };
  let m;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/.exec(s))) return ok(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{4})年(\d{1,2})月(\d{1,2})日?$/.exec(s))) return ok(+m[1], +m[2], +m[3]);
  if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s))) return ok(+m[3], +m[1], +m[2]);
  if ((m = /^(\d{1,2})[.-](\d{1,2})[.-](\d{4})$/.exec(s))) return ok(+m[3], +m[2], +m[1]);
  if (/^[A-Za-z]{3,9}\.? \d{1,2},? \d{4}$/.test(s)) { const d = new Date(`${s} 12:00`); return Number.isNaN(d.getTime()) ? null : ok(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
  return null;
}

// "30 - 80", "0 to 130", "<130", ">= 30" -> { low, high } (NaN: okunamadi)
export function parseRangeText(text) {
  const s = String(text ?? "").trim();
  if (!s) return { low: null, high: null };
  let m = /^(-?[\d.,]+)\s*(?:-|–|—|to|bis|à|a|~)\s*(-?[\d.,]+)$/i.exec(s);
  if (m) return { low: parseDecimal(m[1]), high: parseDecimal(m[2]) };
  m = /^(?:<|≤|<=|up\s*to)\s*(-?[\d.,]+)$/i.exec(s);
  if (m) return { low: null, high: parseDecimal(m[1]) };
  m = /^(?:>|≥|>=)\s*(-?[\d.,]+)$/i.exec(s);
  if (m) return { low: parseDecimal(m[1]), high: null };
  return { low: NaN, high: NaN };
}

const ALIASES = {
  totalChol: ["cholesterol", "total cholesterol", "cholesterol total", "tc"],
  ldl: ["ldl", "ldl-c", "ldl cholesterol", "ldl chol"],
  hdl: ["hdl", "hdl-c", "hdl cholesterol", "hdl chol"],
  triglycerides: ["triglyceride", "triglycerides", "tg", "trig"],
  apoB: ["apolipoprotein b", "apo b", "apob"],
  glucose: ["glucose", "fasting glucose", "blood glucose", "glucose fasting"],
  hba1c: ["hba1c", "a1c", "hemoglobin a1c", "glycated hemoglobin"],
  insulin: ["insulin", "fasting insulin"],
  vitD: ["vitamin d", "25-oh vitamin d", "vitamin d 25-hydroxy", "25 hydroxy vitamin d", "vitamin d, 25-oh", "25-hydroxyvitamin d"],
  b12: ["vitamin b12", "b12", "cobalamin"],
  folate: ["folate", "folic acid"],
  tsh: ["tsh", "thyroid stimulating hormone"],
  freeT4: ["free t4", "ft4", "t4 free"],
  freeT3: ["free t3", "ft3", "t3 free"],
  crp: ["crp", "hs-crp", "hscrp", "c-reactive protein", "high sensitivity crp"],
  esr: ["esr", "sed rate", "sedimentation rate"],
  homocysteine: ["homocysteine"],
  wbc: ["wbc", "white blood cells", "white blood cell count", "leukocytes"],
  rbc: ["rbc", "red blood cells", "red blood cell count", "erythrocytes"],
  hemoglobin: ["hemoglobin", "hgb", "hb"],
  hematocrit: ["hematocrit", "hct"],
  platelets: ["platelets", "platelet count", "plt"],
  ferritin: ["ferritin"],
  iron: ["iron", "serum iron"],
  alt: ["alt", "sgpt", "alanine aminotransferase"],
  ast: ["ast", "sgot", "aspartate aminotransferase"],
  alp: ["alp", "alkaline phosphatase"],
  ggt: ["ggt", "gamma gt"],
  bilirubin: ["bilirubin", "total bilirubin"],
  albumin: ["albumin"],
  creatinine: ["creatinine"],
  bun: ["bun", "urea nitrogen", "blood urea nitrogen"],
  egfr: ["egfr"],
  uricAcid: ["uric acid", "urate"],
  testosterone: ["testosterone", "total testosterone"],
  estradiol: ["estradiol", "e2"],
  cortisol: ["cortisol"],
  dheas: ["dhea-s", "dhea sulfate", "dheas"],
  sodium: ["sodium", "na"],
  potassium: ["potassium", "k"],
  calcium: ["calcium", "ca"],
  magnesium: ["magnesium", "mg"],
};

// Ad -> belirtec kimligi (yoksa null). nameOf(marker): gosterilen ad.
export function makeMatcher(markers, nameOf) {
  const index = new Map();
  const put = (label, id) => { const k = norm(label); if (k && !index.has(k)) index.set(k, id); };
  for (const m of markers) {
    put(nameOf(m), m.id);
    put(m.name, m.id);
    if (m.preset) for (const a of ALIASES[m.preset] ?? []) put(a, m.id);
  }
  return (name) => index.get(norm(name)) ?? null;
}

// rows: parseCsv().rows ; mapping: sutun dizinleri ; hasHeader: ilk satir baslik mi.
// Doner: { items: [{ name, markerId|null, date|null, value, unit, low, high }], skipped: { empty, notNumber, noName, badDate } }
export function buildRows(rows, mapping, { hasHeader = true, match = () => null } = {}) {
  const items = [];
  const skipped = { empty: 0, notNumber: 0, noName: 0, badDate: 0 };
  const cell = (r, i) => (i >= 0 && i < r.length ? String(r[i]).trim() : "");
  for (const r of rows.slice(hasHeader ? 1 : 0)) {
    const name = cell(r, mapping.marker);
    if (!name) { skipped.noName++; continue; }
    const raw = cell(r, mapping.value);
    if (!raw) { skipped.empty++; continue; }
    const value = parseDecimal(raw);
    if (!Number.isFinite(value)) { skipped.notNumber++; continue; }
    let low = parseOptional(cell(r, mapping.low));
    let high = parseOptional(cell(r, mapping.high));
    if (low === null && high === null && mapping.range >= 0) ({ low, high } = parseRangeText(cell(r, mapping.range)));
    let date = null;
    if (mapping.date >= 0) { date = parseDate(cell(r, mapping.date)); if (!date) { skipped.badDate++; continue; } }
    items.push({ name, markerId: match(name), date, value, unit: cell(r, mapping.unit), low: Number.isNaN(low) ? null : low, high: Number.isNaN(high) ? null : high });
  }
  return { items, skipped };
}

// Tarihe gore gruplar (tarih artan): [{ date, items }]. Ayni tarih + ayni belirtec iki kez varsa sonuncusu gecerli.
export function groupByDate(items) {
  const by = new Map();
  for (const it of items) {
    if (!by.has(it.date)) by.set(it.date, []);
    by.get(it.date).push(it);
  }
  return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, list]) => ({ date, items: list }));
}
