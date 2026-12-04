// Indirilen PDF dosya adlari: arayuz dilinde ("état-des-lieux-…-sortie-2026-11-27.pdf", "验房报告-…-退租-2026-11-27.pdf").
// Unicode harf ve rakamlar korunur (aksanli Latin, Cince, Turkce harfler); dosya sistemlerinde yasak karakterler (/ \ : * ? " < > |),
// bosluklar ve diger isaretler "-" olur. Kullanici verisi cihazdan cikmaz; bu yalniz yerel dosya adidir.

const MAX_SEGMENT = 40; // karakter (kod noktasi), ozellikle uzun mulk adlari icin

/** Bir metni dosya adi parcasina cevirir. lang: kucuk harf kurali (tr: "İ" -> "i"). Bos kalirsa "". */
export function fileSlug(text, lang = "en") {
  let s = String(text ?? "").normalize("NFC");
  try { s = s.toLocaleLowerCase(lang || "en"); } catch { s = s.toLowerCase(); }
  s = s.replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
  const cut = Array.from(s).slice(0, MAX_SEGMENT).join(""); // vekil ciftleri bolunmez
  return cut.replace(/-+$/g, "");
}

/** PDF dosya adi (uzantisiz). kind: "report" | "compare"; type: rapor turu (move-in / move-out / routine); date: YYYY-MM-DD. */
export function pdfFileName({ t, lang, kind, type, property, date }) {
  const what = kind === "compare" ? t("file.compare") : t(`file.type.${type}`);
  return [t("file.app"), property, what].map((x) => fileSlug(x, lang)).concat(fileSlug(date, lang)).filter(Boolean).join("-");
}
