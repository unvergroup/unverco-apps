// Veri islemleri (DOM yok): durum yukleme + tespit, karar, ice aktarma, elle ekleme, ornek veri, yedek geri yukleme.
import { addDays, diffDays } from "../../core/dates.js";
import { parseBackup, BackupError, b64ToBytes } from "../../core/backup.js";
import { newRecordId } from "../../core/store.js";
import { sha256Hex } from "../../core/sha256.js";
import { verifyChain } from "../refund/chain.js";
import { fileMatchesMime, MAX_TOTAL_BYTES } from "../refund/proof-store.js";
import { stripInvisible } from "../../core/sanitize.js";
import { detectSubscriptions, summarize, monthlyOf, yearlyOf, rollForward, upcoming } from "./engine.js";
import { dedupeRows, importCsv } from "./csv.js";
import { sampleCsv, SAMPLE_DECISIONS } from "./sample.js";
import { DEFAULT_PREFS, DECISIONS, INTERVAL_LIST, MAX_AMOUNT_MINOR, SchemaError, sanitizeBackupData, sanitizePrefs } from "./schema.js";

let memo = { sig: "", out: null };

// 1.0.0 -> 1.1.0 anahtar gecisi: 1.0.0 satici anahtari yalniz ASCII harf tutuyordu ("Spotify AB" -> spotifyab, "Société" -> socit...).
// Karar ve "Not a subscription" kayitlarinin id'si o anahtardir. Tespit, eski anahtari TEK yeni gruba giden kayitlar icin haritayi verir
// (legacyOwner); kayit yeni anahtara tasinir (alanlar ayni, yalniz id). Yeni anahtarda kayit zaten varsa yeni korunur, eski silinir.
// Okuma yolunda calisir: yedekten geri yuklenen 1.0.0 verisi de ilk okumada gecer. Tasinacak kayit yoksa hicbir sey yazilmaz.
const ownerOf = (owner, id) => (Object.hasOwn(owner, id) ? owner[id] : "");
const needsMove = (owner, list) => list.some((r) => ownerOf(owner, r.id));
// Iki eski anahtar ayni yeni anahtara giderse (denetim bulgusu, 2 Ara 2026) ikinci karar sessizce dusmez: iki kayitta da updatedAt varsa
// en son guncellenen, yoksa daha kisitlayici karar (cancel > review > keep) kazanir; kazananda son iptal tarihi yoksa digerininki alinir.
const RANK = { cancel: 3, review: 2, keep: 1 };
export function pickLegacy(a, b) {
  const ta = Number(a.updatedAt), tb = Number(b.updatedAt);
  let win = a, lose = b;
  if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) { if (tb > ta) { win = b; lose = a; } }
  else if ((RANK[b.decision] ?? 0) > (RANK[a.decision] ?? 0)) { win = b; lose = a; }
  return !win.cancelBy && lose.cancelBy ? { ...win, cancelBy: lose.cancelBy } : win;
}
export function moveIds(owner) {
  return (list) => {
    const have = new Set(list.filter((r) => !ownerOf(owner, r.id)).map((r) => r.id));
    const out = [], moved = new Map(); // yeni anahtar -> out icindeki sira
    for (const r of list) {
      const to = ownerOf(owner, r.id);
      if (!to) { out.push(r); continue; }
      if (have.has(to)) continue; // yeni anahtarda kayit var: yeni korunur
      if (moved.has(to)) { const i = moved.get(to); out[i] = { ...pickLegacy(out[i], r), id: to }; continue; }
      moved.set(to, out.length); out.push({ ...r, id: to });
    }
    return { list: out, result: null };
  };
}
export async function migrateLegacyKeys(store, owner, { decisions, ignored } = {}) {
  let moved = false;
  if (!decisions || needsMove(owner, decisions)) { await store.transact("decisions", moveIds(owner)); moved = true; }
  if (!ignored || needsMove(owner, ignored)) { await store.transact("ignored", moveIds(owner)); moved = true; }
  return moved;
}

