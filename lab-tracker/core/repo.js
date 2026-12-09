// Veri islemleri (depo uzerinde): profiller, tohum belirtecler, ornek veri, tahlil kaydet / sil, belirtec / oran / not islemleri.
// Her kayit bir profile aittir (profileId; yoksa "main"). DOM yok; Node testlerinde bellek adaptoruyle calisir.
import { DEFAULT_PROFILE, PRESET_BY_KEY, familyOfMarker, presetId, presetRecords } from "./markers-data.js";
import { buildSample } from "./sample-data.js";
import { rangeInMarkerUnit, shouldAdoptRange } from "./test-form.js";
import { StoreError } from "./store.js";

export const C = { tests: "tests", markers: "markers", results: "results", reminders: "reminders", profiles: "profiles", notes: "notes", ratios: "ratios" };
const PER_PROFILE = [C.tests, C.markers, C.results, C.reminders, C.notes, C.ratios];

export const profileOf = (r) => r.profileId ?? DEFAULT_PROFILE;
export const forProfile = (list, profileId) => list.filter((r) => profileOf(r) === profileId);

export async function loadAll(store, profileId = DEFAULT_PROFILE) {
  const [tests, markers, results, reminders, notes, ratios] = await Promise.all(PER_PROFILE.map((c) => store.list(c)));
  const f = (l) => forProfile(l, profileId);
  return { tests: f(tests), markers: f(markers), results: f(results), reminders: f(reminders), notes: f(notes), ratios: f(ratios) };
}

// ---- Profiller
export async function listProfiles(store) {
  return (await store.list(C.profiles)).sort((a, b) => (a.id === DEFAULT_PROFILE ? -1 : b.id === DEFAULT_PROFILE ? 1 : String(a.createdAt).localeCompare(String(b.createdAt))));
}
// Profil yoksa (ilk acilis) varsayilan profil olusur; kullanici sildiyse GERI GELMEZ (en az 1 profil kurali deleteProfile'da).
// Varsayilan profilin adi saklanmaz: auto=true iken gosterimde ceviri anahtarindan gelir (profileName).
export async function ensureProfile(store, defaultName) {
  if ((await store.count(C.profiles)) > 0) return;
  await store.addMany(C.profiles, [{ id: DEFAULT_PROFILE, name: defaultName, auto: true }], { skipExisting: true });
}
export const profileName = (p, t) => (p && p.auto ? t("profile.default") : p?.name ?? "");
export const addProfile = (store, name) => store.add(C.profiles, { name: String(name).trim().slice(0, 60) });
export const renameProfile = (store, id, name) => store.update(C.profiles, id, { name: String(name).trim().slice(0, 60), auto: false });
// Profil silinince yalniz o profilin kayitlari gider; son profil silinemez.
export async function deleteProfile(store, id) {
  const all = await store.list(C.profiles);
  if (!all.some((p) => p.id === id)) throw new StoreError("not_found", "Profile not found.");
  if (all.length <= 1) throw new StoreError("bad_data", "The last profile cannot be deleted.");
  for (const c of PER_PROFILE) for (const r of (await store.list(c)).filter((x) => profileOf(x) === id)) await store.remove(c, r.id);
  return store.remove(C.profiles, id);
}

// 42 hazir belirtec (yalniz ad + birim; aralik bos). Sabit kimlikli ve tekrarlanabilir: cift kayit olusmaz.
export async function ensureMarkers(store, englishName, profileId = DEFAULT_PROFILE) {
  await store.addMany(C.markers, presetRecords(englishName, profileId), { skipExisting: true });
}

export async function loadSample(store, { t, today, idGen, englishName, profileId = DEFAULT_PROFILE }) {
  await ensureMarkers(store, englishName, profileId);
  const s = buildSample({ t, idGen, today, profileId, presetUnit: (k) => PRESET_BY_KEY[k].unit });
  await store.addMany(C.tests, s.tests);
  await store.addMany(C.results, s.results);
  await store.addMany(C.reminders, s.reminders);
  await store.addMany(C.notes, s.notes);
  // Ornek raporlardaki laboratuvar araliklari ("Lab reference range"); hedef aralik bos birakilir.
  for (const [key, [low, high]] of Object.entries(s.markerRanges)) await store.update(C.markers, presetId(key, profileId), { refLow: low, refHigh: high });
  return { tests: s.tests.length, results: s.results.length };
}

