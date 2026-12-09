// Aralik durumu: yalniz kullanicinin girdigi aralikla hesaplanir. Hazir referans / yorum yoktur.
// low / high: sayi ya da null (bos). 0 gecerli bir uctur.
const isNum = (n) => typeof n === "number" && Number.isFinite(n);
const EPS = 1e-9;

export const hasRange = (low, high) => isNum(low) || isNum(high);

// "in" | "above" | "below" | "none"
export function rangeStatus(value, low, high) {
  if (!isNum(value) || !hasRange(low, high)) return "none";
  const scale = Math.max(1, Math.abs(value));
  if (isNum(high) && value > high + EPS * scale) return "above";
  if (isNum(low) && value < low - EPS * scale) return "below";
  return "in";
}

// Gosterim: { kind: "both"|"min"|"max"|"none", low, high } -> sozluk anahtari + parametreler icin
export function rangeParts(low, high) {
  const l = isNum(low), h = isNum(high);
  if (l && h) return { kind: "both", low, high };
  if (l) return { kind: "min", low, high: null };
  if (h) return { kind: "max", low: null, high };
  return { kind: "none", low: null, high: null };
}
