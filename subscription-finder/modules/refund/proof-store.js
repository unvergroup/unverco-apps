// Kanit dosyasi deposu (spec §7.3): ayri IndexedDB veritabani, icerik adresli (anahtar = saklanan baytlarin SHA-256'si).
// Depo yalniz bayt tutar; kayit (rrChain) ayri koleksiyondadir. Yazma sirasi: once dosya, sonra kayit. Hicbir ag istegi yoktur.
import { sha256Hex } from "../../core/sha256.js";

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // kaynak gorsel (kucultulmeden once)
export const MAX_TOTAL_BYTES = 40 * 1024 * 1024;
export const MAX_HEIC_BYTES = 10 * 1024 * 1024;
export const MAX_EDGE = 1600;
export const MAX_PIXELS = 50_000_000; // cozumleme oncesi ust sinir (sikistirma bombasi; guvenlik cilasi 5)
export const ORPHAN_GRACE_MS = 10 * 60 * 1000;
export const FILE_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,application/pdf";

export class ProofError extends Error {
  constructor(code, message, extra = {}) { super(message); this.name = "ProofError"; this.code = code; Object.assign(this, extra); }
}

const startsWith = (b, head, at = 0) => head.every((x, i) => b[at + i] === x);
const ascii = (b, at, s) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
const HEIC_BRANDS = ["heic", "heix", "hevc", "hevx", "heim", "heis", "mif1", "msf1"];
// Sihirli bayttan tur (SVG, metin, ZIP ... hicbirine eslesmez -> null).
export function detectType(b) {
  if (!b || b.length < 12) return null;
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf";
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "png";
  if (startsWith(b, [0xff, 0xd8, 0xff])) return "jpeg";
  if (ascii(b, 0, "RIFF") && ascii(b, 8, "WEBP")) return "webp";
  if (ascii(b, 4, "ftyp") && HEIC_BRANDS.some((x) => ascii(b, 8, x))) return "heic";
  return null;
}
const MIME_OF = { pdf: ["application/pdf"], png: ["image/png"], jpeg: ["image/jpeg", "image/jpg"], webp: ["image/webp"], heic: ["image/heic", "image/heif", ""] };
const asBytes = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));
const toMs = (t) => (typeof t === "number" ? t : Date.parse(t));
const mimeOk = (type, mime) => Boolean(type) && MIME_OF[type].includes(String(mime ?? "").toLowerCase());
/** Sihirli bayt turu bildirilen mime ile eslesiyor mu (yedekten gelen dosyalar icin; SVG / metin / ZIP hicbir zaman). */
export const fileMatchesMime = (bytes, mime) => mimeOk(detectType(asBytes(bytes)), mime);

/** Ture gore boyut siniri (bayt): PDF 5 MB, HEIC 10 MB, diger gorseller 25 MB (kucultulmeden once). */
export const sizeLimitFor = (type) => (type === "pdf" ? MAX_PDF_BYTES : type === "heic" ? MAX_HEIC_BYTES : MAX_IMAGE_BYTES);
/** Boyut denetimi: dosya TAM okunmadan once (yalniz bas baytlari + File.size) cagrilabilir. Hata gercek siniri tasir (limitBytes). */
export function checkSize(type, size) {
  const limitBytes = sizeLimitFor(type);
  if (size > limitBytes) throw new ProofError("too_large", `File is larger than ${limitBytes / (1024 * 1024)} MB`, { limitBytes });
}
/** Kayitlarin (rrChain) ve Geri al anlik goruntulerinin atif yaptigi saklanan dosyalar (yetim supurme icin). */
export function referencedShas(chain, snapshots = []) {
  const out = new Set();
  for (const list of [chain, ...snapshots]) for (const r of list ?? []) if (r && r.storedSha256) out.add(r.storedSha256);
  return out;
}

export const filesSupported = (adapter) => Boolean(adapter && adapter.kind === "indexedDB" && !adapter.volatile);
export const textProofSupported = () => true;

