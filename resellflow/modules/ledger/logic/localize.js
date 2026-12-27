// Kayitli hazir icerik dil degisince yerellesir (kural 28; Challenge 1.0.2 dersi): ornek veri (source "sample") ve varsayilan isletme adi
// yuklendigi andaki dilin metniyle kaydedilir; ekranda / raporda / CSV'de SECILI dilin metni gosterilir. Kullanicinin kendi yazdigi metin degismez.
// Saf: sozlukler disaridan verilir ({ dil: { anahtar: metin } }). Eslesme birebir metindir; baska dilde yazilmis ayni anahtarin metni de bulunur.
const SAMPLE_KEYS = (dict) => Object.keys(dict).filter((k) => k.startsWith("sample.party.") || k.startsWith("sample.note.") || k.startsWith("sample.trip.") || k.startsWith("sample.item."));

export function createNamer(all, lang) {
  const dict = all[lang] ?? all.en ?? {};
  const fallback = all.en ?? {};
  const sample = new Map(); // herhangi bir dildeki ornek metin -> anahtar
  const bizDefault = new Set();
  const bizLine = new Set();
  for (const d of Object.values(all)) {
    for (const k of SAMPLE_KEYS(d)) if (typeof d[k] === "string" && d[k]) sample.set(d[k], k);
    if (d["biz.defaultName"]) bizDefault.add(d["biz.defaultName"]);
    if (d["sample.businessLine"]) bizLine.add(d["sample.businessLine"]);
  }
  const text = (k) => dict[k] ?? fallback[k] ?? k;
  return {
    /** Ornek kaydin metni (karsi taraf, not, yolculuk amaci): sozlukte varsa secili dildeki karsiligi. */
    sampleText: (s) => (typeof s === "string" && sample.has(s) ? text(sample.get(s)) : s),
    /** Varsayilan isletme adi ("My business", "İşletmem" ...): secili dilin adi; baska ad aynen. */
    businessName: (s) => (bizDefault.has(s) ? text("biz.defaultName") : s),
    entry(e) { return e.source === "sample" ? { ...e, party: this.sampleText(e.party), note: this.sampleText(e.note) } : e; },
    item(i) {
      if (i.source2 !== "sample") return i;
      const out = { ...i };
      for (const k of ["title", "source", "note", "category", "brand", "bin", "consignor"]) if (i[k]) out[k] = this.sampleText(i[k]);
      return out;
    },
    /** Ornek sahibine yazilan odeme de ayni adla gruplanir (dil degisince bakiye bolunmez). */
    payout(p) { return { ...p, consignor: this.sampleText(p.consignor), note: p.source === "sample" ? this.sampleText(p.note) : p.note }; },
    trip(t) { return t.source === "sample" ? { ...t, purpose: this.sampleText(t.purpose), note: this.sampleText(t.note) } : t; },
    business(b) {
      if (!b || typeof b.name !== "string") return b;
      return { ...b, name: this.businessName(b.name), line1: bizLine.has(b.line1) ? text("sample.businessLine") : b.line1 };
    },
  };
}
