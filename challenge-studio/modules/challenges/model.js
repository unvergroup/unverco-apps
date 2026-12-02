import { backupFileName, backupTooLarge, createBackup, parseBackup, restoreBackup } from "../../core/backup.js";
import { purgeCorruptCopies } from "../../core/store.js";
import { activeOf, canStart } from "./logic/active.js";
import { exportData, backupInfo, defaultPrefs, sanitizeData, sanitizePrefs, shouldNudge } from "./logic/backup-schema.js";
import { badgeBoard, pendingCelebrations } from "./logic/badges.js";
import { todayKey } from "./logic/dates.js";
import { attemptSummaries, keepGoing, setRest, setTask, startOver, summarize } from "./logic/engine.js";
import { localizeChallenge, templateToChallenge } from "./logic/library.js";
import { validateChallenge } from "./logic/validate.js";

const code = (c, extra = {}) => Object.assign(new Error(c), { code: c, ...extra });
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

export function createModel({ store, config, ids, adapterKind, purgeCorrupt = null }) {
  const S = { challenges: [], days: [], photos: [], celebrations: [], prefs: defaultPrefs() };
  const urls = new Map();
  let blobsLoad = null;
  const dropBlobCache = () => { blobsLoad = null; };
  const blobMap = () => {
    if (!blobsLoad) blobsLoad = store.list("photoBlobs").then((l) => new Map(l.map((r) => [r.id, r]))).catch((e) => { blobsLoad = null; throw e; });
    return blobsLoad;
  };
  let undoSnap = null;

  const today = () => todayKey(new Date(), S.prefs.dayEndHour);
  const recordsOf = (c) => S.days.filter((d) => d.challengeId === c.id);
  const summary = (c) => summarize(c, recordsOf(c), today());
  const get = (id) => S.challenges.find((c) => c.id === id);
  let localizer = null;
  const view = (c) => (c && localizer ? localizer(c) : c);

  async function load() {
    dropBlobCache();
    undoSnap = null;
    const [challenges, days, photos, celebrations, prefs] = await Promise.all(["challenges", "days", "photos", "celebrations", "prefs"].map((n) => store.list(n)));
    S.challenges = challenges.sort(byOrder);
    S.days = days; S.photos = photos; S.celebrations = celebrations;
    S.prefs = prefs[0] ? { ...defaultPrefs(), ...sanitizePrefs(prefs[0]), id: "prefs" } : defaultPrefs();
    return S;
  }

  async function syncStatus() {
    let changed = false;
    for (const c of S.challenges) {
      if (c.status === "archived") continue;
      const s = summary(c);
      if (s.state === "finished" && c.status === "active") { await store.update("challenges", c.id, { status: "finished", finishedOn: s.finishedOn }); changed = true; }
      else if (s.state !== "finished" && c.status === "finished") { await store.update("challenges", c.id, { status: "active", finishedOn: "" }); changed = true; }
    }
    if (changed) S.challenges = (await store.list("challenges")).sort(byOrder);
  }

  async function celebrate(c, kinds = null) {
    const fresh = get(c.id) ?? c;
    let pend = pendingCelebrations({ challenge: fresh, records: S.days, today: today(), existing: S.celebrations });
    if (kinds) pend = pend.filter((p) => kinds.includes(p.kind));
    if (!pend.length) return [];
    await store.transact("celebrations", (list) => {
      const add = pend.filter((p) => !list.some((e) => e.challengeId === p.challengeId && e.attempt === p.attempt && e.kind === p.kind));
      return { list: [...list, ...add], result: null };
    });
    S.celebrations = await store.list("celebrations");
    return pend;
  }

  async function afterDayWrite(c) {
    S.days = await store.list("days");
    await syncStatus();
    const fresh = get(c.id) ?? c;
    return { celebrations: await celebrate(fresh), summary: summary(fresh) };
  }

  const sameDay = (r, k) => r.challengeId === k.challengeId && r.attempt === k.attempt && r.date === k.date;
  async function writeDays(c, date, fn) {
    const key = { challengeId: c.id, attempt: c.attempt, date };
    let before = null;
    await store.transact("days", (list) => { const old = list.find((r) => sameDay(r, key)); before = old ? structuredClone(old) : null; return { list: fn(list), result: null }; });
    undoSnap = { key, before };
    return afterDayWrite(c);
  }

  const model = {
    state: S, today, summary, recordsOf, load, syncStatus, celebrate,
    setLocalizer(fn) { localizer = fn; },
    get: (id) => view(get(id)),
    all: () => S.challenges.map(view),
    active: () => activeOf(S.challenges).map(view),
    finished: () => S.challenges.filter((c) => c.status === "finished").map(view),
    archived: () => S.challenges.filter((c) => c.status === "archived").map(view),
    todayRecord: (c) => recordsOf(c).find((r) => r.attempt === c.attempt && r.date === today()),
    recordFor: (c, date) => recordsOf(c).find((r) => r.attempt === c.attempt && r.date === date),
    attempts: (c) => attemptSummaries(c, recordsOf(c)),
    badges: (c) => badgeBoard({ challenge: c, records: S.days, today: today(), existing: S.celebrations }),
    nudge: () => shouldNudge({ prefs: S.prefs, dayCount: S.days.length }),
    canStart: () => canStart(S.challenges, { mode: config.mode }),
    photoStorage: adapterKind === "indexedDB",

    stats(c) {
      const s = summary(c), recs = recordsOf(c).filter((r) => r.attempt === c.attempt);
      let best = 0, run = 0;
      for (const g of s.grid) { if (g.status === "done") { run++; best = Math.max(best, run); } else if (g.status !== "rest" && g.status !== "future" && !(g.status === "today")) run = 0; }
      const ids2 = new Set(c.tasks.map((t) => t.id));
      return { days: s.completed, bestStreak: best, tasks: recs.reduce((n, r) => n + r.doneTaskIds.filter((x) => ids2.has(x)).length, 0) };
    },

    async startChallenge(input) {
      const v = validateChallenge(input, { today: today() });
      if (!v.ok) throw code("invalid", { errors: v.errors });
      const list = await store.list("challenges");
      const ok = canStart(list, { mode: config.mode });
      if (!ok.ok) throw code(ok.reason);
      const order = list.reduce((m, c) => Math.max(m, c.order ?? 0), -1) + 1;
      const rec = await store.add("challenges", { ...v.value, attempt: 1, status: "active", finishedOn: "", order });
      await load();
      return rec;
    },
    quickStart: (templateId, dict) => model.startChallenge(templateToChallenge(templateId, dict, { today: today() })),
    runAgain: (c) => model.startChallenge({ templateId: c.templateId, name: c.name, icon: c.icon, color: c.color, durationDays: c.durationDays, tasks: c.tasks, startDate: today(), missRule: c.missRule, restAllowance: c.restAllowance }),
    async updateChallenge(id, input) {
      const v = validateChallenge(input, {});
      if (!v.ok) throw code("invalid", { errors: v.errors });
      const { name, icon, color, durationDays, tasks, startDate, missRule, restAllowance } = v.value;
      await store.update("challenges", id, { name, icon, color, durationDays, tasks, startDate, missRule, restAllowance });
      await load(); await syncStatus(); await load();
    },
    async setMissRule(c, missRule) { await store.update("challenges", c.id, { missRule }); await load(); },
    async keepGoing(c) { await store.update("challenges", c.id, { missRule: keepGoing(c).missRule }); await load(); },
    async startOver(c) {
      const n = startOver(c, today());
      await store.update("challenges", c.id, { attempt: n.attempt, startDate: n.startDate, status: "active", finishedOn: "" });
      await load();
    },
    async setArchived(c, on) { await store.update("challenges", c.id, { status: on ? "archived" : "active", finishedOn: on ? c.finishedOn : "" }); await load(); await syncStatus(); await load(); },
    async remove(c) {
      let gone = [];
      await store.transactMany(["challenges", "days", "photos", "photoBlobs", "celebrations"], (tx) => {
        const pids = tx.list("photos").filter((p) => p.challengeId === c.id).map((p) => p.id);
        tx.remove("challenges", c.id);
        for (const r of tx.list("days")) if (r.challengeId === c.id) tx.remove("days", r.id);
        for (const r of tx.list("celebrations")) if (r.challengeId === c.id) tx.remove("celebrations", r.id);
        for (const pid of pids) { tx.remove("photos", pid); tx.remove("photoBlobs", pid); }
        gone = pids;
      });
      for (const pid of gone) { const u = urls.get(pid); if (u) { URL.revokeObjectURL(u); urls.delete(pid); } }
      await load();
    },

    toggleTask: (c, date, taskId, checked) => writeDays(c, date, (list) => setTask(c, list, { date, taskId, checked, today: today() })),
    setRest: (c, date, on, force = false) => writeDays(c, date, (list) => setRest(c, list, { date, rest: on, today: today(), force })),
    async undo() {
      if (!undoSnap) return false;
      const snap = undoSnap; undoSnap = null;
      if (!get(snap.key.challengeId)) return false;
      await store.transact("days", (list) => ({ list: [...list.filter((r) => !sameDay(r, snap.key)), ...(snap.before ? [snap.before] : [])], result: null }));
      S.days = await store.list("days");
      await syncStatus();
      return true;
    },

    photosOf: (c) => S.photos.filter((p) => p.challengeId === c.id && p.attempt === c.attempt).sort((a, b) => (a.date < b.date ? -1 : 1)),
    async addPhoto(c, date, { b64, width, height, bytes }) {
      const pid = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
      await store.transactMany(["photos", "photoBlobs"], (tx) => {
        const old = tx.list("photos").find((p) => p.challengeId === c.id && p.attempt === c.attempt && p.date === date);
        if (old) { tx.remove("photos", old.id); tx.remove("photoBlobs", old.id); }
        ids.push(pid); tx.add("photos", { challengeId: c.id, attempt: c.attempt, date, width, height, bytes });
        ids.push(pid); tx.add("photoBlobs", { mime: "image/jpeg", b64 });
      });
      S.photos = await store.list("photos"); dropBlobCache();
    },
    async removePhoto(id) {
      await store.transactMany(["photos", "photoBlobs"], (tx) => { tx.remove("photos", id); tx.remove("photoBlobs", id); });
      S.photos = await store.list("photos"); dropBlobCache();
      const u = urls.get(id); if (u) { URL.revokeObjectURL(u); urls.delete(id); }
    },
    async photoUrl(id) {
      if (urls.has(id)) return urls.get(id);
      const map = await blobMap();
      if (urls.has(id)) return urls.get(id);
      const rec = map.get(id);
      if (!rec) return null;
      map.delete(id);
      const bin = atob(rec.b64), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const u = URL.createObjectURL(new Blob([u8], { type: rec.mime }));
      urls.set(id, u);
      return u;
    },
    async persistOnce() {
      if (S.prefs.persistAsked) return;
      try { if (globalThis.navigator?.storage?.persist) await globalThis.navigator.storage.persist(); } catch { }
      await model.savePrefs({ persistAsked: true });
    },

    async savePrefs(patch) {
      await store.transact("prefs", (list) => ({ list: [{ ...defaultPrefs(), ...S.prefs, ...(list[0] ?? {}), ...patch, id: "prefs" }], result: null }));
      S.prefs = { ...S.prefs, ...patch };
    },
    async makeBackup({ includePhotos }) {
      const data = exportData(await store.exportAll(), { includePhotos });
      const text = JSON.stringify(createBackup({ appId: config.appId, schemaVersion: store.schemaVersion, data }));
      return { text, filename: backupFileName(config.fileSlug), tooLarge: backupTooLarge(text) };
    },
    async markBackedUp() { await model.savePrefs({ lastBackupAt: new Date().toISOString(), backupNudgeSnoozedUntil: null }); },
    inspectBackup(text) {
      const p = parseBackup(text, { appId: config.appId, schemaVersion: store.schemaVersion });
      return backupInfo(p.data);
    },
    async restore(text) { const r = await restoreBackup({ store, text, appId: config.appId, prepare: sanitizeData }); for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); await load(); await syncStatus(); await load(); return r; },
    async deleteAll() { await store.clearAll(); try { (purgeCorrupt ?? (() => purgeCorruptCopies(globalThis.localStorage, config.storagePrefix)))(); } catch { } for (const u of urls.values()) URL.revokeObjectURL(u); urls.clear(); await load(); },
  };
  return model;
}
