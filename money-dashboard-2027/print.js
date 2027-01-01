// TEK YAZDIRMA KAPISI. Moduller window.print() ya da navigator.share() cagirmaz; printDocument'ten gecer.
//   - Bilgisayar, Android, Safari sekmesi: tarayicinin yazdirma penceresi (Yazdir / PDF olarak kaydet). Belge basligi gecici olarak dosya adi olur.
//   - iPhone / iPad ana ekran uygulamasi: window.print() orada SESSIZCE yok sayilir. Belge modeli (doc) verildiyse sayfa goruntulerinden
//     PDF yapilir (core/canvas-doc.js + core/pdf.js) ve paylasim sayfasina verilir (Yazdir / Dosyalara Kaydet); paylasim yoksa indirilir.
// doc: belge modeli { title, period, sections[], notes[] } (bkz. core/canvas-doc.js layoutDoc); document: tarayici belgesi (testte sahte).
import { docToPdf } from "./canvas-doc.js";
import { deliverFile, needsFileDelivery } from "./files.js";

/** -> Promise<"printed" | "shared" | "cancelled" | "downloaded"> */
export async function printDocument({ title, doc: model, paper = "letter", filename, win = globalThis.window, document: d = globalThis.document } = {}) {
  if (needsFileDelivery(win) && model) {
    const bytes = await docToPdf({ doc: model, paper, title: title || model.title || "" }, { document: d });
    const name = `${String(filename || title || "document").replace(/[\\/:*?"<>|]+/g, "-")}.pdf`;
    return deliverFile({ filename: name, data: bytes, mime: "application/pdf", title }, { win, share: true });
  }
  const old = d.title;
  if (title) d.title = title;
  try {
    win.print();
  } finally {
    d.title = old;
  }
  return "printed";
}
