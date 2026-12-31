// Alan degerlerini okuma (form / CSV girdisi -> kayit) ve gosterme (kayit -> metin). Saf: DOM yok.
// env: { units: { dist, vol }, i18n: { formatNumber, formatCurrency, formatDate }, refs: { [koleksiyon]: Map(id -> kayit) }, names: { [koleksiyon]: (kayit) -> ad } }
import { parseMoney, formatMinorPlain } from "../core/money.js";
import { fromIso, fromL, fromNm, toL, toNm, formatCoord } from "./logic.js";

export const UNIT_LABEL = { nm: "nm", km: "km", mi: "mi", L: "L", gal: "gal" };
export const unitOf = (field, units) => (field.unit === "dist" ? units?.dist ?? "nm" : field.unit === "vol" ? units?.vol ?? "L" : "");
export const labelOf = (field, units) => {
  const u = unitOf(field, units);
  return u ? `${field.label} (${UNIT_LABEL[u]})` : field.label;
};

/**
 * Sayi metnini noktali ondalik bicime getirir. Arayuz Ingilizce: virgul once BINLIK ayracidir.
 *   "1,250" -> "1250"   "12,500.50" -> "12500.50"   "1.250,50" -> "1250.50" (Avrupa yazimi)   "12,5" / "1,25" -> ondalik virgul
 * Belirsiz ya da gecersiz yazim ("0,125", "1,2,3", "12abc") -> "" (hata gosterilir; sessizce yanlis sayi kaydedilmez). Bos -> null.
 */
