// Veri islemleri (DOM yok): durum yukleme + tespit, karar, ice aktarma, elle ekleme, ornek veri, yedek geri yukleme.
import { addDays, diffDays } from "../../core/dates.js";
import { parseBackup } from "../../core/backup.js";
import { newRecordId } from "../../core/store.js";
import { stripInvisible } from "../../core/sanitize.js";
import { detectSubscriptions, summarize, monthlyOf, yearlyOf, rollForward, upcoming } from "./engine.js";
import { dedupeRows, importCsv } from "./csv.js";
import { sampleCsv, SAMPLE_DECISIONS } from "./sample.js";
import { DEFAULT_PREFS, DECISIONS, INTERVAL_LIST, MAX_AMOUNT_MINOR, SchemaError, sanitizeBackupData, sanitizePrefs } from "./schema.js";

let memo = { sig: "", out: null };

/** Tum durum: ham kayitlar + tespit + elle eklenenler + kararlar uygulanmis abonelik listesi + toplamlar. */
export async function loadState(store, today) {
  const [txns, decisions, manual, ignored, prefsList] = await Promise.all(["txns", "decisions", "manual", "ignored", "prefs"].map((n) => store.list(n)));
  const prefs = sanitizePrefs(prefsList[0] ?? {});
  const decisionMap = {}, cancelBy = {};
  for (const d of decisions) { if (d.decision) decisionMap[d.id] = d.decision; if (d.cancelBy) cancelBy[d.id] = d.cancelBy; }
  const ignoredSet = new Set(ignored.map((x) => x.id));
  const sig = `${txns.length}:${txns[0]?.id ?? ""}:${txns[txns.length - 1]?.id ?? ""}:${[...ignoredSet].sort().join(",")}:${today}`;
  if (memo.sig !== sig) memo = { sig, out: detectSubscriptions(txns, { ignored: ignoredSet, today }) };
  const detected = memo.out;
  const manualSubs = manual.map((m) => {
    const next = m.nextDate ? rollForward(m.nextDate, m.interval, today) : "";
    return { key: `m:${m.id}`, id: m.id, name: m.name, interval: m.interval, amountMinor: m.amountMinor, yearlyMinor: yearlyOf(m.amountMinor, m.interval), monthlyMinor: monthlyOf(m.amountMinor, m.interval),
      firstDate: "", lastDate: "", nextDate: next, count: 0, confidence: "manual", flags: {}, charges: [], extra: [], lapsed: false, source: "manual", note: m.note || "" };
  });
  const subs = [...detected.subs, ...manualSubs].sort((a, b) => (a.lapsed === b.lapsed ? b.yearlyMinor - a.yearlyMinor : a.lapsed ? 1 : -1) || (a.name < b.name ? -1 : 1))
    .map((s) => ({ ...s, decision: decisionMap[s.key] ?? "", cancelBy: cancelBy[s.key] ?? "" }));
  const ignoredList = ignored.map((x) => ({ key: x.id, name: x.name }));
  return { prefs, txns, subs, decisions: decisionMap, ignored: ignoredList, dataEnd: detected.dataEnd, summary: summarize(subs, decisionMap), hasData: txns.length > 0 || manual.length > 0, hasTxns: txns.length > 0, today, upcoming: upcoming(subs, today, 30) };
}

export async function ensureSeed(store, patch = {}) {
  await store.transact("prefs", (list) => ({ list: list.length ? list : [{ ...DEFAULT_PREFS, ...patch }], result: null }));
}
export async function savePrefs(store, patch) {
  await store.transact("prefs", (list) => ({ list: [sanitizePrefs({ ...(list[0] ?? DEFAULT_PREFS), ...patch })], result: null }));
}

export async function setDecision(store, key, decision, cancelBy) {
  if (decision && !DECISIONS.includes(decision)) throw new SchemaError("bad_decision", "Bad decision.");
  await store.transact("decisions", (list) => {
    const i = list.findIndex((d) => d.id === key);
    const prev = i >= 0 ? list[i] : { id: key, decision: "", cancelBy: "" };
    const next = { ...prev, decision: decision === undefined ? prev.decision : decision, cancelBy: cancelBy === undefined ? prev.cancelBy : cancelBy };
    const rest = list.filter((d) => d.id !== key);
    if (next.decision || next.cancelBy) rest.push(next);
    return { list: rest, result: null };
  });
}

