// Estate Office: saf hesap islevleri. DOM yok, depo yok; Node'da test edilir (tests/eo-logic.test.js).
// Tarih: "YYYY-MM-DD" metni, yerel gun. Para: en kucuk birimin TAMSAYISI (amountMinor) + para birimi kodu (cur).

const pad = (n) => String(n).padStart(2, "0");
export const isIso = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export const toIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = (now = new Date()) => toIso(now);
export const fromIso = (s) => {
  if (!isIso(s)) return null;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d ? dt : null;
};
export const addDays = (iso, n) => {
  const d = fromIso(iso);
  if (!d) return "";
  d.setDate(d.getDate() + n);
  return toIso(d);
};
/** b - a, tam gun. Gecersiz tarih -> null. Yaz saati gecisinden etkilenmez (UTC gun sayimi). */
export const daysBetween = (a, b) => {
  const x = fromIso(a);
  const y = fromIso(b);
  if (!x || !y) return null;
  return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
};

export const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const round1 = (n) => Math.round(n * 10) / 10;

// ---- Birimler. Depoda hep: mesafe deniz mili (nm), hacim litre (L). Gosterimde cevrilir.
export const DIST = { nm: 1, km: 1.852, mi: 1.150779 };
export const VOL = { L: 1, gal: 0.264172 };
export const fromNm = (nm, unit = "nm") => (num(nm) === null ? null : nm * (DIST[unit] ?? 1));
export const toNm = (v, unit = "nm") => (num(v) === null ? null : v / (DIST[unit] ?? 1));
export const fromL = (l, unit = "L") => (num(l) === null ? null : l * (VOL[unit] ?? 1));
export const toL = (v, unit = "L") => (num(v) === null ? null : v / (VOL[unit] ?? 1));

// ---- Calisma saati sayaci (jenerator, havuz pompasi, kazan). Guncel saat = son okuma.
export function meterHours(meter) {
  return round1(num(meter?.hours) ?? 0);
}

// ---- Bakim: calisma saatine VE tarihe gore; hangisi once dolarsa.
// state: "overdue" | "soon" | "ok" | "unset"
export const SOON_DAYS = 30;
export function taskDue(task, hoursNow, today) {
  const everyH = num(task?.everyHours);
  const everyD = num(task?.everyDays);
  const lastH = num(task?.lastHours);
  let hoursLeft = null;
  let daysLeft = null;
  let dueDate = "";
  let dueHours = null;
  if (everyH && everyH > 0 && lastH !== null && num(hoursNow) !== null) {
    dueHours = round1(lastH + everyH);
    hoursLeft = round1(dueHours - hoursNow);
  }
  if (everyD && everyD > 0 && isIso(task?.lastDate)) {
    dueDate = addDays(task.lastDate, everyD);
    daysLeft = daysBetween(today, dueDate);
  }
  let state = "unset";
  if (hoursLeft !== null || daysLeft !== null) {
    // "Yaklasiyor" esigi araligin bir bolumudur: haftalik bir is yapildiktan hemen sonra "yaklasiyor" gorunmez.
    const soonH = everyH ? Math.min(Math.max(10, everyH * 0.1), everyH * 0.5) : 0;
    const soonD = everyD ? Math.min(SOON_DAYS, Math.max(1, Math.round(everyD * 0.25))) : SOON_DAYS;
    if ((hoursLeft !== null && hoursLeft < 0) || (daysLeft !== null && daysLeft < 0)) state = "overdue";
    else if ((hoursLeft !== null && hoursLeft <= soonH) || (daysLeft !== null && daysLeft <= soonD)) state = "soon";
    else state = "ok";
  }
  return { state, hoursLeft, daysLeft, dueDate, dueHours };
}

/** Bitis / son tarih durumu. Bos tarih -> "none". */
export function expiryState(date, today, soonDays = SOON_DAYS) {
  const left = daysBetween(today, date);
  if (left === null) return { state: "none", daysLeft: null };
  return { state: left < 0 ? "overdue" : left <= soonDays ? "soon" : "ok", daysLeft: left };
}