// Gercek arka uc: ayri IndexedDB veritabani (ad `<storagePrefix>-files`, nesne deposu `files`).
export function createIdbBackend(indexedDB, name) {
  const open = () => new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("files");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
  let dbp = null;
  const run = async (mode, fn) => {
    dbp = dbp || open();
    const db = await dbp;
    return new Promise((resolve, reject) => {
      const t = db.transaction("files", mode);
      const req = fn(t.objectStore("files"));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  };
  return {
    kind: "indexedDB",
    get: (k) => run("readonly", (s) => s.get(k)),
    put: (k, v) => run("readwrite", (s) => s.put(v, k)),
    // Tek islemde birden cok yazma (ornek veri: ya hepsi ya hicbiri; O2).
    putMany: (entries) => run("readwrite", (s) => { let last = null; for (const [k, v] of entries) last = s.put(v, k); return last; }),
    delete: (k) => run("readwrite", (s) => s.delete(k)),
    keys: () => run("readonly", (s) => s.getAllKeys()),
    // "Delete all data": veritabaninin kendisi silinir (G3).
    async destroy() { try { if (dbp) (await dbp).close(); } catch { /* acilmamissa sorun degil */ } dbp = null; await new Promise((resolve) => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = () => resolve(); }); },
  };
}

export function createProofStore({ backend, now = () => new Date().toISOString(), imageTools = {} } = {}) {
  const keep = async (sha, rec) => backend.put(sha, rec);
  async function usage() {
    let bytes = 0, count = 0;
    for (const k of await backend.keys()) { const r = await backend.get(k); if (r) { bytes += r.bytes.length; count++; } }
    return { bytes, count };
  }
  const full = (u, extra) => { if (u.bytes + extra > MAX_TOTAL_BYTES) throw new ProofError("storage_full", "Proof storage is full.", { usedBytes: u.bytes, limitBytes: MAX_TOTAL_BYTES }); };
  // defer: yazmaz, { pending: [sha, kayit] } doner (ornek veri hepsini tek islemde yazar: commit). Mevcut dosyada addedAt tazelenir
  // (yetim supurme ile yeniden ekleme yarisi; karar 14g); kullanici ekliyorsa ornek isareti kalkar.
  async function store(data, mime, { sample = false, originalSha256, embeddable, defer = false }) {
    const storedSha256 = await sha256Hex(data);
    const meta = { originalSha256: originalSha256 ?? storedSha256, storedSha256, embeddable, mime, bytes: data.length };
    const had = await backend.get(storedSha256);
    if (had) {
      const { sample: wasSample, ...rest } = had;
      const rec = { ...rest, addedAt: now(), ...(sample && wasSample ? { sample: true } : {}) };
      if (defer) return { ...meta, existed: true, pending: [storedSha256, rec] };
      await keep(storedSha256, rec);
      return { ...meta, existed: true };
    }
    full(await usage(), data.length);
    const rec = { bytes: data, mime, addedAt: now(), ...(sample ? { sample: true } : {}) };
    if (defer) return { ...meta, pending: [storedSha256, rec] };
    await keep(storedSha256, rec);
    return meta;
  }
  /** Ertelenmis (defer) yazmalari TEK islemde yazar; toplam 40 MB yeniden denetlenir. */
  async function commit(pendings) {
    const fresh = [];
    for (const p of pendings) if (p && !fresh.some(([k]) => k === p[0])) fresh.push(p);
    let add = 0;
    for (const [k, v] of fresh) if (!(await backend.get(k))) add += v.bytes.length;
    full(await usage(), add);
    if (typeof backend.putMany === "function") await backend.putMany(fresh);
    else for (const [k, v] of fresh) await backend.put(k, v);
  }
  function check(b, mime) {
    const type = detectType(b);
    if (!mimeOk(type, mime)) throw new ProofError("bad_type", "This file type is not supported.");
    return type;
  }
  async function putFile(bytes, mime, fileName, opts = {}) {
    const b = asBytes(bytes);
    const type = check(b, mime);
    if (type === "pdf" || type === "heic") {
      checkSize(type, b.length);
      const sha = await sha256Hex(b);
      return { ...(await store(b, type === "pdf" ? "application/pdf" : "image/heic", { ...opts, originalSha256: sha, embeddable: false })), fileName };
    }
    return putImage(b, mime, fileName, opts);
  }
  // Gorsel: en uzun kenar 1600 px, JPEG. Cozulemezse dosya eki olarak saklanir (embeddable false; E2).
  async function putImage(bytes, mime, fileName, opts = {}) {
    const b = asBytes(bytes);
    const type = check(b, mime);
    if (type === "pdf") return putFile(b, mime, fileName, opts);
    if (type === "heic") return putFile(b, mime, fileName, opts);
    checkSize(type, b.length);
    const originalSha256 = await sha256Hex(b);
    try {
      const d = await imageTools.decodeSize(b, mime);
      if (d && Number(d.w) * Number(d.h) > MAX_PIXELS) throw new ProofError("too_many_pixels", "This image has too many pixels.", { limitPixels: MAX_PIXELS });
      const r = await imageTools.resize(b, mime, MAX_EDGE);
      return { ...(await store(r.bytes, r.mime || "image/jpeg", { ...opts, originalSha256, embeddable: true })), fileName };
    } catch (e) {
      if (e instanceof ProofError) throw e;
      return { ...(await store(b, String(mime).toLowerCase() === "image/jpg" ? "image/jpeg" : mime, { ...opts, originalSha256, embeddable: false })), fileName };
    }
  }
  // Yedekten geri yukleme: bayt ile anahtar ayni SHA-256 olmak ZORUNDA; sihirli bayt mime ile eslesmeli (SVG / metin / ZIP ret); tek dosya <= 40 MB.
  async function putVerified(sha, bytes, mime) {
    const b = asBytes(bytes);
    if (b.length > MAX_TOTAL_BYTES || !mimeOk(detectType(b), mime)) throw new ProofError("files", "A proof file in this backup is not a supported file.");
    if ((await sha256Hex(b)) !== sha) throw new ProofError("files", "A proof file does not match its fingerprint.");
    const had = await backend.get(sha);
    await keep(sha, had ? { ...had, addedAt: now() } : { bytes: b, mime, addedAt: now() });
    return sha;
  }
  // Yetim supurme: referenced = kayitlarin (ve acik Geri al anlik goruntulerinin) atif yaptigi dosyalar (null = kayitlar okunamadi -> HICBIR sey silinmez).
  // Atifsiz dosya: 10 dk'dan eskiyse ya da ornek veriyse silinir. released + since: Geri al suresi biten degisikligin biraktigi dosyalar
  // yasindan bagimsiz silinir; since'tan SONRA tazelenen (yeniden eklenen) dosya 10 dk kurali ile korunur (karar 14f/g).
  async function sweepOrphans({ referenced, onlySample = false, released = null, since = null } = {}) {
    if (!referenced) return { removed: 0 };
    let removed = 0;
    const t = toMs(now());
    const cut = since == null ? NaN : toMs(since);
    for (const k of await backend.keys()) {
      if (referenced.has(k)) continue;
      const r = await backend.get(k);
      if (!r) continue;
      const added = toMs(r.addedAt);
      const old = t - added >= ORPHAN_GRACE_MS;
      const freed = Boolean(released && released.has(k)) && Number.isFinite(cut) && added <= cut;
      if (onlySample ? r.sample === true : old || r.sample === true || freed) { await backend.delete(k); removed++; }
    }
    return { removed };
  }
  return {
    putFile, putImage, putVerified, usage, sweepOrphans, commit,
    get: (sha) => backend.get(sha), has: async (sha) => Boolean(await backend.get(sha)), keys: () => backend.keys(), remove: (sha) => backend.delete(sha),
    destroy: async () => { if (typeof backend.destroy === "function") await backend.destroy(); else for (const k of await backend.keys()) await backend.delete(k); },
  };
}
