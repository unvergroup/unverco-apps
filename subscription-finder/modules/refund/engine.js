// Refund Ready: SAF hesap (DOM yok, depo yok): ilk cekimsiz gun, kontrol gunu, cekim sinifi, durum, ekstreden aday (spec §8).
// Tarihler "YYYY-MM-DD" metni; hesap UTC takvimidir (cihaz saat dilimine bagli degildir). SF'nin rollForward / nextAfter'i KULLANILMAZ:
// onlar adim adim ilerler (01-31 -> 02-28 -> 03-28); burada her adim CAPA gunden hesaplanir (01-31 -> 02-28 -> 03-31).
import { addDays, addMonths, diffDays, isIsoDate } from "../../core/dates.js";

export const DEFAULT_GRACE_DAYS = 3;
const STEP = { weekly: (a, k) => addDays(a, 7 * k), biweekly: (a, k) => addDays(a, 14 * k), monthly: (a, k) => addMonths(a, k), quarterly: (a, k) => addMonths(a, 3 * k), yearly: (a, k) => addMonths(a, 12 * k) };

export function cycleDate(anchor, interval, k) {
  const f = STEP[interval];
  if (!f) throw new RangeError(`Bad interval: ${interval}`);
  return f(anchor, k);
}

/** { date, source } ya da null. source: "accessUntil" | "trialEnd" | "renewal" | "cycle". */
export function firstNoChargeInfo({ interval, lastChargeDate, nextRenewalDate, trialEndDate, accessUntil, cancelledOn }) {
  if (!isIsoDate(cancelledOn)) return null;
  if (isIsoDate(accessUntil)) return { date: accessUntil, source: "accessUntil" };
  if (isIsoDate(trialEndDate) && trialEndDate >= cancelledOn) return { date: trialEndDate, source: "trialEnd" };
  if (isIsoDate(nextRenewalDate) && nextRenewalDate >= cancelledOn) return { date: nextRenewalDate, source: "renewal" };
  if (isIsoDate(lastChargeDate) && STEP[interval]) {
    for (let k = 1; k < 5000; k++) { const d = cycleDate(lastChargeDate, interval, k); if (d > cancelledOn) return { date: d, source: "cycle" }; }
  }
  return null;
}
export const firstNoChargeDate = (o) => firstNoChargeInfo(o)?.date ?? null;
export const checkDate = (firstNoCharge, graceDays = DEFAULT_GRACE_DAYS) => (isIsoDate(firstNoCharge) ? addDays(firstNoCharge, graceDays) : null);

/** Kayitli saat dilimindeki YEREL gun (cihaz saat dilimi degil). */
export function cancelLocalDay(iso, tz) {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms)); }
  catch { return new Date(ms).toISOString().slice(0, 10); }
}

/** c = iptal yerel gunu, f = ilk cekimsiz gun (null olabilir). */
export function classifyCharge(date, c, f) {
  if (date < c) return "before";
  if (date === c) return "same_day";
  if (f && date >= addDays(f, -1)) return "unexpected";
  return "after_review";
}

const sign = (ch) => (ch.kind === "refund" ? -1 : 1);
export function netByCurrency(charges) {
  const out = {};
  for (const ch of charges) out[ch.currency] = (out[ch.currency] ?? 0) + sign(ch) * ch.amountMinor;
  return out;
}
export function unexpectedNet(charges) {
  const out = {};
  const bySeq = new Map(charges.filter((c) => c.seq !== undefined).map((c) => [c.seq, c]));
  for (const ch of charges) {
    let counts = ch.cls === "unexpected";
    if (ch.kind === "refund" && ch.refundOfSeq !== undefined && bySeq.has(ch.refundOfSeq)) counts = bySeq.get(ch.refundOfSeq).cls === "unexpected";
    if (counts) out[ch.currency] = (out[ch.currency] ?? 0) + sign(ch) * ch.amountMinor;
  }
  return out;
}
export const isFullyRefunded = (charges) => charges.some((c) => c.kind === "charge" && c.cls === "unexpected") && Object.values(unexpectedNet(charges)).every((n) => n <= 0);

