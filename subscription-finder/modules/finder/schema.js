// Veri semasi: koleksiyonlar, kayit sinirlari, yedek temizligi (DOM yok).
//   txns       { id, date, desc, amountMinor, batch }       ice aktarilan HARCAMA satirlari (gelen paralar saklanmaz)
//   decisions  { id: abonelik anahtari, decision: keep|review|cancel, cancelBy: ISO | "" }
//   manual     { id, name, amountMinor, interval, nextDate, note }   elle eklenen abonelikler
//   ignored    { id: abonelik anahtari, name }               "Not a subscription" (kalici kural)
//   prefs      { id: "prefs", ... }
import { isIsoDate } from "../../core/dates.js";
import { stripInvisible } from "../../core/sanitize.js";
import { CURRENCIES, DATE_ORDERS, LANGS, PAPERS_LIST } from "../../core/i18n.js";

//   rrCases / rrChain / rrDisputes / rrNotes / rrPrefs   Refund Ready (sema 2; modules/refund/*): iptal kanit dosyalari, ozet zinciri, itiraz kayitlari, notlar, ayarlar
export const SF_COLLECTIONS = Object.freeze(["txns", "decisions", "manual", "ignored", "prefs"]);
export const RR_COLLECTIONS = Object.freeze(["rrCases", "rrChain", "rrDisputes", "rrNotes", "rrPrefs"]);
export const DATA_COLLECTIONS = Object.freeze([...SF_COLLECTIONS, ...RR_COLLECTIONS]);
export const RECORD_LIMITS = Object.freeze({ txns: 60000, decisions: 2000, manual: 500, ignored: 2000, prefs: 1, rrCases: 500, rrChain: 20000, rrDisputes: 2000, rrNotes: 500, rrPrefs: 1 });
export const RR_CHAIN_KINDS = Object.freeze(["cancellation", "evidence", "charge", "refund", "void"]);
// Refund Ready alan degerleri (tek kaynak; modules/refund/data.js buradan alir). Yedekten gelen kayit bunlarin disindaysa reddedilir.
export const RR_CHANNELS = Object.freeze(["website", "app", "appStore", "googlePlay", "email", "phone", "chat", "inPerson", "other"]);
export const RR_BILLED_BY = Object.freeze(["direct", "apple", "google", "paypal", "other"]);
export const RR_ROLES = Object.freeze(["confirmation", "policy", "support", "statement", "other"]);
export const RR_TYPES = Object.freeze(["image", "pdf", "text"]);
export const RR_MIMES = Object.freeze(["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"]);
export const RR_TEXT_LIMITS = Object.freeze({ chainText: 5000, note: 2000, name: 80, descriptor: 80, confirmationNumber: 80, agentName: 80, reason: 200, fileName: 120 });
export const DECISIONS = Object.freeze(["keep", "review", "cancel"]);
export const INTERVAL_LIST = Object.freeze(["weekly", "biweekly", "monthly", "quarterly", "yearly"]);
export const MAX_AMOUNT_MINOR = 100000000; // 1.000.000,00

export class SchemaError extends Error {
  constructor(code, message) { super(message); this.name = "SchemaError"; this.code = code; }
}
const fail = (m) => { throw new SchemaError("invalid_file", m); };
const text = (v, max) => stripInvisible(String(v ?? "")).slice(0, max);
const isMinor = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_AMOUNT_MINOR;
export const ID_RE = /^[\w:.-]{1,80}$/;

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

