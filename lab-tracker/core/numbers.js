// Sayi girdisi: ondalik nokta ve virgul kabul edilir; bos metin sayi DEGILDIR (0 olarak kaydedilmez).

// "5,5" -> 5.5 ; "1.234,5" -> 1234.5 ; "1,234.5" -> 1234.5 ; "1 234,5" -> 1234.5 ; "" / "abc" / "<5" -> NaN.
export const MAX_ABS = 1e9; // makul ust sinir: |sayi| <= 1.000.000.000
export const MAX_DECIMALS = 6;
// Sinirlar icinde mi? (sonlu, <= 1e9, en cok 6 ondalik)
export const withinLimits = (n) => Number.isFinite(n) && Math.abs(n) <= MAX_ABS && Number(n.toFixed(MAX_DECIMALS)) === n;
export function parseDecimal(input) {
  const n = parseDecimalRaw(input);
  return withinLimits(n) ? n : NaN;
}
// Sinir disi mi (sayi bicimi dogru ama cok buyuk / cok ondalikli)? Hata iletisini ayirmak icin.
export const isOverLimit = (input) => { const n = parseDecimalRaw(input); return Number.isFinite(n) && !withinLimits(n); };
// Neden: "size" (|sayi| > 1e9) ya da "decimals" (6'dan fazla ondalik); sinir icindeyse / sayi degilse null.
export const limitReason = (input) => { const n = parseDecimalRaw(input); if (!Number.isFinite(n) || withinLimits(n)) return null; return Math.abs(n) > MAX_ABS ? "size" : "decimals"; };
export const numberErrorKey = (input) => ({ size: "error.numberLimit", decimals: "error.numberDecimals" })[limitReason(input)] ?? "error.number";
function parseDecimalRaw(input) {
  if (typeof input === "number") return Number.isFinite(input) ? input : NaN;
  if (typeof input !== "string") return NaN;
  let s = input.replace(/[\s  ]/g, "").replace(/^\+/, "");
  if (!s) return NaN;
  if (!/^-?[\d.,]+$/.test(s)) return NaN;
  const sign = s.startsWith("-") ? -1 : 1;
  s = s.replace(/^-/, "");
  if (!/\d/.test(s)) return NaN;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let dec = null;
  if (lastDot >= 0 && lastComma >= 0) dec = lastDot > lastComma ? "." : ",";
  else {
    const sep = lastDot >= 0 ? "." : lastComma >= 0 ? "," : null;
    if (sep) {
      const count = s.split(sep).length - 1;
      dec = count === 1 ? sep : null; // tek ayrac ondalik; birden cok ayrac binlik
    }
  }
  let digits;
  if (dec) {
    const other = dec === "." ? "," : ".";
    const [intPart, fracPart] = s.split(dec);
    if (!fracPart && fracPart !== undefined && !intPart) return NaN;
    digits = intPart.split(other).join("") + "." + (fracPart ?? "");
    if (/[.,]/.test(digits.replace(".", ""))) return NaN;
  } else {
    if (/[.,]/.test(s) && !/^\d{1,3}([.,]\d{3})+$/.test(s)) return NaN; // yinelenen ayrac yalniz 3'lu binlik gruplari olabilir
    digits = s.replace(/[.,]/g, "");
  }
  if (!/^\d*\.?\d*$/.test(digits) || digits === "." || digits === "") return NaN;
  const n = Number(digits) * sign;
  return Number.isFinite(n) ? n : NaN;
}

// Bos olabilen alan (aralik ucu): bos -> null; dolu ama sayi degil -> NaN; sayi -> sayi.
export function parseOptional(input) {
  if (input === null || input === undefined) return null;
  if (typeof input === "string" && !input.trim()) return null;
  return parseDecimal(input);
}

// Girdi kutusunda gosterilecek ham sayi metni (yerel ayar ayraci olmadan, nokta ondalik).
export const plainNumber = (n) => (typeof n === "number" && Number.isFinite(n) ? String(Math.round(n * 1e6) / 1e6) : "");
