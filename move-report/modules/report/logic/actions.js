// Veri degistiren islemler (depo + fotograf deposu). Rapor degisiklikleri deponun tek kilidinde okunup yazilir (transact): iki sekme ayni raporu bozmaz.
import { cleanText, newReport, photoIdsOf } from "./model.js";
import { LIMITS, METER_BY_ID } from "./constants.js";
import { sampleData, SAMPLE_PHOTOS } from "./sample.js";
import { defaultPaperFor, LANGS } from "../../../core/i18n.js";

export const DEFAULT_PREFS = Object.freeze({ id: "prefs", theme: "dark", paper: "", stamp: false, lastBackupAt: "", sampleOffered: false, lang: "", units: "" }); // lang / units / paper: "" = henuz secilmedi (cihaz dili / dil varsayilani)
export const PAPER_IDS = Object.freeze(["letter", "a4"]);

/** Etkin PDF kagidi: kayitli secim (1.0'dan gelen acik "letter" dahil) korunur; secim yoksa dilin varsayilani (en -> letter, digerleri -> a4). */
export const paperFor = (prefs, lang) => (PAPER_IDS.includes(prefs?.paper) ? prefs.paper : defaultPaperFor(lang));

/** Acilis dili (state: loadState ciktisi, device: cihaz dili). Kayitli secim her zaman onceliklidir. Kayit yoksa ve diskte veri (mulk / rapor) varsa
 * bu 1.0.x kullanicisidir: 1.0 yalniz Ingilizceydi, guncellemeden sonra arayuz sessizce cihaz diline GECMEZ -> "en". Cihaz dili yalniz ilk kez acan yeni kullanicida. */
export const initialLang = (state, device) => {
  if (LANGS.includes(state?.prefs?.lang)) return state.prefs.lang;
  const hasData = (state?.properties?.length ?? 0) > 0 || (state?.reports?.length ?? 0) > 0;
  return hasData ? "en" : (LANGS.includes(device) ? device : "en");
};

export async function loadState(store) {
  const [properties, reports, prefs] = await Promise.all(["properties", "reports", "prefs"].map((n) => store.list(n)));
  return {
    properties: [...properties].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))),
    reports: [...reports].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt))),
    prefs: { ...DEFAULT_PREFS, ...(prefs[0] ?? {}) },
  };
}

export async function savePrefs(store, patch) {
  return store.transactMany(["prefs"], (tx) => {
    const cur = tx.list("prefs")[0];
    const next = { ...DEFAULT_PREFS, ...(cur ?? {}), ...patch, id: "prefs" };
    return cur ? tx.update("prefs", cur.id, next) : tx.add("prefs", next);
  });
}

export class ValidationError extends Error {
  constructor(code, message) { super(message); this.name = "ValidationError"; this.code = code; }
}

export async function addProperty(store, { name, address = "", unit = "" }, { check } = {}) {
  const clean = cleanText(name, LIMITS.name);
  if (!clean) throw new ValidationError("name_required", "Enter a name for the property.");
  return store.add("properties", { name: clean, address: cleanText(address, LIMITS.address), unit: cleanText(unit, 12) }, { check });
}
export async function updateProperty(store, id, { name, address = "", unit = "" }) {
  const clean = cleanText(name, LIMITS.name);
  if (!clean) throw new ValidationError("name_required", "Enter a name for the property.");
  return store.update("properties", id, { name: clean, address: cleanText(address, LIMITS.address), unit: cleanText(unit, 12) });
}

export async function addReport(store, args, { check } = {}) {
  return store.add("reports", newReport(args), { check });
}

/** Rapor kaydini kilit altinda okuyup degistirir. fn(report) -> yeni rapor (ya da kismi yama). */
export async function mutateReport(store, id, fn) {
  let out = null;
  await store.transact("reports", async (list) => {
    const i = list.findIndex((r) => r.id === id);
    if (i < 0) throw Object.assign(new Error("Report not found."), { code: "not_found" });
    const next = fn(structuredClone(list[i]));
    list[i] = { ...list[i], ...next, id, createdAt: list[i].createdAt, updatedAt: new Date().toISOString() };
    out = list[i];
    return { list, result: null };
  });
  return out;
}

export async function updateReportMeta(store, id, { date, tenant, landlord }) {
  return mutateReport(store, id, () => ({ date, tenant: cleanText(tenant, LIMITS.person), landlord: cleanText(landlord, LIMITS.person) }));
}

export async function setMeterReading(store, reportId, meterId, reading) {
  const clean = String(reading ?? "").replace(/[^0-9.]/g, "").slice(0, LIMITS.reading);
  return mutateReport(store, reportId, (r) => ({ meters: r.meters.map((m) => (m.id === meterId ? { ...m, reading: clean } : m)) }));
}
/** Sayac birimi: yalniz o sayac icin tanimli birimler (elektrik: kWh; gaz: CCF | m3; su: gal | L). Okuma CEVRILMEZ. */
export async function setMeterUnit(store, reportId, meterId, unit) {
  if (!METER_BY_ID[meterId]?.units.includes(unit)) throw new RangeError(`Bad unit for ${meterId}: ${unit}`);
  return mutateReport(store, reportId, (r) => ({ meters: r.meters.map((m) => (m.id === meterId ? { ...m, unit } : m)) }));
}
export async function setKeyCount(store, reportId, keyId, count) {
  const n = Math.max(0, Math.min(LIMITS.count, Math.round(Number(count) || 0)));
  return mutateReport(store, reportId, (r) => ({ keys: r.keys.map((k) => (k.id === keyId ? { ...k, count: n } : k)) }));
}
export async function setSignature(store, reportId, role, sig) {
  return mutateReport(store, reportId, (r) => ({ signatures: { ...r.signatures, [role]: sig } }));
}

