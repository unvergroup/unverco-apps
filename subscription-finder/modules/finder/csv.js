// CSV okuma (SAF). Ayrac (virgul / noktali virgul / sekme / dikey cizgi) otomatik, BOM atilir, tirnak ici virgul ve satir sonu desteklenir,
// bos satirlar atlanir. Sutunlar basliktan taninir (Date, Description, Amount | Debit + Credit); baslik yoksa elle eslemeye dusulur.
// Tarih: MM/DD/YYYY, DD/MM/YYYY (belirsizse kullaniciya sorulur), YYYY-MM-DD, "Jan 5, 2026". Tutar: "$1,234.56", "(12.99)", "-12.99", "12.99 CR".
import { isIsoDate, toIso } from "../../core/dates.js";
import { parseMoneyLoose } from "../../core/money.js";

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_ROWS = 60000;

export function stripBom(text) { return String(text ?? "").replace(/^﻿/, ""); }

/** Satir basina tirnak disindaki ayrac sayilarindan ayraci secer. */
export function detectDelimiter(text) {
  const lines = stripBom(text).split(/\r\n|\n|\r/).filter((l) => l.trim()).slice(0, 12);
  let pick = ",", pickScore = 0;
  for (const d of [",", ";", "\t", "|"]) {
    const counts = lines.map((l) => { let q = false, n = 0; for (const ch of l) { if (ch === '"') q = !q; else if (ch === d && !q) n++; } return n; });
    const nz = counts.filter((n) => n > 0);
    if (!nz.length) continue;
    const mode = nz.sort((a, b) => a - b)[Math.floor(nz.length / 2)];
    const consistent = counts.filter((n) => n === mode).length;
    const score = consistent * 10 + mode;
    if (score > pickScore) { pick = d; pickScore = score; }
  }
  return pick;
}

/** Metin -> satir dizisi (hucre dizileri). Bos satirlar atilir. */
export function parseCsv(text, delimiter) {
  const src = stripBom(text);
  const d = delimiter || detectDelimiter(src);
  const rows = [];
  let row = [], cell = "", q = false, i = 0;
  const endRow = () => { row.push(cell); cell = ""; if (row.some((c) => c.trim() !== "")) rows.push(row); row = []; };
  while (i < src.length) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i += 2; continue; } q = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === "") { q = true; i++; continue; }
    if (ch === d) { row.push(cell); cell = ""; i++; continue; }
    if (ch === "\r") { if (src[i + 1] === "\n") i++; endRow(); i++; continue; }
    if (ch === "\n") { endRow(); i++; continue; }
    cell += ch; i++;
  }
  if (cell !== "" || row.length) endRow();
  return rows.map((r) => r.map((c) => c.trim()));
}

// ---------------------------------------------------------------- Tarih
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
const validIso = (y, m, d) => { const iso = toIso(y, m, d); return isIsoDate(iso) ? iso : null; };
const fullYear = (y) => (y < 100 ? (y >= 70 ? 1900 + y : 2000 + y) : y);

/** Tek hucre -> { iso, kind, a, b } ya da null. kind: "ymd" | "named" | "num" (a/b/yil, sirasi belirsiz). order: "MDY" | "DMY" (yalniz num). */
export function parseDateCell(value, order = "MDY") {
  let s = String(value ?? "").trim().replace(/[T ]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s*(AM|PM|am|pm)?\s*(Z|[+-]\d{2}:?\d{2})?$/, "").trim();
  if (!s) return null;
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) { const iso = validIso(+m[1], +m[2], +m[3]); return iso ? { iso, kind: "ymd" } : null; }
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (m) { const iso = validIso(+m[1], +m[2], +m[3]); return iso ? { iso, kind: "ymd" } : null; }
  m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})$/.exec(s);
  if (m) {
    const a = +m[1], b = +m[2], y = fullYear(+m[3]);
    const iso = order === "DMY" ? validIso(y, b, a) : validIso(y, a, b);
    return iso ? { iso, kind: "num", a, b } : null;
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{2}|\d{4})$/.exec(s);
  if (m && MONTHS[m[1].slice(0, 3).toLowerCase()]) {
    const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
    const iso = validIso(fullYear(+m[3]), mo, +m[2]); return iso ? { iso, kind: "named" } : null;
  }
  m = /^(\d{1,2})[-\s]([A-Za-z]{3,9})\.?,?[-\s](\d{2}|\d{4})$/.exec(s);
  if (m && MONTHS[m[2].slice(0, 3).toLowerCase()]) {
    const iso = validIso(fullYear(+m[3]), MONTHS[m[2].slice(0, 3).toLowerCase()], +m[1]); return iso ? { iso, kind: "named" } : null;
  }
  return null;
}

