import { isIso } from "./dates.js";
import { COLORS, ICONS, LIMITS, MISS_RULES, validateChallenge, validateCertName } from "./validate.js";

export const MAX_PHOTO_BLOB_BYTES = 2 * 1024 * 1024;
const jpegBlobOk = (b64) => b64.startsWith("/9j") && Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0) <= MAX_PHOTO_BLOB_BYTES;
export const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
export const COLLECTIONS = Object.freeze(["challenges", "days", "photos", "photoBlobs", "celebrations", "prefs"]);
export const PHOTO_COLLECTIONS = Object.freeze(["photos", "photoBlobs"]);
const KINDS = ["first", "comeback", "m7", "m14", "m21", "m30", "m50", "m75", "m100", "finish"];
const BACKUP_EVERY_DAYS = 7;

const isTime = (v) => typeof v === "string" && v.length <= 40 && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z?$/.test(v) && !Number.isNaN(Date.parse(v));
const b64ok = (s) => typeof s === "string" && s.length > 0 && s.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(s);
const pick = (v, allowed, def) => (allowed.includes(v) ? v : def);

export function exportData(all, { includePhotos = false } = {}) {
  const out = {};
  for (const k of COLLECTIONS) {
    if (PHOTO_COLLECTIONS.includes(k) && !includePhotos) continue;
    out[k] = (all[k] ?? []).map((r) => ({ ...r }));
  }
  return out;
}

export function backupInfo(data) {
  return { hasPhotos: Array.isArray(data.photos) && data.photos.length > 0, counts: { challenges: data.challenges?.length ?? 0, days: data.days?.length ?? 0, celebrations: data.celebrations?.length ?? 0 } };
}

export function defaultPrefs() {
  return { locale: "en", theme: "dark", effects: "full", dayEndHour: 0, paper: "letter", certName: "", onboarded: false, backupReminder: true, lastBackupAt: null, backupNudgeSnoozedUntil: null, persistAsked: false };
}

export function sanitizePrefs(p) {
  const d = defaultPrefs();
  return {
    locale: pick(p?.locale, ["en", "de", "fr", "es", "zh", "tr"], d.locale), theme: pick(p?.theme, ["dark", "light", "system"], d.theme), effects: pick(p?.effects, ["full", "calm", "off"], d.effects),
    dayEndHour: Number.isInteger(p?.dayEndHour) && p.dayEndHour >= 0 && p.dayEndHour <= 4 ? p.dayEndHour : 0, paper: pick(p?.paper, ["letter", "a4"], d.paper),
    certName: validateCertName(typeof p?.certName === "string" ? p.certName.slice(0, LIMITS.certNameMax) : "").value, onboarded: p?.onboarded === true, backupReminder: p?.backupReminder !== false,
    lastBackupAt: isTime(p?.lastBackupAt) ? p.lastBackupAt : null, backupNudgeSnoozedUntil: isTime(p?.backupNudgeSnoozedUntil) ? p.backupNudgeSnoozedUntil : null, persistAsked: p?.persistAsked === true,
  };
}

