// Rapor modeli: saf islevler (DOM yok, depo yok). Rapor = { id, propertyId, type, date, tenant, landlord, rooms[], meters[], keys[], signatures{} }.
// Oda = { id, kind, name, items[] }; kalem = { id, name, status|null, note, photos[] (fotograf kimlikleri) }.
import { newRecordId } from "../../../core/store.js";
import { stripInvisible } from "../../../core/sanitize.js";
import { DEFAULT_KINDS, KEY_ROWS, KIND_BY_ID, LIMITS, METERS, REPORT_TYPES, STATUSES } from "./constants.js";

export const cleanText = (s, max) => stripInvisible(String(s ?? "")).replace(/[ \t]+/g, " ").trim().slice(0, max);
// Notta satir sonu korunur, gorunmez karakterler atilir.
export const cleanNote = (s) => stripInvisible(String(s ?? "")).replace(/\r\n?/g, "\n").trim().slice(0, LIMITS.note);

export function makeItem(name) {
  return { id: newRecordId(), name: cleanText(name, LIMITS.itemName) || "Item", status: null, note: "", photos: [] };
}

/** Ayni ada sahip baska oda varsa "Ad 2", "Ad 3"... ekler. selfId: yeniden adlandirilan odanin kendisi sayilmaz. */
export function uniqueRoomName(base, rooms, selfId = "") {
  const names = new Set(rooms.filter((r) => r.id !== selfId).map((r) => r.name.toLowerCase()));
  const b = cleanText(base, LIMITS.name) || "Room";
  if (!names.has(b.toLowerCase())) return b;
  const stem = b.replace(/\s+\d+$/, "");
  for (let n = 2; n < 1000; n += 1) {
    const cand = `${stem} ${n}`.slice(0, LIMITS.name);
    if (!names.has(cand.toLowerCase())) return cand;
  }
  return `${stem} ${rooms.length + 1}`;
}

/** Sablondan oda. Ayni turden ikinci oda "Bedroom 2" olur. */
export function makeRoom(kindId, existing = []) {
  const kind = KIND_BY_ID[kindId] ?? KIND_BY_ID.other;
  return { id: newRecordId(), kind: kind.id, name: uniqueRoomName(kind.name, existing), items: kind.items.map(makeItem) };
}

export function renameRoom(room, name, rooms = []) {
  const clean = cleanText(name, LIMITS.name);
  if (!clean) return { ...room };
  return { ...room, name: uniqueRoomName(clean, rooms, room.id) };
}

/** Odanin kalem listesini (durum, not, fotograf OLMADAN) yeni bir odaya kopyalar. */
export function duplicateRoom(room, rooms = []) {
  const base = KIND_BY_ID[room.kind]?.repeat ? KIND_BY_ID[room.kind].name : `${room.name} copy`;
  const name = uniqueRoomName(base, rooms);
  return { id: newRecordId(), kind: room.kind, name, items: room.items.map((i) => makeItem(i.name)) };
}

export const addItem = (room, name) => {
  if (room.items.length >= LIMITS.items) return room;
  return { ...room, items: [...room.items, makeItem(name)] };
};
export const removeItem = (room, itemId) => ({ ...room, items: room.items.filter((i) => i.id !== itemId) });
export const setItem = (room, itemId, patch) => ({ ...room, items: room.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)) });

export function setStatus(item, status) {
  if (status !== null && !STATUSES.includes(status)) throw new RangeError(`Bad status: ${status}`);
  return { ...item, status };
}
/** Ayni duruma ikinci dokunus durumu temizler (yanlis dokunusu geri alma). */
export const toggleStatus = (item, status) => setStatus(item, item.status === status ? null : status);

export function roomProgress(room) {
  const total = room.items.length;
  const done = room.items.filter((i) => i.status !== null && i.status !== undefined).length;
  const issues = room.items.filter((i) => i.status === "damaged" || i.status === "missing").length;
  const photos = room.items.reduce((n, i) => n + (i.photos?.length ?? 0), 0);
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0, issues, photos, complete: total > 0 && done === total };
}

export function reportProgress(report) {
  let total = 0, done = 0, issues = 0, photos = 0;
  for (const r of report.rooms) { const p = roomProgress(r); total += p.total; done += p.done; issues += p.issues; photos += p.photos; }
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0, issues, photos, rooms: report.rooms.length, complete: total > 0 && done === total };
}

export function statusCounts(report) {
  const out = { good: 0, fair: 0, damaged: 0, missing: 0, na: 0, unrated: 0 };
  for (const r of report.rooms) for (const i of r.items) out[i.status ?? "unrated"] += 1;
  return out;
}

/** Odadaki puansiz kalemleri "good" yapar (hizli tamamlama). */
export const markRestGood = (room) => ({ ...room, items: room.items.map((i) => (i.status ? i : { ...i, status: "good" })) });

export function defaultMeters() { return METERS.map((m) => ({ id: m.id, reading: "", photo: null })); }
export function defaultKeys() { return KEY_ROWS.map((k) => ({ id: k.id, count: 0 })); }

export function newReport({ propertyId, type = "move-in", date, tenant = "", landlord = "", rooms }) {
  if (!REPORT_TYPES.includes(type)) throw new RangeError(`Bad report type: ${type}`);
  let list = rooms;
  if (!list) { list = []; for (const k of DEFAULT_KINDS) list.push(makeRoom(k, list)); }
  return { propertyId, type, date, tenant: cleanText(tenant, LIMITS.person), landlord: cleanText(landlord, LIMITS.person), rooms: list, meters: defaultMeters(), keys: defaultKeys(), signatures: { tenant: null, landlord: null } };
}

/** Bir rapordan yeni rapora oda/kalem yapisi (durum, not, fotograf bos). Tasinma cikisini tasinma girisinden baslatir. */
export function copyStructure(report) {
  return report.rooms.map((r) => ({ id: newRecordId(), kind: r.kind, name: r.name, items: r.items.map((i) => makeItem(i.name)) }));
}

/** Rapordaki tum fotograf kimlikleri (kalemler + sayac fotograflari). */
export function photoIdsOf(report) {
  const ids = [];
  for (const r of report.rooms) for (const i of r.items) ids.push(...(i.photos ?? []));
  for (const m of report.meters ?? []) if (m.photo) ids.push(m.photo);
  return ids;
}

/** Imza: { name, date, image (PNG data URL) } ya da null. Bos imza (cizim yok) imza sayilmaz. */
export const isSigned = (sig) => Boolean(sig && typeof sig.image === "string" && sig.image.startsWith("data:image/png"));

export const typeLabel = (type) => ({ "move-in": "Move-in", "move-out": "Move-out", routine: "Routine" })[type] ?? type;
