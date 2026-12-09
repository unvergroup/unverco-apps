// Yedek hatirlatma mantigi (saf) ve kalici depolama istegi. Hicbir ag istegi yok; yalniz yerel veri.
export const DUE_DAYS = 30;
export const DUE_TESTS = 5;

// last: { at: ISO metin, tests: yedek aninda tahlil sayisi } ya da null. Doner null (gerek yok) ya da { kind, days?, n? }.
export function backupDue({ last, tests, now = Date.now() }) {
  if (!(tests > 0)) return null;
  if (!last || !last.at || Number.isNaN(Date.parse(last.at))) return { kind: "never" };
  const days = Math.floor((now - Date.parse(last.at)) / 86400000);
  if (days >= DUE_DAYS) return { kind: "days", days };
  const added = tests - (Number.isInteger(last.tests) ? last.tests : 0);
  if (added >= DUE_TESTS) return { kind: "tests", n: added };
  return null;
}
export const dueKey = (d) => ({ never: "backup.dueNever", days: "backup.dueDays", tests: "backup.dueTests" })[d.kind];

export function readBackupMark(storage, key) {
  try { const o = JSON.parse(storage.getItem(key)); return o && typeof o.at === "string" ? { at: o.at, tests: Number.isInteger(o.tests) ? o.tests : 0 } : null; } catch { return null; }
}
export function writeBackupMark(storage, key, tests, now = new Date()) {
  try { storage.setItem(key, JSON.stringify({ at: now.toISOString(), tests })); } catch { /* yalniz yerel ipucu */ }
}

// Kalici depolama: ilk kayitta bir kez istenir; sonuc sessizce saklanir (kullaniciya gosterilmez).
export async function requestPersistOnce(nav, storage, key) {
  try {
    if (storage && storage.getItem(key) !== null) return;
    if (!nav || !nav.storage || typeof nav.storage.persist !== "function") return;
    const ok = await nav.storage.persist();
    if (storage) storage.setItem(key, ok ? "1" : "0");
  } catch { /* desteklenmiyor / reddedildi: sessiz */ }
}
