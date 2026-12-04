// Sabitler: durumlar, rapor turleri, oda sablonlari, sayaclar. Kodda INGILIZCE METIN YOKTUR: tum gorunen metin locales/<dil>.js'te (kural 28).
export const STATUSES = Object.freeze(["good", "fair", "damaged", "missing", "na"]);
// Siralama: yuksek = daha iyi. "na" ve bos (null) siralamaya girmez.
export const RANK = Object.freeze({ good: 3, fair: 2, damaged: 1, missing: 0 });
export const REPORT_TYPES = Object.freeze(["move-in", "move-out", "routine"]);

export const LIMITS = Object.freeze({ note: 600, name: 60, itemName: 80, address: 120, person: 80, reading: 14, count: 99, rooms: 40, items: 60, photosPerItem: 12 });

// Sablon adlari kodda DEGIL, locales/<dil>.js icindedir: oda `tpl.room.<id>`, kalem `tpl.item.<anahtar>`, rapor basligi `type.title.<tur>`.
// ROOM_KINDS.items kalem ANAHTARLARIDIR (itemKey); kayitta oda `roomKey` = tur kimligi, kalem `itemKey` = anahtar olarak saklanir (karsilastirma buna bakar).
export const ROOM_KINDS = Object.freeze([
  { id: "entry", icon: "door", repeat: false, items: ["walls", "ceiling", "floor", "front-door", "lights", "outlets", "smoke", "closet"] },
  { id: "living", icon: "sofa", repeat: false, items: ["walls", "ceiling", "floor", "doors", "windows", "blinds", "lights", "outlets", "smoke", "closet"] },
  { id: "kitchen", icon: "utensils", repeat: false, items: ["walls", "ceiling", "floor", "doors", "windows", "blinds", "lights", "outlets", "smoke", "fridge", "stove", "hood", "dishwasher", "sink", "cabinets", "countertops"] },
  { id: "bedroom", icon: "bed", repeat: true, items: ["walls", "ceiling", "floor", "doors", "windows", "blinds", "lights", "outlets", "smoke", "closet"] },
  { id: "bathroom", icon: "bath", repeat: true, items: ["walls", "ceiling", "floor", "doors", "windows", "blinds", "lights", "outlets", "smoke", "toilet", "tub", "sink", "vanity", "mirror", "fan", "towel-bars"] },
  { id: "dining", icon: "armchair", repeat: false, items: ["walls", "ceiling", "floor", "doors", "windows", "blinds", "lights", "outlets", "smoke"] },
  { id: "laundry", icon: "laundry", repeat: false, items: ["walls", "ceiling", "floor", "doors", "windows", "blinds", "lights", "outlets", "smoke", "washer", "dryer-vent", "utility-sink"] },
  { id: "garage", icon: "warehouse", repeat: false, items: ["walls", "ceiling", "floor", "garage-door", "doors", "windows", "lights", "outlets", "smoke", "storage"] },
  { id: "exterior", icon: "trees", repeat: false, items: ["front-yard", "back-yard", "fence", "driveway", "ext-walls", "roof", "mailbox", "ext-lights", "trash-area"] },
  { id: "balcony", icon: "wind", repeat: false, items: ["decking", "railing", "sliding-door", "balcony-lights", "screens"] },
  { id: "other", icon: "house", repeat: true, items: ["walls", "ceiling", "floor", "doors", "windows", "lights", "outlets", "closet"] },
]);
export const KIND_BY_ID = Object.freeze(Object.fromEntries(ROOM_KINDS.map((k) => [k.id, k])));
// Yeni raporun varsayilan odalari
export const DEFAULT_KINDS = Object.freeze(["entry", "living", "kitchen", "bedroom", "bathroom"]);

// Sayac: units = bu sayac icin secilebilen birimler (ad: en.js `unit.<birim>`). Okuma birim CEVRILMEZ; yalniz etiket degisir.
export const METERS = Object.freeze([
  { id: "electric", units: Object.freeze(["kwh"]), icon: "zap" },
  { id: "gas", units: Object.freeze(["ccf", "m3"]), icon: "flame" },
  { id: "water", units: Object.freeze(["gal", "l"]), icon: "droplet" },
]);
export const METER_BY_ID = Object.freeze(Object.fromEntries(METERS.map((m) => [m.id, m])));
// Birim sistemi: en -> ABD, diger diller -> metrik (kullanici Ayarlar'dan degistirir).
export const UNIT_SYSTEMS = Object.freeze(["us", "metric"]);
export const DEFAULT_UNITS = Object.freeze({ us: Object.freeze({ electric: "kwh", gas: "ccf", water: "gal" }), metric: Object.freeze({ electric: "kwh", gas: "m3", water: "l" }) });
// Anahtar satirlari: etiket en.js `keys.<id>`.
export const KEY_ROWS = Object.freeze([{ id: "house" }, { id: "mailbox" }, { id: "remote" }, { id: "fob" }]);
