// Yacht Office veri tanimlari. TEK KAYNAK: form, liste, CSV, yazdirma ve alt listeler buradan uretilir.
// Alan: { k, label, type, req?, opts?, ref?, unit?, hint?, wide?, def? }
//   type: text | long | num | int | money | pct | date | time | datetime | select | ref | bool
//   unit: "dist" (depoda deniz mili) | "vol" (depoda litre): gosterim ve giris kullanicinin birimiyle.
//   money: en kucuk birimin tamsayisi; kaydin para birimi `cur` alaninda (formda bir kez sorulur).
// Tanim: { id, mod, group, nav, one, icon, vessel?, parent?, children?, fields, cols, sort?, name(rec) }
//   vessel: kayit bir tekneye baglidir (vesselId); liste etkin tekneye gore suzulur.
//   parent: { k, def }  alt liste (gezinmede gorunmez; ust kaydin ayrinti sayfasinda durur).

const SYSTEMS = ["Engine", "Generator", "Electrical", "Electronics", "Rigging and sails", "Plumbing", "Deck and hull", "Safety", "Galley", "Tender", "Other"];
const STATUS = ["Open", "In progress", "Done"];
const PAID_BY = ["Owner", "APA", "Charterer"];
const EXP_CATS = ["Berthing and marina", "Fuel", "Maintenance and repairs", "Insurance", "Crew", "Provisions", "Equipment", "Haul-out and yard", "Registration and fees", "Communications", "Cleaning and laundry", "Commission", "Other"];

const f = (k, label, type = "text", extra = {}) => ({ k, label, type, ...extra });

export const GROUPS = [
  { id: "vessel", label: "Vessel" },
  { id: "voyages", label: "Voyages" },
  { id: "upkeep", label: "Upkeep" },
  { id: "charter", label: "Charter" },
  { id: "office", label: "Office" },
];

// Ayarlar'dan acilip kapatilan bolumler (kalici kural: her ozellik ac/kapa). "vessels" her zaman acik.
export const MODULES = [
  { id: "equipment", label: "Systems and equipment" },
  { id: "documents", label: "Documents and certificates" },
  { id: "safety", label: "Safety equipment" },
  { id: "berths", label: "Berths and marinas" },
  { id: "log", label: "Ship's log" },
  { id: "floatplans", label: "Float plans" },
  { id: "checklists", label: "Checklists" },
  { id: "people", label: "Crew and guests" },
  { id: "watches", label: "Watch schedule" },
  { id: "maintenance", label: "Maintenance" },
  { id: "defects", label: "Defects and jobs" },
  { id: "spares", label: "Spares and inventory" },
  { id: "fuel", label: "Fuel and tanks" },
  { id: "provisions", label: "Provisions" },
  { id: "projects", label: "Haul-out and yard projects" },
  { id: "vendors", label: "Vendors" },
  { id: "charter", label: "Charter" },
  { id: "ledger", label: "Income and expenses" },
  { id: "budget", label: "Budget" },
];

