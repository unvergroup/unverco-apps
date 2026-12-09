// Birim donusumu: yalniz kesin katsayili ciftler. Ozgun sayi saklanir; donusum yalniz gosterimdir.
// Her ailede "conv" (ABD / geleneksel) ve "si" birimi vardir; toSi / fromSi katsayili ya da (HbA1c) dogrusal.

export const FAMILIES = {
  glucose: { conv: "mg/dL", si: "mmol/L", toSi: (v) => v / 18.016, fromSi: (v) => v * 18.016 },
  cholesterol: { conv: "mg/dL", si: "mmol/L", toSi: (v) => v / 38.67, fromSi: (v) => v * 38.67 },
  triglycerides: { conv: "mg/dL", si: "mmol/L", toSi: (v) => v / 88.57, fromSi: (v) => v * 88.57 },
  vitaminD: { conv: "ng/mL", si: "nmol/L", toSi: (v) => v * 2.496, fromSi: (v) => v / 2.496 },
  creatinine: { conv: "mg/dL", si: "µmol/L", toSi: (v) => v * 88.4, fromSi: (v) => v / 88.4 },
  // IFCC (mmol/mol) = (NGSP (%) - 2.15) x 10.929
  hba1c: { conv: "%", si: "mmol/mol", toSi: (v) => (v - 2.15) * 10.929, fromSi: (v) => v / 10.929 + 2.15 },
};

// "µmol/L", "umol/L", "Mg/dl" -> karsilastirma icin ortak yazim.
export const normUnit = (u) => String(u ?? "").trim().toLowerCase().replace(/[µμ]/g, "u").replace(/\s+/g, "");

const toBase = (v, unit, fam) => (normUnit(unit) === normUnit(fam.si) ? fam.fromSi(v) : v); // -> conv

// Donusturulemiyorsa (aile yok / birim bilinmiyor) sayi AYNEN doner ve ok=false olur.
export function convert(value, from, to, family) {
  if (!Number.isFinite(value)) return { value: NaN, ok: false };
  if (normUnit(from) === normUnit(to)) return { value, ok: true };
  const fam = family ? FAMILIES[family] : null;
  if (!fam) return { value, ok: false };
  const known = [normUnit(fam.conv), normUnit(fam.si)];
  if (!known.includes(normUnit(from)) || !known.includes(normUnit(to))) return { value, ok: false };
  const conv = toBase(value, from, fam);
  const out = normUnit(to) === normUnit(fam.si) ? fam.toSi(conv) : conv;
  return { value: out, ok: true };
}

// Birim tercihi: "own" (belirtecin kendi birimi), "conventional", "si".
export const UNIT_PREFS = ["own", "conventional", "si"];
export function displayUnit(markerUnit, family, pref = "own") {
  const fam = family ? FAMILIES[family] : null;
  if (!fam || pref === "own") return markerUnit;
  return pref === "si" ? fam.si : fam.conv;
}
export const unitChoices = (family) => (family && FAMILIES[family] ? [FAMILIES[family].conv, FAMILIES[family].si] : null);
