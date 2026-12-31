// Ornek veri (Ingilizce; Turkce harf yok: ekran goruntuleri, ilan gorselleri ve videolar buradan uretilir).
// Tarihler bugune gore kurulur, sabit yil yoktur. Kimlikler "sample-" ile baslar: "Remove sample data" yalniz bunlari siler.
import { addDays } from "./logic.js";

export const SAMPLE_PREFIX = "sample-";
export const isSample = (rec) => typeof rec?.id === "string" && rec.id.startsWith(SAMPLE_PREFIX);

/**
 * Ornek veriyi kaldirma plani (saf). KURAL: kullanicinin ekledigi ya da degistirdigi hicbir sey silinmez.
 * Bir ornek kayit SAKLANIR, eger:
 *   (a) kullanici onu degistirdiyse (updatedAt != createdAt), ya da
 *   (b) saklanan / kullaniciya ait bir kayit ona bagliysa: mulku, ust kaydi ya da basvuru alani (gecisli).
 * defs: eo/defs.js DEFS (dongusel icermeyi onlemek icin disaridan verilir).
 * -> { next, removed, kept, idMap }  (kept: saklanan ornek kayit sayisi; idMap: saklananlarin eski -> yeni kimligi)
 */
const stampOf = (r) => String(r.createdAt ?? "").replace(/\D/g, "").slice(0, 14) || "0";
export function sampleRemovalPlan(all, defs) {
  const byId = new Map();
  for (const [col, rows] of Object.entries(all)) for (const r of rows) byId.set(r.id, { col, r });
  const defOf = Object.fromEntries(defs.map((d) => [d.id, d]));
  const keep = new Set();
  const queue = [];
  const hold = (id) => { if (id && byId.has(id) && !keep.has(id)) { keep.add(id); queue.push(id); } };
  for (const { r } of byId.values()) if (!isSample(r) || r.updatedAt !== r.createdAt) hold(r.id);
  while (queue.length) {
    const { col, r } = byId.get(queue.pop());
    const d = defOf[col];
    hold(r.propertyId);
    if (d?.parent) hold(r[d.parent.k]);
    for (const x of d?.fields ?? []) if (x.type === "ref") hold(r[x.k]);
  }
  // Saklanan ornek kayitlar artik kullanicinindir: "sample-" kimligi "own-" olur ve her basvuru yeni kimlige cevrilir.
  // Boylece geride ornek kayit kalmaz; ornek veri sonradan yeniden yuklenebilir ve kimlikler cakismaz.
  // Yeni kimlik benzersiz olmali: ornek veri ayni gun ikinci kez yuklenip kaldirilirsa onceki "own-" kimligiyle cakismasin.
  const taken = new Set(byId.keys());
  const renamed = new Map();
  for (const id of keep) {
    if (typeof id !== "string" || !id.startsWith(SAMPLE_PREFIX)) continue;
    const base = `own-${id.slice(SAMPLE_PREFIX.length)}-${stampOf(byId.get(id).r)}`;
    let next = base;
    for (let n = 2; taken.has(next); n += 1) next = `${base}-${n}`;
    taken.add(next);
    renamed.set(id, next);
  }
  const rename = (id) => renamed.get(id) ?? id;
  const next = {};
  let removed = 0;
  let kept = 0;
  for (const [col, rows] of Object.entries(all)) {
    const d = defOf[col];
    const stay = rows.filter((r) => keep.has(r.id));
    removed += rows.length - stay.length;
    kept += stay.filter(isSample).length;
    next[col] = stay.map((r) => {
      const out = { ...r, id: rename(r.id) };
      if (r.propertyId) out.propertyId = rename(r.propertyId);
      if (d?.parent && r[d.parent.k]) out[d.parent.k] = rename(r[d.parent.k]);
      for (const x of d?.fields ?? []) if (x.type === "ref" && r[x.k]) out[x.k] = rename(r[x.k]);
      return out;
    });
  }
  const idMap = Object.fromEntries([...keep].filter((id) => rename(id) !== id).map((id) => [id, rename(id)]));
  return { next, removed, kept, idMap };
}