/**
 * Hucre listesinden tarih sirasi. -> { order: "MDY"|"DMY", ambiguous: bool }
 * Birinci sayi 12'den buyukse GG/AA, ikinci sayi 12'den buyukse AA/GG. Hepsi <= 12 ise belirsiz (kullaniciya sorulur).
 */
export function detectDateOrder(cells, fallback = "MDY") {
  let dmy = 0, mdy = 0, num = 0;
  for (const c of cells) {
    const m = /^(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2}|\d{4})(?:\D.*)?$/.exec(String(c ?? "").trim());
    if (!m) continue;
    num++;
    if (+m[1] > 12 && +m[2] <= 12) dmy++;
    else if (+m[2] > 12 && +m[1] <= 12) mdy++;
  }
  if (!num) return { order: fallback, ambiguous: false };
  if (dmy && !mdy) return { order: "DMY", ambiguous: false };
  if (mdy && !dmy) return { order: "MDY", ambiguous: false };
  if (dmy && mdy) return { order: fallback, ambiguous: false, mixed: true };
  return { order: fallback, ambiguous: true };
}

// ---------------------------------------------------------------- Tutar
/** "$1,234.56" "(12.99)" "-12.99" "12.99-" "12.99 CR" "DR 5.00" -> { minor (isaretli), cr } ; gecersiz -> null. cr: "CR" / alacak isareti. */
export function parseAmountCell(value) {
  let s = String(value ?? "").trim();
  if (!s) return null;
  let neg = false, cr = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  const tag = /(?:^|\s)(CR|DR)\.?$|^(CR|DR)\.?(?=\s|\d)/i.exec(s);
  if (tag) { const t = (tag[1] || tag[2]).toUpperCase(); if (t === "CR") cr = true; else neg = true; s = s.replace(tag[0], "").trim(); }
  if (/-$/.test(s)) { s = s.slice(0, -1); neg = true; }
  s = s.replace(/[A-Za-z$€£¥₺]|USD|EUR|GBP/g, "").replace(/[\s  ]/g, "");
  if (s.startsWith("(") && s.endsWith(")")) { neg = true; s = s.slice(1, -1); }
  if (!s) return null;
  const v = parseMoneyLoose(s, { allowNegative: true });
  if (Number.isNaN(v)) return null;
  const minor = neg ? -Math.abs(v) : v;
  return { minor, cr };
}

// ---------------------------------------------------------------- Sutun eslemesi
const HEAD = {
  date: /^(date|posted?( date)?|post(ing)? date|transaction date|trans(action)?\.? date|booking date|value date|effective date|settlement date|datum|fecha|buchungstag|data|date operation)$/i,
  desc: /^(description|desc|payee|merchant|name|details?|memo|narrative|narration|transaction( description)?|original description|reference|particulars|merchant name|transaction details|beschreibung|verwendungszweck|buchungstext|concepto|descripcion|libelle|libell\u00e9)$/i,
  amount: /^(amount|amt|transaction amount|value|sum|amount \(usd\)|amount usd|betrag|importe|montant|valor)$/i,
  debit: /^(debit|debits|withdrawals?|money out|paid out|charge|charges|debit amount|outflow)$/i,
  credit: /^(credit|credits|deposits?|money in|paid in|credit amount|inflow|payments?)$/i,
  type: /^(type|transaction type|dr\/cr|debit\/credit|cr\/dr)$/i,
};

