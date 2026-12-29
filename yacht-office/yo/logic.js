// Yacht Office: saf hesap islevleri. DOM yok, depo yok; Node'da test edilir (tests/yo-logic.test.js).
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

// ---- Sayac (motor / jenerator saati).
// Guncel saat = son okuma + o okumadan SONRAKI seyirlerde bu sayaca yazilan motor saatleri.
// Seyir duzenlenir ya da silinirse sonuc kendiliginden dogru kalir (ayri bir toplam tutulmaz).
export function meterHours(meter, passages = []) {
  const base = num(meter?.hours) ?? 0;
  const asOf = isIso(meter?.asOf) ? meter.asOf : "";
  let add = 0;
  for (const p of passages) {
    if (!p || p.meterId !== meter?.id) continue;
    const h = num(p.engHours);
    if (h === null || h <= 0) continue;
    if (asOf && isIso(p.date) && p.date <= asOf) continue;
    add += h;
  }
  return round1(base + add);
}

// ---- Bakim: motor saatine VE tarihe gore; hangisi once dolarsa.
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
    const soonH = everyH ? Math.max(10, everyH * 0.1) : 0;
    if ((hoursLeft !== null && hoursLeft < 0) || (daysLeft !== null && daysLeft < 0)) state = "overdue";
    else if ((hoursLeft !== null && hoursLeft <= soonH) || (daysLeft !== null && daysLeft <= SOON_DAYS)) state = "soon";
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

// ---- Charter: cakisan rezervasyon. Bitis gunu = sonraki baslangic gunu ise cakisma SAYILMAZ (degisim gunu).
const HOLDS = new Set(["Option", "Confirmed", "Completed"]);
// Gunluk charter (binis ve inis ayni gun) o gunu tutar: bitis, baslangictan bir gun sonra sayilir.
const endOf = (b) => (b.to > b.from ? b.to : addDays(b.from, 1));
/** Rezervasyon bu gunu tutuyor mu? (Inis gunu, bir sonraki charter icin serbesttir.) */
export const occupies = (b, day) => isIso(b?.from) && isIso(b?.to) && b.from <= day && day < endOf(b);
export const holdsDates = (b) => HOLDS.has(b?.status);
export function bookingsOverlap(a, b) {
  if (!a || !b || a.id === b.id) return false;
  if (!a.vesselId || a.vesselId !== b.vesselId) return false;
  if (!isIso(a.from) || !isIso(a.to) || !isIso(b.from) || !isIso(b.to)) return false;
  return a.from < endOf(b) && b.from < endOf(a);
}
export const findConflicts = (booking, all = []) => (holdsDates(booking) ? all.filter((o) => holdsDates(o) && bookingsOverlap(booking, o)) : []);
export const nights = (b) => {
  const n = daysBetween(b?.from, b?.to);
  return n !== null && n > 0 ? n : 0;
};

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

/** APA: alinan avans - harcanan, para birimine gore. Ayrica sahip / APA / misafir odemeli toplamlar. */
export function apaSummary(bookingId, payments = [], expenses = []) {
  const mine = (r) => r && r.bookingId === bookingId;
  const received = sumByCur(payments.filter((p) => mine(p) && p.kind === "APA"));
  const refunded = sumByCur(payments.filter((p) => mine(p) && p.kind === "APA refund"));
  const spent = sumByCur(expenses.filter(mine));
  return { received, refunded, spent, balance: subCur(subCur(received, spent), refunded) };
}

/** Charter ucreti: toplam ucret (rezervasyonun amountMinor alani) - (kapora + bakiye odemeleri) = kalan.
 *  Ucretin para biriminden FARKLI birimle girilen kapora / bakiye odemeleri kalandan dusulmez; `other` icinde ayri doner. */
