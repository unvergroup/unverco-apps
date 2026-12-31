// Estate Office veri tanimlari. TEK KAYNAK: form, liste, CSV, yazdirma ve alt listeler buradan uretilir.
// Alan: { k, label, type, req?, opts?, ref?, hint?, wide?, def? }
//   type: text | long | num | int | money | pct | date | time | datetime | select | ref | bool
//   money: en kucuk birimin tamsayisi; kaydin para birimi `cur` alaninda (formda bir kez sorulur).
// Tanim: { id, mod, group, nav, one, icon, property?, parent?, children?, fields, cols, sort?, name(rec) }
//   property: kayit bir mulke baglidir (propertyId); liste etkin mulke gore suzulur.
//   parent: { k, def }  alt liste (gezinmede gorunmez; ust kaydin ayrinti sayfasinda durur).
//   dues: [{ k, label }]  Due dates ekranina ve ana sayfaya giren tarih alanlari.

const SYSTEMS = ["Heating and cooling", "Plumbing and water", "Electrical", "Generator and backup power", "Security and access", "Audio, video and lighting control", "Pool and spa", "Kitchen and laundry appliances", "Elevator and lifts", "Roof and exterior", "Grounds and irrigation", "Fireplace and chimney", "Wine cellar and cold rooms", "Gate and garage", "Other"];
const STATUS = ["Open", "In progress", "Done"];
const EXP_CATS = ["Staff", "Maintenance and repairs", "Utilities", "Insurance", "Property tax and fees", "Grounds and pool", "Housekeeping and supplies", "Security", "Food and entertaining", "Vehicles", "Art and collections care", "Renovation and projects", "Travel and guests", "Technology", "Other"];
const AREAS = ["Housekeeping", "Kitchen and dining", "Laundry and wardrobe", "Guests and entertaining", "Security and access", "Pets", "Vehicles and garage", "Grounds and pool", "Deliveries and mail", "Emergencies", "Family preferences", "Other"];
const COLLECT = ["Painting", "Sculpture", "Work on paper", "Photography", "Watch", "Jewelry", "Furniture and antiques", "Rug or textile", "Silver and tableware", "Books and manuscripts", "Handbag or fashion", "Memorabilia", "Musical instrument", "Classic car", "Other"];

const f = (k, label, type = "text", extra = {}) => ({ k, label, type, ...extra });

export const GROUPS = [
  { id: "estate", label: "Estate" },
  { id: "household", label: "Household" },
  { id: "upkeep", label: "Upkeep" },
  { id: "collections", label: "Collections" },
  { id: "office", label: "Office" },
];

// Ayarlar'dan acilip kapatilan bolumler (kalici kural: her ozellik ac/kapa). "properties" her zaman acik.
export const MODULES = [
  { id: "rooms", label: "Rooms and finishes" },
  { id: "equipment", label: "Systems and appliances" },
  { id: "documents", label: "Documents and policies" },
  { id: "safety", label: "Safety and security" },
  { id: "utilities", label: "Utilities and accounts" },
  { id: "keys", label: "Keys and access" },
  { id: "people", label: "Staff and household" },
  { id: "shifts", label: "Staff schedule" },
  { id: "stays", label: "Arrivals and events" },
  { id: "manual", label: "House manual" },
  { id: "checklists", label: "Checklists" },
  { id: "maintenance", label: "Maintenance" },
  { id: "defects", label: "Repairs and jobs" },
  { id: "supplies", label: "Supplies and stock" },
  { id: "projects", label: "Projects and renovations" },
  { id: "vendors", label: "Vendors and contractors" },
  { id: "vehicles", label: "Vehicles" },
  { id: "valuables", label: "Art and valuables" },
  { id: "wine", label: "Wine cellar" },
  { id: "contents", label: "Home inventory" },
  { id: "ledger", label: "Household expenses" },
  { id: "budget", label: "Budget" },
  { id: "staffpay", label: "Staff pay log" },
];