/** Satirlardan baslik satirini ve esleme onerisini bulur. -> { headerRow, mapping, found } (found: baslikla taninmis) */
export function detectColumns(rows) {
  const limit = Math.min(rows.length, 25);
  for (let r = 0; r < limit; r++) {
    const map = { date: -1, desc: -1, amount: -1, debit: -1, credit: -1, type: -1 };
    rows[r].forEach((cell, i) => {
      const h = String(cell).trim().replace(/\s+/g, " ").replace(/^"|"$/g, "");
      for (const k of Object.keys(map)) if (map[k] < 0 && HEAD[k].test(h)) { map[k] = i; break; }
    });
    const hasMoney = map.amount >= 0 || map.debit >= 0 || map.credit >= 0;
    if (map.date >= 0 && hasMoney) {
      if (map.desc < 0) {
        const taken = new Set(Object.values(map));
        const widths = rows[r].map((_, i) => rows.slice(r + 1, r + 40).reduce((n, row) => n + String(row[i] ?? "").length, 0));
        const idx = widths.map((w, i) => [w, i]).filter(([, i]) => !taken.has(i)).sort((a, b) => b[0] - a[0])[0];
        if (idx) map.desc = idx[1];
      }
      if (map.desc >= 0) return { headerRow: r, mapping: map, found: true };
    }
  }
  return { headerRow: -1, mapping: guessMapping(rows), found: false };
}

/** Basliksiz dosya icin icerikten tahmin (kullanici onaylar). */
export function guessMapping(rows) {
  const sample = rows.slice(0, 40);
  const cols = Math.max(0, ...sample.map((r) => r.length));
  const map = { date: -1, desc: -1, amount: -1, debit: -1, credit: -1, type: -1 };
  const stats = [];
  for (let i = 0; i < cols; i++) {
    const cells = sample.map((r) => String(r[i] ?? "").trim()).filter(Boolean);
    const dates = cells.filter((c) => parseDateCell(c, "MDY") || parseDateCell(c, "DMY")).length;
    const nums = cells.filter((c) => parseAmountCell(c) && /\d/.test(c) && !parseDateCell(c, "MDY")).length;
    const textLen = cells.reduce((n, c) => n + (/[A-Za-z]{3}/.test(c) ? c.length : 0), 0);
    stats.push({ i, n: cells.length, dates, nums, textLen });
  }
  const d = stats.filter((s) => s.n && s.dates / s.n > 0.8)[0];
  if (d) map.date = d.i;
  const t = stats.filter((s) => s.i !== map.date && s.textLen > 0).sort((a, b) => b.textLen - a.textLen)[0];
  if (t) map.desc = t.i;
  const a = stats.filter((s) => s.i !== map.date && s.i !== map.desc && s.n && s.nums / s.n > 0.8);
  if (a.length) map.amount = a[a.length - 1].i;
  return map;
}

const INFLOW_TYPE = /^(credit|cr|deposit|payment|return|refund|income|inflow)$/i;

/**
 * Metin -> icerik aktarma sonucu.
 * opts: { mapping?, headerRow?, dateOrder: "auto"|"MDY"|"DMY", defaultOrder: "MDY", outflow: "auto"|"negative"|"positive" }
 * -> { ok, reason?, needsMapping?, rows: [{date, desc, amountMinor}], stats, mapping, headerRow, delimiter, dateOrder, dateAmbiguous, outflow, preview }
 * reason: "empty" | "pdf" | "binary" | "no_rows" | "too_many"
 */
