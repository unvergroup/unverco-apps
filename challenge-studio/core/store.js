import { cleanStrings } from "./sanitize.js";

export class StoreError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "StoreError";
    this.code = code;
  }
}

const NAME_RE = /^[A-Za-z][A-Za-z0-9_]*$/;
export const SEQUENCES = "sequences";



export const SERIAL_PREFIX = Object.freeze({});
export const serialPrefixFor = (collection) => SERIAL_PREFIX[collection];

export function formatSerial(prefix, year, n, pad = 4) {
  if (!/^[A-Za-z]{1,6}$/.test(String(prefix))) throw new RangeError(`Bad prefix: ${prefix}`);
  if (!Number.isInteger(year) || year < 1000 || year > 9999) throw new RangeError(`Bad year: ${year}`);
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`Bad number: ${n}`);
  return `${prefix}-${year}-${String(n).padStart(pad, "0")}`;
}


export function createMemoryAdapter() {
  const map = new Map();
  return {
    kind: "memory",
    async get(k) { return map.has(k) ? structuredClone(map.get(k)) : undefined; },
    async set(k, v) { map.set(k, structuredClone(v)); },
    async setMany(entries) { for (const [k, v] of entries) map.set(k, structuredClone(v)); },
    async delete(k) { map.delete(k); },
    async keys() { return [...map.keys()]; },
  };
}

export const MAX_CORRUPT_COPIES = 3;

function pruneCorrupt(storage, prefix) {
  const mine = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    const m = /^corrupt:(\d+):(.*)$/.exec(k ?? "");
    if (m && m[2].startsWith(prefix ? `${prefix}:` : "")) mine.push({ k, at: Number(m[1]) });
  }
  mine.sort((a, b) => b.at - a.at);
  for (const { k } of mine.slice(MAX_CORRUPT_COPIES)) storage.removeItem(k);
}

export function purgeCorruptCopies(storage, prefix) {
  const doomed = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    const m = /^corrupt:(\d+):(.*)$/.exec(k ?? "");
    if (m && prefix && m[2].startsWith(`${prefix}:`)) doomed.push(k);
  }
  for (const k of doomed) storage.removeItem(k);
  return doomed.length;
}

export function createLocalStorageAdapter(storage, prefix = "") {
  const corrupted = [];
  return {
    kind: "localStorage",
    async get(k) {
      const raw = storage.getItem(k);
      if (raw === null) return undefined;
      try {
        return JSON.parse(raw);
      } catch {
        try { storage.setItem(`corrupt:${Date.now()}:${k}`, raw); } catch { }
        storage.removeItem(k);
        try { pruneCorrupt(storage, prefix); } catch { }
        corrupted.push(k);
        return undefined;
      }
    },
    async set(k, v) { storage.setItem(k, JSON.stringify(v)); },
    async delete(k) { storage.removeItem(k); },
    async keys() {
      const out = [];
      for (let i = 0; i < storage.length; i++) out.push(storage.key(i));
      return out;
    },
    takeCorrupted() { return corrupted.splice(0); },
  };
}

function openDb(indexedDB, name) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore("kv");
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error("IndexedDB blocked"));
  });
}

