// Veri degistiren islemler (depo + fotograf deposu). Rapor degisiklikleri deponun tek kilidinde okunup yazilir (transact): iki sekme ayni raporu bozmaz.
import { cleanText, newReport, photoIdsOf } from "./model.js";
import { LIMITS } from "./constants.js";
import { sampleData, SAMPLE_PHOTOS } from "./sample.js";

export const DEFAULT_PREFS = Object.freeze({ id: "prefs", theme: "dark", paper: "letter", stamp: false, lastBackupAt: "", sampleOffered: false });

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

/** Ornek veriyi yukler. render(photoSpec) -> Promise<{ meta, bytes }> ; signature(name) -> PNG data URL. Zaten yukluyse hicbir sey yapmaz. */
export async function loadSample(store, photos, { render, signature }) {
  const existing = await loadState(store);
  if (existing.properties.some((p) => p.sample)) return false;
  const data = sampleData();
  const idByKey = {};
  if (photos.available) {
    for (const spec of SAMPLE_PHOTOS) {
      const { meta, bytes } = await render(spec);
      await photos.put(meta, bytes);
      idByKey[spec.key] = meta.id;
    }
  }
  const sigCache = {};
  const sigOf = async (s) => { if (!s) return null; const who = String(s.image).replace("sign:", ""); sigCache[who] ??= await signature(who); return { ...s, image: sigCache[who] }; };
  const prop = await store.add("properties", data.property);
  for (const rep of data.reports) {
    const rooms = rep.rooms.map((r) => ({ ...r, items: r.items.map((i) => ({ ...i, photos: i.photos.map((k) => idByKey[k]).filter(Boolean) })) }));
    const meters = rep.meters.map((m) => ({ ...m, photo: m.photo ? idByKey[m.photo] ?? null : null }));
    const signatures = { tenant: await sigOf(rep.signatures.tenant), landlord: await sigOf(rep.signatures.landlord) };
    await store.add("reports", { ...rep, propertyId: prop.id, rooms, meters, signatures });
  }
  return true;
}

export async function removeSample(store, photos) {
  const st = await loadState(store);
  for (const p of st.properties.filter((x) => x.sample)) await deleteProperty(store, photos, p.id);
  return true;
}

