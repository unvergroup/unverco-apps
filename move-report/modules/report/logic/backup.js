// Yedek: tek JSON dosyasi { app, schemaVersion, createdAt, data, photos[] (base64), checksum }. Fotograflar dahildir.
// Geri yukleme once DOGRULAR (bozuk dosya depoya hic dokunmaz), sonra fotograflari yazar, sonra veriyi degistirir, en son artik fotograflari siler.
import { canonicalize } from "./fingerprint.js";
import { sha256Hex } from "./sha256.js";
import { fileSlug } from "./filename.js";

export const BACKUP_APP = "unverco-move-report";
export const LARGE_BACKUP_BYTES = 25 * 1024 * 1024; // bunun ustunde dosya olusmadan once uyari
export const MAX_BACKUP_BYTES = 300 * 1024 * 1024; // bunun ustundeki dosya okunmaz
export const COLLECTIONS = Object.freeze(["properties", "reports", "prefs"]);

export class BackupError extends Error {
  constructor(code, message) { super(message); this.name = "BackupError"; this.code = code; }
}

export function bytesToBase64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let bin = "";
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(bin);
}
export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
  return out;
}

/** Yedek dosyasinin yaklasik boyutu (bayt), fotograflar base64 olarak. */
export async function estimateBackupBytes(photos) {
  let n = 4096;
  for (const id of await photos.ids()) {
    const m = await photos.getMeta(id);
    if (!m) continue;
    const full = await photos.getFull(id);
    n += Math.ceil(((full?.byteLength ?? 0) + (m.thumb?.byteLength ?? 0)) * 4 / 3) + 300;
  }
  return n;
}

const checksumOf = async (data, photoHashes) => (await sha256Hex(canonicalize({ data, photos: photoHashes }))).slice(0, 32);

export async function createBackup({ store, photos, appVersion = "", schemaVersion = 1, now = () => new Date().toISOString() }) {
  const all = await store.exportAll();
  const data = {};
  for (const c of COLLECTIONS) data[c] = all[c] ?? [];
  const list = [];
  for (const id of await photos.ids()) {
    const m = await photos.getMeta(id);
    const full = await photos.getFull(id);
    if (!m || !full) continue;
    list.push({ id, w: m.w, h: m.h, tw: m.tw, th: m.th, hash: m.hash, takenAt: m.takenAt, addedAt: m.addedAt, source: m.source ?? "file", stamped: Boolean(m.stamped), mime: "image/jpeg", full: bytesToBase64(full), thumb: bytesToBase64(m.thumb) });
  }
  list.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { app: BACKUP_APP, kind: "backup", schemaVersion, appVersion, createdAt: now(), data, photos: list, checksum: await checksumOf(data, list.map((p) => `${p.id}:${p.hash}`)) };
}

export async function exportBackupText(args) { return JSON.stringify(await createBackup(args)); }

// Yedek dosya adi arayuz dilinde: "<file.app>-<file.backup>-YYYY-MM-DD.json" (en "move-report-backup-2026-12-01.json" 1.0 ile BIREBIR ayni;
// de "übergabeprotokoll-sicherung-…", zh "验房报告-备份-…"). Unicode harfler korunur (filename.js). Geri yukleme dosya ADINA bakmaz,
// yalniz icerige (app kimligi + saglama toplami): eski "move-report-backup-*" ve her dildeki yeni adlar ayni sekilde acilir.
export const backupFileName = ({ t, lang = "en" }, date = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  const stem = [t("file.app"), t("file.backup")].map((x) => fileSlug(x, lang)).filter(Boolean).join("-");
  return `${stem}-${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}.json`;
};

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

/** Metin -> { data, photos: [{ meta, bytes }], schemaVersion }. Bozuksa BackupError. Depoya DOKUNMAZ. */
export async function parseBackup(text, { schemaVersion = 1 } = {}) {
  if (typeof text !== "string" || text.length < 2) throw new BackupError("not_json", "That file is empty.");
  let doc;
  try { doc = JSON.parse(text); } catch { throw new BackupError("not_json", "That file is not a valid backup (it could not be read)."); }
  if (!isObj(doc) || doc.app !== BACKUP_APP) throw new BackupError("wrong_app", "That file is not a Move-In Move-Out Report backup.");
  if (!Number.isInteger(doc.schemaVersion) || doc.schemaVersion > schemaVersion) throw new BackupError("newer_version", "That backup was made by a newer version of the app. Update the app first.");
  if (!isObj(doc.data) || !Array.isArray(doc.photos)) throw new BackupError("bad_structure", "That backup is damaged (missing parts).");
  for (const c of COLLECTIONS) {
    const list = doc.data[c];
    if (!Array.isArray(list) || !list.every((r) => isObj(r) && typeof r.id === "string" && r.id)) throw new BackupError("bad_structure", `That backup is damaged (${c}).`);
  }
  for (const r of doc.data.reports) if (!Array.isArray(r.rooms) || !r.rooms.every((x) => isObj(x) && Array.isArray(x.items))) throw new BackupError("bad_structure", "That backup is damaged (reports).");
  const photos = [];
  for (const p of doc.photos) {
    if (!isObj(p) || typeof p.id !== "string" || typeof p.full !== "string" || typeof p.thumb !== "string" || typeof p.hash !== "string") throw new BackupError("photo_corrupt", "That backup is damaged (a photo is incomplete).");
    let bytes, thumb;
    try { bytes = base64ToBytes(p.full); thumb = base64ToBytes(p.thumb); } catch { throw new BackupError("photo_corrupt", "That backup is damaged (a photo could not be decoded)."); }
    if ((await sha256Hex(bytes)) !== p.hash) throw new BackupError("photo_corrupt", "That backup is damaged (a photo does not match its fingerprint).");
    photos.push({ meta: { id: p.id, w: p.w, h: p.h, tw: p.tw, th: p.th, hash: p.hash, takenAt: p.takenAt, addedAt: p.addedAt, source: p.source ?? "file", stamped: Boolean(p.stamped), thumb: thumb.buffer.slice(thumb.byteOffset, thumb.byteOffset + thumb.byteLength) }, bytes: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) });
  }
  if (typeof doc.checksum !== "string" || doc.checksum !== (await checksumOf(doc.data, doc.photos.map((p) => `${p.id}:${p.hash}`)))) throw new BackupError("checksum", "That backup was changed or is damaged (checksum does not match).");
  return { data: doc.data, photos, schemaVersion: doc.schemaVersion };
}

/** Dogrulanmis yedegi geri yukler. Doner: { photos: n, reports: n }. */
export async function restoreBackup({ store, photos, text, schemaVersion = 1 }) {
  const parsed = await parseBackup(text, { schemaVersion });
  if (parsed.photos.length && !photos.available) throw new BackupError("photos_unavailable", "This browser cannot store photos, so this backup cannot be restored here.");
  for (const p of parsed.photos) await photos.put(p.meta, p.bytes);
  await store.importAll({ ...parsed.data }, { schemaVersion: parsed.schemaVersion }); // eski surum yedegi store.migrations ile yukseltilir (surum 1 -> 2: sablon anahtarlari)
  const keep = new Set(parsed.photos.map((p) => p.meta.id));
  if (photos.available) await photos.remove((await photos.ids()).filter((id) => !keep.has(id)));
  return { photos: parsed.photos.length, reports: parsed.data.reports.length };
}
