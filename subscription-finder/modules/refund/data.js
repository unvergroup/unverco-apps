// Refund Ready depo islemleri (DOM yok). Her yazma TEK transactMany'dir: ya hepsi yazilir ya hicbiri (spec §5.4, C10).
// ZINCIRI DEGISTIREN YA DA TEK TEK SILEN ISLEV YOKTUR (Z3): ekleme (evidence / charge / refund / void) ve deleteCase (dosyanin tum zinciri).
import { isIsoDate, todayIso } from "../../core/dates.js";
import { stripInvisible } from "../../core/sanitize.js";
import { appendRecord } from "./chain.js";
import { latestCancellation as latestCancellationOf, deriveCase, findCandidates, hasStatementBox, isLinked } from "./engine.js";
import { loadState } from "../finder/data.js";
import { DEFAULT_PREFS_RR } from "./defaults.js";
import { ID_RE, INTERVAL_LIST, MAX_AMOUNT_MINOR, RECORD_LIMITS, RR_BILLED_BY, RR_CHANNELS, RR_ROLES, RR_TEXT_LIMITS, RR_TYPES } from "../finder/schema.js";

export class RrError extends Error {
  constructor(code, message) { super(message ?? code); this.name = "RrError"; this.code = code; }
}
export const CHANNELS = RR_CHANNELS;
export const BILLED_BY = RR_BILLED_BY;
export const ROLES = RR_ROLES;
export const TYPES = RR_TYPES;
export const MAX_CHAIN_JSON = 8 * 1024 * 1024;
const T = RR_TEXT_LIMITS;
const clean = (v, max) => stripInvisible(String(v ?? "")).trim().slice(0, max);
const nowIso = () => new Date().toISOString();
const deviceTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
const drop = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== ""));

// Kart alani: yalniz SON 4 HANE. Luhn'dan gecen 13-19 haneli dizi (bosluklu / tireli) tam numara sayilir ve REDDEDILIR.
const luhn = (d) => { let s = 0, alt = false; for (let i = d.length - 1; i >= 0; i--) { let n = Number(d[i]); if (alt) { n *= 2; if (n > 9) n -= 9; } s += n; alt = !alt; } return s % 10 === 0; };
export function checkCardLast4(value) {
  const raw = String(value ?? "").trim();
  if (raw === "") return { ok: true, value: "" };
  const digits = raw.replace(/[\s-]/g, "");
  if (/^\d{13,19}$/.test(digits) && luhn(digits)) return { ok: false, code: "full_number" };
  if (/^\d{4}$/.test(raw)) return { ok: true, value: raw };
  return { ok: false, code: "bad_card" };
}

export const latestCancellation = latestCancellationOf;
export const missingStrongestProof = (chain) => {
  const voided = new Set(chain.filter((r) => r.kind === "void").map((r) => r.targetSeq));
  const has = chain.some((r) => r.kind === "evidence" && r.role === "confirmation" && !voided.has(r.seq));
  const canc = latestCancellationOf(chain.filter((r) => r.kind === "cancellation"));
  return !has && !(canc && canc.noConfirmation === true);
};

/** SF aboneligi (loadState subs ogesi) -> iptal formu on dolu alanlar (C12). Ekstredeki ad bos. */
export const prefillFromSubscription = (sub, currency) => ({ subKey: sub.key, name: sub.name, amountMinor: sub.amountMinor, interval: sub.interval, lastChargeDate: sub.lastDate ?? "", nextRenewalDate: sub.nextDate ?? "", currency, descriptor: "" });