export const DEFS = [
  {
    id: "vessels", mod: "vessels", group: "vessel", nav: "Fleet and vessels", one: "vessel", icon: "boat",
    intro: "Every vessel you own, skipper or manage. Pick the active vessel at the top of the screen.",
    fields: [
      f("name", "Vessel name", "text", { req: true }),
      f("type", "Type", "select", { opts: ["Motor yacht", "Sailing yacht", "Catamaran", "Trawler", "Gulet", "RIB or tender", "Other"] }),
      f("flag", "Flag"), f("homePort", "Home port"), f("regNo", "Registration number"), f("mmsi", "MMSI"),
      f("callSign", "Call sign"), f("hin", "Hull identification number"), f("builder", "Builder"), f("model", "Model"),
      f("year", "Year built", "int"), f("loaM", "Length overall (m)", "num"), f("beamM", "Beam (m)", "num"), f("draftM", "Draught (m)", "num"),
      f("fuelCapL", "Fuel capacity", "num", { unit: "vol" }), f("waterCapL", "Fresh water capacity", "num", { unit: "vol" }),
      f("berthsN", "Guest berths", "int"),
      f("fuelPct", "Fuel level now (%)", "pct"), f("waterPct", "Fresh water level now (%)", "pct"), f("holdPct", "Holding tank level now (%)", "pct"),
      f("location", "Where she is now"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "type", "flag", "homePort", "loaM"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "equipment", mod: "equipment", group: "vessel", nav: "Systems and equipment", one: "item", icon: "gear", vessel: true,
    intro: "Engines, generators, electronics, sails, tender: with serial numbers and warranty dates.",
    fields: [
      f("name", "Equipment", "text", { req: true }), f("system", "System", "select", { opts: SYSTEMS }),
      f("maker", "Maker"), f("model", "Model"), f("serial", "Serial number"), f("location", "Location on board"),
      f("installed", "Installed", "date"), f("warrantyEnd", "Warranty ends", "date"),
      f("manualRef", "Manual, where to find it"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "system", "maker", "model", "serial", "warrantyEnd"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "documents", mod: "documents", group: "vessel", nav: "Documents and certificates", one: "document", icon: "doc", vessel: true,
    intro: "Registration, insurance, radio licence, surveys and contracts, with their expiry dates.",
    fields: [
      f("name", "Document", "text", { req: true }),
      f("kind", "Kind", "select", { opts: ["Registration", "Insurance", "Radio licence", "Survey", "Marina contract", "Charter licence", "Tax or customs", "Other"] }),
      f("number", "Number"), f("issuer", "Issued by"), f("issued", "Issued", "date"), f("expires", "Expires", "date"),
      f("whereKept", "Where the original is kept"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "number", "issuer", "expires"], sort: { k: "expires" }, name: (r) => r.name, due: "expires",
  },
  {
    id: "safety", mod: "safety", group: "vessel", nav: "Safety equipment", one: "item", icon: "buoy", vessel: true,
    intro: "Liferaft, flares, extinguishers, EPIRB, lifejackets: where they are and when they expire or need service.",
    fields: [
      f("name", "Item", "text", { req: true }),
      f("kind", "Kind", "select", { opts: ["Liferaft", "Flares", "Fire extinguisher", "EPIRB or PLB", "Lifejacket", "First aid kit", "Bilge pump", "Gas detector", "Other"] }),
      f("qty", "Quantity", "int"), f("location", "Location on board"), f("serial", "Serial number"),
      f("serviced", "Last serviced", "date"), f("due", "Expires or next service", "date"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "qty", "location", "due"], sort: { k: "due" }, name: (r) => r.name, due: "due",
  },
  {
    id: "berths", mod: "berths", group: "vessel", nav: "Berths and marinas", one: "berth", icon: "anchor", vessel: true,
    intro: "Marina contracts and visitor berths, with dates, cost and contact.",
    fields: [
      f("marina", "Marina", "text", { req: true }), f("berth", "Berth or pontoon"), f("from", "From", "date"), f("to", "To", "date"),
      f("amountMinor", "Cost", "money"), f("contact", "Contact"), f("phone", "Phone"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["marina", "berth", "from", "to", "amountMinor"], sort: { k: "from", dir: -1 }, name: (r) => r.marina, due: "to",
  },

  {
    id: "passages", mod: "log", group: "voyages", nav: "Ship's log", one: "passage", icon: "log", vessel: true, children: ["entries"],
    intro: "One line per passage. Open a passage to keep the hourly log.",
    fields: [
      f("date", "Date", "date", { req: true }), f("from", "From", "text", { req: true }), f("to", "To", "text", { req: true }),
      f("depTime", "Departed", "time"), f("arrTime", "Arrived", "time"),
      f("distanceNm", "Distance", "num", { unit: "dist" }), f("engHours", "Engine hours run", "num"),
      f("meterId", "Hours meter", "ref", { ref: "meters", hint: "The engine hours of this passage are added to this meter." }),
      f("fuelL", "Fuel used", "num", { unit: "vol" }), f("skipper", "Skipper"), f("crew", "Crew and guests on board"),
      f("weather", "Weather and sea"), f("notes", "Remarks", "long", { wide: true }),
    ],
    cols: ["date", "from", "to", "distanceNm", "engHours", "fuelL", "skipper"], sort: { k: "date", dir: -1 }, name: (r) => [r.from, r.to].filter(Boolean).join(" to "),
  },
  {
    id: "entries", mod: "log", parent: { k: "passageId", def: "passages" }, nav: "Log entries", one: "log entry", icon: "log",
    fields: [
      f("time", "Time", "time", { req: true }), f("lat", "Latitude", "num", { coord: "lat", neg: true, min: -90, max: 90, hint: "Decimal degrees. South is negative, for example -33.86." }), f("lon", "Longitude", "num", { coord: "lon", neg: true, min: -180, max: 180, hint: "Decimal degrees. West is negative, for example -3.25." }),
      f("course", "Course (°)", "int", { max: 360 }), f("speedKn", "Speed (kn)", "num"), f("wind", "Wind"), f("baro", "Barometer (hPa)", "num"),
      f("sea", "Sea state"), f("engHoursAt", "Engine hours reading", "num"), f("note", "Remarks", "long", { wide: true }),
    ],
    cols: ["time", "lat", "lon", "course", "speedKn", "wind", "baro", "note"], sort: { k: "time" }, name: (r) => r.time,
  },
  {
    id: "floatplans", mod: "floatplans", group: "voyages", nav: "Float plans", one: "float plan", icon: "route", vessel: true,
    intro: "The plan you leave with someone ashore before you sail: route, people on board, when to expect you.",
    fields: [
      f("date", "Departure date", "date", { req: true }), f("from", "From", "text", { req: true }), f("to", "To", "text", { req: true }),
      f("depTime", "Departure time", "time"), f("eta", "Expected arrival", "datetime"), f("overdue", "Raise the alarm if not heard from by", "datetime"),
      f("route", "Route and stops", "long", { wide: true }), f("persons", "People on board", "long", { wide: true }),
      f("contactName", "Shore contact"), f("contactPhone", "Shore contact phone"), f("comms", "Radio, phone and safety gear on board"),
      f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "from", "to", "eta", "contactName"], sort: { k: "date", dir: -1 }, name: (r) => [r.from, r.to].filter(Boolean).join(" to "),
  },
  {
    id: "people", mod: "people", group: "voyages", nav: "Crew and guests", one: "person", icon: "crew",
    intro: "Crew with their certificates, and guests for your lists. Saved on this device only.",
    fields: [
      f("name", "Full name", "text", { req: true }), f("kind", "Crew or guest", "select", { opts: ["Crew", "Guest", "Owner"], req: true, def: "Crew" }),
      f("role", "Role on board", "select", { opts: ["Captain", "Skipper", "Mate", "Engineer", "Deckhand", "Chef", "Steward or stewardess", "Hostess", "Crew", "Guest", "Owner"] }),
      f("nationality", "Nationality"), f("docNo", "Passport or ID number"), f("docExpires", "Passport or ID expires", "date"), f("born", "Date of birth", "date"),
      f("certName", "Main certificate"), f("certExpires", "Certificate expires", "date"), f("medicalExpires", "Medical certificate expires", "date"),
      f("phone", "Phone"), f("email", "Email"), f("emergency", "Emergency contact"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "role", "nationality", "certName", "certExpires"], sort: { k: "name" }, name: (r) => r.name, due: "certExpires",
  },
  {
    id: "watches", mod: "watches", group: "voyages", nav: "Watch schedule", one: "watch", icon: "clock", vessel: true,
    intro: "Planned watches, and the hours actually stood.",
    fields: [
      f("date", "Date", "date", { req: true }), f("person", "Crew member", "ref", { ref: "people", req: true }),
      f("duty", "Duty", "select", { opts: ["Helm", "Lookout", "Engine room", "Anchor watch", "Galley", "Standby", "Rest"] }),
      f("planFrom", "Planned from", "time"), f("planTo", "Planned to", "time"), f("actFrom", "Actual from", "time"), f("actTo", "Actual to", "time"),
      f("notes", "Notes, call-outs", "long", { wide: true }),
    ],
    cols: ["date", "person", "duty", "planFrom", "planTo", "actFrom", "actTo"], sort: { k: "date", dir: -1 }, name: (r) => r.duty || "Watch",
  },

  {
    id: "meters", mod: "maintenance", nav: "Hours meters", one: "hours meter", icon: "gauge", vessel: true, hidden: true,
    fields: [
      f("name", "Meter", "text", { req: true, hint: "For example Port engine, Starboard engine, Generator." }),
      f("hours", "Reading (hours)", "num", { req: true }), f("asOf", "Reading taken on", "date", { req: true, hint: "Engine hours from passages on later dates are added to this reading. Take the reading at the end of the day." }),
    ],
    cols: ["name", "hours", "asOf"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "tasks", mod: "maintenance", group: "upkeep", nav: "Maintenance", one: "maintenance task", icon: "wrench", vessel: true,
    intro: "Each task is due by engine hours or by date, whichever comes first.",
    fields: [
      f("name", "Task", "text", { req: true }), f("system", "System", "select", { opts: SYSTEMS }),
      f("meterId", "Counts on hours meter", "ref", { ref: "meters" }),
      f("everyHours", "Every (engine hours)", "num"), f("lastHours", "Last done at (engine hours)", "num"),
      f("everyDays", "Every (days)", "int"), f("lastDate", "Last done on", "date"),
      f("parts", "Parts and consumables needed"), f("notes", "How to, notes", "long", { wide: true }),
    ],
    cols: ["name", "system", "everyHours", "everyDays", "lastDate"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "services", mod: "maintenance", group: "upkeep", nav: "Service history", one: "service record", icon: "clipboard", vessel: true,
    intro: "Work done on the vessel: who did it, what it cost, at how many engine hours.",
    fields: [
      f("date", "Date", "date", { req: true }), f("title", "Work done", "text", { req: true }), f("system", "System", "select", { opts: SYSTEMS }),
      f("status", "Status", "select", { opts: STATUS, def: "Done" }), f("vendor", "Done by", "ref", { ref: "vendors" }),
      f("hoursAt", "Engine hours at the time", "num"), f("partsUsed", "Parts used"),
      f("amountMinor", "Total cost", "money"), f("invoiceNo", "Invoice or receipt number"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "title", "system", "status", "hoursAt", "amountMinor"], sort: { k: "date", dir: -1 }, name: (r) => r.title,
  },
  {
    id: "defects", mod: "defects", group: "upkeep", nav: "Defects and jobs", one: "job", icon: "alert", vessel: true,
    intro: "Things to fix or do, with a priority, a due date and who is on it.",
    fields: [
      f("title", "Job", "text", { req: true }), f("priority", "Priority", "select", { opts: ["High", "Medium", "Low"], def: "Medium" }),
      f("status", "Status", "select", { opts: STATUS, def: "Open" }), f("found", "Found on", "date"), f("due", "Due", "date"),
      f("assignee", "Who is on it"), f("system", "System", "select", { opts: SYSTEMS }), f("notes", "Details", "long", { wide: true }),
    ],
    cols: ["title", "priority", "status", "due", "assignee"], sort: { k: "due" }, name: (r) => r.title, due: "due", doneWhen: (r) => r.status === "Done",
  },
  {
    id: "spares", mod: "spares", group: "upkeep", nav: "Spares and inventory", one: "item", icon: "box", vessel: true,
    intro: "Every spare, tool and supply with the locker and bin it lives in, and a minimum stock level.",
    fields: [
      f("name", "Item", "text", { req: true }), f("partNo", "Part number"), f("category", "Category", "select", { opts: ["Engine spares", "Filters", "Belts and impellers", "Electrical", "Plumbing", "Rigging", "Tools", "Fluids and oils", "Cleaning", "Safety", "Other"] }),
      f("location", "Locker or space"), f("bin", "Bin or box label"), f("qty", "Quantity on board", "num", { req: true, def: 1 }), f("minQty", "Reorder when below", "num"),
      f("supplier", "Supplier", "ref", { ref: "vendors" }), f("amountMinor", "Unit cost", "money"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "partNo", "location", "bin", "qty", "minQty"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "fuel", mod: "fuel", group: "upkeep", nav: "Fuel and tanks", one: "tank entry", icon: "fuel", vessel: true,
    intro: "Every fuel stop, water fill and pump-out, and who paid: the owner, the charter APA or the charterer.",
    fields: [
      f("date", "Date", "date", { req: true }), f("kind", "Type", "select", { opts: ["Fuel", "Fresh water", "Pump-out", "Gas", "Oil"], req: true, def: "Fuel" }),
      f("qtyL", "Quantity", "num", { unit: "vol" }), f("amountMinor", "Cost", "money"), f("place", "Where"),
      f("paidBy", "Paid by", "select", { opts: PAID_BY, def: "Owner" }), f("bookingId", "Charter", "ref", { ref: "bookings" }),
      f("receipt", "Receipt number"), f("engHoursAt", "Engine hours at the time", "num"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "kind", "qtyL", "amountMinor", "place", "paidBy"], sort: { k: "date", dir: -1 }, name: (r) => `${r.kind} ${r.date || ""}`.trim(),
  },
  {
    id: "provisions", mod: "provisions", group: "upkeep", nav: "Provisions", one: "item", icon: "basket", vessel: true,
    intro: "Galley stores and the shopping list for the next trip.",
    fields: [
      f("item", "Item", "text", { req: true }), f("category", "Category", "select", { opts: ["Fresh", "Dry goods", "Drinks", "Frozen", "Galley supplies", "Toiletries", "Other"] }),
      f("qty", "Quantity", "num"), f("unit", "Unit"), f("needed", "On the shopping list", "bool"), f("storedIn", "Stored in"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["item", "category", "qty", "unit", "needed", "storedIn"], sort: { k: "item" }, name: (r) => r.item,
  },
  {
    id: "projects", mod: "projects", group: "upkeep", nav: "Haul-out and yard projects", one: "project", icon: "crane", vessel: true, children: ["projectItems"],
    intro: "Haul-out, winter work and refits: the job list, the budget and what it actually cost.",
    fields: [
      f("name", "Project", "text", { req: true }), f("yard", "Yard", "ref", { ref: "vendors" }), f("from", "From", "date"), f("to", "To", "date"),
      f("status", "Status", "select", { opts: ["Planned", "In progress", "Done"], def: "Planned" }), f("amountMinor", "Budget", "money"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "from", "to", "status", "amountMinor"], sort: { k: "from", dir: -1 }, name: (r) => r.name,
  },
  {
    id: "projectItems", mod: "projects", parent: { k: "projectId", def: "projects" }, nav: "Project jobs", one: "job", icon: "check",
    fields: [f("title", "Job", "text", { req: true }), f("done", "Done", "bool"), f("amountMinor", "Actual cost", "money"), f("notes", "Notes", "long", { wide: true })],
    cols: ["title", "done", "amountMinor", "notes"], sort: { k: "title" }, name: (r) => r.title,
  },
  {
    id: "vendors", mod: "vendors", group: "upkeep", nav: "Vendors", one: "vendor", icon: "card",
    intro: "Yards, mechanics, sailmakers, chandlers and agents.",
    fields: [
      f("name", "Name", "text", { req: true }), f("trade", "Trade"), f("contact", "Contact person"), f("phone", "Phone"), f("email", "Email"),
      f("place", "Place"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "trade", "contact", "phone", "place"], sort: { k: "name" }, name: (r) => r.name,
  },

  {
    id: "bookings", mod: "charter", group: "charter", nav: "Bookings", one: "booking", icon: "cal", vessel: true,
    children: ["payments", "apa", "preferences", "handovers"],
    intro: "Enquiries, options and confirmed charters. Open a booking for its payments, APA account, guest preferences and handovers.",
    fields: [
      f("title", "Booking name", "text", { req: true, hint: "For example Henderson party." }),
      f("status", "Status", "select", { opts: ["Enquiry", "Option", "Confirmed", "Completed", "Cancelled"], req: true, def: "Enquiry" }),
      f("from", "Embark", "date", { req: true }), f("to", "Disembark", "date", { req: true }),
      f("clientId", "Client", "ref", { ref: "clients" }), f("brokerId", "Broker or agency", "ref", { ref: "clients" }),
      f("guestsN", "Guests", "int"), f("embarkPort", "Embarkation port"), f("disembarkPort", "Disembarkation port"),
      f("captain", "Captain", "ref", { ref: "people" }), f("crewN", "Crew", "int"),
      f("amountMinor", "Charter fee", "money"), f("commissionPct", "Commission (%)", "num", { max: 100 }),
      f("agreementSigned", "Agreement signed", "bool"), f("optionUntil", "Option held until", "date"),
      f("itinerary", "Planned itinerary", "long", { wide: true }), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["title", "status", "from", "to", "guestsN", "amountMinor"], sort: { k: "from", dir: -1 }, name: (r) => r.title,
  },
  {
    id: "payments", mod: "charter", parent: { k: "bookingId", def: "bookings" }, nav: "Payments", one: "payment", icon: "coin",
    fields: [
      f("date", "Date", "date", { req: true }), f("kind", "Payment for", "select", { opts: ["Deposit", "Balance", "APA", "APA refund", "Security deposit", "Security deposit returned", "Extra"], req: true, def: "Deposit" }),
      f("amountMinor", "Amount", "money", { req: true }), f("method", "Method", "select", { opts: ["Bank transfer", "Card", "Cash", "Other"] }), f("ref", "Reference"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "kind", "amountMinor", "method", "ref"], sort: { k: "date" }, name: (r) => r.kind,
  },
  {
    id: "apa", mod: "charter", parent: { k: "bookingId", def: "bookings" }, nav: "APA spending", one: "APA expense", icon: "receipt",
    fields: [
      f("date", "Date", "date", { req: true }), f("item", "Spent on", "text", { req: true }),
      f("category", "Category", "select", { opts: ["Fuel", "Provisions", "Drinks", "Berthing", "Port fees", "Communications", "Transfers", "Activities", "Other"] }),
      f("amountMinor", "Amount", "money", { req: true }), f("receipt", "Receipt number"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "item", "category", "amountMinor", "receipt"], sort: { k: "date" }, name: (r) => r.item,
  },
  {
    id: "preferences", mod: "charter", parent: { k: "bookingId", def: "bookings" }, nav: "Guest preference sheets", one: "preference sheet", icon: "heart",
    fields: [
      f("guest", "Guest name", "text", { req: true }), f("diet", "Diet"), f("allergies", "Allergies and things to avoid"),
      f("likes", "Favourite food"), f("dislikes", "Dislikes"), f("drinks", "Drinks"), f("breakfast", "Breakfast"),
      f("activities", "Activities and water toys"), f("occasion", "Special occasion on board"), f("notes", "Anything else", "long", { wide: true }),
    ],
    cols: ["guest", "diet", "allergies", "drinks", "occasion"], sort: { k: "guest" }, name: (r) => r.guest,
  },
  {
    id: "handovers", mod: "charter", parent: { k: "bookingId", def: "bookings" }, nav: "Check-in and check-out", one: "handover record", icon: "key",
    fields: [
      f("kind", "Handover", "select", { opts: ["Check-in", "Check-out"], req: true, def: "Check-in" }), f("at", "Date and time", "datetime", { req: true }),
      f("fuelPct", "Fuel level (%)", "pct"), f("waterPct", "Fresh water level (%)", "pct"), f("engHours", "Engine hours reading", "num"),
      f("inventoryOk", "Inventory complete", "bool"), f("missing", "Missing or broken items", "long", { wide: true }),
      f("damage", "Damage noted", "long", { wide: true }), f("by", "Done by (crew or base)"), f("guestName", "Signed for the charterer by"),
      f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["kind", "at", "fuelPct", "engHours", "inventoryOk", "damage"], sort: { k: "at" }, name: (r) => r.kind,
  },
  {
    id: "clients", mod: "charter", group: "charter", nav: "Clients and brokers", one: "contact", icon: "card",
    intro: "Charter clients, brokers and agencies, with the commission you agreed.",
    fields: [
      f("name", "Name", "text", { req: true }), f("kind", "Kind", "select", { opts: ["Client", "Broker", "Agency"], def: "Client" }),
      f("phone", "Phone"), f("email", "Email"), f("country", "Country"), f("commissionPct", "Usual commission (%)", "num", { max: 100 }), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "phone", "email", "country"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "crewpay", mod: "charter", group: "charter", nav: "Crew pay and tips", one: "payment", icon: "wallet",
    intro: "Wages, day rates, tips and expenses paid to crew.",
    fields: [
      f("date", "Date", "date", { req: true }), f("person", "Crew member", "ref", { ref: "people", req: true }),
      f("kind", "Paid as", "select", { opts: ["Wage", "Day rate", "Tip", "Expenses", "Bonus"], req: true, def: "Wage" }),
      f("amountMinor", "Amount", "money", { req: true }), f("bookingId", "Charter", "ref", { ref: "bookings" }), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "person", "kind", "amountMinor", "bookingId"], sort: { k: "date", dir: -1 }, name: (r) => r.kind,
  },

  {
    id: "ledger", mod: "ledger", group: "office", nav: "Income and expenses", one: "entry", icon: "coin", vessel: true,
    intro: "Everything the vessel earns and costs, by category.",
    fields: [
      f("date", "Date", "date", { req: true }), f("kind", "Income or expense", "select", { opts: ["Expense", "Income"], req: true, def: "Expense" }),
      f("category", "Category", "select", { opts: ["Charter income", "Other income", ...EXP_CATS] }), f("description", "Description", "text", { req: true }),
      f("amountMinor", "Amount", "money", { req: true }), f("vendor", "Paid to or received from"), f("bookingId", "Charter", "ref", { ref: "bookings" }),
      f("receipt", "Invoice or receipt number"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "kind", "category", "description", "amountMinor"], sort: { k: "date", dir: -1 }, name: (r) => r.description,
  },
  {
    id: "budget", mod: "budget", group: "office", nav: "Budget", one: "budget line", icon: "target", vessel: true,
    intro: "What you plan to spend this year, by category. The annual cost report compares it with what was spent.",
    fields: [f("year", "Year", "int", { req: true }), f("category", "Category", "select", { opts: EXP_CATS, req: true }), f("amountMinor", "Budget", "money", { req: true }), f("notes", "Notes", "long", { wide: true })],
    cols: ["year", "category", "amountMinor", "notes"], sort: { k: "year", dir: -1 }, name: (r) => `${r.category} ${r.year || ""}`.trim(),
  },

  // Kontrol listeleri: ozel ekran (yo/screen-misc.js); tanim yalniz depo, yedek ve CSV icin.
  {
    id: "checklists", mod: "checklists", nav: "Checklists", one: "checklist", icon: "check", hidden: true,
    fields: [f("name", "Checklist", "text", { req: true }), f("kind", "For", "select", { opts: ["Departure", "Arrival", "Anchoring", "Night passage", "Heavy weather", "Winterising", "Season opening", "Charter turnaround", "Other"] }), f("items", "Steps, one per line", "long", { req: true, wide: true })],
    cols: ["name", "kind"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "runs", mod: "checklists", nav: "Completed checklists", one: "completed checklist", icon: "check", vessel: true, hidden: true,
    fields: [f("date", "Date", "date", { req: true }), f("name", "Checklist", "text", { req: true }), f("by", "Done by"), f("items", "Steps", "long"), f("done", "Ticked", "long"), f("notes", "Notes", "long")],
    cols: ["date", "name", "by"], sort: { k: "date", dir: -1 }, name: (r) => r.name,
  },
];

// Kayit adi her zaman metin doner: eksik alan "undefined" diye ekrana cikmaz (bos kayit, yarim CSV satiri).
for (const d of DEFS) {
  const raw = d.name;
  d.name = (r) => String(raw(new Proxy(r && typeof r === "object" ? r : {}, { get: (t, k) => t[k] ?? "" })) ?? "").trim();
}

export const DEF = Object.fromEntries(DEFS.map((d) => [d.id, d]));
export const FIELD_TYPES = ["text", "long", "num", "int", "money", "pct", "date", "time", "datetime", "select", "ref", "bool"];
export const fieldOf = (def, k) => def.fields.find((x) => x.k === k);
export const hasMoney = (def) => def.fields.some((x) => x.type === "money");
