// Dosya indirme / secme (yalniz tarayici). Hicbir ag istegi yapmaz; Blob adresi yereldir.

/** iPhone / iPad ana ekran uygulamasi mi? (navigator.standalone yalniz iOS'ta vardir.) Orada <a download> ve window.print() guvenilmez. */
export const needsFileDelivery = (win = globalThis.window) => win?.navigator?.standalone === true;

/**
 * Dosyayi kullaniciya verir. -> Promise<"shared" | "cancelled" | "downloaded">
 * iPhone ana ekran uygulamasinda paylasim sayfasi (Dosyalara Kaydet / Yazdir) kullanilir; olmazsa indirme.
 * Blob adresi 60 sn acik kalir: iOS indirmeyi gec baslatir, 1 sn'de kapatilan adres bos dosya birakiyordu.
 */
export async function deliverFile({ filename, data, mime, title = "" }, { win = globalThis.window, share = needsFileDelivery(win) } = {}) {
  const nav = win.navigator || {};
  if (share && typeof win.File === "function" && typeof nav.share === "function") {
    const file = new win.File([data], filename, { type: mime });
    if (typeof nav.canShare !== "function" || nav.canShare({ files: [file] })) {
      try { await nav.share({ files: [file], title: title || filename }); return "shared"; }
      catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
    }
  }
  const url = win.URL.createObjectURL(new win.Blob([data], { type: mime }));
  const a = win.document.createElement("a");
  a.href = url; a.download = filename; a.rel = "noopener";
  win.document.body.append(a); a.click(); a.remove();
  win.setTimeout(() => win.URL.revokeObjectURL(url), 60000);
  return "downloaded";
}

export function downloadText(filename, text, mime = "application/json", opts = {}) {
  // CSV: Excel para simgelerini ve aksanli harfleri dogru okusun diye basa UTF-8 imi (BOM) konur.
  if (mime === "text/csv" && !text.startsWith("\uFEFF")) text = "\uFEFF" + text;
  return deliverFile({ filename, data: text, mime: `${mime};charset=utf-8` }, opts);
}

const MAX_TEXT_BYTES = 50 * 1024 * 1024;

// Kullaniciya dosya sectirir; { name, text } ya da vazgecilirse null doner. Files over 50 MB are refused unread.
export function pickTextFile(accept = ".json,application/json") {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", async () => {
      const f = input.files && input.files[0];
      if (f && f.size > MAX_TEXT_BYTES) {
        const message = "This file is larger than 50 MB, so it was not opened. Choose a smaller CSV or backup file.";
        return reject(Object.assign(new Error(message), { userMessage: message }));
      }
      try { resolve(f ? { name: f.name, text: await f.text() } : null); } catch (e) { reject(e); }
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
