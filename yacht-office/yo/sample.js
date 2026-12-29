// Ornek veri (Ingilizce; Turkce harf yok: ekran goruntuleri, ilan gorselleri ve videolar buradan uretilir).
// Tarihler bugune gore kurulur, sabit yil yoktur. Kimlikler "sample-" ile baslar: "Remove sample data" yalniz bunlari siler.
import { addDays } from "./logic.js";

export const SAMPLE_PREFIX = "sample-";
export const isSample = (rec) => typeof rec?.id === "string" && rec.id.startsWith(SAMPLE_PREFIX);

/**
 * Ornek veriyi kaldirma plani (saf). KURAL: kullanicinin ekledigi ya da degistirdigi hicbir sey silinmez.
 * Bir ornek kayit SAKLANIR, eger:
 *   (a) kullanici onu degistirdiyse (updatedAt != createdAt), ya da
 *   (b) saklanan / kullaniciya ait bir kayit ona bagliysa: teknesi, ust kaydi ya da basvuru alani (gecisli).
 * defs: yo/defs.js DEFS (dongusel icermeyi onlemek icin disaridan verilir).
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
    hold(r.vesselId);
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
      if (r.vesselId) out.vesselId = rename(r.vesselId);
      if (d?.parent && r[d.parent.k]) out[d.parent.k] = rename(r[d.parent.k]);
      for (const x of d?.fields ?? []) if (x.type === "ref" && r[x.k]) out[x.k] = rename(r[x.k]);
      return out;
    });
  }
  const idMap = Object.fromEntries([...keep].filter((id) => rename(id) !== id).map((id) => [id, rename(id)]));
  return { next, removed, kept, idMap };
}

export function buildSample(today, cur = "EUR") {
  const d = (n) => addDays(today, n);
  const stamp = `${today}T08:00:00.000Z`;
  const out = {};
  const add = (col, key, fields) => {
    const rec = { ...fields, id: `${SAMPLE_PREFIX}${col}-${key}`, createdAt: stamp, updatedAt: stamp };
    (out[col] ??= []).push(rec);
    return rec.id;
  };
  const M = (units) => Math.round(units * 100);

  const v1 = add("vessels", "aurelia", { name: "M/Y Aurelia", type: "Motor yacht", flag: "Malta", homePort: "Palma de Mallorca", regNo: "MT-48213", mmsi: "000000000", callSign: "SAMPLE1", hin: "IT-SNK24M07A121", builder: "Cantiere Albamar", model: "A78", year: 2021, loaM: 24.6, beamM: 5.75, draftM: 1.85, fuelCapL: 5200, waterCapL: 1000, berthsN: 8, fuelPct: 72, waterPct: 55, holdPct: 20, location: "Berth C14, Port Adriano" });
  const v2 = add("vessels", "mistral", { name: "S/Y Mistral", type: "Sailing yacht", flag: "United Kingdom", homePort: "Palma de Mallorca", regNo: "SSR 172455", callSign: "SAMPLE2", builder: "Hallmere Yachts", model: "H56", year: 2019, loaM: 17.9, beamM: 5.0, draftM: 2.5, fuelCapL: 850, waterCapL: 650, berthsN: 6, fuelPct: 88, waterPct: 40, holdPct: 10, location: "Berth F3, Real Club Nautico" });

  const yard = add("vendors", "yard", { name: "Blue Harbour Yard", trade: "Haul-out, antifouling, engineering", contact: "Marc Ferrer", phone: "+34 600 000 101", place: "Palma de Mallorca" });
  const mech = add("vendors", "mech", { name: "Island Marine Engines", trade: "Engine and generator service", contact: "Dana Whitlock", phone: "+34 600 000 102", place: "Port Adriano" });
  const chand = add("vendors", "chand", { name: "Harbour Chandlery", trade: "Spares and safety equipment", phone: "+34 600 000 103", place: "Palma de Mallorca" });

  const cap = add("people", "cap", { name: "Elena Marsh", kind: "Crew", role: "Captain", nationality: "British", docNo: "P1234567", docExpires: d(900), certName: "Master 200 GT", certExpires: d(410), medicalExpires: d(21), phone: "+34 600 000 201" });
  const eng = add("people", "eng", { name: "Tom Reyes", kind: "Crew", role: "Engineer", nationality: "Spanish", docNo: "P7654321", docExpires: d(1300), certName: "AEC 1", certExpires: d(700), medicalExpires: d(300) });
  const chef = add("people", "chef", { name: "Anna Kovac", kind: "Crew", role: "Chef", nationality: "Croatian", certName: "Food safety level 2", certExpires: d(-12), medicalExpires: d(200) });
  add("people", "deck", { name: "Liam Carter", kind: "Crew", role: "Deckhand", nationality: "Irish", certName: "Powerboat level 2", certExpires: d(520), medicalExpires: d(150) });
  add("people", "g1", { name: "James Henderson", kind: "Guest", role: "Guest", nationality: "American", emergency: "Sarah Henderson, +1 555 0100" });
  add("people", "g2", { name: "Olivia Henderson", kind: "Guest", role: "Guest", nationality: "American" });

  const mp = add("meters", "port", { vesselId: v1, name: "Port engine", hours: 1267.2, asOf: d(-10) });
  const ms = add("meters", "stbd", { vesselId: v1, name: "Starboard engine", hours: 1279, asOf: d(-1) });
  const mg = add("meters", "gen", { vesselId: v1, name: "Generator", hours: 2140, asOf: d(-1) });
  const mm = add("meters", "mistral", { vesselId: v2, name: "Main engine", hours: 880, asOf: d(-3) });

  add("equipment", "e1", { vesselId: v1, name: "Port main engine", system: "Engine", maker: "Nordmar Diesel", model: "ND 1500", serial: "ND-A-203388", location: "Engine room, port", installed: d(-1900), warrantyEnd: d(-800) });
  add("equipment", "e2", { vesselId: v1, name: "Starboard main engine", system: "Engine", maker: "Nordmar Diesel", model: "ND 1500", serial: "ND-A-203389", location: "Engine room, starboard", installed: d(-1900) });
  add("equipment", "e3", { vesselId: v1, name: "Generator 1", system: "Generator", maker: "Norvolt", model: "NV-28", serial: "NV-3391204", location: "Engine room, aft" });
  add("equipment", "e4", { vesselId: v1, name: "Chartplotter, flybridge", system: "Electronics", maker: "Seaview", model: "SV-16 Pro", serial: "SV-66120348", location: "Flybridge helm", warrantyEnd: d(25) });
  add("equipment", "e5", { vesselId: v1, name: "Tender", system: "Tender", maker: "Tidejet", model: "T 40", serial: "TJ-40-2207", location: "Garage" });
  add("equipment", "e6", { vesselId: v2, name: "Mainsail", system: "Rigging and sails", maker: "Westwind Sails", model: "Ocean Cruise", location: "Boom" });

  add("documents", "d1", { vesselId: v1, name: "Certificate of registry", kind: "Registration", number: "MT-48213", issuer: "Transport Malta", issued: d(-1400), expires: d(420) });
  add("documents", "d2", { vesselId: v1, name: "Hull and machinery insurance", kind: "Insurance", number: "HM-2291-A", issuer: "Northsea Marine Mutual", issued: d(-340), expires: d(25) });
  add("documents", "d3", { vesselId: v1, name: "Ship radio licence", kind: "Radio licence", number: "RL-99812", issuer: "Malta Communications Authority", expires: d(610) });
  add("documents", "d4", { vesselId: v1, name: "Commercial charter licence", kind: "Charter licence", number: "CL-0457", expires: d(190) });
  add("documents", "d5", { vesselId: v2, name: "Small ships register", kind: "Registration", number: "SSR 172455", expires: d(800) });

  add("safety", "s1", { vesselId: v1, name: "Liferaft, 8 person", kind: "Liferaft", qty: 2, location: "Flybridge, port and starboard", serviced: d(-353), due: d(12) });
  add("safety", "s2", { vesselId: v1, name: "Parachute flares", kind: "Flares", qty: 4, location: "Grab bag, wheelhouse", due: d(-9) });
  add("safety", "s3", { vesselId: v1, name: "Fire extinguishers", kind: "Fire extinguisher", qty: 9, location: "All cabins, galley, engine room", serviced: d(-200), due: d(165) });
  add("safety", "s4", { vesselId: v1, name: "EPIRB", kind: "EPIRB or PLB", qty: 1, location: "Wheelhouse bulkhead", serial: "EP-4410-2231", due: d(900) });
  add("safety", "s5", { vesselId: v1, name: "Lifejackets, adult", kind: "Lifejacket", qty: 14, location: "Cabin lockers", serviced: d(-120), due: d(245) });
  add("safety", "s6", { vesselId: v2, name: "Liferaft, 6 person", kind: "Liferaft", qty: 1, location: "Aft locker", due: d(300) });

  add("berths", "b1", { vesselId: v1, marina: "Port Adriano", berth: "C14", from: d(-200), to: d(165), amountMinor: M(38500), cur, contact: "Marina office", phone: "+34 600 000 301" });

  const pass = [
    ["p1", -9, "Port Adriano", "Andratx", 9, 1.1, 82, "10:35"], ["p2", -8, "Andratx", "Port Soller", 24, 2.6, 201, "12:05"], ["p3", -6, "Port Soller", "Pollensa", 31, 3.3, 258, "12:50"], ["p4", -4, "Pollensa", "Ciutadella", 38, 3.9, 312, "13:25"], ["p5", -2, "Ciutadella", "Port Adriano", 91, 5.9, 462, "15:20"],
  ];
  for (const [k, n, from, to, nm, h, fuel, arr] of pass) add("passages", k, { vesselId: v1, date: d(n), from, to, depTime: "09:30", arrTime: arr, distanceNm: nm, engHours: h, meterId: mp, fuelL: fuel, skipper: "E. Marsh", crew: "Crew of 4", weather: "NE 3, slight sea, good visibility" });
  add("passages", "p6", { vesselId: v2, date: d(-3), from: "Palma", to: "Cabrera", distanceNm: 27, engHours: 1.2, meterId: mm, fuelL: 6, skipper: "Owner", weather: "SW 4, moderate sea" });
  const sp = `${SAMPLE_PREFIX}passages-p5`;
  add("entries", "n1", { passageId: sp, vesselId: v1, time: "09:30", lat: 40.0005, lon: 3.8362, course: 215, speedKn: 0, wind: "NE 2", baro: 1018, sea: "Calm", engHoursAt: 1278.1, note: "Slipped lines, all secure" });
  add("entries", "n2", { passageId: sp, vesselId: v1, time: "11:00", lat: 39.62, lon: 3.55, course: 215, speedKn: 17.5, wind: "NE 3", baro: 1018, sea: "Slight", note: "Engines steady, temperatures normal" });
  add("entries", "n3", { passageId: sp, vesselId: v1, time: "13:00", lat: 39.22, lon: 3.02, course: 285, speedKn: 17, wind: "E 3", baro: 1017, sea: "Slight", note: "Rounded Cap de ses Salines" });
  add("entries", "n4", { passageId: sp, vesselId: v1, time: "15:20", lat: 39.4912, lon: 2.4769, course: 300, speedKn: 4, wind: "E 2", baro: 1017, sea: "Calm", engHoursAt: 1284, note: "Alongside berth C14" });

  add("floatplans", "f1", { vesselId: v2, date: d(2), from: "Palma", to: "Cabrera and back", depTime: "10:00", eta: `${d(3)}T18:00`, overdue: `${d(3)}T22:00`, route: "Palma Bay, Cap Blanc, Cabrera harbour buoy overnight, return by the same route.", persons: "2 adults, 2 children", contactName: "Marina office, Real Club Nautico", contactPhone: "+34 600 000 302", comms: "VHF DSC, 2 mobile phones, EPIRB, liferaft for 6" });

  add("tasks", "t1", { vesselId: v1, name: "Port engine oil and filter change", system: "Engine", meterId: mp, everyHours: 250, lastHours: 1050, everyDays: 365, lastDate: d(-230), parts: "2 oil filters, 96 L 15W-40" });
  add("tasks", "t2", { vesselId: v1, name: "Starboard engine oil and filter change", system: "Engine", meterId: ms, everyHours: 250, lastHours: 1050, everyDays: 365, lastDate: d(-230), parts: "2 oil filters, 96 L 15W-40" });
  add("tasks", "t3", { vesselId: v1, name: "Generator service", system: "Generator", meterId: mg, everyHours: 500, lastHours: 1800, parts: "Oil filter, fuel filter, impeller" });
  add("tasks", "t4", { vesselId: v1, name: "Replace sacrificial anodes", system: "Deck and hull", everyDays: 365, lastDate: d(-380), parts: "Shaft, trim tab and hull anodes" });
  add("tasks", "t5", { vesselId: v1, name: "Air conditioning filters", system: "Other", everyDays: 60, lastDate: d(-20) });
  add("tasks", "t6", { vesselId: v1, name: "Tender engine service", system: "Tender", everyDays: 365, lastDate: d(-100) });
  add("tasks", "t7", { vesselId: v2, name: "Main engine oil change", system: "Engine", meterId: mm, everyHours: 200, lastHours: 760, everyDays: 365, lastDate: d(-150) });
  add("tasks", "t8", { vesselId: v2, name: "Rig inspection", system: "Rigging and sails", everyDays: 365, lastDate: d(-90) });

  add("services", "sv1", { vesselId: v1, date: d(-230), title: "Main engines 1,000-hour service", system: "Engine", status: "Done", vendor: mech, hoursAt: 1050, partsUsed: "Oil, filters, belts, impellers", amountMinor: M(6420), cur, invoiceNo: "IME-2291" });
  add("services", "sv2", { vesselId: v1, date: d(-380), title: "Antifouling and anodes", system: "Deck and hull", status: "Done", vendor: yard, amountMinor: M(9800), cur, invoiceNo: "BHY-1047" });
  add("services", "sv3", { vesselId: v1, date: d(-20), title: "Air conditioning filters cleaned", system: "Plumbing", status: "Done", amountMinor: M(0), cur });

  add("defects", "j1", { vesselId: v1, title: "Passerelle hydraulic leak", priority: "High", status: "In progress", found: d(-5), due: d(2), assignee: "Tom Reyes", system: "Deck and hull", notes: "Seal kit ordered from the chandlery." });
  add("defects", "j2", { vesselId: v1, title: "Cabin 3 reading light flickers", priority: "Low", status: "Open", found: d(-12), due: d(20), assignee: "Liam Carter", system: "Electrical" });
  add("defects", "j3", { vesselId: v1, title: "Replace galley tap cartridge", priority: "Medium", status: "Done", found: d(-30), assignee: "Tom Reyes", system: "Galley" });

  const spares = [["Oil filter, main engine", "ND-F-4410", "Filters", "Engine room store", "ER-01", 2, 4], ["Fuel pre-filter element", "CF-30-M", "Filters", "Engine room store", "ER-02", 6, 4], ["Raw water impeller, generator", "IMP-G-031", "Belts and impellers", "Engine room store", "ER-03", 1, 2], ["Alternator belt", "ND-B-2206", "Belts and impellers", "Engine room store", "ER-03", 2, 2], ["Engine oil 15W-40, 20 L drum", "", "Fluids and oils", "Lazarette", "LZ-A", 5, 4], ["Navigation light bulb, LED", "AQS 34-LED", "Electrical", "Wheelhouse locker", "WH-2", 4, 2], ["Hose clamps, assorted box", "", "Plumbing", "Lazarette", "LZ-B", 1, 1]];
  spares.forEach(([name, partNo, category, location, bin, qty, minQty], i) => add("spares", `sp${i}`, { vesselId: v1, name, partNo, category, location, bin, qty, minQty, supplier: chand, amountMinor: M(18 + i * 7), cur }));

  add("fuel", "fu1", { vesselId: v1, date: d(-9), kind: "Fuel", qtyL: 1800, amountMinor: M(2610), cur, place: "Port Adriano fuel dock", paidBy: "Owner", receipt: "PA-88120", engHoursAt: 1276 });
  add("fuel", "fu2", { vesselId: v1, date: d(-4), kind: "Fuel", qtyL: 900, amountMinor: M(1350), cur, place: "Ciutadella", paidBy: "Owner", receipt: "CI-4471" });
  add("fuel", "fu3", { vesselId: v1, date: d(-2), kind: "Fresh water", qtyL: 600, amountMinor: M(18), cur, place: "Port Adriano", paidBy: "Owner" });

  [["Still water, 1.5 L", "Drinks", 48, "bottles", true], ["Sparkling water, 1 L", "Drinks", 24, "bottles", false], ["Olive oil", "Dry goods", 3, "bottles", false], ["Lemons", "Fresh", 20, "pieces", true], ["Coffee capsules", "Dry goods", 100, "pieces", true], ["Ice", "Frozen", 10, "bags", false]].forEach(([item, category, qty, unit, needed], i) => add("provisions", `pv${i}`, { vesselId: v1, item, category, qty, unit, needed, storedIn: category === "Frozen" ? "Deck freezer" : "Galley store" }));

  const prj = add("projects", "pr1", { vesselId: v1, name: "Winter haul-out", yard, from: d(150), to: d(170), status: "Planned", amountMinor: M(24000), cur, notes: "Antifouling, shaft seals, polish, survey for insurance." });
  [["Lift and pressure wash", false, 1450], ["Antifouling, two coats", false, 6200], ["Replace shaft seals", false, 0], ["Hull polish", false, 0]].forEach(([title, done, cost], i) => add("projectItems", `pi${i}`, { projectId: prj, vesselId: v1, title, done, ...(cost ? { amountMinor: M(cost), cur } : {}) }));

  const cl = add("clients", "c1", { name: "James Henderson", kind: "Client", phone: "+1 555 0100", email: "henderson@example.com", country: "United States" });
  const br = add("clients", "c2", { name: "Meridian Yacht Charters", kind: "Broker", phone: "+44 20 5550 0142", email: "bookings@example.com", country: "United Kingdom", commissionPct: 15 });
  const cl2 = add("clients", "c3", { name: "Sophie Laurent", kind: "Client", country: "France" });

  const bk = add("bookings", "k1", { vesselId: v1, title: "Henderson party", status: "Confirmed", from: d(4), to: d(11), clientId: cl, brokerId: br, guestsN: 8, embarkPort: "Port Adriano", disembarkPort: "Ibiza", captain: cap, crewN: 4, amountMinor: M(68000), cur, commissionPct: 15, agreementSigned: true, itinerary: "Port Adriano, Andratx, Port Soller, Formentera, Ibiza." });
  add("bookings", "k2", { vesselId: v1, title: "Laurent family", status: "Option", from: d(18), to: d(25), clientId: cl2, guestsN: 6, embarkPort: "Ibiza", disembarkPort: "Port Adriano", captain: cap, crewN: 4, amountMinor: M(64000), cur, optionUntil: d(5) });
  const done = add("bookings", "k3", { vesselId: v1, title: "Whitmore charter", status: "Completed", from: d(-24), to: d(-17), brokerId: br, guestsN: 7, embarkPort: "Port Adriano", disembarkPort: "Port Adriano", captain: cap, crewN: 4, amountMinor: M(62000), cur, commissionPct: 15, agreementSigned: true });
  add("bookings", "k4", { vesselId: v1, title: "Day charter enquiry", status: "Enquiry", from: d(30), to: d(30), guestsN: 10 });

  add("payments", "y1", { bookingId: bk, vesselId: v1, date: d(-60), kind: "Deposit", amountMinor: M(34000), cur, method: "Bank transfer", ref: "MYC-7731" });
  add("payments", "y2", { bookingId: bk, vesselId: v1, date: d(-20), kind: "Balance", amountMinor: M(20000), cur, method: "Bank transfer", ref: "MYC-7790" });
  add("payments", "y3", { bookingId: bk, vesselId: v1, date: d(-20), kind: "APA", amountMinor: M(18000), cur, method: "Bank transfer", ref: "MYC-7791" });
  add("payments", "y4", { bookingId: done, vesselId: v1, date: d(-90), kind: "Deposit", amountMinor: M(31000), cur, method: "Bank transfer" });
  add("payments", "y5", { bookingId: done, vesselId: v1, date: d(-40), kind: "Balance", amountMinor: M(31000), cur, method: "Bank transfer" });
  add("payments", "y6", { bookingId: done, vesselId: v1, date: d(-40), kind: "APA", amountMinor: M(15000), cur, method: "Bank transfer" });
  add("payments", "y7", { bookingId: done, vesselId: v1, date: d(-15), kind: "APA refund", amountMinor: M(1284.5), cur, method: "Bank transfer" });
  [["Fuel, Port Adriano", "Fuel", 5220, "PA-87990", -24], ["Provisions, first load", "Provisions", 3180.4, "MK-2207", -24], ["Wines and spirits", "Drinks", 1960, "VN-118", -23], ["Berth, Port Soller, 2 nights", "Berthing", 1480, "PS-5512", -21], ["Fuel top-up, Ciutadella", "Fuel", 1575.1, "CI-4399", -19], ["Airport transfers", "Transfers", 300, "TR-90", -17]].forEach(([item, category, amt, receipt, n], i) => add("apa", `a${i}`, { bookingId: done, vesselId: v1, date: d(n), item, category, amountMinor: M(amt), cur, receipt }));
  add("apa", "a9", { bookingId: bk, vesselId: v1, date: d(-1), item: "Provisions, advance order", category: "Provisions", amountMinor: M(2140), cur, receipt: "MK-2291" });

  add("preferences", "q1", { bookingId: bk, vesselId: v1, guest: "James Henderson", diet: "No restrictions", allergies: "None", likes: "Grilled fish, local cheeses", drinks: "Dry white wine, espresso", breakfast: "Eggs, fruit, sourdough", activities: "Snorkelling, paddleboard", occasion: "Wedding anniversary on day 3" });
  add("preferences", "q2", { bookingId: bk, vesselId: v1, guest: "Olivia Henderson", diet: "Vegetarian", allergies: "Tree nuts", dislikes: "Very spicy food", drinks: "Sparkling water, rosé", breakfast: "Yoghurt, granola without nuts", activities: "Yoga on the foredeck" });

  add("preferences", "q3", { bookingId: done, vesselId: v1, guest: "Robert Whitmore", diet: "Pescatarian", allergies: "Shellfish", drinks: "Gin and tonic, still water", activities: "Fishing, jet ski" });
  add("handovers", "h1", { bookingId: done, vesselId: v1, kind: "Check-in", at: `${d(-24)}T15:00`, fuelPct: 100, waterPct: 100, engHours: 1240.5, inventoryOk: true, by: "Elena Marsh", guestName: "R. Whitmore" });
  add("handovers", "h2", { bookingId: done, vesselId: v1, kind: "Check-out", at: `${d(-17)}T10:00`, fuelPct: 46, waterPct: 60, engHours: 1264, inventoryOk: false, missing: "One beach towel, one wine glass.", damage: "Small scuff on the port quarter fender board, photographed.", by: "Elena Marsh", guestName: "R. Whitmore" });

  add("crewpay", "w1", { date: d(-17), person: cap, kind: "Tip", amountMinor: M(1800), cur, bookingId: done });
  add("crewpay", "w2", { date: d(-17), person: eng, kind: "Tip", amountMinor: M(1400), cur, bookingId: done });
  add("crewpay", "w3", { date: d(-17), person: chef, kind: "Tip", amountMinor: M(1400), cur, bookingId: done });
  add("crewpay", "w4", { date: d(-5), person: cap, kind: "Wage", amountMinor: M(7200), cur });

  add("watches", "wa1", { vesselId: v1, date: d(-2), person: cap, duty: "Helm", planFrom: "09:00", planTo: "13:00", actFrom: "09:30", actTo: "13:30" });
  add("watches", "wa2", { vesselId: v1, date: d(-2), person: eng, duty: "Engine room", planFrom: "09:00", planTo: "15:00", actFrom: "09:00", actTo: "15:30", notes: "Stayed on for berthing." });

  [[-17, "Income", "Charter income", "Whitmore charter, balance", 31000], [-200, "Expense", "Berthing and marina", "Annual berth, Port Adriano", 38500], [-230, "Expense", "Maintenance and repairs", "Main engines 1,000-hour service", 6420], [-340, "Expense", "Insurance", "Hull and machinery premium", 14200], [-9, "Expense", "Fuel", "Fuel, Port Adriano", 2610], [-5, "Expense", "Crew", "Captain, monthly wage", 7200], [-90, "Income", "Charter income", "Whitmore charter, deposit", 31000], [-60, "Income", "Charter income", "Henderson party, deposit", 34000]].forEach(([n, kind, category, description, amt], i) => add("ledger", `l${i}`, { vesselId: v1, date: d(n), kind, category, description, amountMinor: M(amt), cur }));
  const year = Number(today.slice(0, 4));
  [["Berthing and marina", 40000], ["Maintenance and repairs", 30000], ["Insurance", 15000], ["Fuel", 20000], ["Crew", 120000]].forEach(([category, amt], i) => add("budget", `bg${i}`, { vesselId: v1, year, category, amountMinor: M(amt), cur }));

  add("checklists", "ck1", { name: "Before departure", kind: "Departure", items: ["Weather forecast checked", "Float plan left ashore", "Fuel, water and oil levels checked", "Bilges dry, bilge pumps tested", "Engine room checked, seacocks open", "Navigation lights and horn tested", "VHF radio check done", "Lifejackets counted and shown to guests", "Hatches and portlights closed", "Shore power and water disconnected", "Passerelle and fenders stowed", "Lines singled up, crew briefed"].join("\n") });
  add("checklists", "ck2", { name: "Anchoring", kind: "Anchoring", items: ["Depth and bottom type checked", "Swinging room clear of other vessels", "Scope set for the depth and weather", "Anchor set and holding under reverse", "Anchor alarm and position noted", "Anchor light or ball shown", "Tender secured"].join("\n") });
  add("checklists", "ck3", { name: "Charter turnaround", kind: "Charter turnaround", items: ["Check-out record signed", "Inventory counted", "Damage photographed and noted", "Cabins cleaned, linen changed", "Galley deep-cleaned, fridges emptied", "Fuel and water topped up", "Black and grey tanks pumped out", "Engine room and bilges checked", "Toys and tender washed and refuelled", "Provisions loaded to the preference sheets", "Check-in record prepared"].join("\n") });
  add("checklists", "ck4", { name: "Winterising", kind: "Winterising", items: ["Fresh water system drained", "Engines flushed and protected", "Fuel tanks filled, additive added", "Batteries charged and isolated", "Soft furnishings aired and stowed", "Dehumidifier running", "Covers fitted and secured", "Mooring lines doubled"].join("\n") });
  add("runs", "r1", { vesselId: v1, date: d(-2), name: "Before departure", by: "Elena Marsh", items: out.checklists[0].items, done: [...Array(12).keys()].join(",") });

  return out;
}