/** watching | check_due | charged_again | clear | resolved (spec §8.2). */
export function caseStatus({ resolved, checkAnswer, checkDate: cd, today, charges = [] }) {
  if (resolved) return "resolved";
  if (Object.values(unexpectedNet(charges)).some((n) => n > 0)) return "charged_again";
  if (!cd) return "watching";
  if (checkAnswer && checkAnswer.answer === "no_charge" && checkAnswer.forCheckDate === cd) return "clear";
  return today >= cd ? "check_due" : "watching";
}

/** Zincir (seq sirali) -> en son EKLENEN iptal kaydi (tarihine bakilmaz). */
export const latestCancellation = (chain) => chain.filter((r) => r.kind === "cancellation").sort((a, b) => b.seq - a.seq)[0] ?? null;

/** Dosyanin tum turetilmis gorunumu: iptal gunu, ilk cekimsiz gun, kontrol gunu, siniflanmis cekimler, durum. Saklanmaz. */
export function deriveCase(caseRec, chain, { today, graceDays = DEFAULT_GRACE_DAYS } = {}) {
  const sorted = [...chain].sort((a, b) => a.seq - b.seq);
  const voided = new Set(sorted.filter((r) => r.kind === "void").map((r) => r.targetSeq));
  const live = sorted.filter((r) => !voided.has(r.seq));
  const canc = latestCancellation(live);
  const cancelledOn = canc ? cancelLocalDay(canc.cancelledAt, canc.tz) : null;
  const info = canc ? firstNoChargeInfo({ interval: caseRec.interval, lastChargeDate: caseRec.lastChargeDate, nextRenewalDate: caseRec.nextRenewalDate, trialEndDate: caseRec.trialEndDate, accessUntil: canc.accessUntil || undefined, cancelledOn }) : null;
  const first = info?.date ?? null;
  const check = checkDate(first, graceDays);
  const charges = live.filter((r) => r.kind === "charge" || r.kind === "refund").map((r) => ({ ...r, cls: cancelledOn ? classifyCharge(r.date, cancelledOn, first) : "before" }));
  const status = caseStatus({ resolved: caseRec.resolved, checkAnswer: caseRec.checkAnswer, checkDate: check, today, charges });
  return { cancellation: canc, cancelledOn, firstNoCharge: first, firstNoChargeSource: info?.source ?? null, checkDate: check, charges, status, unexpected: unexpectedNet(charges), fullyRefunded: isFullyRefunded(charges), noCheckDay: !check };
}

// ---- Ekstreden aday cekim (§8.4) ----
export const isLinked = (sub) => Boolean(sub && sub.key);
export const hasStatementBox = (caseRec) => !String(caseRec.subKey).startsWith("m:");
/** sub.charges [{date, amountMinor, id}] icinden: iptal yerel gunune esit ya da sonra, hicbir rrChain txnId'sinde olmayan cekimler. */
export function findCandidates({ sub, chain }) {
  if (!sub || String(sub.key).startsWith("m:")) return [];
  const canc = latestCancellation(chain.filter((r) => r.kind === "cancellation"));
  if (!canc) return [];
  const c = cancelLocalDay(canc.cancelledAt, canc.tz);
  const taken = new Set(chain.filter((r) => r.txnId).map((r) => r.txnId));
  return (sub.charges ?? []).filter((x) => x.date >= c && x.id && !taken.has(x.id));
}
export const suggestMarkClear = ({ dataEnd, checkDate: cd, candidates }) => Boolean(dataEnd && cd && dataEnd >= cd && candidates.length === 0);
export const candidateCurrencyNote = ({ caseCurrency, appCurrency }) => (caseCurrency === appCurrency ? null : { code: "currency_mismatch", appCurrency, caseCurrency });
export function chargeDraftFromCandidate(cand, caseRec, appCurrency) {
  return { date: cand.date, amountMinor: cand.amountMinor, currency: caseRec.currency, txnId: cand.id, source: "statement", needsDialog: caseRec.currency !== appCurrency };
}
export const daysBetween = (a, b) => diffDays(a, b);
