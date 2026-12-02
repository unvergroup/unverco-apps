// Oda / kalem sablon adlari ve dilden bagimsiz gosterim. Kayitta ad, olusturulurken o anki dilde yazilmis KULLANICI verisidir; ayrica sablon anahtari
// (roomKey / itemKey) tutulur. Gosterimde: anahtari olan ve adi sablonun HERHANGI bir dildeki adiyla ayni olan oda / kalem su anki dilde gosterilir
// ("Kitchen" kaydi Almanca arayuzde "Küche"); kullanici adi degistirdiyse oldugu gibi kalir. Kayit degismez.

export const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const LEGACY_COPY_NAMES = Object.freeze(["{name} Kopie"]);

export const roomTplKey = (kindId) => `tpl.room.${kindId}`;
export const itemTplKey = (key) => `tpl.item.${key}`;

/** dicts: { en: {...}, de: {...} } (yuklenmis sozlukler), lang: su anki dil. -> { room(r), item(i) } ; r = { roomKey, name }, i = { itemKey, name }. */
export function createNamer(dicts, lang) {
  const cur = dicts[lang] ?? {};
  const en = dicts.en ?? {};
  const all = Object.values(dicts);
  const own = (k) => cur[k] ?? en[k];
  const namesCache = new Map();
  const namesOf = (k) => {
    if (!namesCache.has(k)) namesCache.set(k, new Set(all.map((d) => d[k]).filter(Boolean).map(norm)));
    return namesCache.get(k);
  };
  // Eski kopya bicimleri de taninir (de 1.1.0 gelistirme surumu "{name} Kopie"; simdiki "{name} (Kopie)").
  const copyPats = [...new Set([...all.map((d) => d["room.copyName"]), ...LEGACY_COPY_NAMES])].filter((p) => p && p.includes("{name}")).map((p) => {
    const [pre, post] = p.split("{name}");
    return new RegExp(`^${esc(pre)}(.+)${esc(post)}$`, "i");
  });
  // Ad sablonun bir adi (ya da "Ad 2" / "Ad kopya" bicimi) mi? Evetse su anki dildeki karsiligi, degilse null.
  function match(tk, name, depth = 0) {
    const base = own(tk);
    if (base === undefined) return null;
    const names = namesOf(tk);
    const text = String(name ?? "").trim();
    if (names.has(norm(text))) return base;
    const m = /^(.*\S)\s+(\d+)$/.exec(text);
    if (m && names.has(norm(m[1]))) return `${base} ${m[2]}`;
    if (depth === 0 && tk.startsWith("tpl.room.")) {
      for (const re of copyPats) {
        const c = re.exec(text);
        const inner = c ? match(tk, c[1], 1) : null;
        if (inner !== null) return (own("room.copyName") ?? "{name} copy").replace("{name}", inner);
      }
    }
    return null;
  }
  return {
    lang,
    room: (r) => (r && r.roomKey ? match(roomTplKey(r.roomKey), r.name) ?? r.name : r?.name ?? ""),
    item: (i) => (i && i.itemKey ? match(itemTplKey(i.itemKey), i.name) ?? i.name : i?.name ?? ""),
    /** Odanin adi hala sablon adi mi (herhangi bir dilde, "Ad 2" / "Ad copy" bicimleri dahil)? */
    isTemplate: (r) => Boolean(r && r.roomKey && match(roomTplKey(r.roomKey), r.name) !== null),
  };
}

/** Sozluk yokken (testler, PDF gibi dil gerekmeyen yerler) kayitli adi aynen verir. */
export const identityNamer = Object.freeze({ lang: "", room: (r) => r?.name ?? "", item: (i) => i?.name ?? "", isTemplate: () => false });
