// PNG paylasimi / indirme (TEK gecit; baska dosyada navigator.share yok). Paylasim yoksa dosya indirilir. Ag istegi yok.
import { downloadsAreEnabled } from "./files.js";

export const canvasToBlob = (canvas) => new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("png_failed"))), "image/png"));

/** -> "shared" | "cancelled" | "downloaded" */
export async function deliverPng(blob, filename, { title = "", text = "", win = globalThis.window } = {}) {
  const nav = win.navigator;
  if (typeof win.File === "function" && typeof nav.share === "function") {
    const file = new win.File([blob], filename, { type: "image/png" });
    if (typeof nav.canShare !== "function" || nav.canShare({ files: [file] })) {
      try { await nav.share({ files: [file], title, text }); return "shared"; }
      catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
    }
  }
  return downloadBlob(blob, filename, win) ? "downloaded" : "cancelled";
}
export function downloadBlob(blob, filename, win = globalThis.window) {
  if (!downloadsAreEnabled()) return false;
  const url = win.URL.createObjectURL(blob);
  const a = win.document.createElement("a");
  a.href = url; a.download = filename; a.rel = "noopener";
  win.document.body.append(a); a.click(); a.remove();
  win.setTimeout(() => win.URL.revokeObjectURL(url), 60000);
  return true;
}
