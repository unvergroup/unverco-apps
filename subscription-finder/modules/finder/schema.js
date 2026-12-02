// Veri semasi: koleksiyonlar, kayit sinirlari, yedek temizligi (DOM yok).
//   txns       { id, date, desc, amountMinor, batch }       ice aktarilan HARCAMA satirlari (gelen paralar saklanmaz)
//   decisions  { id: abonelik anahtari, decision: keep|review|cancel, cancelBy: ISO | "" }
//   manual     { id, name, amountMinor, interval, nextDate, note }   elle eklenen abonelikler
//   ignored    { id: abonelik anahtari, name }               "Not a subscription" (kalici kural)
//   prefs      { id: "prefs", ... }
import { isIsoDate } from "../../core/dates.js";
import { stripInvisible } from "../../core/sanitize.js";
import { CURRENCIES, DATE_ORDERS, LANGS, PAPERS_LIST } from "../../core/i18n.js";

export const DATA_COLLECTIONS = Object.freeze(["txns", "decisions", "manual", "ignored", "prefs"]);
export const RECORD_LIMITS = Object.freeze({ txns: 60000, decisions: 2000, manual: 500, ignored: 2000, prefs: 1 });
export const DECISIONS = Object.freeze(["keep", "review", "cancel"]);
export const INTERVAL_LIST = Object.freeze(["weekly", "biweekly", "monthly", "quarterly", "yearly"]);
export const MAX_AMOUNT_MINOR = 100000000; // 1.000.000,00

export class SchemaError extends Error {
  constructor(code, message) { super(message); this.name = "SchemaError"; this.code = code; }
}
const fail = (m) => { throw new SchemaError("invalid_file", m); };
const text = (v, max) => stripInvisible(String(v ?? "")).slice(0, max);
const isMinor = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_AMOUNT_MINOR;
const ID_RE = /^[\w:.-]{1,80}$/;

// paper / dateOrder "" = kullanici secmedi: arayuz dilinin varsayilani kullanilir (core/i18n.js paperFor, dateOrderFor).
export const DEFAULT_PREFS = Object.freeze({ id: "prefs", theme: "dark", lang: "en", locale: "en-US", currency: "USD", dateOrder: "", privacy: true, paper: "", lastBackupAt: "", backupEveryDays: 14, sampleLoaded: false });

export function sanitizePrefs(p = {}) {
  const out = { ...DEFAULT_PREFS };
  if (["dark", "light", "system"].includes(p.theme)) out.theme = p.theme;
  if (LANGS.includes(p.lang)) out.lang = p.lang; // dil secimi yenilemede ve yedekte korunur (hata 49)
  if (CURRENCIES.includes(p.currency)) out.currency = p.currency;
  if (typeof p.locale === "string" && /^[a-z]{2}-[A-Z]{2}$/.test(p.locale)) out.locale = p.locale;
  if (DATE_ORDERS.includes(p.dateOrder)) out.dateOrder = p.dateOrder;
  if (typeof p.privacy === "boolean") out.privacy = p.privacy;
  if (PAPERS_LIST.includes(p.paper)) out.paper = p.paper;
  if (typeof p.lastBackupAt === "string" && p.lastBackupAt.length <= 40) out.lastBackupAt = p.lastBackupAt;
  if ([0, 3, 7, 14, 30].includes(p.backupEveryDays)) out.backupEveryDays = p.backupEveryDays;
  if (typeof p.sampleLoaded === "boolean") out.sampleLoaded = p.sampleLoaded;
  return out;
}

/** Yedekten gelen veriyi dogrular ve temizler; bozuksa SchemaError (hicbir sey yazilmadan). */
export function sanitizeBackupData(data) {
  const out = {};
  for (const name of Object.keys(data)) {
    if (!DATA_COLLECTIONS.includes(name)) continue; // bilinmeyen koleksiyon atilir
    const list = data[name];
    if (list.length > RECORD_LIMITS[name]) fail(`Too many records in ${name}.`);
    out[name] = list.map((r) => {
      if (!ID_RE.test(String(r.id))) fail(`Bad id in ${name}.`);
      const id = String(r.id);
      const base = { id, ...(r.createdAt ? { createdAt: text(r.createdAt, 40) } : {}), ...(r.updatedAt ? { updatedAt: text(r.updatedAt, 40) } : {}) };
      if (name === "txns") { if (!isIsoDate(r.date) || !isMinor(r.amountMinor)) fail("Bad transaction."); return { ...base, date: r.date, desc: text(r.desc, 200), amountMinor: r.amountMinor, batch: text(r.batch, 40) }; }
      if (name === "decisions") { if (r.decision !== "" && !DECISIONS.includes(r.decision)) fail("Bad decision."); return { ...base, decision: r.decision, cancelBy: isIsoDate(r.cancelBy) ? r.cancelBy : "" }; }
      if (name === "manual") {
        if (!isMinor(r.amountMinor) || !INTERVAL_LIST.includes(r.interval)) fail("Bad manual subscription.");
        return { ...base, name: text(r.name, 80) || "Subscription", amountMinor: r.amountMinor, interval: r.interval, nextDate: isIsoDate(r.nextDate) ? r.nextDate : "", note: text(r.note, 200) };
      }
      if (name === "ignored") return { ...base, name: text(r.name, 80) };
      return { ...sanitizePrefs(r), ...base, id: "prefs" };
    });
  }
  for (const n of DATA_COLLECTIONS) if (!out[n]) out[n] = [];
  return out;
}