export async function deleteReport(store, photos, id) {
  const rep = await store.get("reports", id);
  if (!rep) return false;
  await store.remove("reports", id);
  if (photos.available) await photos.remove(photoIdsOf(rep));
  return true;
}

export async function deleteProperty(store, photos, id) {
  const reps = (await store.list("reports")).filter((r) => r.propertyId === id);
  for (const r of reps) await deleteReport(store, photos, r.id);
  return store.remove("properties", id);
}

export async function clearAll(store, photos) {
  await store.clearAll();
  if (photos.available) await photos.clear();
}

/** Kalem fotograflari silinince depodan da silinir (baska kalem kullanmiyorsa; kimlikler benzersizdir). */
export async function dropPhotos(photos, ids) { if (photos.available && ids.length) await photos.remove(ids); }

const SAMPLE_SOURCE = "sample";
let sampleRunning = false; // ayni anda ikinci yukleme baslamaz (cift dokunus / ikinci cagri: 24 fotograf + iki ornek mulk olusuyordu)

/** Ornek veriyi yukler (t: su anki dil, units: "us" | "metric"). render(photoSpec) -> Promise<{ meta, bytes }> ; signature(name) -> PNG data URL. Zaten yukluyse ya da yukleme suruyorsa hicbir sey yapmaz.
 *  Sira: once TUM fotograflar bellekte cizilir (yavas kisim; sayfa bu sirada yenilenirse diskte hicbir sey kalmaz), sonra fotograflar yazilir, en son kayitlar eklenir; kayit eklenemezse yazilan fotograflar geri alinir. */
export async function loadSample(store, photos, { render, signature, t, units, names }) {
  if (sampleRunning) return false;
  sampleRunning = true;
  const written = [], addedIds = { properties: [], reports: [] };
  try {
    const existing = await loadState(store);
    if (existing.properties.some((p) => p.sample)) return false;
    const data = sampleData(t, units, names);
    const idByKey = {};
    if (photos.available) {
      const drawn = [];
      for (const spec of SAMPLE_PHOTOS) drawn.push([spec.key, await render(spec)]);
      for (const [key, { meta: m0, bytes }] of drawn) { const meta = { ...m0, source: SAMPLE_SOURCE }; await photos.put(meta, bytes); written.push(meta.id); idByKey[key] = meta.id; }
    }
    const sigCache = {};
    const sigOf = async (s) => { if (!s) return null; const who = String(s.image).replace("sign:", ""); sigCache[who] ??= await signature(who); return { ...s, image: sigCache[who] }; };
    const prepared = [];
    for (const rep of data.reports) {
      const rooms = rep.rooms.map((r) => ({ ...r, items: r.items.map((i) => ({ ...i, photos: i.photos.map((k) => idByKey[k]).filter(Boolean) })) }));
      const meters = rep.meters.map((m) => ({ ...m, photo: m.photo ? idByKey[m.photo] ?? null : null }));
      prepared.push({ rep, rooms, meters, signatures: { tenant: await sigOf(rep.signatures.tenant), landlord: await sigOf(rep.signatures.landlord) } });
    }
    const prop = await store.add("properties", data.property);
    addedIds.properties.push(prop.id);
    for (const { rep, rooms, meters, signatures } of prepared) { const r = await store.add("reports", { ...rep, propertyId: prop.id, rooms, meters, signatures }); addedIds.reports.push(r.id); }
    return true;
  } catch (e) {
    // Kismen eklenen kayitlar kimlikleriyle geri alinir (yalniz BU yuklemenin ekledikleri), sonra fotograflar
    for (const id of addedIds.reports) await store.remove("reports", id).catch(() => {});
    for (const id of addedIds.properties) await store.remove("properties", id).catch(() => {});
    if (written.length) await photos.remove(written).catch(() => {});
    throw e;
  } finally { sampleRunning = false; }
}

/** Acilis supurmesi: YALNIZ ornek veri yetimlerini siler (source === "sample" ve hicbir rapor / kalem / sayacta kimligi gecmiyor).
 *  Kullanici fotografi (source !== "sample" ya da meta yok) ASLA otomatik silinmez: rapor deposu bos/okunamaz gorunse bile
 *  (IndexedDB acilamadi, gecici depo, bozuk kayit) veri kaybi olmaz; en kotu ihtimal kullanilmayan bir fotograf yer kaplar.
 *  Ek emniyet: rapor listesi bosken kullanici fotografi varsa hicbir sey silinmez (depo okunamamis olabilir); tek seferde en cok
 *  MAX_SWEEP silinir. Kayitlar okunamazsa hicbir sey silinmez. -> silinen sayisi */
const MAX_SWEEP = 60;
export async function sweepOrphanPhotos(store, photos) {
  if (!photos.available) return 0;
  let reports;
  try { reports = await store.list("reports"); } catch { return 0; }
  const used = new Set(reports.flatMap((r) => photoIdsOf(r)));
  const orphans = [];
  let userPhotos = 0;
  for (const id of await photos.ids()) {
    const m = await photos.getMeta(id);
    const sample = !!m && m.source === SAMPLE_SOURCE;
    if (!sample) { userPhotos++; continue; }
    if (!used.has(id)) orphans.push(id);
  }
  if (!reports.length && userPhotos) return 0;
  const sil = orphans.slice(0, MAX_SWEEP);
  if (sil.length) await photos.remove(sil);
  return sil.length;
}

export async function removeSample(store, photos) {
  const st = await loadState(store);
  for (const p of st.properties.filter((x) => x.sample)) await deleteProperty(store, photos, p.id);
  return true;
}

