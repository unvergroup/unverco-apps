// Sabitler: durumlar, rapor turleri, oda sablonlari. Oda ve kalem adlari kullanici verisidir (rapora oldugu gibi yazilir); arayuz metinleri locales/en.js'te.
export const STATUSES = Object.freeze(["good", "fair", "damaged", "missing", "na"]);
// Siralama: yuksek = daha iyi. "na" ve bos (null) siralamaya girmez.
export const RANK = Object.freeze({ good: 3, fair: 2, damaged: 1, missing: 0 });
export const REPORT_TYPES = Object.freeze(["move-in", "move-out", "routine"]);

export const LIMITS = Object.freeze({ note: 600, name: 60, itemName: 80, address: 120, person: 80, reading: 14, count: 99, rooms: 40, items: 60, photosPerItem: 12 });

// Rapor turu -> baslik
export const TYPE_TITLE = Object.freeze({ "move-in": "Move-In Report", "move-out": "Move-Out Report", routine: "Routine Inspection Report" });

const COMMON = ["Walls", "Ceiling", "Floor", "Doors", "Windows & screens", "Blinds / curtains", "Lights & switches", "Outlets", "Smoke detector"];
const withCloset = [...COMMON, "Closet"];

export const ROOM_KINDS = Object.freeze([
  { id: "entry", name: "Entry", icon: "door", repeat: false, items: ["Walls", "Ceiling", "Floor", "Front door & lock", "Lights & switches", "Outlets", "Smoke detector", "Closet"] },
  { id: "living", name: "Living room", icon: "sofa", repeat: false, items: withCloset },
  { id: "kitchen", name: "Kitchen", icon: "utensils", repeat: false, items: [...COMMON, "Fridge", "Stove / oven", "Range hood", "Dishwasher", "Sink & faucet", "Cabinets", "Countertops"] },
  { id: "bedroom", name: "Bedroom", icon: "bed", repeat: true, items: withCloset },
  { id: "bathroom", name: "Bathroom", icon: "bath", repeat: true, items: [...COMMON, "Toilet", "Tub / shower", "Sink & faucet", "Vanity / cabinets", "Mirror", "Exhaust fan", "Towel bars"] },
  { id: "dining", name: "Dining", icon: "armchair", repeat: false, items: COMMON },
  { id: "laundry", name: "Laundry", icon: "laundry", repeat: false, items: [...COMMON, "Washer hookups", "Dryer vent", "Utility sink"] },
  { id: "garage", name: "Garage", icon: "warehouse", repeat: false, items: ["Walls", "Ceiling", "Floor", "Garage door & opener", "Doors", "Windows & screens", "Lights & switches", "Outlets", "Smoke detector", "Storage & shelves"] },
  { id: "exterior", name: "Exterior / Yard", icon: "trees", repeat: false, items: ["Front yard / lawn", "Back yard", "Fence & gates", "Driveway & walkway", "Exterior walls", "Roof & gutters", "Mailbox", "Exterior lights", "Trash area"] },
  { id: "balcony", name: "Balcony", icon: "wind", repeat: false, items: ["Floor / decking", "Railing", "Sliding door", "Outlets & lights", "Screens"] },
  { id: "other", name: "Other", icon: "house", repeat: true, items: ["Walls", "Ceiling", "Floor", "Doors", "Windows & screens", "Lights & switches", "Outlets", "Closet"] },
]);
export const KIND_BY_ID = Object.freeze(Object.fromEntries(ROOM_KINDS.map((k) => [k.id, k])));
// Yeni raporun varsayilan odalari
export const DEFAULT_KINDS = Object.freeze(["entry", "living", "kitchen", "bedroom", "bathroom"]);

export const METERS = Object.freeze([
  { id: "electric", label: "Electric", unit: "kWh", icon: "zap" },
  { id: "gas", label: "Gas", unit: "CCF", icon: "flame" },
  { id: "water", label: "Water", unit: "gal", icon: "droplet" },
]);
export const KEY_ROWS = Object.freeze([
  { id: "house", label: "House / door keys" },
  { id: "mailbox", label: "Mailbox keys" },
  { id: "remote", label: "Garage remotes" },
  { id: "fob", label: "Key fobs / access cards" },
]);
