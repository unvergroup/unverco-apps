// Ornek veri (tamamen uydurma): "Maple St Apartment 4B" icin tasinma girisi + cikisi. Gercek kisi, sirket ya da adres yok.
// Fotograflar uygulamanin kendi cizdigi yer tutucu cizimlerdir (views/placeholders.js); burada yalniz plani (anahtar -> sahne) tutulur.
// Karsilastirma sonucu TAM olarak: 3 worse, 1 better (testler dogrular).
import { makeRoom } from "./model.js";
import { DEFAULT_UNITS } from "./constants.js";
import { enNamer, tEn } from "./default-t.js";

export const SAMPLE_PHOTOS = Object.freeze([
  { key: "in-entry-door", room: "entry", flaw: "none", when: [2025, 8, 1, 10, 4] },
  { key: "in-living-floor", room: "living", flaw: "none", when: [2025, 8, 1, 10, 9] },
  { key: "in-kitchen-counter", room: "kitchen", flaw: "none", when: [2025, 8, 1, 10, 16] },
  { key: "in-bedroom-wall", room: "bedroom", flaw: "scuff", when: [2025, 8, 1, 10, 24] },
  { key: "in-bathroom-tub", room: "bathroom", flaw: "none", when: [2025, 8, 1, 10, 31] },
  { key: "in-meter", room: "meter", flaw: "none", when: [2025, 8, 1, 10, 40] },
  { key: "out-entry-door", room: "entry", flaw: "none", when: [2026, 11, 27, 9, 2] },
  { key: "out-living-floor", room: "living", flaw: "scuff", when: [2026, 11, 27, 9, 8] },
  { key: "out-kitchen-counter", room: "kitchen", flaw: "burn", when: [2026, 11, 27, 9, 15] },
  { key: "out-bedroom-wall", room: "bedroom", flaw: "none", when: [2026, 11, 27, 9, 22] },
  { key: "out-bathroom-tub", room: "bathroom", flaw: "chip", when: [2026, 11, 27, 9, 29] },
  { key: "out-meter", room: "meter", flaw: "none", when: [2026, 11, 27, 9, 38] },
]);

// Oda turu -> { kalem anahtari: [durum, not anahtari ("sample.note.*") | "", [fotograf anahtarlari]] }; yazilmayan kalemler "good".
const IN = {
  entry: { floor: ["fair", "doorWear", []], "front-door": ["good", "", ["in-entry-door"]] },
  living: { blinds: ["fair", "slat", []], floor: ["good", "", ["in-living-floor"]] },
  kitchen: { countertops: ["good", "", ["in-kitchen-counter"]], sink: ["good", "faucet", []] },
  bedroom: { walls: ["fair", "scuffCloset", ["in-bedroom-wall"]] },
  bathroom: { tub: ["good", "", ["in-bathroom-tub"]], fan: ["fair", "noisy", []] },
};
const OUT = {
  entry: { floor: ["fair", "doorWear", []], "front-door": ["good", "", ["out-entry-door"]] },
  living: { blinds: ["fair", "slat", []], floor: ["fair", "scuffSofa", ["out-living-floor"]] },
  kitchen: { countertops: ["damaged", "burn", ["out-kitchen-counter"]], sink: ["good", "faucet", []] },
  bedroom: { walls: ["good", "cleaned", ["out-bedroom-wall"]] },
  bathroom: { tub: ["damaged", "chip", ["out-bathroom-tub"]], fan: ["fair", "noisy", []] },
};

function rooms(table, t, names) {
  const list = [];
  for (const kind of ["entry", "living", "kitchen", "bedroom", "bathroom"]) {
    const r = makeRoom(kind, list, t, names);
    const rated = table[kind] ?? {};
    r.items = r.items.map((i) => { const [status, note, photos] = rated[i.itemKey] ?? ["good", "", []]; return { ...i, status, note: note ? t(`sample.note.${note}`) : "", photos: [...photos] }; });
    list.push(r);
  }
  return list;
}

/** t: i18n.t (su anki dil; verilmezse Ingilizce), units: "us" | "metric". -> { property, reports: [moveIn, moveOut] } ; kalem fotograflari ANAHTAR olarak durur (actions.loadSample gercek kimliklerle degistirir). */
export function sampleData(t = tEn, units = "us", names = enNamer) {
  const property = { name: t("sample.property"), address: t("sample.address"), unit: t("sample.unit"), sample: true };
  const tenant = t("sample.tenant"), landlord = t("sample.landlord");
  const common = { tenant, landlord, sample: true };
  const keys = (a, b, c, d) => [{ id: "house", count: a }, { id: "mailbox", count: b }, { id: "remote", count: c }, { id: "fob", count: d }];
  const u = DEFAULT_UNITS[units] ?? DEFAULT_UNITS.us;
  const meters = (e, g, w, ph) => [{ id: "electric", reading: e, unit: u.electric, photo: ph }, { id: "gas", reading: g, unit: u.gas, photo: null }, { id: "water", reading: w, unit: u.water, photo: null }];
  const sign = (date) => ({ tenant: { name: tenant, date, image: "sign:Jordan" }, landlord: { name: landlord, date, image: "sign:Casey" } });
  const moveIn = { ...common, type: "move-in", date: "2025-08-01", rooms: rooms(IN, t, names), meters: meters("48213", "1180", "20930", "in-meter"), keys: keys(2, 1, 1, 2), signatures: sign("2025-08-01") };
  const moveOut = { ...common, type: "move-out", date: "2026-11-27", rooms: rooms(OUT, t, names), meters: meters("50977", "1390", "23112", "out-meter"), keys: keys(2, 1, 1, 2), signatures: sign("2026-11-27") };
  return { property, reports: [moveIn, moveOut] };
}