export function normNumber(input) {
  const s = String(input ?? "").trim().replace(/[\s\u00A0]/g, "");
  if (!s) return null;
  if (/^[+-]?[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/.test(s)) return s.replace(/,/g, "");
  if (/^[+-]?[1-9]\d{0,2}(\.\d{3})+,\d+$/.test(s)) return s.replace(/\./g, "").replace(",", ".");
  if (/^[+-]?\d+,\d{1,2}$/.test(s)) return s.replace(",", ".");
  if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s)) return s;
  return "";
}
/** -> sayi | null (bos) | NaN (gecersiz) */
export function parseNum(input) {
  const t = normNumber(input);
  if (t === null) return null;
  if (t === "") return NaN;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DT = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;
const TRUE = new Set(["true", "yes", "y", "1", "x", "done"]);
const FALSE = new Set(["false", "no", "n", "0", ""]);
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

/**
 * Metin girdisini alan tipine gore kayit degerine cevirir.
 * -> { ok: true, value } (bos ve zorunlu degilse value: undefined) | { ok: false, error: "required" | "number" | "whole" | "range" | "date" | "time" | "option" | "money" | "ref" }
 */
export function parseField(field, input, { units, refIds } = {}) {
  const raw = typeof input === "boolean" ? input : String(input ?? "").trim();
  if (field.type === "bool") {
    if (typeof raw === "boolean") return { ok: true, value: raw };
    const s = raw.toLowerCase();
    if (TRUE.has(s)) return { ok: true, value: true };
    if (FALSE.has(s)) return { ok: true, value: false };
    return { ok: false, error: "option" };
  }
  if (raw === "") return field.req ? { ok: false, error: "required" } : { ok: true, value: undefined };
  switch (field.type) {
    case "num": {
      const n = parseNum(raw);
      if (Number.isNaN(n) || n === null) return { ok: false, error: "number" };
      if (n < 0 && !field.neg) return { ok: false, error: "range" };
      if ((typeof field.min === "number" && n < field.min) || (typeof field.max === "number" && n > field.max)) return { ok: false, error: "range" };
      const stored = field.unit === "dist" ? toNm(n, units?.dist) : field.unit === "vol" ? toL(n, units?.vol) : n;
      return { ok: true, value: round(stored, 6) }; // 6 ondalik: koordinatta metre, birim cevriminde (galon -> litre -> galon) kayipsiz
    }
    case "int": {
      const n = parseNum(raw);
      if (Number.isNaN(n) || n === null) return { ok: false, error: "number" };
      if (!Number.isInteger(n)) return { ok: false, error: "whole" };
      if (n < 0 || (typeof field.max === "number" && n > field.max)) return { ok: false, error: "range" };
      return { ok: true, value: n };
    }
    case "pct": {
      const n = parseNum(raw.replace(/%$/, ""));
      if (Number.isNaN(n) || n === null) return { ok: false, error: "number" };
      if (n < 0 || n > 100) return { ok: false, error: "range" };
      return { ok: true, value: Math.round(n) };
    }
    case "money": {
      const norm = normNumber(raw);
      // Kurustan ince tutar reddedilir, yuvarlanmaz: "19.999" 20.00 olmaz; "1.250" (Avrupa yazimiyla 1250) sessizce 1.25 olmaz.
      if (norm && /\.\d{3,}$/.test(norm)) return { ok: false, error: "money" };
      const minor = norm ? parseMoney(norm) : NaN;
      if (!Number.isFinite(minor)) return { ok: false, error: "money" };
      if (minor < 0) return { ok: false, error: "range" };
      return { ok: true, value: minor };
    }
    case "date":
      return fromIso(raw) ? { ok: true, value: raw } : { ok: false, error: "date" };
    case "time":
      return TIME.test(raw) ? { ok: true, value: raw } : { ok: false, error: "time" };
    case "datetime": {
      const v = raw.replace(" ", "T").slice(0, 16);
      return DT.test(v) && fromIso(v.slice(0, 10)) ? { ok: true, value: v } : { ok: false, error: "date" };
    }
    case "select": {
      const hit = field.opts.find((o) => o.toLowerCase() === raw.toLowerCase());
      return hit ? { ok: true, value: hit } : { ok: false, error: "option" };
    }
    case "ref":
      return !refIds || refIds.has(raw) ? { ok: true, value: raw } : { ok: false, error: "ref" };
    default:
      return { ok: true, value: raw.slice(0, field.type === "long" ? 4000 : 200) };
  }
}

export const ERROR_TEXT = {
  required: "This field is required.",
  number: "Enter a number, for example 1250 or 12.5.",
  whole: "Enter a whole number.",
  range: "This value is out of range.",
  date: "Enter a valid date.",
  time: "Enter a time, for example 14:30.",
  option: "Choose one of the options.",
  money: "Enter an amount with at most two decimals, for example 1250.00 or 1,250.00.",
  ref: "Choose an item from the list.",
};

/** Form alaninin baslangic metni (kayit degeri -> giris kutusu). */
export function inputValue(field, rec, { units } = {}) {
  const v = rec?.[field.k];
  if (v === undefined || v === null) return "";
  if (field.type === "money") return formatMinorPlain(v);
  if (field.type === "num" && field.unit) {
    const shown = field.unit === "dist" ? fromNm(v, units?.dist) : fromL(v, units?.vol);
    return shown === null ? "" : String(round(shown, 2));
  }
  return typeof v === "boolean" ? v : String(v);
}

/** Ekranda / ciktida gosterilecek metin. Bos deger -> "". */
export function show(field, rec, env = {}) {
  const v = rec?.[field.k];
  if (v === undefined || v === null || v === "") return "";
  const i = env.i18n;
  switch (field.type) {
    case "money":
      return Number.isInteger(v) ? (i ? i.formatCurrency(v, rec.cur || i.currency) : formatMinorPlain(v)) : "";
    case "num": {
      if (typeof v !== "number") return "";
      if (field.coord) return formatCoord(v, field.coord === "lat"); // 40.0005 -> 40°00.030'N (iki ondaliga yuvarlamak yarim mil kaybettirir)
      const shown = field.unit === "dist" ? fromNm(v, env.units?.dist) : field.unit === "vol" ? fromL(v, env.units?.vol) : v;
      const u = unitOf(field, env.units);
      const txt = i ? i.formatNumber(round(shown, 2), { maximumFractionDigits: 2 }) : String(round(shown, 2));
      return u ? `${txt} ${UNIT_LABEL[u]}` : txt;
    }
    case "int":
      return typeof v === "number" ? String(v) : "";
    case "pct":
      return typeof v === "number" ? `${v}%` : "";
    case "date":
      return i ? i.formatDate(v) || String(v) : String(v);
    case "datetime": {
      const [d, t] = String(v).split("T");
      return `${i ? i.formatDate(d) || d : d}${t ? `, ${t}` : ""}`;
    }
    case "bool":
      return v === true ? "Yes" : "No";
    case "ref": {
      const hit = env.refs?.[field.ref]?.get(v);
      return hit ? env.names?.[field.ref]?.(hit) ?? "" : "(removed)";
    }
    default:
      return String(v);
  }
}

/** CSV'ye yazilacak deger: sayi sayi olarak, para ondalik metin, tarih ISO. */
// Ustel yazim (5e-7, 1e+21) CSV'ye girmez: geri alinirken sayi sayilmaz. Cok kucuk deger duz ondalikla, cok buyuk deger tam sayiyla yazilir.
const plain = (n) => (/e/i.test(String(n)) ? (Math.abs(n) < 1 ? n.toFixed(10).replace(/0+$/, "").replace(/\.$/, "") : BigInt(Math.round(n)).toString()) : n);
export function csvValue(field, rec, env = {}) {
  const v = rec?.[field.k];
  if (v === undefined || v === null) return "";
  if (field.type === "money") return formatMinorPlain(v);
  if (field.type === "num" && field.unit) {
    // CSV gidis-donusu: yazilan deger yeniden iceri alininca AYNI saklanan degeri vermeli (yoksa ikinci ice aktarim kayit cogaltir
    // ve 2 ondaliktan ince giris kaybolur). Bunu saglayan en kisa ondalik yazilir: 12.345 km -> "12.345", 10 km -> "10".
    const dist = field.unit === "dist";
    const shown = dist ? fromNm(v, env.units?.dist) : fromL(v, env.units?.vol);
    if (typeof shown !== "number" || !Number.isFinite(shown)) return "";
    for (let d = 2; d <= 8; d += 1) {
      const c = round(shown, d);
      if (round(dist ? toNm(c, env.units?.dist) : toL(c, env.units?.vol), 6) === v) return plain(c);
    }
    return plain(round(shown, 8));
  }
  if (field.type === "bool") return v ? "Yes" : "No";
  if (field.type === "ref") return show(field, rec, env);
  return v;
}