export function buildSample(today, cur = "USD") {
  const d = (n) => addDays(today, n);
  const stamp = `${today}T08:00:00.000Z`;
  const out = {};
  const add = (col, key, fields) => {
    const rec = { ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)), id: `${SAMPLE_PREFIX}${col}-${key}`, createdAt: stamp, updatedAt: stamp }; // bos alan kayda yazilmaz
    (out[col] ??= []).push(rec);
    return rec.id;
  };
  const M = (units) => Math.round(units * 100);
  const year = Number(today.slice(0, 4));

  // ---- People first (properties point at the estate manager)
  const pm = add("people", "claire", { name: "Claire Whitcombe", kind: "Staff", role: "Estate manager", started: d(-1460), employment: "Full time", phone: "+1 555 0101", email: "claire@example.com", emergency: "Tom Whitcombe, +1 555 0191", certName: "Certified estate manager", certExpires: d(210), checkDate: d(400), languages: "English, French" });
  const hk = add("people", "rosa", { name: "Rosa Delgado", kind: "Staff", role: "Housekeeper", started: d(-900), employment: "Live-in", phone: "+1 555 0102", emergency: "Luis Delgado, +1 555 0192", checkDate: d(21), visaExpires: d(160), languages: "English, Spanish" });
  const chef = add("people", "marc", { name: "Marc Aubry", kind: "Staff", role: "Chef", started: d(-520), employment: "Full time", phone: "+1 555 0103", certName: "Food safety manager", certExpires: d(-6), checkDate: d(300), languages: "English, French" });
  const drv = add("people", "daniel", { name: "Daniel Okafor", kind: "Staff", role: "Chauffeur", started: d(-300), employment: "Full time", phone: "+1 555 0104", certName: "Chauffeur license", certExpires: d(95), checkDate: d(180) });
  const gdn = add("people", "ewan", { name: "Ewan Pryce", kind: "Staff", role: "Gardener or groundskeeper", started: d(-2100), employment: "Full time", phone: "+1 555 0105", certName: "Pesticide applicator", certExpires: d(340) });
  const p1 = add("people", "hart-j", { name: "Jonathan Hartwell", kind: "Principal", role: "Family", phone: "+1 555 0110" });
  const p2 = add("people", "hart-e", { name: "Eleanor Hartwell", kind: "Principal", role: "Family", phone: "+1 555 0111" });
  add("people", "hart-s", { name: "Sophie Hartwell", kind: "Family", role: "Family" });
  add("people", "guest1", { name: "Oliver Brandt", kind: "Guest", role: "Guest", notes: "Old friend of the family. Prefers the garden suite." });

  // ---- Properties
  const v1 = add("properties", "willowmere", { name: "Willowmere", type: "Country estate", address: "14 Orchard Hill Road", city: "Elmhaven", region: "New York", country: "United States", yearBuilt: 1928, livingArea: "12,400 sq ft", lot: "38 acres", bedrooms: 8, bathrooms: 9.5, status: "Staff only", manager: pm, waterShutoff: "Basement mechanical room, blue lever by the boiler", gasShutoff: "North wall outside the kitchen, yellow valve", panel: "Basement, panel A at the foot of the stairs", meetPoint: "Front gate, by the stone pillar", nearestHospital: "Elmhaven Valley Hospital, 9 miles" });
  const v2 = add("properties", "solara", { name: "Villa Solara", type: "Vacation home", address: "Camí de Sa Pineda 7", city: "Cala Serena", region: "Mallorca", country: "Spain", yearBuilt: 2016, livingArea: "640 m²", lot: "2,300 m²", bedrooms: 6, bathrooms: 7, status: "Closed for the season", waterShutoff: "Utility room behind the garage", panel: "Garage, left wall", meetPoint: "Driveway gate" });

  // ---- Rooms
  const room = {};
  [["hall", "Entrance hall", "First", "Living", "Limewash white, flat", "White gloss", "Oak parquet, oiled", "6 x E12 candle, warm white", ""],
    ["drawing", "Drawing room", "First", "Living", "Sage 204, eggshell", "Off-white 12, satin", "Oak parquet, oiled", "8 x E26 dimmable 2700K", "20 x 25 x 1"],
    ["dining", "Dining room", "First", "Dining", "Deep claret 41, eggshell", "Off-white 12, satin", "Walnut boards", "Chandelier, 12 x E12", ""],
    ["library", "Library", "First", "Office or library", "Paneled oak, waxed", "", "Wool carpet, moss", "4 x picture lights, LED", ""],
    ["kitchen", "Kitchen", "First", "Kitchen", "Chalk white, scrubbable matte", "White gloss", "Limestone, sealed yearly", "14 x GU10 3000K", ""],
    ["primary", "Primary suite", "Second", "Bedroom", "Pale linen 9, flat", "Off-white 12, satin", "Wool carpet, oatmeal", "6 x E26 dimmable 2700K", "16 x 25 x 1"],
    ["garden", "Garden suite", "Second", "Bedroom", "Soft blue 77, flat", "Off-white 12, satin", "Oak boards", "4 x E26 dimmable 2700K", "16 x 25 x 1"],
    ["cellar", "Wine cellar", "Basement", "Wine or storage", "Bare stone", "", "Stone flags", "LED strip, 2400K", ""],
    ["mech", "Mechanical room", "Basement", "Mechanical", "", "", "Sealed concrete", "4 x LED strip lights", ""],
    ["pool", "Pool house", "Grounds", "Outdoor", "Exterior white", "", "Travertine", "8 x GU10 IP65", ""],
  ].forEach(([k, name, floor, kind, paint, paintTrim, flooring, bulbs, filter]) => { room[k] = add("rooms", k, { propertyId: v1, name, floor, kind, paint, paintTrim, flooring, bulbs, filter }); });
  add("rooms", "s-salon", { propertyId: v2, name: "Salon", floor: "First", kind: "Living", paint: "Lime plaster, natural", flooring: "Polished concrete" });

  // ---- Vendors
  const hvac = add("vendors", "hvac", { name: "Hudson Valley Climate", trade: "Heating and cooling", contact: "Pete Lang", phone: "+1 555 0201", afterHours: "+1 555 0291", email: "service@example.com", place: "Elmhaven", licenceNo: "HV-20417", coiExpires: d(140), emergency: true, rating: "Preferred" });
  const plumb = add("vendors", "plumb", { name: "Orchard Plumbing", trade: "Plumbing", contact: "Ana Ruiz", phone: "+1 555 0202", afterHours: "+1 555 0292", place: "Elmhaven", licenceNo: "PL-8831", coiExpires: d(18), emergency: true, rating: "Preferred" });
  const elec = add("vendors", "elec", { name: "Brightline Electric", trade: "Electrical and generator", contact: "Sam Ortiz", phone: "+1 555 0203", afterHours: "+1 555 0293", place: "Poughkeepsie", licenceNo: "EL-55102", coiExpires: d(260), emergency: true, rating: "Good" });
  const poolco = add("vendors", "pool", { name: "Clearwater Pools", trade: "Pool and spa", contact: "Jen Park", phone: "+1 555 0204", place: "Elmhaven", coiExpires: d(-12), rating: "Good" });
  const secco = add("vendors", "sec", { name: "Wardlow Security", trade: "Alarm and cameras", contact: "Control room", phone: "+1 555 0205", afterHours: "+1 555 0295", place: "Rhinebeck", coiExpires: d(310), emergency: true, rating: "Preferred" });
  const artco = add("vendors", "art", { name: "Marlowe Fine Art Services", trade: "Art handling and conservation", contact: "Iris Marlowe", phone: "+1 555 0206", place: "New York", coiExpires: d(200), rating: "Preferred" });
  const winem = add("vendors", "wine", { name: "Cellar Row Merchants", trade: "Wine merchant", contact: "Hugo Bell", phone: "+1 555 0207", place: "New York" });
  const build = add("vendors", "build", { name: "Stonegate Builders", trade: "General contractor", contact: "Rob Finch", phone: "+1 555 0208", place: "Elmhaven", licenceNo: "GC-30077", coiExpires: d(90), rating: "Good" });
  const supply = add("vendors", "supply", { name: "Valley Home Supply", trade: "Household supplies", phone: "+1 555 0209", place: "Elmhaven" });

  // ---- Systems and appliances
  [["Boiler, main house", "Heating and cooling", "Northgate", "NG-240", "NG24-118820", "mech", -2600, 120, hvac],
    ["Air handler, second floor", "Heating and cooling", "Northgate", "AH-60", "AH60-77102", "mech", -1500, 1100, hvac],
    ["Standby generator", "Generator and backup power", "Kestrel Power", "KP-48", "KP48-90311", "mech", -1100, 700, elec],
    ["Water softener", "Plumbing and water", "Purewell", "PW-9", "PW9-44120", "mech", -700, 25, plumb],
    ["Alarm panel", "Security and access", "Wardlow", "WL-Pro 8", "RVP8-20031", "hall", -900, 200, secco],
    ["Pool heater", "Pool and spa", "Clearwater", "CW-H400", "CWH-55018", "pool", -1300, -40, poolco],
    ["Range, 60 inch", "Kitchen and laundry appliances", "Alderton", "AR-60", "AR60-100882", "kitchen", -1900, -200, null],
    ["Wine cellar cooling unit", "Wine cellar and cold rooms", "Cavea", "CV-3000", "CV3-71120", "cellar", -800, 300, hvac],
    ["Lighting control processor", "Audio, video and lighting control", "Lumavine", "LP-2", "LP2-33190", "mech", -900, 500, elec],
    ["Entrance gate motor", "Gate and garage", "Portalis", "PG-12", "PG12-8891", null, -1200, 15, elec],
  ].forEach(([name, system, maker, model, serial, r, inst, warr, installer], i) => add("equipment", `e${i}`, { propertyId: v1, name, system, maker, model, serial, roomId: r ? room[r] : undefined, installed: d(inst), warrantyEnd: d(warr), installer: installer ?? undefined, manualRef: "House manual binder, section 4" }));

  // ---- Documents and policies
  const pol = add("documents", "home", { propertyId: v1, name: "Homeowners policy", kind: "Insurance policy", number: "HO-4471-88213", issuer: "Greyfield Private Client", issued: d(-330), expires: d(35), coverMinor: M(14500000), premiumMinor: M(48200), cur, whereKept: "Family office and the library safe" });
  const artpol = add("documents", "art", { propertyId: v1, name: "Fine art and valuables policy", kind: "Insurance policy", number: "FA-2290-10457", issuer: "Greyfield Private Client", issued: d(-200), expires: d(165), coverMinor: M(6800000), premiumMinor: M(21500), cur, whereKept: "Family office" });
  add("documents", "umb", { propertyId: v1, name: "Umbrella liability policy", kind: "Insurance policy", number: "UL-7710-00412", issuer: "Greyfield Private Client", issued: d(-330), expires: d(35), coverMinor: M(20000000), premiumMinor: M(9800), cur });
  add("documents", "deed", { propertyId: v1, name: "Deed", kind: "Deed or title", number: "Book 1842, page 311", issuer: "County clerk", issued: d(-5200), whereKept: "Family office vault" });
  add("documents", "septic", { propertyId: v1, name: "Septic inspection certificate", kind: "Permit or license", number: "SI-2291", issuer: "County health department", issued: d(-1000), expires: d(-20) });
  add("documents", "elev", { propertyId: v1, name: "Generator service contract", kind: "Service contract", number: "BL-GEN-118", issuer: "Brightline Electric", issued: d(-300), expires: d(65), premiumMinor: M(1850), cur });
  add("documents", "s-ins", { propertyId: v2, name: "Villa insurance", kind: "Insurance policy", number: "ES-55-20391", issuer: "Mediterranea Seguros", issued: d(-100), expires: d(265), coverMinor: M(4200000), premiumMinor: M(11900), cur: "EUR" });

  // ---- Safety and security
  [["Fire extinguisher, kitchen", "Fire extinguisher", 1, "kitchen", "Beside the pantry door", -340, 25],
    ["Fire extinguishers, hallways", "Fire extinguisher", 6, "hall", "One per landing and at each exit", -340, 25],
    ["Smoke and CO alarms", "Smoke alarm", 22, null, "Every bedroom and hallway", -170, 195],
    ["AED", "AED", 1, "hall", "Cloakroom, wall cabinet", -200, 165],
    ["First aid kits", "First aid kit", 3, "kitchen", "Kitchen, pool house, garage", -330, 12],
    ["Alarm system test", "Alarm system", 1, "hall", "Panel in the cloakroom", -80, 10],
    ["Water leak sensors", "Water leak sensor", 9, "mech", "Under sinks, by the boiler and laundry", -150, 215],
  ].forEach(([name, kind, qty, r, location, serviced, due], i) => add("safety", `s${i}`, { propertyId: v1, name, kind, qty, roomId: r ? room[r] : undefined, location, serviced: d(serviced), due: d(due) }));

  // ---- Utilities
  [["Electricity", "Electricity", "Elmhaven Power and Light", "MH-330-118-7", "+1 555 0301", null, 2850],
    ["Propane", "Gas or fuel", "Valley Propane", "VP-88120", "+1 555 0302", 80, 1400],
    ["Internet, fiber", "Internet and phone", "Linea Fiber", "LF-2204-771", "+1 555 0303", 22, 240],
    ["Alarm monitoring", "Alarm monitoring", "Wardlow Security", "RV-10457", "+1 555 0205", 200, 310],
    ["Waste collection", "Waste collection", "Greenway Carting", "GW-5510", "+1 555 0304", null, 180],
  ].forEach(([service, kind, provider, accountRef, phone, renews, amt], i) => add("utilities", `u${i}`, { propertyId: v1, service, kind, provider, accountRef, phone, renews: renews === null ? undefined : d(renews), amountMinor: M(amt), cur, paidFrom: "Household account" }));

  // ---- Keys
  add("keys", "k1", { propertyId: v1, name: "Front door key", kind: "Door key", tag: "A1", opens: "Main entrance", holder: pm, issued: d(-1400) });
  add("keys", "k2", { propertyId: v1, name: "Front door key", kind: "Door key", tag: "A2", opens: "Main entrance", holder: hk, issued: d(-880) });
  add("keys", "k3", { propertyId: v1, name: "Gate remote", kind: "Gate remote", tag: "G4", opens: "Entrance gate", holder: gdn, issued: d(-600) });
  add("keys", "k4", { propertyId: v1, name: "Pool house key", kind: "Door key", tag: "P1", opens: "Pool house and equipment room", holderOther: "Clearwater Pools", issued: d(-45) });
  add("keys", "k5", { propertyId: v1, name: "Service door key", kind: "Door key", tag: "S3", opens: "Kitchen service door", holderOther: "Stonegate Builders", issued: d(-120), returned: d(-60) });
  add("keys", "k6", { propertyId: v1, name: "Wine cellar key", kind: "Door key", tag: "W1", opens: "Wine cellar" });

  // ---- Staff schedule (this week)
  for (let n = -2; n <= 6; n++) {
    const wd = new Date(`${d(n)}T12:00:00`).getDay();
    const weekend = wd === 0 || wd === 6;
    add("shifts", `hk${n}`, { propertyId: v1, date: d(n), person: hk, duty: weekend ? "Day off" : "Housekeeping", planFrom: weekend ? undefined : "08:00", planTo: weekend ? undefined : "16:30", actFrom: n < 0 && !weekend ? "08:00" : undefined, actTo: n < 0 && !weekend ? "16:45" : undefined });
    if (!weekend) add("shifts", `gd${n}`, { propertyId: v1, date: d(n), person: gdn, duty: "Grounds", planFrom: "07:00", planTo: "15:30", actFrom: n < 0 ? "07:00" : undefined, actTo: n < 0 ? "15:30" : undefined });
    if (n >= 3) add("shifts", `ch${n}`, { propertyId: v1, date: d(n), person: chef, duty: "Kitchen", planFrom: "10:00", planTo: "21:00" });
  }
  add("shifts", "dr3", { propertyId: v1, date: d(4), person: drv, duty: "Driving", planFrom: "13:00", planTo: "18:00", notes: "Airport pickup, two cars" });

  // ---- Arrivals and events
  const stay = add("stays", "st1", { propertyId: v1, title: "Hartwell family stay", kind: "Family stay", status: "Confirmed", from: d(4), to: d(8), arrTime: "16:30", guestsN: 4, host: p2, lead: pm, rooms: "Primary suite, garden suite, blue room", transport: "Flight arrives 14:55. Daniel picks up with two cars.", budgetMinor: M(6500), cur, menu: "First evening: light supper on arrival. Second day: dinner for four, lamb. Third day: brunch on the terrace.", notes: "Flowers in the hall and the primary suite. Fires laid in the library and drawing room." });
  const dinner = add("stays", "st2", { propertyId: v1, title: "Dinner for twelve", kind: "Dinner or reception", status: "Planned", from: d(19), to: d(19), arrTime: "19:00", guestsN: 12, host: p1, lead: pm, rooms: "Dining room, drawing room", budgetMinor: M(9000), cur, menu: "Four courses. Wine pairing from the cellar." });
  add("stays", "st3", { propertyId: v1, title: "Brandt weekend", kind: "Guest stay", status: "Completed", from: d(-24), to: d(-21), guestsN: 2, host: p1, lead: hk, rooms: "Garden suite" });
  add("stays", "st4", { propertyId: v2, title: "Opening the villa", kind: "Family stay", status: "Planned", from: d(150), to: d(178), guestsN: 6, rooms: "All suites" });
  [["Air and heat the guest rooms", "Rosa", 3, true], ["Flowers ordered and arranged", "Rosa", 4, false], ["Stock the kitchen from the menu plan", "Marc", 3, false], ["Cars washed and fueled", "Daniel", 3, true], ["Lay fires in library and drawing room", "Ewan", 4, false], ["Check pool temperature and covers", "Ewan", 3, true]].forEach(([title, who, by, done], i) => add("stayTasks", `t${i}`, { stayId: stay, propertyId: v1, title, who, by: d(by), done }));
  [["Polish silver and set the seating plan", "Rosa", 18, false], ["Confirm the wine pairing", "Claire", 12, false]].forEach(([title, who, by, done], i) => add("stayTasks", `d${i}`, { stayId: dinner, propertyId: v1, title, who, by: d(by), done }));
  add("preferences", "pf1", { stayId: stay, propertyId: v1, guest: "Jonathan Hartwell", diet: "No restrictions", allergies: "None", likes: "Grilled fish, lamb", dislikes: "Cilantro", drinks: "Still water, red Burgundy", breakfast: "Black coffee, toast, soft eggs at 7:30", bedroom: "Two firm pillows, room at 66°F", newspapers: "Two daily papers at breakfast", activities: "Riding on the second morning" });
  add("preferences", "pf2", { stayId: stay, propertyId: v1, guest: "Eleanor Hartwell", diet: "Pescatarian", allergies: "Shellfish", likes: "Garden vegetables, sole", dislikes: "Very spicy food", drinks: "Sparkling water, white wine", breakfast: "Green tea, fruit, yogurt at 8:00", bedroom: "White flowers, no scented candles", occasion: "Anniversary on the second evening" });
  add("preferences", "pf3", { stayId: stay, propertyId: v1, guest: "Sophie Hartwell", diet: "Vegetarian", allergies: "Tree nuts", likes: "Pasta, roasted vegetables", drinks: "Fresh juice", breakfast: "Late breakfast, pancakes", activities: "Tennis, pool" });

  // ---- House manual
  [["Morning routine", "Housekeeping", "Every day", "Rosa", "Open the shutters on the ground floor by 7:00.\nAir the drawing room and library for ten minutes.\nCheck flowers, top up water, remove anything past its best.\nPapers on the breakfast table by 7:15."],
    ["How the dining table is set", "Kitchen and dining", "When needed", "Rosa", "Linen cloth, pressed on the table.\nSilver from the butler's pantry, left drawer; polish before each use.\nWater glass above the knife, wine glasses to its right.\nCandles lit ten minutes before guests sit."],
    ["Care of the antique rugs", "Housekeeping", "Every week", "Rosa", "Vacuum with the suction-only head, never the beater bar.\nRotate the drawing room rug every six months.\nBlot spills at once with a white cloth; do not rub. Call Marlowe Fine Art Services for any stain."],
    ["Before the family arrives", "Guests and entertaining", "Before an arrival", "Claire", "Run the Before an arrival checklist two days ahead.\nHeat on in every bedroom in use.\nCars fueled and at the front by the arrival time.\nKitchen stocked from the preference sheets."],
    ["Deliveries and the gate", "Deliveries and mail", "Every day", "Ewan", "Deliveries use the service drive only.\nSign for packages, log them in the hall book and leave them in the boot room.\nNo contractor is let in without Claire's confirmation."],
    ["If the power goes out", "Emergencies", "When needed", "Claire", "The standby generator starts by itself within 30 seconds.\nIf it does not, call Brightline Electric on the after-hours number.\nCheck the wine cellar cooling unit and the freezers first.\nDo not open the cellar door more than needed."],
    ["The dogs", "Pets", "Every day", "Ewan", "Walk at 7:00 AM and 5:00 PM. Fed at 7:30 AM and 6:00 PM, measured cups only.\nNot allowed in the dining room or on the upstairs landing.\nVet card is in the boot room drawer."],
  ].forEach(([title, area, frequency, owner, steps], i) => add("manual", `m${i}`, { propertyId: v1, title, area, frequency, owner, reviewed: d(-60 - i * 9), steps }));

  // ---- Maintenance
  const gen = add("meters", "gen", { propertyId: v1, name: "Standby generator", hours: 186, asOf: d(-5) });
  [["Boiler annual service", "Heating and cooling", "Fall", 365, -350, hvac, "Nozzle, filter, gasket set"],
    ["Replace air filters", "Heating and cooling", "Any time", 90, -97, null, "20x25x1 and 16x25x1 filters"],
    ["Chimney sweep, four flues", "Fireplace and chimney", "Fall", 365, -300, null, ""],
    ["Gutter cleaning", "Roof and exterior", "Fall", 180, -150, null, ""],
    ["Pool opening and water balance", "Pool and spa", "Spring", 365, -200, poolco, "Opening chemicals"],
    ["Irrigation blow-out", "Grounds and irrigation", "Fall", 365, -340, null, ""],
    ["Water softener salt", "Plumbing and water", "Any time", 60, -20, null, "Six bags of salt"],
    ["Wine cellar unit service", "Wine cellar and cold rooms", "Spring", 365, -120, hvac, ""],
    ["Test smoke and CO alarms", "Security and access", "Any time", 180, -170, null, "9V batteries"],
    ["Limestone floor sealing", "Other", "Winter", 365, -260, null, "Penetrating sealer"],
  ].forEach(([name, system, season, everyDays, last, vendor, parts], i) => add("tasks", `t${i}`, { propertyId: v1, name, system, season, everyDays, lastDate: d(last), vendor: vendor ?? undefined, parts }));
  add("tasks", "tg", { propertyId: v1, name: "Generator oil and filter", system: "Generator and backup power", season: "Any time", everyDays: 365, lastDate: d(-250), meterId: gen, everyHours: 100, lastHours: 92, vendor: elec, parts: "Oil, oil filter, air filter" });
  [[-350, "Boiler annual service", "Heating and cooling", hvac, 1280, "HVC-4410", 15],
    [-200, "Pool opening and water balance", "Pool and spa", poolco, 940, "CW-2291", null],
    [-120, "Wine cellar unit service", "Wine cellar and cold rooms", hvac, 620, "HVC-4622", null],
    [-64, "Kitchen faucet cartridge replaced", "Plumbing and water", plumb, 310, "OP-1187", 300],
    [-18, "Gate motor limit switch replaced", "Gate and garage", elec, 485, "BL-9031", 347],
  ].forEach(([n, title, system, vendor, amt, invoiceNo, warr], i) => add("services", `sv${i}`, { propertyId: v1, date: d(n), title, system, status: "Done", vendor, amountMinor: M(amt), cur, invoiceNo, warrantyUntil: warr === null ? undefined : d(warr) }));

  // ---- Repairs and jobs
  add("defects", "j1", { propertyId: v1, title: "Slow drain in the garden suite shower", priority: "Medium", status: "Open", found: d(-3), due: d(2), roomId: room.garden, assignee: "Claire", vendor: plumb, system: "Plumbing and water", estimateMinor: M(350), cur });
  add("defects", "j2", { propertyId: v1, title: "Terrace door sticks after rain", priority: "Low", status: "In progress", found: d(-20), due: d(14), roomId: room.drawing, assignee: "Ewan", system: "Roof and exterior" });
  add("defects", "j3", { propertyId: v1, title: "Pool heater error code E4", priority: "High", status: "Open", found: d(-1), due: d(-1), roomId: room.pool, assignee: "Claire", vendor: poolco, system: "Pool and spa" });
  add("defects", "j4", { propertyId: v1, title: "Library picture light flickers", priority: "Low", status: "Done", found: d(-40), roomId: room.library, assignee: "Ewan", system: "Electrical" });

  // ---- Supplies
  [["Air filter 20x25x1", "MERV 11", "Air and water filters", "Mechanical room", "Shelf A", 2, 4],
    ["Air filter 16x25x1", "MERV 11", "Air and water filters", "Mechanical room", "Shelf A", 6, 4],
    ["Candle bulbs E12, warm white", "LED 4W", "Light bulbs", "Butler's pantry", "Drawer 3", 14, 12],
    ["GU10 bulbs 3000K", "LED 5W", "Light bulbs", "Butler's pantry", "Drawer 3", 9, 10],
    ["Guest bath amenities, sets", "House selection", "Guest amenities", "Linen room", "Shelf 2", 18, 12],
    ["King sheet sets, white", "Percale 400", "Linens and towels", "Linen room", "Shelf 1", 10, 8],
    ["Pool chlorine tablets, lb", "3 inch", "Pool and spa", "Pool house", "Locked cabinet", 20, 25],
    ["Softener salt, bags", "40 lb", "Air and water filters", "Mechanical room", "Floor", 3, 6],
    ["9V batteries", "Alkaline", "Batteries", "Butler's pantry", "Drawer 5", 24, 12],
  ].forEach(([name, partNo, category, location, bin, qty, minQty], i) => add("supplies", `sp${i}`, { propertyId: v1, name, partNo, category, location, bin, qty, minQty, supplier: supply, amountMinor: M(6 + i * 4), cur }));

  // ---- Projects
  const prj = add("projects", "pr1", { propertyId: v1, name: "Pool house bathroom renovation", yard: build, from: d(-30), to: d(40), status: "In progress", amountMinor: M(86000), cur, permit: "BP-2291-04", notes: "New stone, fixtures and ventilation. Finish before the next family stay." });
  [["Demolition and disposal", true, 6800], ["Plumbing rough-in", true, 12400], ["Electrical and ventilation", true, 9100], ["Stone and tile", false, 0], ["Fixtures and glass", false, 0], ["Painting and punch list", false, 0]].forEach(([title, done, cost], i) => add("projectItems", `pi${i}`, { projectId: prj, propertyId: v1, title, done, amountMinor: cost ? M(cost) : undefined, cur }));

  // ---- Vehicles
  add("vehicles", "v1", { propertyId: v1, name: "Estate SUV, dark green", kind: "SUV", plate: "SAMPLE 1", vin: "SAMPLEVIN00000001", year: year - 1, colour: "Dark green", regExpires: d(120), insExpires: d(35), serviceDue: d(12), odometer: 11200, keptAt: "Garage bay 1", driver: drv });
  add("vehicles", "v2", { propertyId: v1, name: "Sedan, black", kind: "Car", plate: "SAMPLE 2", vin: "SAMPLEVIN00000002", year: year - 2, colour: "Black", regExpires: d(9), insExpires: d(35), serviceDue: d(150), odometer: 24800, keptAt: "Garage bay 2", driver: drv });
  add("vehicles", "v3", { propertyId: v1, name: "1967 roadster, silver", kind: "Classic car", plate: "SAMPLE 3", year: 1967, colour: "Silver", regExpires: d(240), insExpires: d(165), serviceDue: d(60), odometer: 61240, keptAt: "Carriage house, on a trickle charger" });
  add("vehicles", "v4", { propertyId: v1, name: "Grounds utility vehicle", kind: "Utility vehicle", year: year - 4, keptAt: "Barn", serviceDue: d(200) });

  // ---- Art and valuables
  [["Harbor at Dusk", "Painting", "Edmund Vasseur", "1911", "Oil on canvas", "36 x 48 in", "HW-001", "drawing", "North wall", -3100, "Calloway Gallery, New York", 420000, 780000, -400, 695, "Excellent"],
    ["Seated Figure No. 3", "Sculpture", "Ilse Brandner", "1958", "Bronze, edition 2 of 6", "31 in high", "HW-002", "hall", "Plinth by the stairs", -2200, "Auction, London", 185000, 310000, -400, 695, "Good"],
    ["Orchard Studies, set of four", "Work on paper", "Thomas Ardley", "1934", "Watercolor", "12 x 16 in each", "HW-003", "library", "East wall, picture lights", -1500, "Private sale", 46000, 72000, -1075, 20, "Good"],
    ["Longcase clock", "Furniture and antiques", "Halden & Sons", "c. 1790", "Mahogany, brass dial", "88 in high", "HW-004", "hall", "Left of the front door", -5200, "Family", null, 58000, -1075, 20, "Fair"],
    ["Perpetual calendar wristwatch", "Watch", "Maison Verrel", "2019", "Rose gold", "40 mm", "MV-4471902", "library", "Library safe, tray 1", -2000, "Authorized dealer, Geneva", 128000, 165000, -400, 695, "Excellent"],
    ["Sapphire and diamond necklace", "Jewelry", "Atelier Corvane", "1962", "Platinum, sapphires, diamonds", "", "HW-006", "library", "Library safe, tray 2", -4100, "Family", null, 240000, -400, 695, "Excellent"],
    ["Tabriz carpet", "Rug or textile", "Persia", "c. 1900", "Wool on cotton", "12 x 18 ft", "HW-007", "drawing", "Center of the room", -2600, "Dealer, New York", 64000, 95000, -700, 395, "Good"],
    ["Silver tea service, six pieces", "Silver and tableware", "Whitmore & Lyle", "1885", "Sterling silver", "", "HW-008", "dining", "Butler's pantry, locked cabinet", -5200, "Family", null, 38000, null, null, "Good"],
  ].forEach(([title, category, maker, yr, medium, dimensions, refNo, r, location, acq, source, cost, insured, appr, due, condition], i) => add("valuables", `a${i}`, { propertyId: v1, title, category, maker, year: yr, medium, dimensions, refNo, roomId: room[r], location, acquired: d(acq), source, costMinor: cost === null ? undefined : M(cost), insuredMinor: M(insured), cur, appraised: appr === null ? undefined : d(appr), appraiser: appr === null ? undefined : "Marlowe Fine Art Services", appraisalDue: due === null ? undefined : d(due), policy: artpol, condition, provenance: i === 0 ? "Calloway Gallery, New York. Exhibited 1912. Invoice and condition report in the family office file." : undefined, notes: i === 6 ? "Rotate every six months. Suction-only vacuum." : undefined }));

  // ---- Wine cellar
  [["Château Valmerac", "Château Valmerac", year - 12, "Bordeaux", "Red", "Standard", "A1", 24, 6, year - 2, year + 12, 185],
    ["Clos des Aubrières", "Domaine Varenne", year - 8, "Burgundy", "Red", "Standard", "A3", 11, 6, year, year + 8, 240],
    ["Les Hauts Blancs", "Domaine Varenne", year - 5, "Burgundy", "White", "Standard", "B2", 9, 6, year - 3, year + 2, 130],
    ["Cuvée Héloïse Brut", "Maison Hérault-Vigny", year - 9, "Champagne", "Sparkling", "Standard", "C1", 18, 12, year - 4, year + 6, 95],
    ["Cuvée Héloïse Brut", "Maison Hérault-Vigny", year - 9, "Champagne", "Sparkling", "Magnum", "C2", 3, 2, year - 2, year + 10, 210],
    ["Vigna del Colle Riserva", "Tenuta Montalba", year - 10, "Tuscany", "Red", "Standard", "A5", 12, 6, year - 1, year + 9, 120],
    ["Quarry Oak Reserve Cabernet", "Quarry Oak Vineyards", year - 6, "Napa Valley", "Red", "Standard", "A6", 6, 6, year + 2, year + 14, 160],
    ["Late Harvest Sélection", "Château Mirelle", year - 15, "Sauternes", "Sweet", "Half", "D1", 5, 2, year - 8, year + 20, 70],
    ["Vintage Port", "Quinta da Serra Alva", year - 22, "Douro", "Fortified", "Standard", "D3", 7, 0, year - 6, year + 25, 110],
    ["Rosé de Saint-Aure", "Domaine de Saint-Aure", year - 3, "Provence", "Rosé", "Standard", "B5", 4, 12, year - 3, year - 1, 28],
  ].forEach(([name, producer, vintage, region, colour, format, bin, qty, minQty, drinkFrom, drinkTo, cost], i) => add("wine", `w${i}`, { propertyId: v1, name, producer, vintage, region, colour, format, bin, qty, minQty, drinkFrom, drinkTo, amountMinor: M(cost), cur, supplier: winem }));

  // ---- Home inventory
  [["Sofa, three-seat, linen", "drawing", "Furniture", "Hartley Workshop", "", "", 2, -1500, 8200, 9800],
    ["Grand piano", "drawing", "Furniture", "Brenner", "B-211", "BR211-40772", 1, -3000, 62000, 98000],
    ["Dining table, extends to 16", "dining", "Furniture", "Hartley Workshop", "", "", 1, -2600, 18500, 26000],
    ["Dining chairs", "dining", "Furniture", "Hartley Workshop", "", "", 16, -2600, 1100, 1450],
    ["Television, 77 inch", "library", "Electronics", "Vistral", "VX-77", "VX77-2204418", 1, -400, 4200, 4200],
    ["Refrigerator, built-in 48 inch", "kitchen", "Appliances", "Alderton", "AF-48", "AF48-771203", 1, -1900, 14800, 17500],
    ["Espresso machine", "kitchen", "Appliances", "Lucerna", "L-2", "LC2-90133", 1, -700, 3900, 4300],
    ["Bed, king, upholstered", "primary", "Furniture", "Hartley Workshop", "", "", 1, -1500, 9600, 11500],
    ["Outdoor dining set, teak", "pool", "Sports and outdoor", "Calder Outdoor", "", "", 1, -900, 12400, 14000],
  ].forEach(([name, r, category, maker, model, serial, qty, bought, cost, replace], i) => add("contents", `c${i}`, { propertyId: v1, name, roomId: room[r], category, maker, model, serial, qty, bought: d(bought), costMinor: M(cost), replaceMinor: M(replace), cur, receipt: "Family office, purchases file" }));

  // ---- Household expenses, budget, staff pay
  [[-2, "Utilities", "Electricity, monthly", 2850, "Elmhaven Power and Light", "Household account", true, null],
    [-4, "Housekeeping and supplies", "Linen and cleaning supplies", 640, "Valley Home Supply", "Estate card", true, null],
    [-6, "Grounds and pool", "Pool service, monthly", 480, "Clearwater Pools", "Household account", true, null],
    [-9, "Food and entertaining", "Kitchen provisions", 1380, "Market and butcher", "Estate card", false, null],
    [-12, "Maintenance and repairs", "Gate motor limit switch", 485, "Brightline Electric", "Household account", true, null],
    [-15, "Renovation and projects", "Pool house: plumbing rough-in", 12400, "Stonegate Builders", "Family office", true, null],
    [-18, "Vehicles", "SUV service and tires", 1920, "Elmhaven Motors", "Estate card", true, null],
    [-22, "Travel and guests", "Flowers and car service, Brandt weekend", 760, "Various", "Petty cash", false, "st3"],
    [-28, "Insurance", "Umbrella liability, annual", 9800, "Greyfield Private Client", "Family office", true, null],
    [-33, "Security", "Alarm monitoring, quarterly", 930, "Wardlow Security", "Household account", true, null],
    [-40, "Art and collections care", "Condition check, two paintings", 1150, "Marlowe Fine Art Services", "Family office", true, null],
    [-45, "Utilities", "Propane delivery", 2210, "Valley Propane", "Household account", true, null],
  ].forEach(([n, category, description, amt, vendor, paidBy, approved, st], i) => add("ledger", `l${i}`, { propertyId: v1, date: d(n), kind: "Expense", category, description, amountMinor: M(amt), cur, vendor, paidBy, approved, stayId: st ? `${SAMPLE_PREFIX}stays-${st}` : undefined, receipt: `R-${2040 + i}` }));
  [["Staff", 420000], ["Maintenance and repairs", 85000], ["Utilities", 62000], ["Insurance", 82000], ["Grounds and pool", 48000], ["Housekeeping and supplies", 18000], ["Food and entertaining", 60000], ["Vehicles", 24000], ["Renovation and projects", 90000], ["Security", 6000]].forEach(([category, amt], i) => add("budget", `bg${i}`, { propertyId: v1, year, category, amountMinor: M(amt), cur }));
  [[pm, 9800], [hk, 5200], [chef, 7400], [drv, 5600], [gdn, 5900]].forEach(([person, amt], i) => add("staffpay", `sp${i}`, { date: d(-14), person, kind: "Wage", amountMinor: M(amt), cur, period: "Last month", method: "Payroll service" }));
  add("staffpay", "spb", { date: d(-14), person: hk, kind: "Reimbursement", amountMinor: M(86), cur, period: "Last month", method: "Bank transfer", notes: "Dry cleaning collected for the house" });

  // ---- Checklists
  add("checklists", "ck1", { name: "Before an arrival", kind: "Before an arrival", items: ["Heating or cooling set in every room in use", "Beds made with fresh linen, towels out", "Flowers in the hall and bedrooms", "Kitchen stocked from the preference sheets", "Fires laid, firewood baskets full", "Outside lights and gate tested", "Cars washed, fueled and at the front", "Pool at temperature, terrace swept", "Wi-Fi and televisions checked", "Walk every room: bulbs, clocks, blinds"].join("\n") });
  add("checklists", "ck2", { name: "Closing the house", kind: "Closing the house", items: ["Fridges emptied of fresh food", "Trash out, dishwasher empty and ajar", "Heating set to the away temperature", "Water off to outdoor faucets", "Shutters closed, blinds down in rooms with art", "Valuables in the safe, safe locked", "Alarm set, monitoring company told", "Cars on trickle chargers", "Keys returned to the key safe", "Mail held or forwarded"].join("\n") });
  add("checklists", "ck3", { name: "Storm or freeze", kind: "Storm or freeze", items: ["Generator fuel level checked, test run", "Outdoor furniture and umbrellas stored", "Gutters and drains clear", "Sump pump tested", "Flashlights and batteries in the hall", "Pipes in unheated rooms protected", "Wine cellar and freezers on the generator circuit", "Vehicles under cover", "Staff phone list printed"].join("\n") });
  add("checklists", "ck4", { name: "Weekly house walk", kind: "Weekly", items: ["Every room: bulbs, leaks, marks on walls", "Under sinks and by the boiler: no water", "Smoke alarm lights showing", "Wine cellar temperature and humidity noted", "Pool water level and cover", "Gate, garage doors and outside lights", "Art and valuables in place"].join("\n") });
  add("runs", "r1", { propertyId: v1, date: d(-21), name: "Weekly house walk", by: "Claire Whitcombe", items: out.checklists[3].items, done: [...Array(7).keys()].join(",") });
  add("runs", "r2", { propertyId: v1, date: d(-7), name: "Weekly house walk", by: "Claire Whitcombe", items: out.checklists[3].items, done: "0,1,2,3,5,6", notes: "Pool water level low; topped up and told Clearwater." });

  return out;
}
