// Fotograf deposu: IndexedDB'de AYRI veritabani (localStorage fotograflara yetmez). Iki nesne deposu:
//   meta: { id, w, h, tw, th, hash, takenAt, addedAt, source, stamped, thumb: ArrayBuffer }  (kucuk; listeler yalniz bunu okur)
//   full: { id, bytes: ArrayBuffer }                                                         (buyuk; yalniz buyuk gorunum, yedek)
// Kucuk resim ayri saklanir: 50+ fotografta ekran ve PDF yalniz kucuk resimleri okur, bellek sismez.
// Ucuncu taraf yok; ag yok. IndexedDB yoksa ya da yazilamiyorsa (ozel gezinti) depo "kullanilamaz" olur ve uygulama fotografsiz calisir.
export class PhotoError extends Error {
  constructor(code, message) { super(message); this.name = "PhotoError"; this.code = code; }
}

export function createMemoryPhotoBackend() {
  const meta = new Map(), full = new Map();
  return {
    kind: "memory",
    async put(m, bytes) { meta.set(m.id, structuredClone(m)); full.set(m.id, bytes.slice(0)); },
    async getMeta(id) { return meta.has(id) ? structuredClone(meta.get(id)) : undefined; },
    async getFull(id) { return full.has(id) ? full.get(id).slice(0) : undefined; },
    async remove(ids) { for (const id of ids) { meta.delete(id); full.delete(id); } },
    async ids() { return [...meta.keys()]; },
    async clear() { meta.clear(); full.clear(); },
  };
}

function idbOpen(indexedDB, name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore("meta"); req.result.createObjectStore("full"); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
}

export async function createIdbPhotoBackend(indexedDB, name) {
  const db = await idbOpen(indexedDB, name);
  const run = (stores, mode, fn) => new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let out;
    try { out = fn(...stores.map((s) => t.objectStore(s))); } catch (e) { reject(e); return; }
    t.oncomplete = () => resolve(out && "result" in out ? out.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error("aborted"));
  });
  return {
    kind: "indexedDB",
    put: (m, bytes) => run(["meta", "full"], "readwrite", (a, b) => { a.put(m, m.id); b.put({ id: m.id, bytes }, m.id); }),
    getMeta: (id) => run(["meta"], "readonly", (a) => a.get(id)),
    getFull: async (id) => (await run(["full"], "readonly", (b) => b.get(id)))?.bytes,
    remove: (ids) => run(["meta", "full"], "readwrite", (a, b) => { for (const id of ids) { a.delete(id); b.delete(id); } }),
    ids: () => run(["meta"], "readonly", (a) => a.getAllKeys()),
    clear: () => run(["meta", "full"], "readwrite", (a, b) => { a.clear(); b.clear(); }),
  };
}

/** backend: createMemoryPhotoBackend() | createIdbPhotoBackend(). backend null -> kullanilamaz depo. */
export function createPhotoStore(backend, { reason = "" } = {}) {
  const off = () => { throw new PhotoError("photos_unavailable", reason || "Photo storage is not available in this browser."); };
  if (!backend) {
    return { available: false, reason, kind: "none", put: off, getMeta: async () => undefined, getMetas: async () => ({}), getFull: async () => undefined, remove: async () => {}, ids: async () => [], clear: async () => {} };
  }
  return {
    available: true, reason: "", kind: backend.kind,
    async put(meta, bytes) {
      if (!meta || !meta.id || !(bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes))) throw new PhotoError("bad_photo", "Bad photo record.");
      const buf = ArrayBuffer.isView(bytes) ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes;
      try { await backend.put(meta, buf); } catch (e) {
        const quota = e && (e.name === "QuotaExceededError" || /quota/i.test(String(e.message)));
        throw new PhotoError(quota ? "quota" : "photo_write", quota ? "Not enough storage space for this photo." : "The photo could not be saved.");
      }
    },
    getMeta: (id) => backend.getMeta(id),
    /** ids -> { id: meta } (olmayanlar atlanir) */
    async getMetas(ids) { const out = {}; for (const id of new Set(ids)) { const m = await backend.getMeta(id); if (m) out[id] = m; } return out; },
    getFull: (id) => backend.getFull(id),
    remove: (ids) => (ids.length ? backend.remove([...new Set(ids)]) : Promise.resolve()),
    ids: () => backend.ids(),
    clear: () => backend.clear(),
  };
}

/** Tarayicida depoyu acar ve yazma yoklamasi yapar; olmazsa kullanilamaz depo doner (uygulama kilitlenmez). */
export async function openPhotoStore(env = globalThis, name = "app-photos") {
  if (!env.indexedDB) return createPhotoStore(null, { reason: "no-indexeddb" });
  try {
    const backend = await createIdbPhotoBackend(env.indexedDB, name);
    const probe = { id: "__probe", w: 1, h: 1 };
    await backend.put(probe, new ArrayBuffer(1));
    await backend.remove(["__probe"]);
    return createPhotoStore(backend);
  } catch (e) {
    return createPhotoStore(null, { reason: String(e && e.message ? e.message : "blocked") });
  }
}