/** Tum durum: ham kayitlar + tespit + elle eklenenler + kararlar uygulanmis abonelik listesi + toplamlar. */
export async function loadState(store, today, migrated = false) {
  const [txns, decisions, manual, ignored, prefsList] = await Promise.all(["txns", "decisions", "manual", "ignored", "prefs"].map((n) => store.list(n)));
  const prefs = sanitizePrefs(prefsList[0] ?? {});
  const decisionMap = {}, cancelBy = {};
  for (const d of decisions) { if (d.decision) decisionMap[d.id] = d.decision; if (d.cancelBy) cancelBy[d.id] = d.cancelBy; }
  const ignoredSet = new Set(ignored.map((x) => x.id));
  const sig = `${txns.length}:${txns[0]?.id ?? ""}:${txns[txns.length - 1]?.id ?? ""}:${[...ignoredSet].sort().join(",")}:${today}`;
  if (memo.sig !== sig) memo = { sig, out: detectSubscriptions(txns, { ignored: ignoredSet, today }) };
  const detected = memo.out;
  const owner = detected.legacyOwner ?? {};
  if (!migrated && (needsMove(owner, decisions) || needsMove(owner, ignored))) {
    await migrateLegacyKeys(store, owner, { decisions, ignored });
    return loadState(store, today, true);
  }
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

/** Yedekten geri yukleme: ONCE HEPSI dogrulanir (sagsama toplami, her zincir, her dosyanin SHA-256'si + sihirli bayti, atif butunlugu); sonra dosyalar, sonra kayitlar yazilir.
 *  Dogrulama basarisizsa mevcut veri ve dosya deposu degismez. Yalniz atifli dosyalar yazilir. Yedegin missingFiles listesindeki eksik dosya
 *  kabul edilir (kanit "file missing" gorunur); listede olmayan eksik dosya reddedilir. Dosya deposu olmayan cihazda kayitlar alinir,
 *  dosyalar yazilamaz (filesDropped; sonraki yedekte missingFiles olur). Karar 14f.
 *  -> { records, missingFiles: [sha], filesDropped } */
export async function restoreBackupText(store, text, appId, now = new Date(), { proofStore } = {}) {
  const parsed = parseBackup(text, { appId, schemaVersion: store.schemaVersion });
  const data = sanitizeBackupData(parsed.data);
  for (const k of Object.keys(data)) if (!(k in parsed.data)) delete data[k]; // yedekte olmayan koleksiyon eklenmez (sayilar yedekle birebir)
  if (data.prefs && data.prefs[0]) data.prefs = [{ ...data.prefs[0], id: "prefs", lastBackupAt: now.toISOString() }];
  const { decoded, missing } = await verifyRrBackup(data, parsed.files, parsed.missingFiles);
  if (proofStore) for (const [sha, f] of decoded) await proofStore.putVerified(sha, f.bytes, f.mime);
  await store.importAll(data, { schemaVersion: parsed.schemaVersion });
  const dropped = proofStore ? [] : [...decoded.keys()];
  return { records: Object.values(data).reduce((n, l) => n + l.length, 0), missingFiles: [...missing, ...dropped].sort(), filesDropped: dropped.length };
}
/** Geriye uyumlu: kayit sayisini doner. */
export async function restoreFromText(store, text, appId, now = new Date(), opts = {}) { return (await restoreBackupText(store, text, appId, now, opts)).records; }

// Dosya bicimi ve boyutu proof-store ile ayni kural (sihirli bayt <-> mime; toplam 40 MB).
async function verifyRrBackup(data, files, missingFiles = []) {
  const chain = data.rrChain ?? [];
  const byCase = new Map();
  for (const r of chain) byCase.set(r.caseId, [...(byCase.get(r.caseId) ?? []), r]);
  for (const list of byCase.values()) if (!(await verifyChain(list.sort((a, b) => a.seq - b.seq))).ok) throw new BackupError("chain", "A proof file in this backup does not match its fingerprints.");
  const wanted = new Set(chain.map((r) => r.storedSha256).filter(Boolean));
  const decoded = new Map();
  let total = 0;
  for (const [sha, f] of Object.entries(files ?? {})) {
    if (!/^[0-9a-f]{64}$/.test(sha) || !f || typeof f.b64 !== "string" || typeof f.mime !== "string") throw new BackupError("files", "A proof file in this backup is damaged.");
    if (!wanted.has(sha)) continue; // atifsiz dosya yazilmaz
    let bytes;
    try { bytes = b64ToBytes(f.b64); } catch { throw new BackupError("files", "A proof file in this backup is damaged."); }
    if ((await sha256Hex(bytes)) !== sha) throw new BackupError("files", "A proof file in this backup is damaged.");
    if (!fileMatchesMime(bytes, f.mime)) throw new BackupError("files", "A proof file in this backup is not a supported file.");
    total += bytes.length;
    if (total > MAX_TOTAL_BYTES) throw new BackupError("files", "The proof files in this backup are larger than the app can store.");
    decoded.set(sha, { bytes, mime: f.mime });
  }
  const listed = new Set(missingFiles);
  const missing = new Set();
  for (const sha of wanted) {
    if (decoded.has(sha)) continue;
    if (!listed.has(sha)) throw new BackupError("files", "A proof file in this backup is missing.");
    missing.add(sha);
  }
  return { decoded, missing: [...missing] };
}

export const daysUntil = (today, iso) => (iso ? diffDays(today, iso) : null);