// ---- Konaklama ve etkinlikler. Ayrilis gunu dahil (misafir o gun hala evdedir).
const HOLDS = new Set(["Planned", "Confirmed", "In residence", "Completed"]);
export const holdsDates = (b) => HOLDS.has(b?.status);
/** Kayit bu gunu kapsiyor mu? (Gelis ve ayrilis gunleri dahil.) */
export const occupies = (b, day) => isIso(day) && isIso(b?.from) && isIso(b?.to) && b.from <= day && day <= b.to;
export const nights = (b) => {
  const n = daysBetween(b?.from, b?.to);
  return n !== null && n > 0 ? n : 0;
};
/** Ayni mulkte, ayni gunlere denk gelen diger konaklama / etkinlikler (bilgi amacli; hata degildir). */
export function sameDates(stay, all = []) {
  if (!holdsDates(stay) || !isIso(stay?.from) || !isIso(stay?.to) || stay.to < stay.from) return []; // ters tarihli kayit (elle duzenlenmis yedek) cakisma uretmez
  return all.filter((o) => o && o.id !== stay.id && holdsDates(o) && o.propertyId && o.propertyId === stay.propertyId && isIso(o.from) && isIso(o.to) && o.from <= o.to && o.from <= stay.to && stay.from <= o.to);
}

// ---- Para: para birimine gore toplam (kur cevrimi YAPILMAZ; her para birimi ayri satir).
export function sumByCur(rows = [], key = "amountMinor") {
  const out = {};
  for (const r of rows) {
    const v = r?.[key];
    if (!Number.isInteger(v)) continue;
    const c = r.cur || "";
    out[c] = (out[c] ?? 0) + v;
  }
  return out;
}
export const subCur = (a = {}, b = {}) => {
  const out = { ...a };
  for (const [c, v] of Object.entries(b)) out[c] = (out[c] ?? 0) - v;
  return out;
};

/** Bir para alaninin kategoriye gore toplami: { "Kategori|PARA": tutar }. Adet alani verilirse tutar adetle carpilir. */
export function sumByGroup(rows = [], groupKey = "category", moneyKey = "amountMinor", qtyKey = "") {
  const out = {};
  for (const r of rows) {
    const v = r?.[moneyKey];
    if (!Number.isInteger(v)) continue;
    const q = qtyKey ? (num(r[qtyKey]) ?? 1) : 1;
    const k = `${r[groupKey] || "Other"}|${r.cur || ""}`;
    out[k] = (out[k] ?? 0) + Math.round(v * q);
  }
  return out;
}
/** Adetle carpilmis toplam, para birimine gore (sarap: sise x birim fiyat; ev envanteri: adet x deger). */
export function sumTimesQty(rows = [], moneyKey = "amountMinor", qtyKey = "qty") {
  const out = {};
  for (const r of rows) {
    const v = r?.[moneyKey];
    if (!Number.isInteger(v)) continue;
    const q = num(r[qtyKey]) ?? 1;
    const c = r.cur || "";
    out[c] = (out[c] ?? 0) + Math.round(v * q);
  }
  return out;
}
/** Sarap mahzeni: sise sayisi ve icim penceresi. state: "ready" | "hold" | "past" | "" */
export function wineWindow(w, year) {
  const from = num(w?.drinkFrom);
  const to = num(w?.drinkTo);
  if (from === null && to === null) return "";
  if (to !== null && year > to) return "past";
  if (from !== null && year < from) return "hold";
  return "ready";
}
export function wineStats(rows = [], year = new Date().getFullYear()) {
  let bottles = 0;
  let ready = 0;
  let past = 0;
  for (const w of rows) {
    const q = num(w?.qty) ?? 0;
    bottles += q;
    const st = wineWindow(w, year);
    if (st === "ready") ready += q;
    if (st === "past") past += q;
  }
  return { labels: rows.length, bottles: round1(bottles), ready: round1(ready), past: round1(past) };
}
/** Vardiya suresi (saat). Gece yarisini asan vardiya ertesi gune tasar. Eksik saat -> null. */
export function shiftHours(from, to) {
  const m = (t) => (typeof t === "string" && /^\d{2}:\d{2}$/.test(t) ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null);
  const a = m(from);
  const b = m(to);
  if (a === null || b === null) return null;
  const diff = b >= a ? b - a : b + 1440 - a;
  return Math.round((diff / 60) * 100) / 100;
}