/** Tum Refund Ready durumu: ham listeler + her dosya icin turetilmis gorunum (durum, kontrol gunu, siniflanmis cekimler, ekstreden adaylar) + sayaclar. */
export async function loadRr(store, today = todayIso()) {
  const [cases, chain, disputes, notes, prefs] = await Promise.all(["rrCases", "rrChain", "rrDisputes", "rrNotes", "rrPrefs"].map((n) => store.list(n)));
  const rrPrefs = { ...DEFAULT_PREFS_RR, ...(prefs[0] ?? {}) };
  const st = await loadState(store, today);
  const enriched = cases.map((c) => {
    const ch = chainOf(chain, c.id);
    const sub = st.subs.find((x) => x.key === c.subKey) ?? null;
    const view = deriveCase(c, ch, { today, graceDays: rrPrefs.checkGraceDays });
    return { ...c, ...view, chain: ch, sub, linked: isLinked(sub), candidates: hasStatementBox(c) ? findCandidates({ sub, chain: ch }) : [], notes: notes.filter((n) => n.caseId === c.id), disputes: disputes.filter((d) => d.caseId === c.id) };
  });
  const counts = { watching: 0, checkDue: 0, chargedAgain: 0 };
  for (const c of enriched) { if (c.status === "watching") counts.watching++; else if (c.status === "check_due") counts.checkDue++; else if (c.status === "charged_again") counts.chargedAgain++; }
  return { cases: enriched, chain, disputes, notes, prefs: rrPrefs, counts, state: st, subs: st.subs, dataEnd: st.dataEnd, currency: st.prefs.currency };
}
export const chainOf = (chain, caseId) => chain.filter((r) => r.caseId === caseId).sort((a, b) => a.seq - b.seq);

function checkEvidence(ev) {
  if (!ROLES.includes(ev.role) || !TYPES.includes(ev.type)) throw new RrError("bad_evidence");
  if (ev.type === "text") {
    const text = stripInvisible(String(ev.text ?? ""));
    if (!text.trim()) throw new RrError("empty_text");
    if (text.length > T.chainText) throw new RrError("text_too_long", "Text proof can be up to 5,000 characters");
  }
  return drop({ kind: "evidence", role: ev.role, type: ev.type, fileName: ev.fileName === undefined ? undefined : clean(ev.fileName, T.fileName), mime: ev.mime, originalSha256: ev.originalSha256, storedSha256: ev.storedSha256, bytes: ev.bytes,
    text: ev.type === "text" ? stripInvisible(String(ev.text)) : undefined, capturedOn: isIsoDate(ev.capturedOn) ? ev.capturedOn : undefined });
}
function guardCapacity(tx) {
  if (JSON.stringify(tx.list("rrChain")).length > MAX_CHAIN_JSON) throw new RrError("chain_full", "Proof storage is full. Download a backup and delete old proof files.");
}
const addChain = async (tx, caseId, draft, now, tz) => {
  const existing = tx.list("rrChain").filter((r) => r.caseId === caseId);
  const rec = await appendRecord(existing, { caseId, tz, ...draft }, { now });
  tx.add("rrChain", rec, { check: (n) => { if (n >= RECORD_LIMITS.rrChain) throw new RrError("chain_full", "Proof storage is full. Download a backup and delete old proof files."); } });
  return rec;
};