export function feeSummary(booking, payments = []) {
  const cur = booking?.cur || "";
  const fee = Number.isInteger(booking?.amountMinor) ? booking.amountMinor : 0;
  const mine = payments.filter((p) => p && p.bookingId === booking?.id && (p.kind === "Deposit" || p.kind === "Balance") && Number.isInteger(p.amountMinor));
  const paid = mine.filter((p) => (p.cur || "") === cur).reduce((a, p) => a + p.amountMinor, 0);
  return { cur, fee, paid, due: fee - paid, other: sumByCur(mine.filter((p) => (p.cur || "") !== cur)) };
}

// ---- Yakit / tuketim (seyir kayitlarindan). Sifira bolme yok: veri yoksa null.
export function fuelStats(passages = []) {
  let nm = 0;
  let hours = 0;
  let litres = 0;
  // Oranlar: yalniz hem yakiti hem ilgili olcusu (saat / mesafe) olan seyirler. Saati bos seyrin yakiti saat oranini sisirmez.
  const rateH = { l: 0, v: 0 };
  const rateD = { l: 0, v: 0 };
  for (const p of passages) {
    const d = num(p?.distanceNm);
    const h = num(p?.engHours);
    const f = num(p?.fuelL);
    nm += d ?? 0;
    hours += h ?? 0;
    if (f === null || f <= 0) continue;
    litres += f;
    if (h !== null && h > 0) { rateH.l += f; rateH.v += h; }
    if (d !== null && d > 0) { rateD.l += f; rateD.v += d; }
  }
  return {
    nm: round1(nm),
    hours: round1(hours),
    litres: round1(litres),
    perHour: rateH.v > 0 ? Math.round((rateH.l / rateH.v) * 100) / 100 : null,
    perNm: rateD.v > 0 ? Math.round((rateD.l / rateD.v) * 100) / 100 : null,
  };
}

// ---- Denize hazirlik: dort alan (bakim, emniyet, belgeler, depolar).
// Puan = 100 - (geciken oge basina tam ceza + yaklasan oge basina %35 ceza), izlenen oge sayisina oranla.
// Alan durumu: bir geciken varsa "overdue", yoksa yaklasan varsa "soon", yoksa "ok"; hic oge yoksa "none".
export function areaState(states = []) {
  const real = states.filter((s) => s === "overdue" || s === "soon" || s === "ok");
  if (!real.length) return "none";
  if (real.includes("overdue")) return "overdue";
  return real.includes("soon") ? "soon" : "ok";
}
export function tankStates(vessel) {
  const lvl = (v, lowIsBad) => {
    const n = num(v);
    if (n === null) return "none";
    if (lowIsBad) return n < 15 ? "overdue" : n < 30 ? "soon" : "ok";
    return n > 90 ? "overdue" : n > 75 ? "soon" : "ok";
  };
  return [lvl(vessel?.fuelPct, true), lvl(vessel?.waterPct, true), lvl(vessel?.holdPct, false)];
}
export function readiness({ maintenance = [], safety = [], documents = [], tanks = [] } = {}) {
  const all = [...maintenance, ...safety, ...documents, ...tanks].filter((s) => s === "overdue" || s === "soon" || s === "ok");
  const areas = { maintenance: areaState(maintenance), safety: areaState(safety), documents: areaState(documents), tanks: areaState(tanks) };
  if (!all.length) return { score: null, areas, tracked: 0 };
  const penalty = all.reduce((a, s) => a + (s === "overdue" ? 1 : s === "soon" ? 0.35 : 0), 0);
  const raw = Math.max(0, Math.round(100 * (1 - penalty / all.length)));
  // 100 yalniz hicbir oge yaklasmamis ve gecikmemisse (cok ogede tek gecikme yuvarlamayla 100 gorunmesin).
  return { score: penalty > 0 ? Math.min(raw, 99) : raw, areas, tracked: all.length };
}

// ---- Gelir / gider ozeti (para birimine gore), yil ve tekneye gore suzer.
export function ledgerSummary(ledger = [], { year = null, vesselId = "" } = {}) {
  const rows = ledger.filter((r) => r && (!vesselId || r.vesselId === vesselId) && (!year || String(r.date || "").startsWith(String(year))));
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
  let row = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += ch;
    } else if (ch === '"' && cell === "") q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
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