export function sanitizeData(data) {
  let dropped = 0;
  const now = new Date().toISOString();
  const list = (k) => (Array.isArray(data?.[k]) ? data[k] : []);
  const seen = new Set();
  const challenges = [];
  for (const r of list("challenges")) {
    const v = r && typeof r.id === "string" && ID_RE.test(r.id) && !seen.has(r.id) ? validateChallenge(r) : null;
    const startOk = v && isIso(r.startDate);
    if (!v || !v.ok || !startOk || !Number.isInteger(r.attempt) || r.attempt < 1) { dropped++; continue; }
    seen.add(r.id);
    const status = pick(r.status, ["active", "finished", "archived"], "active");
    challenges.push({ ...v.value, id: r.id, attempt: r.attempt, status, finishedOn: isIso(r.finishedOn) ? r.finishedOn : "", order: Number.isInteger(r.order) ? r.order : challenges.length, createdAt: isTime(r.createdAt) ? r.createdAt : now });
  }
  const byId = new Map(challenges.map((c) => [c.id, c]));
  const keys = new Set();
  const days = [];
  for (const r of list("days")) {
    const c = byId.get(r?.challengeId);
    const key = c && `${r.challengeId}|${r.attempt}|${r.date}`;
    if (!c || typeof r.id !== "string" || !ID_RE.test(r.id) || !Number.isInteger(r.attempt) || r.attempt < 1 || r.attempt > c.attempt || !isIso(r.date) || keys.has(key)) { dropped++; continue; }
    const doneTaskIds = [...new Set((Array.isArray(r.doneTaskIds) ? r.doneTaskIds : []).filter((x) => typeof x === "string" && ID_RE.test(x)))];
    const rest = r.rest === true;
    if (!rest && !doneTaskIds.length) { dropped++; continue; }
    keys.add(key);
    days.push({ id: r.id, challengeId: r.challengeId, attempt: r.attempt, date: r.date, doneTaskIds: rest ? [] : doneTaskIds, rest });
  }
  const blobs = new Map();
  for (const b of list("photoBlobs")) {
    if (b && typeof b.id === "string" && ID_RE.test(b.id) && b.mime === "image/jpeg" && b64ok(b.b64) && jpegBlobOk(b.b64) && !blobs.has(b.id)) blobs.set(b.id, b); else dropped++;
  }
  const photoKeys = new Set();
  const photos = [];
  const usedBlobs = new Set();
  for (const r of list("photos")) {
    const c = byId.get(r?.challengeId);
    const key = c && `${r.challengeId}|${r.attempt}|${r.date}`;
    const okNum = (n) => Number.isInteger(n) && n > 0 && n < 50_000_000;
    if (!c || typeof r.id !== "string" || !blobs.has(r.id) || !Number.isInteger(r.attempt) || r.attempt < 1 || !isIso(r.date) || !okNum(r.width) || !okNum(r.height) || !okNum(r.bytes) || photoKeys.has(key)) { dropped++; continue; }
    photoKeys.add(key);
    usedBlobs.add(r.id);
    photos.push({ id: r.id, challengeId: r.challengeId, attempt: r.attempt, date: r.date, width: r.width, height: r.height, bytes: r.bytes, createdAt: isTime(r.createdAt) ? r.createdAt : now });
  }
  const photoBlobs = [];
  for (const [id, b] of blobs) { if (usedBlobs.has(id)) photoBlobs.push({ id, mime: "image/jpeg", b64: b.b64 }); else dropped++; }
  const celKeys = new Set();
  const celebrations = [];
  for (const r of list("celebrations")) {
    const key = r && `${r.challengeId}|${r.attempt}|${r.kind}`;
    if (!r || typeof r.id !== "string" || !ID_RE.test(r.id) || !byId.has(r.challengeId) || !Number.isInteger(r.attempt) || !KINDS.includes(r.kind) || !isIso(r.on) || celKeys.has(key)) { dropped++; continue; }
    celKeys.add(key);
    celebrations.push({ id: r.id, challengeId: r.challengeId, attempt: r.attempt, kind: r.kind, on: r.on });
  }
  const pr = list("prefs").find((r) => r && r.id === "prefs");
  const prefs = pr ? [{ ...sanitizePrefs(pr), id: "prefs" }] : [];
  return { data: { challenges, days, photos, photoBlobs, celebrations, prefs }, report: { dropped } };
}

export function shouldNudge({ prefs, dayCount, now = new Date() }) {
  if (!prefs.backupReminder || dayCount < 1) return { show: false };
  if (prefs.backupNudgeSnoozedUntil && Date.parse(prefs.backupNudgeSnoozedUntil) > now.getTime()) return { show: false };
  if (!prefs.lastBackupAt) return { show: true, daysAgo: null };
  const daysAgo = Math.floor((now.getTime() - Date.parse(prefs.lastBackupAt)) / 86400000);
  return daysAgo >= BACKUP_EVERY_DAYS ? { show: true, daysAgo } : { show: false };
}
