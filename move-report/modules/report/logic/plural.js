// Tekil / cogul: anahtar.one (n === 1) ya da anahtar.other. "photo(s)" gibi yazimlar kullanilmaz.
export function tn(t, key, n, vars = {}) {
  return t(`${key}.${Number(n) === 1 ? "one" : "other"}`, { ...vars, n });
}
