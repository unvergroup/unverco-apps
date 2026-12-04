// Fotografi cihazda isler (tarayici): coz, en uzun kenari 1600 px'e kucult, JPEG 0.82, kucuk resim 480 px, istege bagli tarih-saat damgasi, SHA-256.
// Hicbir sey cihazdan cikmaz. Sonuc: { meta, bytes } (photos.js'e yazilir).
import { newRecordId } from "../../core/store.js";
import { sha256Hex } from "./logic/sha256.js";
import { fitSize, formatStamp, JPEG_QUALITY, MAX_EDGE, sourceProblem, takenAtOf, THUMB_EDGE, THUMB_QUALITY } from "./logic/image.js";

export class ImageError extends Error {
  constructor(code, message) { super(message); this.name = "ImageError"; this.code = code; }
}

async function decode(file) {
  if (typeof createImageBitmap === "function") {
    try { const b = await createImageBitmap(file); return { src: b, width: b.width, height: b.height, close: () => b.close() }; } catch { /* <img> yolunu dene */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("decode")); i.src = url; });
    if (!(img.naturalWidth > 0)) throw new Error("decode");
    return { src: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally { URL.revokeObjectURL(url); }
}

/** JPEG'e cevirir. toDataURL eszamanlidir; canvas.toBlob ise tarayici mesgulken (animasyon, yukleme) bosta-gorev kuyrugunda ~1 sn bekler (fotograf basina 3 sn). */
export async function toBlob(canvas, quality) {
  try {
    const url = canvas.toDataURL("image/jpeg", quality);
    if (url.startsWith("data:image/jpeg")) {
      const bin = atob(url.slice(url.indexOf(",") + 1));
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      if (arr.length > 0) return new Blob([arr], { type: "image/jpeg" });
    }
  } catch { /* canvas.toBlob yolu */ }
  return new Promise((resolve, reject) => {
    if (canvas.toBlob) canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", quality);
    else reject(new Error("encode"));
  });
}
const toBuffer = async (blob) => (blob.arrayBuffer ? blob.arrayBuffer() : new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsArrayBuffer(blob); }));

function stampOn(c, w, h, text) {
  const size = Math.max(16, Math.round(Math.min(w, h) * 0.035));
  c.font = `600 ${size}px -apple-system, "Segoe UI", Arial, sans-serif`;
  const pad = Math.round(size * 0.5), tw = c.measureText(text).width;
  c.fillStyle = "rgba(0,0,0,0.55)";
  c.fillRect(w - tw - pad * 3, h - size - pad * 2.2, tw + pad * 2, size + pad * 1.4);
  c.fillStyle = "#ffffff"; c.textBaseline = "alphabetic"; c.textAlign = "left";
  c.fillText(text, w - tw - pad * 2, h - pad * 1.6);
}

/** file: File | Blob (lastModified varsa cekim zamani). opts: { stamp, now } -> { meta, bytes } | ImageError */
export async function processPhoto(file, { stamp = false, now = Date.now(), canvas: ready = null } = {}) {
  // ready: zaten cizilmis tuval (ornek fotograflar): JPEG'e cevirip yeniden cozme gidis-donusu atlanir (yavas telefonda 12 fotografta saniyeler)
  const problem = ready ? null : sourceProblem(file);
  if (problem) throw new ImageError(problem, `Unsupported image: ${problem}`);
  let dec;
  try { dec = ready ? { src: ready, width: ready.width, height: ready.height, close: () => {} } : await decode(file); } catch { throw new ImageError(/hei[cf]/i.test(file.type + file.name) ? "heic" : "decode", "The image could not be read."); }
  const { takenAt, source } = takenAtOf(file.lastModified, now);
  try {
    const full = fitSize(dec.width, dec.height, MAX_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = full.width; canvas.height = full.height;
    const c = canvas.getContext("2d");
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, full.width, full.height);
    c.drawImage(dec.src, 0, 0, full.width, full.height);
    if (stamp) stampOn(c, full.width, full.height, formatStamp(takenAt));
    const fullBlob = await toBlob(canvas, JPEG_QUALITY);
    const th = fitSize(full.width, full.height, THUMB_EDGE);
    const tc = document.createElement("canvas");
    tc.width = th.width; tc.height = th.height;
    const tctx = tc.getContext("2d");
    tctx.imageSmoothingQuality = "high";
    tctx.drawImage(canvas, 0, 0, th.width, th.height);
    const thumbBlob = await toBlob(tc, THUMB_QUALITY);
    canvas.width = 1; canvas.height = 1; tc.width = 1; tc.height = 1;
    const bytes = await toBuffer(fullBlob), thumb = await toBuffer(thumbBlob);
    const hash = await sha256Hex(new Uint8Array(bytes));
    return { meta: { id: newRecordId(), w: full.width, h: full.height, tw: th.width, th: th.height, hash, takenAt, addedAt: now, source, stamped: Boolean(stamp), thumb }, bytes };
  } finally { dec.close(); }
}

/** Kayitli kucuk resim / tam fotograf -> object URL (cagiran revoke eder). */
export const bufferUrl = (buf, type = "image/jpeg") => URL.createObjectURL(new Blob([buf], { type }));