// fields: { date, lab, note }; entries: collectEntries().entries; editingId: duzenlenen tahlil kimligi ya da null.
// Demo siniri yeni tahlilde edition.add icinde uygulanir (EditionLimitError atar; hicbir sey yazilmaz).
export async function saveTest({ store, edition, fields, entries, editingId = null, profileId = DEFAULT_PROFILE }) {
  const all = await loadAll(store, profileId);
  const markerById = new Map(all.markers.map((m) => [m.id, m]));
  const dateOf = new Map(all.tests.map((x) => [x.id, x.date]));
  let test;
  let added = null;
  if (editingId) {
    test = await store.update(C.tests, editingId, { date: fields.date, lab: fields.lab, note: fields.note });
  } else {
    test = await edition.add(store, C.tests, { date: fields.date, lab: fields.lab, note: fields.note, profileId });
    added = test.id;
  }
  try {
    const mine = all.results.filter((r) => r.testId === test.id);
    const byMarker = new Map(mine.map((r) => [r.markerId, r]));
    const keep = new Set(entries.map((e) => e.markerId));
    const fresh = [];
    for (const e of entries) {
      const data = { testId: test.id, profileId, markerId: e.markerId, value: e.value, unit: e.unit || markerById.get(e.markerId)?.unit || "", rangeLow: e.rangeLow, rangeHigh: e.rangeHigh, note: e.note };
      const old = byMarker.get(e.markerId);
      if (old) await store.update(C.results, old.id, data);
      else fresh.push(data);
    }
    if (fresh.length) await store.addMany(C.results, fresh);
    for (const r of mine) if (!keep.has(r.markerId)) await store.remove(C.results, r.id);
    // Lab reference range: bu tahlil belirtecin en yeni tahliliyse (ya da lab araligi bossa) girilen aralik belirtece yazilir.
    for (const e of entries) {
      if (e.rangeLow === null && e.rangeHigh === null) continue;
      const m = markerById.get(e.markerId);
      if (!m) continue;
      const others = all.results.filter((r) => r.markerId === m.id && r.testId !== test.id).map((r) => dateOf.get(r.testId)).filter(Boolean);
      if (shouldAdoptRange(m, test.date, others)) await store.update(C.markers, m.id, rangeInMarkerUnit(e, m, familyOfMarker(m)));
    }
  } catch (err) {
    if (added) {
      await store.remove(C.tests, added).catch(() => {});
      const left = (await store.list(C.results)).filter((r) => r.testId === added);
      for (const r of left) await store.remove(C.results, r.id).catch(() => {});
    }
    throw err;
  }
  return test;
}

export async function deleteTest(store, testId) {
  const rs = (await store.list(C.results)).filter((r) => r.testId === testId);
  for (const r of rs) await store.remove(C.results, r.id);
  return store.remove(C.tests, testId);
}

export async function addCustomMarker(store, { name, unit, group, refLow = null, refHigh = null, rangeLow = null, rangeHigh = null, profileId = DEFAULT_PROFILE }) {
  return store.add(C.markers, { profileId, name, unit, group, refLow, refHigh, rangeLow, rangeHigh, custom: true, preset: null });
}

// Yalniz kullanicinin kendi belirteci silinir; sonucu varsa "has_results" (once sonuclar silinmeli). Oranlarda kullaniliyorsa "in_use".
export async function deleteCustomMarker(store, markerId) {
  const m = await store.get(C.markers, markerId);
  if (!m) throw new StoreError("not_found", "Marker not found.");
  if (!m.custom) throw new StoreError("bad_data", "Built-in markers cannot be deleted.");
  if ((await store.list(C.results)).some((r) => r.markerId === markerId)) throw new StoreError("has_results", "Marker has results.");
  if ((await store.list(C.ratios)).some((r) => r.numeratorId === markerId || r.denominatorId === markerId)) throw new StoreError("in_use", "Marker is used by a ratio.");
  return store.remove(C.markers, markerId);
}

// ---- Oranlar ve zaman cizelgesi notlari
export function checkRatio({ name, numeratorId, denominatorId, rangeLow, rangeHigh }) {
  if (!String(name ?? "").trim()) throw new StoreError("bad_data", "Ratio name required.");
  if (!numeratorId || !denominatorId || numeratorId === denominatorId) throw new StoreError("bad_data", "Pick two different markers.");
  if (rangeLow !== null && rangeHigh !== null && rangeLow > rangeHigh) throw new StoreError("bad_data", "Range order.");
}
export async function saveRatio(store, profileId, fields, id = null) {
  checkRatio(fields);
  const data = { name: fields.name.trim().slice(0, 60), numeratorId: fields.numeratorId, denominatorId: fields.denominatorId, rangeLow: fields.rangeLow ?? null, rangeHigh: fields.rangeHigh ?? null };
  return id ? store.update(C.ratios, id, data) : store.add(C.ratios, { ...data, profileId });
}
export const addNote = (store, profileId, date, text) => store.add(C.notes, { profileId, date, text: String(text).trim().slice(0, 200) });