export const DEFS = [
  // ------------------------------------------------------------------ Estate
  {
    id: "properties", mod: "properties", group: "estate", nav: "Properties", one: "property", icon: "house",
    intro: "Every home you own or manage. Pick the active property at the top of the screen.",
    fields: [
      f("name", "Property name", "text", { req: true, hint: "For example Lake House or Park Avenue apartment." }),
      f("type", "Type", "select", { opts: ["Main residence", "Vacation home", "City apartment", "Country estate", "Ranch or farm", "Beach house", "Ski chalet", "Guest house", "Rental property", "Other"] }),
      f("address", "Street address"), f("city", "City or town"), f("region", "State or region"), f("country", "Country"),
      f("yearBuilt", "Year built", "int"), f("livingArea", "Living area", "text", { hint: "For example 12,400 sq ft or 1,150 m²." }), f("lot", "Lot or grounds"),
      f("bedrooms", "Bedrooms", "int"), f("bathrooms", "Bathrooms", "num"),
      f("status", "Status now", "select", { opts: ["In residence", "Staff only", "Guests in residence", "Closed for the season", "Vacant", "Rented", "Under renovation"], def: "Staff only" }),
      f("manager", "Managed by", "ref", { ref: "people" }),
      f("waterShutoff", "Main water shut-off, where it is"), f("gasShutoff", "Gas shut-off, where it is"), f("panel", "Main electrical panel, where it is"),
      f("meetPoint", "Emergency meeting point"), f("nearestHospital", "Nearest hospital"),
      f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "type", "city", "country", "status"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "rooms", mod: "rooms", group: "estate", nav: "Rooms and finishes", one: "room", icon: "door", property: true,
    intro: "Each room with its paint, flooring, bulbs and filters, so the details are on hand for a repair or a repaint.",
    fields: [
      f("name", "Room or area", "text", { req: true }), f("floor", "Floor or wing"),
      f("kind", "Kind", "select", { opts: ["Living", "Dining", "Kitchen", "Bedroom", "Bathroom", "Office or library", "Media or games", "Gym or spa", "Wine or storage", "Staff", "Garage", "Mechanical", "Outdoor", "Other"] }),
      f("paint", "Wall paint, brand and color"), f("paintTrim", "Trim and ceiling paint"), f("flooring", "Flooring"), f("bulbs", "Light bulbs, type and count"),
      f("filter", "Air filter size"), f("windowCare", "Window treatments and care"), f("notes", "Care notes", "long", { wide: true }),
    ],
    cols: ["name", "floor", "kind", "paint", "bulbs"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "equipment", mod: "equipment", group: "estate", nav: "Systems and appliances", one: "item", icon: "gear", property: true,
    intro: "Heating, cooling, generator, pool, security, appliances: with serial numbers, warranty dates and where the manual is.",
    fields: [
      f("name", "System or appliance", "text", { req: true }), f("system", "System", "select", { opts: SYSTEMS }),
      f("maker", "Maker"), f("model", "Model"), f("serial", "Serial number"), f("roomId", "Room", "ref", { ref: "rooms" }),
      f("installed", "Installed", "date"), f("warrantyEnd", "Warranty ends", "date"), f("installer", "Installed or serviced by", "ref", { ref: "vendors" }),
      f("manualRef", "Manual, where to find it"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "system", "maker", "model", "serial", "warrantyEnd"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "documents", mod: "documents", group: "estate", nav: "Documents and policies", one: "document", icon: "doc", property: true,
    intro: "Deeds, insurance policies, permits, warranties and contracts, with their expiry or renewal dates.",
    fields: [
      f("name", "Document", "text", { req: true }),
      f("kind", "Kind", "select", { opts: ["Insurance policy", "Deed or title", "Permit or license", "Service contract", "Warranty", "Appraisal", "Tax record", "Lease", "Survey or plans", "Other"] }),
      f("number", "Policy or reference number"), f("issuer", "Issued by or insurer"), f("issued", "Issued", "date"), f("expires", "Expires or renews", "date"),
      f("coverMinor", "Coverage or value", "money"), f("premiumMinor", "Annual premium or cost", "money"),
      f("whereKept", "Where the original is kept"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "number", "issuer", "expires"], sort: { k: "expires" }, name: (r) => r.name, due: "expires",
  },
  {
    id: "safety", mod: "safety", group: "estate", nav: "Safety and security", one: "item", icon: "shield", property: true,
    intro: "Extinguishers, smoke and CO alarms, first aid, AED, alarm system: where they are and when they expire or need testing.",
    fields: [
      f("name", "Item", "text", { req: true }),
      f("kind", "Kind", "select", { opts: ["Fire extinguisher", "Smoke alarm", "Carbon monoxide alarm", "First aid kit", "AED", "Alarm system", "Camera system", "Safe or vault", "Emergency lighting", "Fire blanket", "Escape ladder", "Water leak sensor", "Other"] }),
      f("qty", "Quantity", "int"), f("roomId", "Room", "ref", { ref: "rooms" }), f("location", "Exact location"),
      f("serviced", "Last tested or serviced", "date"), f("due", "Expires or next test", "date"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "qty", "location", "due"], sort: { k: "due" }, name: (r) => r.name, due: "due",
  },
  {
    id: "utilities", mod: "utilities", group: "estate", nav: "Utilities and accounts", one: "account", icon: "bolt", property: true,
    intro: "Power, water, gas, internet, alarm monitoring, subscriptions: who the provider is, the account reference and when it renews. Do not store passwords here.",
    fields: [
      f("service", "Service", "text", { req: true, hint: "For example Electricity, Internet, Alarm monitoring." }),
      f("kind", "Kind", "select", { opts: ["Electricity", "Water", "Gas or fuel", "Internet and phone", "Television and streaming", "Alarm monitoring", "Waste collection", "Membership or club", "Software or subscription", "Other"] }),
      f("provider", "Provider"), f("accountRef", "Account reference", "text", { hint: "A reference, not a password." }), f("phone", "Support phone"),
      f("renews", "Renews or contract ends", "date"), f("amountMinor", "Usual monthly cost", "money"), f("paidFrom", "Paid from"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["service", "kind", "provider", "accountRef", "renews", "amountMinor"], sort: { k: "service" }, name: (r) => r.service, due: "renews",
  },
  {
    id: "keys", mod: "keys", group: "estate", nav: "Keys and access", one: "key", icon: "key", property: true,
    intro: "Every key, fob, remote and gate card, and who holds it. Do not store alarm codes or passwords here.",
    fields: [
      f("name", "Key, fob or card", "text", { req: true }), f("kind", "Kind", "select", { opts: ["Door key", "Gate remote", "Garage remote", "Fob or card", "Safe key", "Vehicle key", "Mailbox key", "Other"] }),
      f("tag", "Tag or number"), f("opens", "What it opens"), f("holder", "Held by", "ref", { ref: "people" }), f("holderOther", "Held by someone else", "text", { hint: "A vendor or neighbor who is not in the staff list." }),
      f("issued", "Handed over", "date"), f("returned", "Returned", "date"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "tag", "opens", "holder", "issued", "returned"], sort: { k: "name" }, name: (r) => r.name,
  },

  // ------------------------------------------------------------------ Household
  {
    id: "people", mod: "people", group: "household", nav: "Staff and household", one: "person", icon: "crew",
    intro: "Staff with their roles and certificates, the family, and regular guests. Saved on this device only.",
    fields: [
      f("name", "Full name", "text", { req: true }), f("kind", "Person type", "select", { opts: ["Staff", "Principal", "Family", "Guest"], req: true, def: "Staff" }),
      f("role", "Role", "select", { opts: ["Estate manager", "House manager", "Butler", "Housekeeper", "Chef", "Personal assistant", "Chauffeur", "Nanny or governess", "Gardener or groundskeeper", "Caretaker", "Security", "Laundress", "Pool or maintenance technician", "Family", "Guest", "Other"] }),
      f("started", "Started", "date"), f("employment", "Employment", "select", { opts: ["Full time", "Part time", "Live-in", "Seasonal", "Agency or contractor"] }),
      f("phone", "Phone"), f("email", "Email"), f("emergency", "Emergency contact"),
      f("certName", "Main certificate or license"), f("certExpires", "Certificate or license expires", "date"),
      f("checkDate", "Next background check due", "date"), f("visaExpires", "Work permit or visa expires", "date"),
      f("languages", "Languages"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "role", "phone", "certName", "certExpires"], sort: { k: "name" }, name: (r) => r.name, due: "certExpires",
  },
  {
    id: "shifts", mod: "shifts", group: "household", nav: "Staff schedule", one: "shift", icon: "clock", property: true,
    intro: "Who is on duty, when, and the hours actually worked.",
    fields: [
      f("date", "Date", "date", { req: true }), f("person", "Staff member", "ref", { ref: "people", req: true }),
      f("duty", "Duty", "select", { opts: ["Housekeeping", "Kitchen", "Service", "Driving", "Childcare", "Grounds", "Security", "Maintenance", "On call", "Day off", "Leave"] }),
      f("planFrom", "Planned from", "time"), f("planTo", "Planned to", "time"), f("actFrom", "Actual from", "time"), f("actTo", "Actual to", "time"),
      f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "person", "duty", "planFrom", "planTo", "actFrom", "actTo"], sort: { k: "date", dir: -1 }, name: (r) => r.duty || "Shift",
  },
  {
    id: "stays", mod: "stays", group: "household", nav: "Arrivals and events", one: "stay or event", icon: "cal", property: true,
    children: ["preferences", "stayTasks"],
    intro: "Family arrivals, guest stays, dinners and events. Open one for its preparation list and guest preference sheets.",
    fields: [
      f("title", "Name", "text", { req: true, hint: "For example Family for the holidays, or Dinner for twelve." }),
      f("kind", "Kind", "select", { opts: ["Family stay", "Guest stay", "Dinner or reception", "Event", "Rental"], req: true, def: "Family stay" }),
      f("status", "Status", "select", { opts: ["Planned", "Confirmed", "In residence", "Completed", "Canceled"], req: true, def: "Planned" }),
      f("from", "Arrives", "date", { req: true }), f("to", "Departs", "date", { req: true }),
      f("arrTime", "Arrival time", "time"), f("guestsN", "People", "int"), f("host", "Host", "ref", { ref: "people" }), f("lead", "Staff lead", "ref", { ref: "people" }),
      f("rooms", "Rooms assigned"), f("transport", "Flights, cars and transfers"),
      f("budgetMinor", "Budget", "money"),
      f("menu", "Menus and dining plan", "long", { wide: true }), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["title", "kind", "status", "from", "to", "guestsN"], sort: { k: "from", dir: -1 }, name: (r) => r.title,
  },
  {
    id: "preferences", mod: "stays", parent: { k: "stayId", def: "stays" }, nav: "Preference sheets", one: "preference sheet", icon: "heart",
    fields: [
      f("guest", "Name", "text", { req: true }), f("diet", "Diet"), f("allergies", "Allergies and things to avoid"),
      f("likes", "Favorite food"), f("dislikes", "Dislikes"), f("drinks", "Drinks"), f("breakfast", "Breakfast"),
      f("bedroom", "Bedroom setup", "text", { hint: "Pillows, temperature, flowers, turndown." }), f("newspapers", "Newspapers and media"),
      f("activities", "Activities"), f("occasion", "Special occasion"), f("notes", "Anything else", "long", { wide: true }),
    ],
    cols: ["guest", "diet", "allergies", "drinks", "occasion"], sort: { k: "guest" }, name: (r) => r.guest,
  },
  {
    id: "stayTasks", mod: "stays", parent: { k: "stayId", def: "stays" }, nav: "Preparation list", one: "preparation task", icon: "check",
    fields: [f("title", "Task", "text", { req: true }), f("who", "Who"), f("by", "Ready by", "date"), f("done", "Done", "bool"), f("notes", "Notes", "long", { wide: true })],
    cols: ["title", "who", "by", "done"], sort: { k: "by" }, name: (r) => r.title,
  },
  {
    id: "manual", mod: "manual", group: "household", nav: "House manual", one: "instruction", icon: "book", property: true,
    intro: "The standing instructions that make the house run the way the family likes it. Prints as a house manual.",
    fields: [
      f("title", "Instruction", "text", { req: true, hint: "For example Morning routine, or How to set the dining table." }),
      f("area", "Section", "select", { opts: AREAS, req: true, def: "Housekeeping" }),
      f("frequency", "How often", "select", { opts: ["Every day", "Every week", "Every month", "Each season", "Before an arrival", "After a departure", "When needed"] }),
      f("owner", "Who does it"), f("reviewed", "Last reviewed", "date"),
      f("steps", "Instructions", "long", { req: true, wide: true }),
    ],
    cols: ["title", "area", "frequency", "owner", "reviewed"], sort: { k: "area" }, name: (r) => r.title,
  },

  // ------------------------------------------------------------------ Upkeep
  {
    id: "meters", mod: "maintenance", nav: "Hour meters", one: "hour meter", icon: "gauge", property: true, hidden: true,
    fields: [
      f("name", "Meter", "text", { req: true, hint: "For example Standby generator, Pool pump, Boiler." }),
      f("hours", "Reading (hours)", "num", { req: true }), f("asOf", "Reading taken on", "date", { req: true }),
    ],
    cols: ["name", "hours", "asOf"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "tasks", mod: "maintenance", group: "upkeep", nav: "Maintenance", one: "maintenance task", icon: "wrench", property: true,
    intro: "Each task is due by date, by run hours, or both, whichever comes first.",
    fields: [
      f("name", "Task", "text", { req: true }), f("system", "System", "select", { opts: SYSTEMS }),
      f("season", "Season", "select", { opts: ["Any time", "Spring", "Summer", "Fall", "Winter"] }),
      f("everyDays", "Every (days)", "int"), f("lastDate", "Last done on", "date"),
      f("meterId", "Counts on hour meter", "ref", { ref: "meters" }),
      f("everyHours", "Every (run hours)", "num"), f("lastHours", "Last done at (run hours)", "num"),
      f("vendor", "Usually done by", "ref", { ref: "vendors" }),
      f("parts", "Parts and supplies needed"), f("notes", "How to, notes", "long", { wide: true }),
    ],
    cols: ["name", "system", "season", "everyDays", "lastDate"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "services", mod: "maintenance", group: "upkeep", nav: "Service history", one: "service record", icon: "clipboard", property: true,
    intro: "Work done on the property: who did it, what it cost, and the invoice number.",
    fields: [
      f("date", "Date", "date", { req: true }), f("title", "Work done", "text", { req: true }), f("system", "System", "select", { opts: SYSTEMS }),
      f("status", "Status", "select", { opts: STATUS, def: "Done" }), f("vendor", "Done by", "ref", { ref: "vendors" }),
      f("hoursAt", "Run hours at the time", "num"), f("partsUsed", "Parts used"),
      f("amountMinor", "Total cost", "money"), f("invoiceNo", "Invoice or receipt number"), f("warrantyUntil", "Workmanship warranty until", "date"),
      f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "title", "system", "status", "vendor", "amountMinor"], sort: { k: "date", dir: -1 }, name: (r) => r.title,
  },
  {
    id: "defects", mod: "defects", group: "upkeep", nav: "Repairs and jobs", one: "job", icon: "alert", property: true,
    intro: "Things to fix or do, with a priority, a due date and who is on it.",
    fields: [
      f("title", "Job", "text", { req: true }), f("priority", "Priority", "select", { opts: ["High", "Medium", "Low"], def: "Medium" }),
      f("status", "Status", "select", { opts: STATUS, def: "Open" }), f("found", "Reported on", "date"), f("due", "Due", "date"),
      f("roomId", "Room", "ref", { ref: "rooms" }), f("assignee", "Who is on it"), f("vendor", "Vendor", "ref", { ref: "vendors" }),
      f("system", "System", "select", { opts: SYSTEMS }), f("estimateMinor", "Estimate", "money"), f("notes", "Details", "long", { wide: true }),
    ],
    cols: ["title", "priority", "status", "due", "assignee"], sort: { k: "due" }, name: (r) => r.title, due: "due", doneWhen: (r) => r.status === "Done",
  },
  {
    id: "supplies", mod: "supplies", group: "upkeep", nav: "Supplies and stock", one: "item", icon: "box", property: true,
    intro: "Filters, bulbs, linens, cleaning and pool supplies, with where they are kept and a minimum stock level.",
    fields: [
      f("name", "Item", "text", { req: true }), f("partNo", "Brand or part number"),
      f("category", "Category", "select", { opts: ["Air and water filters", "Light bulbs", "Cleaning", "Linens and towels", "Guest amenities", "Pantry staples", "Pool and spa", "Garden", "Batteries", "Paint and touch-up", "Tools", "Other"] }),
      f("location", "Stored in"), f("bin", "Shelf or bin"), f("qty", "Quantity in stock", "num", { req: true, def: 1 }), f("minQty", "Reorder when below", "num"),
      f("supplier", "Supplier", "ref", { ref: "vendors" }), f("amountMinor", "Unit cost", "money"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "partNo", "location", "bin", "qty", "minQty"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "projects", mod: "projects", group: "upkeep", nav: "Projects and renovations", one: "project", icon: "crane", property: true, children: ["projectItems"],
    intro: "Renovations, redecoration and seasonal projects: the job list, the budget and what it actually cost.",
    fields: [
      f("name", "Project", "text", { req: true }), f("yard", "Lead contractor", "ref", { ref: "vendors" }), f("from", "From", "date"), f("to", "To", "date"),
      f("status", "Status", "select", { opts: ["Planned", "In progress", "On hold", "Done"], def: "Planned" }), f("amountMinor", "Budget", "money"),
      f("permit", "Permit number"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "from", "to", "status", "amountMinor"], sort: { k: "from", dir: -1 }, name: (r) => r.name,
  },
  {
    id: "projectItems", mod: "projects", parent: { k: "projectId", def: "projects" }, nav: "Project jobs", one: "job", icon: "check",
    fields: [f("title", "Job", "text", { req: true }), f("done", "Done", "bool"), f("amountMinor", "Actual cost", "money"), f("notes", "Notes", "long", { wide: true })],
    cols: ["title", "done", "amountMinor", "notes"], sort: { k: "title" }, name: (r) => r.title,
  },
  {
    id: "vendors", mod: "vendors", group: "upkeep", nav: "Vendors and contractors", one: "vendor", icon: "card",
    intro: "Contractors, trades, suppliers and advisers, with their license and certificate of insurance dates.",
    fields: [
      f("name", "Name", "text", { req: true }), f("trade", "Trade or service"), f("contact", "Contact person"), f("phone", "Phone"), f("afterHours", "After-hours phone"), f("email", "Email"),
      f("place", "Place"), f("licenceNo", "License number"), f("coiExpires", "Certificate of insurance (COI) expires", "date"),
      f("emergency", "Call in an emergency", "bool"), f("rating", "Your rating", "select", { opts: ["Preferred", "Good", "Use with care", "Do not use"] }),
      f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "trade", "contact", "phone", "coiExpires", "rating"], sort: { k: "name" }, name: (r) => r.name, due: "coiExpires",
  },
  {
    id: "vehicles", mod: "vehicles", group: "upkeep", nav: "Vehicles", one: "vehicle", icon: "car", property: true,
    intro: "Cars, golf carts, boats and trailers kept at the property, with registration, insurance and service dates.",
    fields: [
      f("name", "Vehicle", "text", { req: true, hint: "For example Estate SUV, dark green." }),
      f("kind", "Kind", "select", { opts: ["Car", "SUV", "Classic car", "Motorcycle", "Golf cart", "Utility vehicle", "Boat", "Trailer", "Other"] }),
      f("plate", "Plate"), f("vin", "VIN or serial number"), f("year", "Year", "int"), f("colour", "Color"),
      f("regExpires", "Registration expires", "date"), f("insExpires", "Insurance expires", "date"), f("serviceDue", "Next service due", "date"),
      f("odometer", "Odometer reading", "int"), f("keptAt", "Kept in"), f("driver", "Usual driver", "ref", { ref: "people" }), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "kind", "plate", "regExpires", "insExpires", "serviceDue"], sort: { k: "name" }, name: (r) => r.name, due: "regExpires",
  },

  // ------------------------------------------------------------------ Collections
  {
    id: "valuables", mod: "valuables", group: "collections", nav: "Art and valuables", one: "piece", icon: "frame", property: true,
    intro: "Art, watches, jewelry, antiques and other valuables: where each piece is, what it is insured for and when it was last appraised.",
    fields: [
      f("title", "Piece", "text", { req: true }), f("category", "Category", "select", { opts: COLLECT, req: true, def: "Painting" }),
      f("maker", "Artist or maker"), f("year", "Year or period"), f("medium", "Medium or material"), f("dimensions", "Dimensions"),
      f("refNo", "Serial, reference or inventory number"), f("roomId", "Room", "ref", { ref: "rooms" }), f("location", "Exact location", "text", { hint: "For example north wall, or safe, tray 2." }),
      f("acquired", "Acquired", "date"), f("source", "Bought from"), f("costMinor", "Purchase price", "money"),
      f("insuredMinor", "Insured value", "money"), f("appraised", "Last appraised", "date"), f("appraiser", "Appraised by"), f("appraisalDue", "Next appraisal due", "date"),
      f("policy", "Insurance policy", "ref", { ref: "documents" }), f("condition", "Condition", "select", { opts: ["Excellent", "Good", "Fair", "Needs conservation"] }),
      f("onLoan", "On loan or away", "bool"), f("provenance", "Provenance and papers", "long", { wide: true }), f("notes", "Care notes", "long", { wide: true }),
    ],
    cols: ["title", "category", "maker", "roomId", "insuredMinor", "appraised"], sort: { k: "title" }, name: (r) => r.title, due: "appraisalDue",
  },
  {
    id: "wine", mod: "wine", group: "collections", nav: "Wine cellar", one: "wine", icon: "glass", property: true,
    intro: "Each wine with its bin, bottle count and drinking window.",
    fields: [
      f("name", "Wine", "text", { req: true }), f("producer", "Producer"), f("vintage", "Vintage", "int"), f("region", "Region"),
      f("colour", "Type", "select", { opts: ["Red", "White", "Rosé", "Sparkling", "Sweet", "Fortified", "Spirits"] }), f("format", "Bottle size", "select", { opts: ["Half", "Standard", "Magnum", "Double magnum", "Other"], def: "Standard" }),
      f("bin", "Rack or bin"), f("qty", "Bottles", "num", { req: true, def: 1 }), f("minQty", "Reorder when below", "num"),
      f("drinkFrom", "Drink from (year)", "int"), f("drinkTo", "Drink by (year)", "int"),
      f("amountMinor", "Cost per bottle", "money"), f("supplier", "Bought from", "ref", { ref: "vendors" }), f("notes", "Tasting and serving notes", "long", { wide: true }),
    ],
    cols: ["name", "producer", "vintage", "colour", "bin", "qty"], sort: { k: "name" }, name: (r) => [r.name, r.vintage].filter(Boolean).join(" "),
  },
  {
    id: "contents", mod: "contents", group: "collections", nav: "Home inventory", one: "item", icon: "sofa", property: true,
    intro: "Furniture, electronics and household contents, room by room, with replacement values for an insurance file. Enter the value of one item; totals multiply it by the quantity.",
    fields: [
      f("name", "Item", "text", { req: true }), f("roomId", "Room", "ref", { ref: "rooms" }),
      f("category", "Category", "select", { opts: ["Furniture", "Electronics", "Appliances", "Lighting", "Rugs and curtains", "Kitchen and tableware", "Linens", "Sports and outdoor", "Clothing and accessories", "Tools and equipment", "Other"] }),
      f("maker", "Brand or maker"), f("model", "Model"), f("serial", "Serial number"), f("qty", "Quantity", "int", { def: 1 }),
      f("bought", "Bought", "date"), f("source", "Bought from"), f("costMinor", "Purchase price (each)", "money"), f("replaceMinor", "Replacement value (each)", "money"),
      f("receipt", "Receipt, where it is kept"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["name", "roomId", "category", "maker", "serial", "replaceMinor"], sort: { k: "name" }, name: (r) => r.name,
  },

  // ------------------------------------------------------------------ Office
  {
    id: "ledger", mod: "ledger", group: "office", nav: "Household expenses", one: "entry", icon: "coin", property: true,
    intro: "Everything the property costs, by category, and any income it earns.",
    fields: [
      f("date", "Date", "date", { req: true }), f("kind", "Income or expense", "select", { opts: ["Expense", "Income"], req: true, def: "Expense" }),
      f("category", "Category", "select", { opts: ["Rental income", "Other income", ...EXP_CATS] }), f("description", "Description", "text", { req: true }),
      f("amountMinor", "Amount", "money", { req: true }), f("vendor", "Paid to or received from"), f("stayId", "Stay or event", "ref", { ref: "stays" }),
      f("paidBy", "Paid with", "select", { opts: ["Household account", "Estate card", "Petty cash", "Principal", "Family office", "Other"] }),
      f("receipt", "Invoice or receipt number"), f("approved", "Approved", "bool"), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "kind", "category", "description", "amountMinor"], sort: { k: "date", dir: -1 }, name: (r) => r.description,
  },
  {
    id: "budget", mod: "budget", group: "office", nav: "Budget", one: "budget line", icon: "target", property: true,
    intro: "What you plan to spend this year, by category. The annual cost report compares it with what was spent.",
    fields: [f("year", "Year", "int", { req: true }), f("category", "Category", "select", { opts: EXP_CATS, req: true }), f("amountMinor", "Budget", "money", { req: true }), f("notes", "Notes", "long", { wide: true })],
    cols: ["year", "category", "amountMinor", "notes"], sort: { k: "year", dir: -1 }, name: (r) => `${r.category} ${r.year || ""}`.trim(),
  },
  {
    id: "staffpay", mod: "staffpay", group: "office", nav: "Staff pay log", one: "payment", icon: "wallet",
    intro: "A log of wages, bonuses and reimbursements paid to staff. It records what you enter; it does not calculate payroll or tax.",
    fields: [
      f("date", "Date", "date", { req: true }), f("person", "Staff member", "ref", { ref: "people", req: true }),
      f("kind", "Paid as", "select", { opts: ["Wage", "Overtime", "Bonus", "Reimbursement", "Holiday gift", "Other"], req: true, def: "Wage" }),
      f("amountMinor", "Amount", "money", { req: true }), f("period", "For the period"), f("method", "Method", "select", { opts: ["Bank transfer", "Payroll service", "Check", "Cash", "Other"] }), f("notes", "Notes", "long", { wide: true }),
    ],
    cols: ["date", "person", "kind", "amountMinor", "period"], sort: { k: "date", dir: -1 }, name: (r) => r.kind,
  },

  // Kontrol listeleri: ozel ekran (eo/screen-misc.js); tanim yalniz depo, yedek ve CSV icin.
  {
    id: "checklists", mod: "checklists", nav: "Checklists", one: "checklist", icon: "check", hidden: true,
    fields: [f("name", "Checklist", "text", { req: true }), f("kind", "For", "select", { opts: ["Opening the house", "Closing the house", "Before an arrival", "After a departure", "Daily", "Weekly", "Storm or freeze", "Event setup", "Vendor visit", "Other"] }), f("items", "Steps, one per line", "long", { req: true, wide: true })],
    cols: ["name", "kind"], sort: { k: "name" }, name: (r) => r.name,
  },
  {
    id: "runs", mod: "checklists", nav: "Completed checklists", one: "completed checklist", icon: "check", property: true, hidden: true,
    fields: [f("date", "Date", "date", { req: true }), f("name", "Checklist", "text", { req: true }), f("by", "Done by"), f("items", "Steps", "long"), f("done", "Checked", "long"), f("notes", "Notes", "long")],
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
