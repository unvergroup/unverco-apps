// Ornek veri: 3 aylik UYDURMA banka ekstresi (CSV metni). Gercek tuccar adi, kisi ya da telefon yok (555 numaralari kurgusal).
// 11 abonelik: 1 fiyat artisi, 1 deneme -> ucretli, 1 cift odeme, 1 yillik yenileme ipucu; ayrica maas, market, yakit, restoran gurultusu.
// Ayni bitis tarihi -> ayni metin (rastgelelik yok: sabit tohumlu uretec).
import { addDays, addMonths, parseIso } from "../../core/dates.js";

const fmtUS = (iso) => { const p = parseIso(iso); return `${String(p.month).padStart(2, "0")}/${String(p.day).padStart(2, "0")}/${p.year}`; };
const money = (minor) => (minor / 100).toFixed(2);
const q = (s) => (/[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

function rng(seed) { let x = seed >>> 0; return () => { x = (Math.imul(x, 1664525) + 1013904223) >>> 0; return x / 4294967296; }; }

/** Ornek ekstre satirlari: [{ date, desc, amountMinor (isaretli: harcama eksi) }] */
export function sampleRows(endIso) {
  const start = addDays(endIso, -89);
  const r = rng(20261201);
  const rows = [];
  const add = (date, desc, amountMinor) => { if (date >= start && date <= endIso) rows.push({ date, desc, amountMinor }); };
  const monthly = (back, desc, amounts) => amounts.forEach((a, i) => add(addMonths(addDays(endIso, -back), -(amounts.length - 1 - i)), desc, -a));
  monthly(4, "StreamFlix.com 800-555-0142 CA", [1399, 1399, 1549]);
  monthly(9, "CloudVault*7F3K2Q", [299, 299, 299]);
  monthly(12, "RECURRING FitPulse Gym #0412 DENVER CO", [3999, 3999, 3999]);
  monthly(16, "PAYPAL *TuneBox 402-555-0101", [1099, 1099, 1099]);
  monthly(20, "SQ *FocusFlow App 415-555-0133 CA", [0, 899, 899]);
  monthly(23, "PixelPass Games 888-555-0166 WA", [1499, 1499, 1499]);
  add(addMonths(addDays(endIso, -23), -1) && addDays(addMonths(addDays(endIso, -23), -1), 3), "PixelPass Games 888-555-0166 WA", -1499);
  monthly(26, "POS PURCHASE SafeNet VPN 855-555-0119", [499, 499, 499]);
  monthly(14, "AUTOPAY TalkLine Mobile 800-555-0177", [4500, 4500, 4500]);
  monthly(6, "BookNest Audio*A1B2C3", [1495, 1495, 1495]);
  for (let i = 0; i < 13; i++) add(addDays(endIso, -2 - i * 7), "MealBox Kits 877-555-0188 NY", -1299);
  add(addDays(endIso, -41), "ShieldSoft Antivirus ANNUAL RENEWAL 800-555-0155 AZ", -5999);
  // Gurultu: maas, market, yakit, kahve / restoran, kamu hizmeti, ATM
  for (let i = 0; i < 7; i++) add(addDays(endIso, -(i * 14 + 5)), "ACME PAYROLL DIRECT DEP", 245000);
  for (let i = 0; i < 26; i++) add(addDays(endIso, -(2 + Math.floor(i * 3.3 + r() * 3))), `GREENFIELD MARKET #221 SEATTLE WA`, -Math.round((1800 + r() * 8200)));
  for (let i = 0; i < 15; i++) add(addDays(endIso, -(1 + Math.floor(i * 5.9 + r() * 6))), "QUICKFILL FUEL 5521", -Math.round(3200 + r() * 3600));
  for (let i = 0; i < 28; i++) add(addDays(endIso, -(Math.floor(i * 3.1 + r() * 3))), i % 3 ? "BEANWORKS COFFEE 0087" : "TASTY CORNER DINER", -Math.round(450 + r() * 3200));
  for (let i = 0; i < 5; i++) add(addDays(endIso, -(3 + Math.floor(i * 17 + r() * 9))), "CITY PHARMACY 0042", -Math.round(700 + r() * 3800));
  [[11, 7120], [41, 9840], [71, 6410]].forEach(([b, a]) => add(addDays(endIso, -b), "ELECTROGRID UTILITY PMT", -a));
  [[18, 6000], [55, 4000]].forEach(([b, a]) => add(addDays(endIso, -b), "ATM WITHDRAWAL 7731", -a));
  rows.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  return rows;
}

/** Ornek ekstre CSV metni: Date, Description, Amount (MM/DD/YYYY). */
export function sampleCsv(endIso) {
  const lines = ["Date,Description,Amount"];
  for (const row of sampleRows(endIso)) lines.push(`${fmtUS(row.date)},${q(row.desc)},${row.amountMinor < 0 ? "-" : ""}${money(Math.abs(row.amountMinor))}`);
  return lines.join("\n") + "\n";
}

/** Ornek veride onceden isaretlenen kararlar (vitrin: sayac dolu gorunsun). anahtar -> karar */
export const SAMPLE_DECISIONS = Object.freeze({ focusflowapp: "cancel", pixelpassgames: "cancel", safenetvpn: "cancel", streamflixcom: "review", fitpulsegym: "keep", talklinemobile: "keep" });
export const SAMPLE_END_OFFSET = -1; // ekstre dun biter
