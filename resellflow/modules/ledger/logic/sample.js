// Ornek veri (uydurma ama gercekci; gercek kisi / marka adi YOK): ikinci el saticinin son 2 ayinin isletme giderleri.
// Saf ve belirlenimci (rastgele yok): ayni "bugun" ile hep ayni kayitlar uretilir. Kayitlar source: "sample" tasir; tek dugmeyle silinir.
import { addMonths, daysInMonth, toIso } from "../../../core/dates.js";

// [gun, tur, kategori anahtari, karsi taraf (sozluk anahtari), tutar cent, odeme, not anahtari, kapsam] - ikinci el satici: depo, ambalaj, ilan uygulamasi.
const MONTHLY = [
  [1, "expense", "storage", "sample.party.storage", 4500, "card", "", "business"],
  [8, "expense", "supplies", "sample.party.packaging", 1890, "card", "sample.note.packaging", "business"],
  [12, "expense", "software", "sample.party.listingApp", 1499, "card", "", "business"],
  [20, "expense", "advertising", "sample.party.ads", 1000, "card", "", "business"],
  [26, "expense", "meals", "sample.party.grocery", 11240, "card", "sample.note.personal", "personal"],
];
const SOMETIMES = [
  [10, 15, "expense", "equipment", "sample.party.electronics", 8900, "card", "sample.note.lightbox"],
];
const TRIPS = [[4, "sample.trip.sourcing", 184], [12, "sample.trip.post", 52], [18, "sample.trip.sourcing", 263]];
const MONTHS = 3; // ornek defter son 3 ay (ay basinda da dolu gorunsun)

/** today: "YYYY-MM-DD". t: ceviri islevi. -> { entries: [...], trips: [...] } (kimlik / zaman damgasi yok; depo ekler). */
export function buildSample(today, t, businessId) {
  const entries = [];
  const trips = [];
  const first = addMonths(`${today.slice(0, 7)}-01`, -(MONTHS - 1));
  for (let m = 0; m < MONTHS; m++) {
    const ym = addMonths(first, m);
    const y = Number(ym.slice(0, 4));
    const mo = Number(ym.slice(5, 7));
    const dim = daysInMonth(y, mo);
    const dateOf = (d) => toIso(y, mo, Math.min(d, dim));
    const push = (d, type, key, party, amount, method, note, scope = "business") => {
      const date = dateOf(d);
      if (date > today) return;
      entries.push({ businessId, type, date, amount: amount + ((m * 37) % 11) * (type === "income" ? 500 : 100) * (amount > 20000 ? 1 : 0), categoryId: `cat-${key}`,
        party: t(party), method, note: note ? t(note) : "", scope, receipt: "", source: "sample" });
    };
    for (const [d, type, key, party, amount, method, note, scope] of MONTHLY) push(d, type, key, party, amount, method, note, scope);
    for (const [mi, d, type, key, party, amount, method, note] of SOMETIMES) if (m === mi % MONTHS) push(d, type, key, party, amount, method, note);
    for (const [d, purpose, miles10] of TRIPS) {
      const date = dateOf(d);
      if (date <= today) trips.push({ businessId, date, purpose: t(purpose), miles10: miles10 + (m % 3) * 10, note: "", source: "sample" });
    }
  }
  return { entries, trips };
}
