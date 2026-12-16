// Dosya indirme / secme (yalniz tarayici). Hicbir ag istegi yapmaz; Blob adresi yereldir.
// Onizleme kipinde indirme kapatilir (app.js setDownloadsEnabled(false) cagirir); dosya hic olusmaz.
let downloadsEnabled = true;
export const setDownloadsEnabled = (on) => { downloadsEnabled = Boolean(on); };
export const downloadsAreEnabled = () => downloadsEnabled;

export function downloadText(filename, text, mime = "application/json") {
  if (!downloadsEnabled) return false;
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

// Bayt -> metin. Once UTF-8; bozuk bayt (U+FFFD) cikarsa dosya Windows-1252 sayilir (ABD bankalarinin eski CSV'leri, Excel).
export function decodeText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const text = new TextDecoder("utf-8").decode(u8);
  return text.includes("\uFFFD") ? decodeCp1252(u8) : text;
}

// windows-1252 elle cozulur: bazi ortamlarda TextDecoder("windows-1252") ya hic yok ya da (sistem ICU'lu Node 20)
// 0x80-0x9F'yi ISO-8859-1 gibi cozup "€" yerine kontrol karakteri verir. WHATWG tablosu buradadir.
const CP1252_80 = "\u20AC\u0081\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u008D\u017D\u008F"
  + "\u0090\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u009D\u017E\u0178";
export function decodeCp1252(u8) {
  let out = "";
  for (let i = 0; i < u8.length; i++) {
    const b = u8[i];
    out += b >= 0x80 && b <= 0x9f ? CP1252_80[b - 0x80] : String.fromCharCode(b);
  }
  return out;
}

// Kullaniciya dosya sectirir; { name, text } ya da vazgecilirse null doner.
// maxBytes verilirse ve dosya ondan buyukse DOSYA OKUNMAZ: { name, size, tooLarge: true, text: "" } doner (bellek korumasi).
export function pickTextFile(accept = ".json,application/json", maxBytes = Infinity) {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", async () => {
      const f = input.files && input.files[0];
      if (f && f.size > maxBytes) { resolve({ name: f.name, size: f.size, tooLarge: true, text: "" }); return; }
      resolve(f ? { name: f.name, text: decodeText(await f.arrayBuffer()) } : null);
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