export function importCsv(text, opts = {}) {
  const raw = stripBom(text);
  if (!raw.trim()) return { ok: false, reason: "empty" };
  if (/^%PDF-/.test(raw.trimStart())) return { ok: false, reason: "pdf" };
  if (/[\u0000-\u0008\u000e-\u001f]/.test(raw.slice(0, 2000))) return { ok: false, reason: "binary" };
  const delimiter = opts.delimiter || detectDelimiter(raw);
  const all = parseCsv(raw, delimiter);
  if (!all.length) return { ok: false, reason: "empty" };
  let mapping = opts.mapping, headerRow = opts.headerRow;
  let found = false;
  if (!mapping) { const d = detectColumns(all); mapping = d.mapping; headerRow = d.headerRow; found = d.found; if (!found) return { ok: false, needsMapping: true, mapping, headerRow, delimiter, rawRows: all.slice(0, 8), columns: Math.max(...all.slice(0, 20).map((r) => r.length)) }; }
  const body = all.slice((headerRow ?? -1) + 1);
  if (body.length > MAX_ROWS) return { ok: false, reason: "too_many" };
  const hasSplit = mapping.debit >= 0 || mapping.credit >= 0;
  // Tarih sirasi
  const dateCells = body.map((r) => r[mapping.date]);
  const detected = detectDateOrder(dateCells, opts.defaultOrder || "MDY");
  const order = opts.dateOrder && opts.dateOrder !== "auto" ? opts.dateOrder : detected.order;
  // Tutar isareti
  const amts = !hasSplit ? body.map((r) => parseAmountCell(r[mapping.amount])) : [];
  const anyNeg = amts.some((a) => a && a.minor < 0);
  const outflow = hasSplit ? "split" : opts.outflow && opts.outflow !== "auto" ? opts.outflow : anyNeg ? "negative" : "positive";
  const rows = [];
  let inflow = 0, skipped = 0;
  for (let n = 0; n < body.length; n++) {
    const r = body[n];
    const d = parseDateCell(r[mapping.date], order);
    const desc = String(r[mapping.desc] ?? "").replace(/\s+/g, " ").trim();
    if (!d || !desc) { skipped++; continue; }
    let spend = null;
    if (hasSplit) {
      const db = mapping.debit >= 0 ? parseAmountCell(r[mapping.debit]) : null;
      const cr = mapping.credit >= 0 ? parseAmountCell(r[mapping.credit]) : null;
      if (db && db.minor !== 0) spend = Math.abs(db.minor);
      else if (cr && cr.minor !== 0) { inflow++; continue; }
      else if (db && db.minor === 0 && !(cr && cr.minor)) spend = 0;
      else { skipped++; continue; }
    } else {
      const a = amts[n];
      if (!a) { skipped++; continue; }
      const typ = mapping.type >= 0 ? String(r[mapping.type] ?? "").trim() : "";
      if (a.cr || (typ && INFLOW_TYPE.test(typ) && outflow === "positive")) { inflow++; continue; }
      if (outflow === "negative") { if (a.minor < 0) spend = -a.minor; else if (a.minor === 0) spend = 0; else { inflow++; continue; } }
      else spend = Math.abs(a.minor);
    }
    rows.push({ date: d.iso, desc, amountMinor: spend });
  }
  if (!rows.length && !inflow) return { ok: false, reason: "no_rows", mapping, headerRow, delimiter };
  const dates = rows.map((r) => r.date).sort();
  return {
    ok: true, rows, mapping, headerRow, delimiter, dateOrder: order, dateAmbiguous: detected.ambiguous && !(opts.dateOrder && opts.dateOrder !== "auto"),
    outflow, headerFound: found || opts.headerRow !== undefined,
    stats: { total: body.length, spend: rows.length, inflow, skipped, from: dates[0] ?? "", to: dates[dates.length - 1] ?? "" },
    preview: rows.slice(0, 5),
  };
}

const keyOf = (r) => `${r.date}|${r.amountMinor}|${r.desc.toLowerCase().replace(/\s+/g, " ").trim()}`;

/** Yeni satirlari mevcutlara katar. Ayni tarih+tutar+aciklama (coklu kume): dosyalar arasi kesisen satirlar BIR kez sayilir;
 * ayni dosyada gercekten tekrarlanan satir (gunde iki ayni odeme) korunur. -> { fresh, duplicates } */
export function dedupeRows(existing, incoming) {
  const have = new Map();
  for (const r of existing) { const k = keyOf(r); have.set(k, (have.get(k) ?? 0) + 1); }
  const seen = new Map();
  const fresh = [];
  let duplicates = 0;
  for (const r of incoming) {
    const k = keyOf(r);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    if (n <= (have.get(k) ?? 0)) { duplicates++; continue; }
    fresh.push(r);
  }
  return { fresh, duplicates };
}
