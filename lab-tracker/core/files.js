export const MAX_FILE_BYTES = 20 * 1024 * 1024; // yedek / CSV ust siniri
// Dosya indirme / secme (yalniz tarayici). Hicbir ag istegi yapmaz; Blob adresi yereldir.
export function downloadText(filename, text, mime = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Kullaniciya dosya sectirir; { name, text } ya da vazgecilirse null doner.
export function pickTextFile(accept = ".json,application/json") {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.addEventListener("change", async () => {
      const f = input.files && input.files[0];
      if (f && f.size > MAX_FILE_BYTES) return reject(Object.assign(new Error("This file is too large (limit 20 MB)."), { code: "too_large" }));
      try { resolve(f ? { name: f.name, text: await f.text() } : null); } catch (e) { reject(e); }
    });
    input.addEventListener("cancel", () => resolve(null));
    input.click();
  });
}