/** Iptali kaydeder: dosya (yoksa), iptal kaydi, kanitlar, SF karari "cancel" TEK atomik yazmada. -> { caseId } */
export async function recordCancellation(store, input, { now = nowIso } = {}) {
  // subKey SF karar kaydinin id'si olur (yedekte ID_RE ile dogrulanir): gecersiz anahtar (URL'den gelebilir) yazilmaz (guvenlik cilasi 10).
  if (!ID_RE.test(String(input.subKey ?? "")) || String(input.subKey).length > 200) throw new RrError("bad_key");
  const name = String(input.name ?? "").trim();
  if (!name || name.length > T.name) throw new RrError("bad_name");
  if (String(input.descriptor ?? "").length > T.descriptor) throw new RrError("bad_descriptor");
  if (!INTERVAL_LIST.includes(input.interval)) throw new RrError("bad_interval");
  if (!Number.isInteger(input.amountMinor) || input.amountMinor < 0 || input.amountMinor > MAX_AMOUNT_MINOR) throw new RrError("bad_amount");
  if (!/^[A-Z]{3}$/.test(String(input.currency))) throw new RrError("bad_currency");
  if (!CHANNELS.includes(input.channel)) throw new RrError("bad_channel");
  for (const k of ["confirmationNumber", "agentName"]) if (String(input[k] ?? "").length > T[k]) throw new RrError("bad_" + k);
  const at = Date.parse(input.cancelledAt);
  if (!Number.isFinite(at)) throw new RrError("bad_date");
  if (at > Date.parse(now())) throw new RrError("future", "Cancellation date can't be in the future");
  for (const k of ["lastChargeDate", "nextRenewalDate", "trialEndDate", "accessUntil"]) if (input[k] && !isIsoDate(input[k])) throw new RrError("bad_date");
  const card = checkCardLast4(input.cardLast4);
  if (!card.ok) throw new RrError(card.code, card.code === "full_number" ? "Enter only the last 4 digits" : "Enter the last 4 digits only");
  const evidence = (input.evidence ?? []).map(checkEvidence);
  const tz = input.tz || deviceTz();
  const billedBy = BILLED_BY.includes(input.billedBy) ? input.billedBy : "direct";
  return store.transactMany(["rrCases", "rrChain", "decisions"], async (tx) => {
    const t = now();
    const fields = drop({ name: clean(name, T.name), amountMinor: input.amountMinor, currency: input.currency, interval: input.interval, billedBy, descriptor: input.descriptor ? clean(input.descriptor, T.descriptor) : undefined, cardLast4: card.value || undefined,
      lastChargeDate: input.lastChargeDate, nextRenewalDate: input.nextRenewalDate, trialEndDate: input.trialEndDate });
    let c = tx.list("rrCases").find((x) => x.subKey === input.subKey);
    if (c) c = tx.update("rrCases", c.id, { ...fields, resolved: false, updatedAt: t });
    else c = tx.add("rrCases", { subKey: String(input.subKey), ...fields, resolved: false, source: input.source === "sample" ? "sample" : "sf" }, { check: (n) => { if (n >= RECORD_LIMITS.rrCases) throw new RrError("too_many_cases"); } });
    await addChain(tx, c.id, drop({ kind: "cancellation", recordedAt: t, cancelledAt: input.cancelledAt, channel: input.channel, confirmationNumber: input.confirmationNumber ? clean(input.confirmationNumber, T.confirmationNumber) : undefined,
      agentName: input.agentName ? clean(input.agentName, T.agentName) : undefined, accessUntil: input.accessUntil || undefined, noConfirmation: input.noConfirmation === true }), () => t, tz);
    for (const ev of evidence) await addChain(tx, c.id, { ...ev, recordedAt: t }, () => t, tz);
    guardCapacity(tx);
    const d = tx.list("decisions").find((x) => x.id === input.subKey);
    if (d) { if (d.decision !== "cancel") tx.update("decisions", d.id, { decision: "cancel" }); }
    else tx.add("decisions", { decision: "cancel", cancelBy: "" }, { id: input.subKey });
    return { caseId: c.id };
  });
}

async function appendMany(store, caseId, drafts, { now = nowIso } = {}) {
  return store.transactMany(["rrCases", "rrChain"], async (tx) => {
    const c = tx.get("rrCases", caseId);
    if (!c) throw new RrError("case_missing");
    const canc = latestCancellationOf(tx.list("rrChain").filter((r) => r.caseId === caseId));
    const tz = canc?.tz || deviceTz();
    const out = [];
    for (const d of drafts) out.push(await addChain(tx, caseId, { recordedAt: now(), ...d }, now, tz));
    guardCapacity(tx);
    return out;
  });
}
export async function addEvidence(store, caseId, ev, opts) { return (await appendMany(store, caseId, [checkEvidence(ev)], opts))[0]; }

/** Cekim ya da iade ekler (elle ya da ekstreden). inputs: tek nesne ya da dizi. */
export async function addCharges(store, caseId, inputs, opts) {
  const list = (Array.isArray(inputs) ? inputs : [inputs]).map((i) => {
    if (!isIsoDate(i.date)) throw new RrError("bad_date");
    if (!Number.isInteger(i.amountMinor) || i.amountMinor <= 0 || i.amountMinor > MAX_AMOUNT_MINOR) throw new RrError("bad_amount");
    if (!/^[A-Z]{3}$/.test(String(i.currency))) throw new RrError("bad_currency");
    return drop({ kind: i.kind === "refund" ? "refund" : "charge", date: i.date, amountMinor: i.amountMinor, currency: i.currency, descriptor: i.descriptor ? clean(i.descriptor, T.descriptor) : undefined, refundOfSeq: Number.isInteger(i.refundOfSeq) ? i.refundOfSeq : undefined, txnId: i.txnId, source: i.source === "statement" ? "statement" : "manual" });
  });
  return appendMany(store, caseId, list, opts);
}
export const addCharge = async (store, caseId, input, opts) => (await addCharges(store, caseId, [input], opts))[0];

/** Kaydi iptal eder (silmez): hedef zincirde kalir, "void" kaydi targetSeq + gerekce tasir (D3). */
export async function voidRecord(store, caseId, { targetSeq, reason }, opts) {
  const r = clean(reason, T.reason);
  if (!Number.isInteger(targetSeq)) throw new RrError("bad_target");
  return (await appendMany(store, caseId, [drop({ kind: "void", targetSeq, reason: r || "-" })], opts))[0];
}

