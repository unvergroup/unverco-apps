// Ornek veri (tamamen uydurma): "Maple St Apartment 4B" icin tasinma girisi + cikisi. Gercek kisi, sirket ya da adres yok.
// Fotograflar uygulamanin kendi cizdigi yer tutucu cizimlerdir (views/placeholders.js); burada yalniz plani (anahtar -> sahne) tutulur.
// Karsilastirma sonucu TAM olarak: 3 worse, 1 better (testler dogrular).
import { makeRoom } from "./model.js";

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

// Oda adi -> { kalem adi: [durum, not, [fotograf anahtarlari]] }; yazilmayan kalemler "good".
const IN = {
  Entry: { Floor: ["fair", "Minor wear near the door", []], "Front door & lock": ["good", "", ["in-entry-door"]] },
  "Living room": { "Blinds / curtains": ["fair", "One slat is bent", []], Floor: ["good", "", ["in-living-floor"]] },
  Kitchen: { Countertops: ["good", "", ["in-kitchen-counter"]], "Sink & faucet": ["good", "Faucet works, slow drain noted", []] },
  Bedroom: { Walls: ["fair", "Small scuff marks by the closet", ["in-bedroom-wall"]] },
  Bathroom: { "Tub / shower": ["good", "", ["in-bathroom-tub"]], "Exhaust fan": ["fair", "A little noisy", []] },
};
const OUT = {
  Entry: { Floor: ["fair", "Minor wear near the door", []], "Front door & lock": ["good", "", ["out-entry-door"]] },
  "Living room": { "Blinds / curtains": ["fair", "One slat is bent", []], Floor: ["fair", "Light scuffs by the sofa", ["out-living-floor"]] },
  Kitchen: { Countertops: ["damaged", "burn mark near stove", ["out-kitchen-counter"]], "Sink & faucet": ["good", "Faucet works, slow drain noted", []] },
  Bedroom: { Walls: ["good", "Cleaned and touched up before move-out", ["out-bedroom-wall"]] },
  Bathroom: { "Tub / shower": ["damaged", "Chipped enamel near the drain", ["out-bathroom-tub"]], "Exhaust fan": ["fair", "A little noisy", []] },
};

function rooms(table) {
  const list = [];
  for (const kind of ["entry", "living", "kitchen", "bedroom", "bathroom"]) {
    const r = makeRoom(kind, list);
    const rated = table[r.name] ?? {};
    r.items = r.items.map((i) => { const [status, note, photos] = rated[i.name] ?? ["good", "", []]; return { ...i, status, note, photos: [...photos] }; });
    list.push(r);
  }
  return list;
}

/** -> { property, reports: [moveIn, moveOut] } ; kalem fotograflari ANAHTAR olarak durur (actions.loadSample gercek kimliklerle degistirir). */
export function sampleData() {
  const property = { name: "Maple St Apartment 4B", address: "214 Maple Street, Springfield", unit: "4B", sample: true };
  const common = { tenant: "Jordan Ellis", landlord: "Casey Rivera", sample: true };
  const keys = (a, b, c, d) => [{ id: "house", count: a }, { id: "mailbox", count: b }, { id: "remote", count: c }, { id: "fob", count: d }];
  const moveIn = { ...common, type: "move-in", date: "2025-08-01", rooms: rooms(IN),
    meters: [{ id: "electric", reading: "48213", photo: "in-meter" }, { id: "gas", reading: "1180", photo: null }, { id: "water", reading: "20930", photo: null }],
    keys: keys(2, 1, 1, 2), signatures: { tenant: { name: "Jordan Ellis", date: "2025-08-01", image: "sign:Jordan" }, landlord: { name: "Casey Rivera", date: "2025-08-01", image: "sign:Casey" } } };
  const moveOut = { ...common, type: "move-out", date: "2026-11-27", rooms: rooms(OUT),
    meters: [{ id: "electric", reading: "50977", photo: "out-meter" }, { id: "gas", reading: "1390", photo: null }, { id: "water", reading: "23112", photo: null }],
    keys: keys(2, 1, 1, 2), signatures: { tenant: { name: "Jordan Ellis", date: "2026-11-27", image: "sign:Jordan" }, landlord: { name: "Casey Rivera", date: "2026-11-27", image: "sign:Casey" } } };
  return { property, reports: [moveIn, moveOut] };
}
