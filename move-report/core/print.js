// TEK YAZDIRMA GECIDI. Uygulamadaki her "Print / PDF" dugmesi buradan gecer; moduller window.print() ya da navigator.share() cagirmaz (tests/files.test.mjs yasaklar).
// Belge tek kaynaktan cizilir (modules/report/print/*.js yerlesim + paint.js): ayni sayfa goruntuleri
//   - iPhone / iPad ana ekran uygulamasinda (window.print() orada sessizce yok sayilir) -> PDF -> paylasim sayfasi,
//   - bilgisayar, Android, Safari sekmesi -> #print-root icine beyaz sayfa goruntuleri + window.print() (@page Letter / A4, kenar 0),
//   - "Download PDF" -> dogrudan dosya.
// Sayfa sayfa islenir: tum sayfalar ayni anda canvas olarak bellekte durmaz.
import { base64ToBytes, buildPdf } from "./pdf.js";
import { paintLayout } from "../modules/report/print/paint.js";

export const DPI = 200;
export const JPEG_Q = 0.9;
export const needsFileDelivery = (win = globalThis.window) => win?.navigator?.standalone === true;

/** Yerlesim -> JPEG veri adresleri (sayfa basina bir tane). */
export async function renderPages(layout, { document: d = globalThis.document, loadPhoto, logos }) {
  const urls = [];
  await paintLayout(layout, { document: d, loadPhoto, logos, onPage: (canvas) => { urls.push(canvas.toDataURL("image/jpeg", JPEG_Q)); } });
  return urls;
}

export function pagesToPdf(urls, title = "") {
  const pages = urls.map((u) => ({ jpeg: base64ToBytes(u) }));
  if (pages.some((p) => !p.jpeg)) throw new Error("page_render_failed");
  return buildPdf(pages, { dpi: DPI, title });
}

/** PDF'i paylasim sayfasina verir; olmazsa indirir. -> "shared" | "cancelled" | "downloaded" */
export async function deliverPdf({ bytes, filename, title = "", forceDownload = false }, { win = globalThis.window } = {}) {
  const name = /\.pdf$/i.test(filename) ? filename : `${filename}.pdf`;
  const nav = win.navigator;
  if (!forceDownload && typeof win.File === "function" && typeof nav.share === "function") {
    const file = new win.File([bytes], name, { type: "application/pdf" });
    if (typeof nav.canShare !== "function" || nav.canShare({ files: [file] })) {
      try { await nav.share({ files: [file], title }); return "shared"; }
      catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
    }
  }
  const url = win.URL.createObjectURL(new win.Blob([bytes], { type: "application/pdf" }));
  const a = win.document.createElement("a");
  a.href = url; a.download = name; a.rel = "noopener";
  win.document.body.append(a); a.click(); a.remove();
  win.setTimeout(() => win.URL.revokeObjectURL(url), 60000);
  return "downloaded";
}

let cleanupPrev = null;
/** Bilgisayarda tarayicinin yazdirma penceresi: sayfa goruntuleri #print-root'a konur, body[data-paper] @page'i secer. */
export async function printPages(urls, { paper = "letter", title = "", win = globalThis.window, doc = globalThis.document } = {}) {
  if (cleanupPrev) cleanupPrev();
  const root = doc.getElementById("print-root");
  const imgs = urls.map((u, i) => {
    const img = doc.createElement("img");
    img.className = "print-page"; img.alt = `${title} ${i + 1}`; img.src = u;
    return img;
  });
  root.replaceChildren(...imgs);
  await Promise.all(imgs.map((im) => (typeof im.decode === "function" ? im.decode().catch(() => {}) : Promise.resolve())));
  const old = doc.title;
  if (title) doc.title = title;
  doc.body.dataset.paper = paper === "a4" ? "a4" : "letter";
  doc.body.classList.add("printing");
  let done = false;
  const cleanup = () => { if (done) return; done = true; cleanupPrev = null; doc.title = old; root.replaceChildren(); doc.body.classList.remove("printing"); delete doc.body.dataset.paper; };
  cleanupPrev = cleanup;
  win.addEventListener("afterprint", cleanup, { once: true });
  win.print();
}

/** Uygulamanin tek yazdirma kapisi. mode: "print" (varsayilan; iPhone ana ekranda paylasim) | "download". -> "printed" | "shared" | "cancelled" | "downloaded" */
export async function requestPrint({ layout, paper, title, filename, loadPhoto, logos, mode = "print" }, { win = globalThis.window, doc = globalThis.document } = {}) {
  const urls = await renderPages(layout, { document: doc, loadPhoto, logos });
  if (mode === "download" || needsFileDelivery(win)) return deliverPdf({ bytes: pagesToPdf(urls, title), filename, title, forceDownload: mode === "download" }, { win });
  await printPages(urls, { paper, title, win, doc });
  return "printed";
}