const patchCase = (store, caseId, fn) => store.transactMany(["rrCases"], (tx) => {
  const c = tx.get("rrCases", caseId);
  if (!c) throw new RrError("case_missing");
  tx.update("rrCases", caseId, fn(c));
});
export const setCheckAnswer = (store, caseId, answer, forCheckDate, { now = nowIso } = {}) => patchCase(store, caseId, () => ({ checkAnswer: { answeredAt: now(), answer, forCheckDate } }));
export const markResolved = (store, caseId, resolved = true) => patchCase(store, caseId, () => ({ resolved }));
/** "Edit details": yalniz anlik kopya alanlari (zincir degismez). */
export function updateCaseDetails(store, caseId, patch) {
  const f = {};
  if (patch.name !== undefined) { const n = clean(patch.name, T.name); if (!n) throw new RrError("bad_name"); f.name = n; }
  if (patch.amountMinor !== undefined) { if (!Number.isInteger(patch.amountMinor) || patch.amountMinor < 0 || patch.amountMinor > MAX_AMOUNT_MINOR) throw new RrError("bad_amount"); f.amountMinor = patch.amountMinor; }
  if (patch.billedBy !== undefined) { if (!BILLED_BY.includes(patch.billedBy)) throw new RrError("bad_billed"); f.billedBy = patch.billedBy; }
  if (patch.descriptor !== undefined) f.descriptor = clean(patch.descriptor, T.descriptor);
  if (patch.cardLast4 !== undefined) { const c = checkCardLast4(patch.cardLast4); if (!c.ok) throw new RrError(c.code); f.cardLast4 = c.value; }
  for (const k of ["lastChargeDate", "nextRenewalDate", "trialEndDate"]) if (patch[k] !== undefined) { if (patch[k] && !isIsoDate(patch[k])) throw new RrError("bad_date"); f[k] = patch[k]; }
  return patchCase(store, caseId, () => f);
}
export async function saveNote(store, caseId, text) {
  const t = stripInvisible(String(text ?? "")).slice(0, T.note);
  return store.transactMany(["rrNotes"], (tx) => {
    const n = tx.list("rrNotes").find((x) => x.caseId === caseId);
    if (n) tx.update("rrNotes", n.id, { text: t }); else tx.add("rrNotes", { caseId, text: t });
  });
}
export async function recordDispute(store, caseId, rec) {
  return store.transactMany(["rrDisputes"], (tx) => tx.add("rrDisputes", { caseId, ...rec }, { check: (n) => { if (n >= RECORD_LIMITS.rrDisputes) throw new RrError("too_many_disputes"); } }));
}
/** rrPrefs (ayri koleksiyon; sanitizePrefs'e girmez). */
export async function saveRrPrefs(store, patch) {
  return store.transactMany(["rrPrefs"], (tx) => {
    const cur = tx.list("rrPrefs")[0];
    const next = { ...DEFAULT_PREFS_RR, ...(cur ?? {}) };
    if (patch.checkGraceDays !== undefined) next.checkGraceDays = Math.min(7, Math.max(1, Math.round(Number(patch.checkGraceDays)) || 3));
    if (patch.signerName !== undefined) next.signerName = clean(patch.signerName, T.name);
    if (cur) tx.update("rrPrefs", "rrPrefs", next); else tx.add("rrPrefs", next, { id: "rrPrefs" });
  });
}

/** Dosyayi siler: rrCases, rrChain, rrDisputes, rrNotes kayitlari (SF karari ve ekstre DEGISMEZ). Dosya baytlari hemen silinmez (yetim supurme 10 dk). */
export async function deleteCase(store, caseId) {
  return store.transactMany(["rrCases", "rrChain", "rrDisputes", "rrNotes"], (tx) => {
    tx.remove("rrCases", caseId);
    for (const r of tx.list("rrChain")) if (r.caseId === caseId) tx.remove("rrChain", r.id);
    for (const r of tx.list("rrDisputes")) if (r.caseId === caseId) tx.remove("rrDisputes", r.id);
    for (const r of tx.list("rrNotes")) if (r.caseId === caseId) tx.remove("rrNotes", r.id);
  });
}