const HEX64 = /^[0-9a-f]{64}$/;
const len = (v, max) => v === undefined || v === null || (typeof v === "string" && v.length <= max);
// Refund Ready kayitlari: DOGRULANIR, DEGISTIRILMEZ (ozet zinciri alan alan eslesmek zorunda; gecersizse yedek reddedilir).
const isCur = (v) => /^[A-Z]{3}$/.test(String(v));
const optDate = (v) => v === undefined || v === "" || isIsoDate(v);
const optInt = (v) => v === undefined || Number.isInteger(v);
const isTime = (v) => typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v));
function checkRr(name, r) {
  if (name === "rrCases") {
    if (!len(r.name, RR_TEXT_LIMITS.name) || !len(r.descriptor, RR_TEXT_LIMITS.descriptor) || !INTERVAL_LIST.includes(r.interval) || !isCur(r.currency) || !isMinor(r.amountMinor) || typeof r.subKey !== "string" || r.subKey.length > 200) fail("Bad proof file.");
    if (r.cardLast4 !== undefined && r.cardLast4 !== "" && !/^\d{4}$/.test(String(r.cardLast4))) fail("Bad card digits.");
    if ((r.billedBy !== undefined && !RR_BILLED_BY.includes(r.billedBy)) || !optDate(r.lastChargeDate) || !optDate(r.nextRenewalDate) || !optDate(r.trialEndDate)) fail("Bad proof file.");
  } else if (name === "rrChain") {
    if (!RR_CHAIN_KINDS.includes(r.kind) || !Number.isInteger(r.seq) || r.seq < 1 || typeof r.caseId !== "string" || !HEX64.test(String(r.hash)) || !HEX64.test(String(r.prevHash))) fail("Bad proof record.");
    if (!len(r.text, RR_TEXT_LIMITS.chainText) || !len(r.reason, RR_TEXT_LIMITS.reason) || !len(r.fileName, RR_TEXT_LIMITS.fileName) || !len(r.confirmationNumber, RR_TEXT_LIMITS.confirmationNumber) || !len(r.agentName, RR_TEXT_LIMITS.agentName) || !len(r.descriptor, RR_TEXT_LIMITS.descriptor)) fail("Proof text too long.");
    for (const k of ["originalSha256", "storedSha256"]) if (r[k] !== undefined && !HEX64.test(String(r[k]))) fail("Bad file fingerprint.");
    // Ture ozgu alanlar (guvenlik cilasi 2): kayit DEGISTIRILMEZ (zincir ozeti), yalniz gecersizse reddedilir.
    const ok = r.kind === "cancellation" ? isTime(r.cancelledAt) && RR_CHANNELS.includes(r.channel) && optDate(r.accessUntil)
      : r.kind === "evidence" ? RR_ROLES.includes(r.role) && RR_TYPES.includes(r.type) && (r.mime === undefined || RR_MIMES.includes(r.mime)) && optDate(r.capturedOn)
      : r.kind === "charge" || r.kind === "refund" ? isIsoDate(r.date) && isMinor(r.amountMinor) && isCur(r.currency) && optInt(r.refundOfSeq)
      : Number.isInteger(r.targetSeq); // void
    if (!ok || (r.tz !== undefined && !len(r.tz, 64))) fail("Bad proof record.");
  } else if (name === "rrNotes") {
    if (!len(r.text, RR_TEXT_LIMITS.note)) fail("Note too long.");
  } else if (name === "rrPrefs") {
    if (r.id !== "rrPrefs" || !Number.isInteger(r.checkGraceDays) || r.checkGraceDays < 1 || r.checkGraceDays > 7 || !len(r.signerName, RR_TEXT_LIMITS.name)) fail("Bad Refund Ready settings.");
  } else if (name === "rrDisputes") {
    if (typeof r.caseId !== "string" || (r.pdfSha256 !== undefined && !HEX64.test(String(r.pdfSha256)))) fail("Bad dispute record.");
  }
  return { ...r };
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
      if (name.startsWith("rr")) return checkRr(name, r);
      return { ...sanitizePrefs(r), ...base, id: "prefs" };
    });
  }
  for (const n of SF_COLLECTIONS) if (!out[n]) out[n] = []; // rr koleksiyonlari yoksa EKLENMEZ: 1.1.1 yedegi goc (migrateToV2) ile varsayilanini alir
  return out;
}
