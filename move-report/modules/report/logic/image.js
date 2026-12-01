// Fotograf boyut / bicim hesaplari (saf). Tarayicidaki canvas islemi photo-process.js'tedir.
export const MAX_EDGE = 1600; // saklanan fotografin en uzun kenari (px)
export const THUMB_EDGE = 480; // kucuk resim (liste, PDF ve karsilastirma)
export const JPEG_QUALITY = 0.82;
export const THUMB_QUALITY = 0.75;
export const MAX_SOURCE_BYTES = 40 * 1024 * 1024; // bundan buyuk kaynak dosya okunmaz (bellek koruma)

/** En uzun kenar max'i gecmesin; asla buyutme. -> { width, height, scale } */
export function fitSize(width, height, max = MAX_EDGE) {
  const w = Math.max(1, Math.round(Number(width) || 0)), h = Math.max(1, Math.round(Number(height) || 0));
  const longest = Math.max(w, h);
  if (longest <= max) return { width: w, height: h, scale: 1 };
  const scale = max / longest;
  return { width: Math.max(1, Math.round(w * scale)), height: Math.max(1, Math.round(h * scale)), scale };
}

const HEIC_RE = /\.(heic|heif|heics)$/i;
export const isHeic = (f) => /^image\/hei[cf]/i.test(f?.type ?? "") || HEIC_RE.test(f?.name ?? "");
const IMG_EXT = /\.(jpe?g|png|webp|gif|bmp|avif)$/i;

/** Dosya neden kabul edilmez? null = kabul. "heic" | "not-image" | "too-large" | "empty" */
export function sourceProblem(file) {
  if (!file || !(file.size > 0)) return "empty";
  if (isHeic(file)) return "heic";
  if (!(/^image\//i.test(file.type ?? "") || IMG_EXT.test(file.name ?? ""))) return "not-image";
  if (file.size > MAX_SOURCE_BYTES) return "too-large";
  return null;
}

/** Cekim zamani: dosyanin lastModified degeri makulse o, degilse ekleme zamani. -> { takenAt, source } */
export function takenAtOf(lastModified, now = Date.now()) {
  const ok = Number.isFinite(lastModified) && lastModified > 946684800000 && lastModified <= now + 86400000; // 2000'den once ya da gelecek: guvenilmez
  return ok ? { takenAt: lastModified, source: "file" } : { takenAt: now, source: "added" };
}

const p2 = (n) => String(n).padStart(2, "0");
/** Yerel saat: "2026-11-27 09:04" (fotograf damgasi). */
export function formatStamp(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** "Nov 27, 2026, 9:04 AM" (alt yazi ve PDF). */
export function formatWhen(ms, locale = "en-US") {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(d);
}

export const approxBytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(n >= 10485760 ? 0 : 1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
