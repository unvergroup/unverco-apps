// Kayit biclimi surum 1 -> 2 gocu. Surum 2: oda ve kalemlerde kararli sablon anahtari (roomKey / itemKey) ve sayacta birim (unit).
// Surum 1 kayitlari yalniz Ingilizceydi; anahtar yalniz ad Ingilizce sablon adina esitse verilir (kullanici adlari dokunulmaz).
// Acilista (store migrations) ve yedek geri yuklemede (store.importAll) ayni islev calisir. Tekrar calisinca degisiklik yapmaz.

import { DEFAULT_UNITS } from "./constants.js";

// SURUM 1'IN DONDURULMUS ingilizce adlari (veri gocu tablosu, arayuz metni degil). tests/migrate.test.mjs bunu locales/en.js ile karsilastirir.
export const LEGACY_EN = Object.freeze({
  rooms: { entry: "Entry", living: "Living room", kitchen: "Kitchen", bedroom: "Bedroom", bathroom: "Bathroom", dining: "Dining", laundry: "Laundry", garage: "Garage", exterior: "Exterior / Yard", balcony: "Balcony", other: "Other" },
  items: {
    walls: "Walls", ceiling: "Ceiling", floor: "Floor", doors: "Doors", windows: "Windows & screens", blinds: "Blinds / curtains", lights: "Lights & switches", outlets: "Outlets", smoke: "Smoke detector", closet: "Closet",
    "front-door": "Front door & lock", fridge: "Fridge", stove: "Stove / oven", hood: "Range hood", dishwasher: "Dishwasher", sink: "Sink & faucet", cabinets: "Cabinets", countertops: "Countertops",
    toilet: "Toilet", tub: "Tub / shower", vanity: "Vanity / cabinets", mirror: "Mirror", fan: "Exhaust fan", "towel-bars": "Towel bars",
    washer: "Washer hookups", "dryer-vent": "Dryer vent", "utility-sink": "Utility sink", "garage-door": "Garage door & opener", storage: "Storage & shelves",
    "front-yard": "Front yard / lawn", "back-yard": "Back yard", fence: "Fence & gates", driveway: "Driveway & walkway", "ext-walls": "Exterior walls", roof: "Roof & gutters", mailbox: "Mailbox", "ext-lights": "Exterior lights", "trash-area": "Trash area",
    decking: "Floor / decking", railing: "Railing", "sliding-door": "Sliding door", "balcony-lights": "Outlets & lights", screens: "Screens",
  },
});
const US_UNIT = DEFAULT_UNITS.us;
const lc = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const ITEM_BY_NAME = new Map(Object.entries(LEGACY_EN.items).map(([k, n]) => [lc(n), k]));

// "Bedroom", "Bedroom 2", "Kitchen copy", "Kitchen copy 2": surum 1'in olusturabildigi sablon bicimleri.
const roomNameMatches = (name, kindId) => {
  const base = LEGACY_EN.rooms[kindId];
  if (!base) return false;
  const n = lc(name), b = lc(base);
  return n === b || new RegExp(`^${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}( copy)?( \\d+)?$`).test(n);
};

export function migrateRoom(room) {
  if (!room || typeof room !== "object") return room;
  const out = { ...room };
  if (!out.roomKey) {
    const kind = LEGACY_EN.rooms[out.kind] && roomNameMatches(out.name, out.kind) ? out.kind : Object.keys(LEGACY_EN.rooms).find((k) => roomNameMatches(out.name, k));
    if (kind) out.roomKey = kind;
  }
  if (Array.isArray(out.items)) out.items = out.items.map((i) => (i && typeof i === "object" && !i.itemKey && ITEM_BY_NAME.has(lc(i.name)) ? { ...i, itemKey: ITEM_BY_NAME.get(lc(i.name)) } : i));
  return out;
}

export function migrateReport(report) {
  if (!report || typeof report !== "object") return report;
  const out = { ...report };
  if (Array.isArray(out.rooms)) out.rooms = out.rooms.map(migrateRoom);
  if (Array.isArray(out.meters)) out.meters = out.meters.map((m) => (m && typeof m === "object" && !m.unit ? { ...m, unit: US_UNIT[m.id] ?? "" } : m));
  return out;
}

/** store migrations[2]: { properties, reports, prefs } -> ayni sekil, raporlar surum 2. */
export function migrateToV2(data) {
  return { ...data, reports: (data.reports ?? []).map(migrateReport) };
}