export async function markNotSubscription(store, key, name) {
  await store.transact("ignored", (list) => ({ list: list.some((x) => x.id === key) ? list : [...list, { id: key, name: stripInvisible(String(name)).slice(0, 80) }], result: null }));
}
export async function unhide(store, key) { await store.transact("ignored", (list) => ({ list: list.filter((x) => x.id !== key), result: null })); }

/** Ice aktarilan harcama satirlarini (mukerrerler atilarak) ekler. -> { added, duplicates } */
export async function addTransactions(store, rows) {
  const batch = `b${Date.now().toString(36)}`;
  return store.transact("txns", (list) => {
    const { fresh, duplicates } = dedupeRows(list, rows);
    const recs = fresh.map((r) => ({ id: newRecordId(), date: r.date, desc: stripInvisible(r.desc).slice(0, 200), amountMinor: r.amountMinor, batch }));
    return { list: [...list, ...recs], result: { added: recs.length, duplicates } };
  });
}

function checkManual(f) {
  const name = stripInvisible(String(f.name ?? "")).trim().slice(0, 80);
  if (!name) throw new SchemaError("name", "Name is required.");
  if (!Number.isInteger(f.amountMinor) || f.amountMinor <= 0 || f.amountMinor > MAX_AMOUNT_MINOR) throw new SchemaError("amount", "Enter an amount above zero.");
  if (!INTERVAL_LIST.includes(f.interval)) throw new SchemaError("interval", "Pick how often it renews.");
  return { name, amountMinor: f.amountMinor, interval: f.interval, nextDate: f.nextDate || "", note: stripInvisible(String(f.note ?? "")).slice(0, 200) };
}
export async function addManual(store, f) {
  const rec = { id: newRecordId(), ...checkManual(f) };
  await store.transact("manual", (list) => ({ list: [...list, rec], result: null }));
  return rec;
}
export async function updateManual(store, id, f) {
  const v = checkManual(f);
  await store.transact("manual", (list) => ({ list: list.map((m) => (m.id === id ? { ...m, ...v } : m)), result: null }));
}
export async function removeManual(store, id) {
  await store.transact("manual", (list) => ({ list: list.filter((m) => m.id !== id), result: null }));
  await store.transact("decisions", (list) => ({ list: list.filter((d) => d.id !== `m:${id}`), result: null }));
}

/** Ornek veri: 3 aylik uydurma ekstre (dune kadar) + hazir kararlar. */
export async function loadSample(store, today) {
  const r = importCsv(sampleCsv(addDays(today, -1)));
  const res = await addTransactions(store, r.rows);
  for (const [k, v] of Object.entries(SAMPLE_DECISIONS)) await setDecision(store, k, v);
  await savePrefs(store, { sampleLoaded: true });
  return res;
}
/** Ornek veriyi kaldirir: ekstre + kararlar silinir (kendi verisi yoksa). */
export async function removeSampleData(store) {
  await store.transact("txns", () => ({ list: [], result: null }));
  await store.transact("decisions", () => ({ list: [], result: null }));
  await savePrefs(store, { sampleLoaded: false });
}

/** Yedekten geri yukleme: dogrulama basarisizsa mevcut veri degismez. */
export async function restoreFromText(store, text, appId, now = new Date()) {
  const parsed = parseBackup(text, { appId, schemaVersion: store.schemaVersion });
  const data = sanitizeBackupData(parsed.data);
  data.prefs = [{ ...(data.prefs[0] ?? DEFAULT_PREFS), id: "prefs", lastBackupAt: now.toISOString() }];
  await store.importAll(data, { schemaVersion: parsed.schemaVersion });
  return Object.values(data).reduce((n, l) => n + l.length, 0);
}

export const daysUntil = (today, iso) => (iso ? diffDays(today, iso) : null);