export async function createIndexedDbAdapter(indexedDB, name) {
  const db = await openDb(indexedDB, name);
  const run = (mode, fn) =>
    new Promise((resolve, reject) => {
      const t = db.transaction("kv", mode);
      const req = fn(t.objectStore("kv"));
      t.oncomplete = () => resolve(req.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  return {
    kind: "indexedDB",
    get: (k) => run("readonly", (s) => s.get(k)),
    set: (k, v) => run("readwrite", (s) => s.put(v, k)),
    setMany: (entries) => run("readwrite", (s) => { let last; for (const [k, v] of entries) last = s.put(v, k); return last; }),
    delete: (k) => run("readwrite", (s) => s.delete(k)),
    keys: () => run("readonly", (s) => s.getAllKeys()),
  };
}

export async function createDefaultAdapter(env = globalThis, name = "app") {
  if (env.indexedDB) {
    try {
      const a = await createIndexedDbAdapter(env.indexedDB, name);
      await a.get("__probe");
      return a;
    } catch {
    }
  }
  try {
    const ls = env.localStorage;
    if (ls) {
      const probe = `${name}:__probe`;
      ls.setItem(probe, "1");
      ls.removeItem(probe);
      return createLocalStorageAdapter(ls, name);
    }
  } catch {
  }
  return { ...createMemoryAdapter(), volatile: true };
}


export async function migrateData(data, from, to, migrations = {}) {
  let current = data;
  for (let v = from + 1; v <= to; v++) {
    const fn = migrations[v];
    if (fn) {
      const out = await fn(current);
      if (out !== undefined) current = out;
    }
  }
  return current;
}

const normalize = (v) => JSON.parse(JSON.stringify(v));
const writeClean = (v) => cleanStrings(normalize(v));

export function validateData(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new StoreError("bad_data", "Data must be an object of collections.");
  }
  for (const [name, list] of Object.entries(data)) {
    if (!NAME_RE.test(name)) throw new StoreError("bad_name", `Bad collection name: ${name}`);
    if (!Array.isArray(list) || !list.every((r) => r && typeof r === "object" && !Array.isArray(r))) {
      throw new StoreError("bad_data", `Collection "${name}" must be a list of records.`);
    }
  }
}


export function createStore({
  adapter,
  prefix = "app",
  schemaVersion = 1,
  migrations = {},
  idGen = defaultId,
  now = () => new Date().toISOString(),
  locks = null,
  sync = null,
  writeGuard = null,
} = {}) {
  if (!adapter) throw new StoreError("no_adapter", "A storage adapter is required.");
  const metaKey = `${prefix}:meta`;
  const txKey = `${prefix}:tx`;
  let inTx = false;
  const noNested = () => { if (inTx) throw new StoreError("nested_tx", "A store call was made inside a transaction."); };
  const colKey = (name) => `${prefix}:c:${name}`;
  const colPrefix = `${prefix}:c:`;
  const lockName = `${prefix}:write`;

  let chain = Promise.resolve();
  const serial = (fn) => {
    const run = () => (locks ? locks.request(lockName, { mode: "exclusive" }, fn) : fn());
    const p = chain.then(run);
    chain = p.catch(() => {});
    return p;
  };
  const changed = () => {
    try {
      if (sync) sync.notify();
    } catch {
    }
  };

  const checkName = (name) => {
    if (!NAME_RE.test(name)) throw new StoreError("bad_name", `Bad collection name: ${name}`);
  };
  const readList = async (name) => (await adapter.get(colKey(name))) ?? [];
  const collectionNames = async () =>
    (await adapter.keys()).filter((k) => k.startsWith(colPrefix)).map((k) => k.slice(colPrefix.length));
  const readAll = async () => {
    const out = {};
    for (const n of await collectionNames()) out[n] = await readList(n);
    return out;
  };
  const writeAll = async (data) => {
    const keep = new Set(Object.keys(data));
    for (const n of await collectionNames()) if (!keep.has(n)) await adapter.delete(colKey(n));
    for (const [n, list] of Object.entries(data)) await adapter.set(colKey(n), list);
  };
  const writeMany = async (entries, olds) => {
    if (typeof adapter.setMany === "function") { await adapter.setMany(entries); return; }
    await adapter.set(txKey, { entries });
    try {
      for (const [k, v] of entries) await adapter.set(k, v);
    } catch (e) {
      try { for (const [k, v] of olds) await adapter.set(k, v); } catch { }
      throw e;
    }
    await adapter.delete(txKey);
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const metaExtra = async () => (await adapter.get(metaKey))?.extra ?? {};
  const guardWrite = async () => { if (writeGuard) await writeGuard(await metaExtra()); };

  const restore = async (snap) => {
    const keep = new Set(Object.keys(snap.data));
    for (const n of await collectionNames()) if (!keep.has(n)) await adapter.delete(colKey(n));
    for (const [n, list] of Object.entries(snap.data)) {
      if (!same(await readList(n), list)) await adapter.set(colKey(n), list);
    }
    if (snap.meta === undefined) await adapter.delete(metaKey);
    else await adapter.set(metaKey, snap.meta);
  };

  const commit = async (data, completedVersion, extra) => {
    const snap = { data: await readAll(), meta: await adapter.get(metaKey) };
    const keep = extra === undefined ? snap.meta?.extra : extra;
    const withExtra = (m) => (keep === undefined ? m : { ...m, extra: keep });
    try {
      await adapter.set(metaKey, withExtra({ schemaVersion: completedVersion, pending: { schemaVersion, data, extra: keep } }));
      await writeAll(data);
      await adapter.set(metaKey, withExtra({ schemaVersion }));
    } catch (e) {
      try {
        await restore(snap);
      } catch {
      }
      throw e;
    }
  };

  const api = {
    prefix,
    schemaVersion,

    init: () =>
      serial(async () => {
        const journal = await adapter.get(txKey);
        if (journal && Array.isArray(journal.entries)) {
          for (const [k, v] of journal.entries) await adapter.set(k, v);
          await adapter.delete(txKey);
          changed();
        }
        let meta = await adapter.get(metaKey);
        if (meta && meta.pending) {
          if (meta.pending.schemaVersion > schemaVersion) {
            throw new StoreError("newer_schema", "The saved data was created by a newer version of this app.");
          }
          await writeAll(meta.pending.data);
          meta = { schemaVersion: meta.pending.schemaVersion, ...(meta.pending.extra !== undefined ? { extra: meta.pending.extra } : meta.extra !== undefined ? { extra: meta.extra } : {}) };
          await adapter.set(metaKey, meta);
          changed();
        }
        const hasData = (await collectionNames()).length > 0;
        const stored = meta ? meta.schemaVersion : hasData ? 0 : schemaVersion;
        if (stored > schemaVersion) {
          throw new StoreError("newer_schema", "The saved data was created by a newer version of this app.");
        }
        if (stored < schemaVersion) {
          const migrated = normalize(await migrateData(await readAll(), stored, schemaVersion, migrations));
          validateData(migrated);
          await commit(migrated, stored);
          changed();
        } else if (!meta || meta.schemaVersion !== schemaVersion) {
          await adapter.set(metaKey, { schemaVersion, ...(meta?.extra !== undefined ? { extra: meta.extra } : {}) });
        }
      }),

    list: async (name) => {
      noNested();
      checkName(name);
      return serial(() => readList(name));
    },
    get: async (name, id) => {
      noNested();
      checkName(name);
      return serial(async () => (await readList(name)).find((r) => r.id === id));
    },
    count: async (name) => {
      noNested();
      checkName(name);
      return serial(async () => (await readList(name)).length);
    },

    add: async (name, fields, { check } = {}) => {
      noNested();
      checkName(name);
      return serial(async () => {
        await guardWrite();
        const list = await readList(name);
        if (check) check(list.length);
        const t = now();
        const rec = writeClean({ ...fields, id: idGen(), createdAt: t, updatedAt: t });
        list.push(rec);
        await adapter.set(colKey(name), list);
        changed();
        return { ...rec };
      });
    },

    update: async (name, id, patch) => {
      noNested();
      checkName(name);
      return serial(async () => {
        await guardWrite();
        const list = await readList(name);
        const i = list.findIndex((r) => r.id === id);
        if (i < 0) throw new StoreError("not_found", "Record not found.");
        const rec = writeClean({ ...list[i], ...patch, id, createdAt: list[i].createdAt, updatedAt: now() });
        list[i] = rec;
        await adapter.set(colKey(name), list);
        changed();
        return { ...rec };
      });
    },

    transact: async (name, fn) => {
      noNested();
      checkName(name);
      return serial(async () => {
        await guardWrite();
        const { list, result } = await fn(structuredClone(await readList(name)));
        const next = normalize(list);
        if (!Array.isArray(next) || !next.every((r) => r && typeof r.id === "string" && r.id)) {
          throw new StoreError("bad_data", "transact: every record needs an id.");
        }
        await adapter.set(colKey(name), next);
        changed();
        return result;
      });
    },

    transactMany: async (names, fn) => {
      noNested();
      const list = [...new Set(names)];
      for (const n of list) checkName(n);
      return serial(async () => {
        await guardWrite();
        const all = [...new Set([...list, SEQUENCES])];
        const lists = {};
        const olds = [];
        for (const n of all) { lists[n] = structuredClone(await readList(n)); olds.push([colKey(n), structuredClone(lists[n])]); }
        const dirty = new Set();
        const own = (n) => { if (!(n in lists) || (n === SEQUENCES && !list.includes(n))) throw new StoreError("bad_name", `Collection not in this transaction: ${n}`); return lists[n]; };
        const tx = {
          list: (n) => own(n).slice(),
          get: (n, id) => own(n).find((r) => r.id === id),
          count: (n) => own(n).length,
          add: (n, fields, { check } = {}) => {
            const l = own(n);
            if (check) check(l.length);
            const t = now();
            const rec = writeClean({ ...fields, id: idGen(), createdAt: t, updatedAt: t });
            l.push(rec); dirty.add(n);
            return { ...rec };
          },
          update: (n, id, patch) => {
            const l = own(n);
            const i = l.findIndex((r) => r.id === id);
            if (i < 0) throw new StoreError("not_found", "Record not found.");
            const rec = writeClean({ ...l[i], ...patch, id, createdAt: l[i].createdAt, updatedAt: now() });
            l[i] = rec; dirty.add(n);
            return { ...rec };
          },
          remove: (n, id) => {
            const l = own(n);
            const i = l.findIndex((r) => r.id === id);
            if (i < 0) return false;
            l.splice(i, 1); dirty.add(n);
            return true;
          },
          nextNumber: (prefix, { year = new Date().getFullYear() } = {}) => {
            const id = `${prefix}-${year}`;
            const seq = lists[SEQUENCES];
            const i = seq.findIndex((r) => r.id === id);
            const last = (i < 0 ? 0 : seq[i].last) + 1;
            const t = now();
            if (i < 0) seq.push({ id, prefix, year, last, createdAt: t, updatedAt: t }); else seq[i] = { ...seq[i], last, updatedAt: t };
            dirty.add(SEQUENCES);
            return formatSerial(prefix, year, last);
          },
        };
        let result;
        inTx = true;
        try { result = await fn(tx); } finally { inTx = false; }
        if (dirty.size) {
          const entries = [...dirty].map((n) => [colKey(n), normalize(lists[n])]);
          await writeMany(entries, olds.filter(([k]) => entries.some(([e]) => e === k)));
          changed();
        }
        return result;
      });
    },

    remove: async (name, id) => {
      noNested();
      checkName(name);
      return serial(async () => {
        await guardWrite();
        const list = await readList(name);
        const next = list.filter((r) => r.id !== id);
        if (next.length === list.length) return false;
        await adapter.set(colKey(name), next);
        changed();
        return true;
      });
    },

    exportAll: () => serial(readAll),

    importAll: (data, { schemaVersion: from = schemaVersion, extra } = {}) =>
      serial(async () => {
        if (from > schemaVersion) {
          throw new StoreError("newer_schema", "That data was created by a newer version of this app.");
        }
        if (extra === undefined) await guardWrite();
        validateData(data);
        const migrated = normalize(await migrateData(normalize(data), from, schemaVersion, migrations));
        validateData(migrated);
        const meta = await adapter.get(metaKey);
        await commit(migrated, meta && !meta.pending ? meta.schemaVersion : schemaVersion, extra);
        changed();
      }),

    getExtra: () => serial(metaExtra),
    setExtra: (patch) =>
      serial(async () => {
        const meta = (await adapter.get(metaKey)) ?? { schemaVersion };
        await adapter.set(metaKey, { ...meta, extra: { ...(meta.extra ?? {}), ...patch } });
        changed();
      }),

    rewriteAll: (fn) =>
      serial(async () => {
        const data = await readAll();
        const meta = await adapter.get(metaKey);
        const out = await fn(structuredClone(data), { ...(meta?.extra ?? {}) });
        if (!out) return false;
        validateData(out.data);
        const next = normalize(out.data);
        await commit(next, meta && !meta.pending ? meta.schemaVersion : schemaVersion, out.extra);
        changed();
        return true;
      }),

    clearAll: () =>
      serial(async () => {
        await guardWrite();
        await commit({}, schemaVersion);
        changed();
      }),
  };
  return api;
}

let counter = 0;
export const newRecordId = () => defaultId();
function defaultId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  counter += 1;
  return `id-${Date.now().toString(36)}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
}