// ---- Ev hazirligi: dort alan (bakim, emniyet, belgeler, personel).
// Puan = 100 - (geciken oge basina tam ceza + yaklasan oge basina %35 ceza), izlenen oge sayisina oranla.
// Alan durumu: bir geciken varsa "overdue", yoksa yaklasan varsa "soon", yoksa "ok"; hic oge yoksa "none".
export function areaState(states = []) {
  const real = states.filter((s) => s === "overdue" || s === "soon" || s === "ok");
  if (!real.length) return "none";
  if (real.includes("overdue")) return "overdue";
  return real.includes("soon") ? "soon" : "ok";
}
export function readiness({ maintenance = [], safety = [], documents = [], staff = [] } = {}) {
  const all = [...maintenance, ...safety, ...documents, ...staff].filter((s) => s === "overdue" || s === "soon" || s === "ok");
  const areas = { maintenance: areaState(maintenance), safety: areaState(safety), documents: areaState(documents), staff: areaState(staff) };
  if (!all.length) return { score: null, areas, tracked: 0 };
  const penalty = all.reduce((a, s) => a + (s === "overdue" ? 1 : s === "soon" ? 0.35 : 0), 0);
  const raw = Math.max(0, Math.round(100 * (1 - penalty / all.length)));
  // 100 yalniz hicbir oge yaklasmamis ve gecikmemisse (cok ogede tek gecikme yuvarlamayla 100 gorunmesin).
  return { score: penalty > 0 ? Math.min(raw, 99) : raw, areas, tracked: all.length };
}

// ---- Gelir / gider ozeti (para birimine gore), yil ve mulke gore suzer.
export function ledgerSummary(ledger = [], { year = null, propertyId = "" } = {}) {
  const rows = ledger.filter((r) => r && (!propertyId || r.propertyId === propertyId) && (!year || String(r.date || "").startsWith(String(year))));
  const income = sumByCur(rows.filter((r) => r.kind === "Income"));
  const expense = sumByCur(rows.filter((r) => r.kind === "Expense"));
  const byCategory = {};
  for (const r of rows.filter((x) => x.kind === "Expense" && Number.isInteger(x.amountMinor))) {
    const k = `${r.category || "Other"}|${r.cur || ""}`;
    byCategory[k] = (byCategory[k] ?? 0) + r.amountMinor;
  }
  return { income, expense, net: subCur(income, expense), byCategory, count: rows.length };
}

// ---- CSV okuma (RFC 4180: tirnak, cift tirnak, hucre icinde satir sonu). Ayrac: virgul, noktali virgul ya da sekme (ilk satirdan anlasilir).
export function parseCsv(text) {
  const src = String(text ?? "").replace(/^\uFEFF/, "");
  if (!src.trim()) return [];
  const first = src.split(/\r?\n/, 1)[0];
  const count = (ch) => first.split(ch).length - 1;
  const sep = count("\t") > count(",") && count("\t") >= count(";") ? "\t" : count(";") > count(",") ? ";" : ",";
  const rows = [];
  let openedAt = 0;
  let line = 1;
  let row = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === "\n" || (ch === "\r" && src[i + 1] !== "\n")) line += 1;
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") { q = true; openedAt = line; }
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (q) {
    const message = `Nothing was imported: a quotation mark opened on line ${openedAt} is never closed. Fix that line and import the file again.`;
    throw Object.assign(new Error(message), { userMessage: message });
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/** Koordinat gosterimi: ondalik derece -> 36°37.200'N. Gecersiz -> "". */
export function formatCoord(value, isLat) {
  const v = num(value);
  if (v === null || Math.abs(v) > (isLat ? 90 : 180)) return "";
  const a = Math.abs(v);
  let deg = Math.floor(a);
  let min = Math.round((a - deg) * 60 * 1000) / 1000;
  if (min >= 60) { deg += 1; min = 0; }
  const hemi = isLat ? (v < 0 ? "S" : "N") : v < 0 ? "W" : "E";
  return `${String(deg).padStart(isLat ? 2 : 3, "0")}\u00B0${min.toFixed(3).padStart(6, "0")}'${hemi}`;
}
