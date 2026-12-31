// Raporlar: her biri bir BELGE MODELI uretir { title, period, sections[], notes[] }.
// Ayni model ekranda onizlenir, tarayicidan yazdirilir ve iPhone ana ekran uygulamasinda PDF'e cevrilir (core/canvas-doc.js).
// Bolum: { heading, kind: "table", columns: [{ key, label, num? }], rows: [{...metin}], total? } | { kind: "kv", rows: [[etiket, deger]] } | { kind: "text" | "empty", text }
import { DEF, fieldOf } from "./defs.js";
import { labelOf, show } from "./fmt.js";
import { expiryState, isIso, ledgerSummary, meterHours, nights, shiftHours, sumByCur, sumByGroup, sumTimesQty, taskDue, wineStats, wineWindow } from "./logic.js";

const NUMERIC = new Set(["num", "int", "money", "pct"]);
const vname = (env, id) => (id ? DEF.properties.name(env.refs.properties.get(id) ?? {}) : "") || "All properties";
const byProperty = (rows, p) => (p.propertyId ? rows.filter((r) => r.propertyId === p.propertyId) : rows);
const inRange = (d, p) => (!p.from || (isIso(d) && d >= p.from)) && (!p.to || (isIso(d) && d <= p.to));
const sortBy = (rows, k, dir = 1) => [...rows].sort((a, b) => String(a[k] ?? "\uFFFF").localeCompare(String(b[k] ?? "\uFFFF")) * dir);
const fmtDate = (env, d) => (d ? env.i18n.formatDate(d) || d : "");
export const moneyOf = (env, byCur) => {
  const parts = Object.entries(byCur).filter(([, v]) => v !== 0).map(([c, v]) => env.i18n.formatCurrency(v, c || env.i18n.currency));
  return parts.length ? parts.join(" + ") : env.i18n.formatCurrency(0, Object.keys(byCur).find(Boolean) || env.i18n.currency); // sifir bakiye kaydin kendi para biriminde
};
const periodText = (env, p, extra = "") => [p.propertyId !== undefined ? vname(env, p.propertyId) : "", p.from || p.to ? `${fmtDate(env, p.from) || "start"} to ${fmtDate(env, p.to) || "today"}` : "", extra].filter(Boolean).join(", ");
const printed = (env) => `Printed ${fmtDate(env, env.today)}`;
const DUE = { overdue: "Overdue", soon: "Due soon", ok: "Up to date", none: "", unset: "Not set" };

/** Tanimdan tablo bolumu. keys: gosterilecek alanlar (varsayilan: tanimin sutunlari). */
export function tableOf(def, rows, env, { keys = def.cols, heading = "", extra = [], total = null, empty = "Nothing recorded." } = {}) {
  if (!rows.length) return { heading, kind: "empty", text: empty };
  const fields = keys.map((k) => fieldOf(def, k)).filter(Boolean);
  return {
    heading, kind: "table",
    columns: [...fields.map((x) => ({ key: x.k, label: labelOf(x, env.units), num: NUMERIC.has(x.type) })), ...extra.map((c) => ({ key: c.key, label: c.label, num: c.num }))],
    rows: rows.map((r) => ({ ...Object.fromEntries(fields.map((x) => [x.k, show(x, r, env)])), ...Object.fromEntries(extra.map((c) => [c.key, c.value(r)])) })),
    total,
  };
}
/** Tanimdan anahtar-deger bolumu (bos alanlar atlanir). */
export function kvOf(def, rec, env, { keys = null, heading = "" } = {}) {
  const rows = def.fields.filter((x) => !keys || keys.includes(x.k)).map((x) => [labelOf(x, env.units), show(x, rec, env)]).filter(([, v]) => v !== "");
  return rows.length ? { heading, kind: "kv", rows } : { heading, kind: "empty", text: "Nothing recorded." };
}
const text = (heading, t) => ({ heading, kind: "text", text: t });
const sign = (labels) => ({ heading: "Signatures", kind: "kv", rows: labels.map((l) => [l, "______________________________"]) });
const totalMoney = (env, rows, label = "Total") => ({ label, value: moneyOf(env, sumByCur(rows)) });

function taskRow(task, data, env) {
  const meter = data.meters.find((m) => m.id === task.meterId);
  const now = meter ? meterHours(meter) : null;
  const due = taskDue(task, now, env.today);
  const parts = [];
  if (due.dueDate) parts.push(`by ${fmtDate(env, due.dueDate)}`);
  if (due.dueHours !== null) parts.push(`at ${due.dueHours} h`);
  return { due, dueText: parts.join(" or "), status: DUE[due.state], meter: meter ? `${meter.name}: ${now} h` : "" };
}

/** Bitis / son tarihler. Ana sayfa, Due dates ekrani ve rapor ayni listeyi kullanir.
 *  area: ekranda gorunen grup; bucket: hazirlik puanindaki alan (maintenance | safety | documents | staff). */
export function dueItems(data, env, { propertyId = "", isOn = () => true } = {}) {
  const out = [];
  const push = (area, bucket, name, detail, date, property, route, onlySoon = false) => {
    const st = expiryState(date, env.today);
    if (st.state === "none" || (onlySoon && st.state !== "soon")) return; // garanti ve hesap yenilemesi: yalniz yaklasirken gosterilir
    out.push({ area, bucket, name, detail, date, property, route, state: st.state, daysLeft: st.daysLeft });
  };
  const mine = (r) => !propertyId || r.propertyId === propertyId;
  if (isOn("documents")) for (const r of data.documents.filter(mine)) push("Documents", "documents", nm(r.name), r.kind || "Document", r.expires, r.propertyId, "#/l/documents");
  if (isOn("safety")) for (const r of data.safety.filter(mine)) push("Safety", "safety", nm(r.name), [r.kind, r.location].filter(Boolean).join(", ") || "Safety equipment", r.due, r.propertyId, "#/l/safety");
  if (isOn("utilities")) for (const r of data.utilities.filter(mine)) push("Documents", "documents", `${nm(r.service)}: renewal`, r.provider || "Account", r.renews, r.propertyId, "#/l/utilities", true);
  if (isOn("people")) for (const r of data.people.filter((x) => x.kind === "Staff" || !x.kind)) {
    push("Staff", "staff", `${nm(r.name)}: ${r.certName || "certificate"}`, "Certificate or license", r.certExpires, "", "#/l/people");
    push("Staff", "staff", `${nm(r.name)}: background check`, "Next check due", r.checkDate, "", "#/l/people");
    push("Staff", "staff", `${nm(r.name)}: work permit or visa`, "Expiry", r.visaExpires, "", "#/l/people");
  }
  if (isOn("vendors")) for (const r of data.vendors) push("Vendors", "documents", `${nm(r.name)}: certificate of insurance`, r.trade || "Vendor", r.coiExpires, "", "#/l/vendors");
  if (isOn("vehicles")) for (const r of data.vehicles.filter(mine)) {
    push("Vehicles", "documents", `${nm(r.name)}: registration`, r.plate || "Vehicle", r.regExpires, r.propertyId, "#/l/vehicles");
    push("Vehicles", "documents", `${nm(r.name)}: insurance`, r.plate || "Vehicle", r.insExpires, r.propertyId, "#/l/vehicles");
    push("Vehicles", "maintenance", `${nm(r.name)}: service`, r.plate || "Vehicle", r.serviceDue, r.propertyId, "#/l/vehicles");
  }
  if (isOn("valuables")) for (const r of data.valuables.filter(mine)) push("Collections", "documents", `${nm(r.title, "(no title)")}: appraisal`, r.category || "Valuable", r.appraisalDue, r.propertyId, "#/l/valuables");
  if (isOn("equipment")) for (const r of data.equipment.filter(mine)) push("Documents", "documents", `${nm(r.name)}: warranty`, "Warranty ends", r.warrantyEnd, r.propertyId, "#/l/equipment", true);
  if (isOn("defects")) for (const r of data.defects.filter(mine)) if (r.status !== "Done") push("Maintenance", "maintenance", nm(r.title, "(no title)"), `${r.priority || "Medium"} priority job`, r.due, r.propertyId, "#/l/defects");
  if (isOn("maintenance")) for (const t of data.tasks.filter(mine)) {
    const s = taskRow(t, data, env);
    if (s.due.state === "overdue" || s.due.state === "soon" || s.due.state === "ok") {
      const bits = [];
      if (s.due.hoursLeft !== null) bits.push(s.due.hoursLeft < 0 ? `${Math.abs(s.due.hoursLeft)} h overdue` : `${s.due.hoursLeft} h left`);
      out.push({ area: "Maintenance", bucket: "maintenance", name: nm(t.name), detail: s.dueText ? `Due ${s.dueText}` : "Maintenance task", date: s.due.dueDate, property: t.propertyId, route: "#/l/tasks", state: s.due.state, daysLeft: s.due.daysLeft, hoursText: bits.join("") });
    }
  }
  const rank = { overdue: 0, soon: 1, ok: 2 };
  return out.sort((a, b) => rank[a.state] - rank[b.state] || (a.daysLeft ?? 99999) - (b.daysLeft ?? 99999) || String(a.name ?? "").localeCompare(String(b.name ?? ""))); // adi olmayan kayit (elle duzenlenmis yedek) uygulamayi kilitlemesin
}
export const dueLabel = (it) => {
  const parts = [];
  if (it.hoursText) parts.push(it.hoursText);
  if (it.daysLeft !== null && it.daysLeft !== undefined) parts.push(it.daysLeft < 0 ? `${-it.daysLeft} ${it.daysLeft === -1 ? "day" : "days"} overdue` : it.daysLeft === 0 ? "Due today" : `Due in ${it.daysLeft} ${it.daysLeft === 1 ? "day" : "days"}`);
  return parts.join(", ");
};

const nm = (v, fallback = "(no name)") => (v === undefined || v === null || String(v).trim() === "" ? fallback : String(v)); // alani eksik kayit (elle duzenlenmis yedek) "undefined" basmaz
const isDone = (r) => !r.status || r.status === "Done"; // acik is emri "yapilan is" ve harcama sayilmaz
const one = (data, col, id) => data[col].find((r) => r.id === id);
const need = (title, what) => ({ title, period: "", sections: [{ heading: "", kind: "empty", text: `Choose ${what} above to see this report.` }], notes: [] });
const refName = (env, col, id) => (id ? DEF[col].name(env.refs[col]?.get(id) ?? {}) : "");
const groupSections = (def, rows, env, groupOf, opts = {}) => {
  const groups = [...new Set(rows.map(groupOf))].sort((a, b) => a.localeCompare(b));
  return groups.length ? groups.map((g) => { const list = rows.filter((r) => groupOf(r) === g); return tableOf(def, opts.sort ? sortBy(list, opts.sort) : list, env, { keys: opts.keys, heading: g, extra: opts.extra ?? [], total: opts.total ? opts.total(list) : null }); }) : [{ heading: "", kind: "empty", text: opts.empty ?? "Nothing recorded." }];
};
// Totals rows; with two or more currencies each gets its own line instead of "A + B".
const totalLines = (env, list) => {
  const curs = [...new Set(list.flatMap(([, byCur]) => Object.keys(byCur)))];
  return list.flatMap(([label, byCur], i) => {
    const strong = i === list.length - 1;
    return curs.length < 2 ? [[label, moneyOf(env, byCur), strong]] : curs.map((c) => [`${label} (${c || env.i18n.currency})`, env.i18n.formatCurrency(byCur[c] ?? 0, c || env.i18n.currency), strong]);
  });
};
const catTotals = (env, byKey, heading, label = "Category") => {
  const keys = Object.keys(byKey).sort();
  return keys.length ? { heading, kind: "table", columns: [{ key: "c", label }, { key: "v", label: "Value", num: true }], rows: keys.map((k) => { const [c, cur] = k.split("|"); return { c, v: env.i18n.formatCurrency(byKey[k], cur || env.i18n.currency) }; }) } : null;
};
const MONEY_NOTE = "Amounts in different currencies are totaled separately. No exchange rate is applied.";

// params: "property" | "property1" | "property1opt" | "range" | "year" | "stay" | "run" | "checklist" | "project" | "service"
export const REPORTS = [
  // ---- Estate
  { id: "property-sheet", group: "Estate", mod: "properties", title: "Property fact sheet", blurb: "A single-sheet summary of address, size, shut-offs and key facts.", params: ["property1"],
    build: ({ data, env, p, isOn }) => {
      const v = one(data, "properties", p.propertyId);
      if (!v) return need("Property fact sheet", "a property");
      const count = (col) => data[col].filter((r) => r.propertyId === v.id).length;
      return { title: "Property fact sheet", compact: true, period: DEF.properties.name(v), sections: [
        kvOf(DEF.properties, v, env, { keys: ["name", "type", "address", "city", "region", "country", "status", ...(isOn("people") ? ["manager"] : [])], heading: "Property" }),
        kvOf(DEF.properties, v, env, { keys: ["yearBuilt", "livingArea", "lot", "bedrooms", "bathrooms"], heading: "Size" }),
        kvOf(DEF.properties, v, env, { keys: ["waterShutoff", "gasShutoff", "panel", "meetPoint", "nearestHospital"], heading: "Shut-offs and emergencies" }),
        { heading: "On record", kind: "kv", rows: [isOn("rooms") ? ["Rooms", String(count("rooms"))] : null, isOn("equipment") ? ["Systems and appliances", String(count("equipment"))] : null, isOn("documents") ? ["Documents and policies", String(count("documents"))] : null, isOn("maintenance") ? ["Maintenance tasks", String(count("tasks"))] : null, isOn("valuables") ? ["Art and valuables", String(count("valuables"))] : null].filter(Boolean) },
        v.notes ? text("Notes", v.notes) : null,
      ].filter((s) => s && (s.kind !== "kv" || s.rows.length)), notes: [printed(env)] };
    } },
  { id: "emergency", group: "Estate", mod: "properties", title: "Emergency sheet", blurb: "Shut-offs, who to call and where the safety equipment is. Print it and keep it where staff can find it.", params: ["property1"],
    build: ({ data, env, p, isOn }) => {
      const v = one(data, "properties", p.propertyId);
      if (!v) return need("Emergency sheet", "a property");
      const here = (r) => r.propertyId === v.id;
      const calls = isOn("vendors") ? sortBy(data.vendors.filter((r) => r.emergency), "trade") : [];
      const staff = isOn("people") ? sortBy(data.people.filter((r) => r.kind === "Staff" || r.kind === "Principal"), "name") : [];
      return { title: "Emergency sheet", period: DEF.properties.name(v), sections: [
        kvOf(DEF.properties, v, env, { keys: ["address", "city", "region", "country", "nearestHospital", "meetPoint"], heading: "Where we are" }),
        kvOf(DEF.properties, v, env, { keys: ["waterShutoff", "gasShutoff", "panel"], heading: "Shut-offs" }),
        isOn("vendors") ? tableOf(DEF.vendors, calls, env, { keys: ["trade", "name", "phone", "afterHours"], heading: "Who to call", empty: "No vendor is marked \"Call in an emergency\" yet." }) : null,
        isOn("people") ? tableOf(DEF.people, staff, env, { keys: ["name", "role", "phone", "emergency"], heading: "Household contacts", empty: "No staff or principals recorded." }) : null,
        isOn("utilities") ? tableOf(DEF.utilities, sortBy(data.utilities.filter(here), "service"), env, { keys: ["service", "provider", "phone"], heading: "Utility providers", empty: "No utility accounts recorded." }) : null,
        isOn("safety") ? tableOf(DEF.safety, sortBy(data.safety.filter(here), "kind"), env, { keys: ["name", "kind", "qty", "roomId", "location"], heading: "Safety equipment", empty: "No safety equipment recorded." }) : null,
      ].filter(Boolean), notes: ["In an emergency, call your local emergency number first. This sheet lists what was entered in Estate Office; check it after every change of staff or vendor.", printed(env)] };
    } },
  { id: "rooms", group: "Estate", mod: "rooms", title: "Room finishes schedule", blurb: "Paint, flooring, bulbs and filter sizes for every room.", params: ["property"],
    build: ({ data, env, p }) => ({ title: "Room finishes schedule", period: periodText(env, p), sections: [tableOf(DEF.rooms, sortBy(byProperty(data.rooms, p), "floor"), env, { keys: ["name", "floor", "paint", "paintTrim", "flooring", "bulbs", "filter"] })], notes: [printed(env)] }) },
  { id: "equipment", group: "Estate", mod: "equipment", title: "Systems and serial numbers", blurb: "Every system and appliance with maker, model, serial and warranty.", params: ["property"],
    build: ({ data, env, p }) => ({ title: "Systems and serial numbers", period: periodText(env, p), sections: groupSections(DEF.equipment, byProperty(data.equipment, p), env, (r) => r.system || "Other", { keys: ["name", "maker", "model", "serial", "roomId", "installed", "warrantyEnd"], sort: "name" }), notes: [printed(env)] }) },
  { id: "documents", group: "Estate", mod: "documents", title: "Documents and policies", blurb: "What is current, what renews soon, what has lapsed, with coverage and premiums.", params: ["property"],
    build: ({ data, env, p }) => { const rows = sortBy(byProperty(data.documents, p), "expires"); return { title: "Documents and policies", period: periodText(env, p), sections: [tableOf(DEF.documents, rows, env, { keys: ["name", "kind", "number", "issuer", "expires", "coverMinor", "premiumMinor"], extra: [{ key: "_s", label: "Status", value: (r) => DUE[expiryState(r.expires, env.today).state] }] }), rows.some((r) => Number.isInteger(r.premiumMinor)) ? { heading: "Totals", kind: "kv", rows: [["Annual premiums and costs", moneyOf(env, sumByCur(rows, "premiumMinor")), true]] } : null].filter(Boolean), notes: [MONEY_NOTE, printed(env)] }; } },
  { id: "safety", group: "Estate", mod: "safety", title: "Safety equipment status", blurb: "Location, quantity and next test of every safety item.", params: ["property"],
    build: ({ data, env, p }) => ({ title: "Safety equipment status", period: periodText(env, p), sections: [tableOf(DEF.safety, sortBy(byProperty(data.safety, p), "due"), env, { keys: ["name", "kind", "qty", "roomId", "location", "serviced", "due"], extra: [{ key: "_s", label: "Status", value: (r) => DUE[expiryState(r.due, env.today).state] }] })], notes: ["This list is a record of what you entered. It does not replace your local fire and safety rules or a professional inspection.", printed(env)] }) },
  { id: "due-dates", group: "Estate", mod: "properties", title: "Due dates", blurb: "Policies, safety tests, staff papers, vehicles, appraisals, jobs and maintenance on one sheet.", params: ["property"],
    build: ({ data, env, p, isOn }) => {
      const items = dueItems(data, env, { propertyId: p.propertyId, isOn });
      return { title: "Due dates", period: periodText(env, p), sections: [items.length ? { heading: "", kind: "table", columns: [{ key: "name", label: "Item" }, { key: "area", label: "Area" }, { key: "detail", label: "Detail" }, { key: "date", label: "Date" }, { key: "status", label: "Status" }], rows: items.map((i) => ({ name: i.name, area: i.area, detail: i.detail, date: fmtDate(env, i.date), status: `${DUE[i.state]}${dueLabel(i) ? `: ${dueLabel(i)}` : ""}` })) } : { heading: "", kind: "empty", text: "Nothing with a date has been entered yet." }], notes: [printed(env)] };
    } },
  { id: "utilities", group: "Estate", mod: "utilities", title: "Utilities and accounts", blurb: "Providers, account references, renewal dates and the usual monthly cost.", params: ["property"],
    build: ({ data, env, p }) => { const rows = sortBy(byProperty(data.utilities, p), "service"); return { title: "Utilities and accounts", period: periodText(env, p), sections: [tableOf(DEF.utilities, rows, env, { keys: ["service", "kind", "provider", "accountRef", "phone", "renews", "amountMinor"], total: totalMoney(env, rows, "Usual monthly total") })], notes: [MONEY_NOTE, printed(env)] }; } },
  { id: "keys", group: "Estate", mod: "keys", title: "Key register", blurb: "Every key, fob and remote, who holds it and since when.", params: ["property"],
    build: ({ data, env, p }) => {
      const rows = byProperty(data.keys, p);
      const who = (r) => refName(env, "people", r.holder) || r.holderOther || (r.issued && !r.returned ? "Holder not recorded" : "");
      const out = rows.filter((r) => !r.returned && who(r));
      const cols = { keys: ["name", "kind", "tag", "opens", "issued"], extra: [{ key: "_h", label: "Held by", value: who }] };
      return { title: "Key register", period: periodText(env, p), sections: [
        tableOf(DEF.keys, sortBy(out, "name"), env, { ...cols, heading: "Out", empty: "No key is out." }),
        tableOf(DEF.keys, sortBy(rows.filter((r) => !out.includes(r)), "name"), env, { keys: ["name", "kind", "tag", "opens", "returned"], heading: "In the key safe or returned", empty: "Nothing here." }),
        sign(["Checked by", "Date"]),
      ], notes: [printed(env)] };
    } },

  // ---- Household
  { id: "house-manual", group: "Household", mod: "manual", title: "House manual", blurb: "Every standing instruction, section by section. The book a new member of staff reads first.", params: ["property"],
    build: ({ data, env, p }) => {
      const rows = byProperty(data.manual, p);
      const areas = [...new Set(rows.map((r) => r.area || "Other"))].sort();
      const sections = [];
      for (const a of areas) sortBy(rows.filter((r) => (r.area || "Other") === a), "title").forEach((r, i) => {
        sections.push({ heading: `${i === 0 ? `${a}: ` : ""}${nm(r.title, "(no title)")}`, kind: "text", text: [[r.frequency, r.owner ? `Done by ${r.owner}` : ""].filter(Boolean).join(". "), r.steps].filter(Boolean).join("\n\n") });
      });
      return { title: "House manual", period: periodText(env, p), sections: sections.length ? sections : [{ heading: "", kind: "empty", text: "No instructions written yet." }], notes: [printed(env)] };
    } },
  { id: "staff-directory", group: "Household", mod: "people", title: "Staff and household directory", blurb: "Names, roles, phones and emergency contacts.", params: [],
    build: ({ data, env }) => ({ title: "Staff and household directory", period: "", sections: [
      tableOf(DEF.people, sortBy(data.people.filter((r) => r.kind === "Staff"), "name"), env, { keys: ["name", "role", "employment", "phone", "email", "emergency"], heading: "Staff", empty: "No staff recorded." }),
      tableOf(DEF.people, sortBy(data.people.filter((r) => r.kind !== "Staff"), "name"), env, { keys: ["name", "kind", "phone", "email", "emergency"], heading: "Family and guests", empty: "No family or guests recorded." }),
    ], notes: [printed(env)] }) },
  { id: "staff-papers", group: "Household", mod: "people", title: "Staff certificates and permits", blurb: "Each certificate, background check and work permit with its date.", params: [],
    build: ({ data, env }) => ({ title: "Staff certificates and permits", period: "", sections: [tableOf(DEF.people, sortBy(data.people.filter((r) => r.kind === "Staff"), "name"), env, { keys: ["name", "role", "started", "certName", "certExpires", "checkDate", "visaExpires"], extra: [{ key: "_s", label: "Status", value: (r) => { const rank = ["overdue", "soon", "ok"]; const st = [r.certExpires, r.checkDate, r.visaExpires].map((d) => expiryState(d, env.today).state).filter((x) => rank.includes(x)).sort((a, b) => rank.indexOf(a) - rank.indexOf(b))[0]; return st ? DUE[st] : ""; } }], empty: "No staff recorded." })], notes: [printed(env)] }) },
  { id: "schedule", group: "Household", mod: "shifts", title: "Staff schedule", blurb: "Planned and actual hours for a period, with a total for each person.", params: ["property", "range"], forward: 14,
    build: ({ data, env, p }) => {
      const rows = sortBy(byProperty(data.shifts, p).filter((r) => inRange(r.date, p)), "date");
      const per = Object.create(null); // names are user data: "__proto__" must stay a name
      for (const r of rows) { const n = refName(env, "people", r.person) || "(no name)"; per[n] ??= { plan: 0, act: 0 }; per[n].plan += shiftHours(r.planFrom, r.planTo) ?? 0; per[n].act += shiftHours(r.actFrom, r.actTo) ?? 0; }
      const hrs = (v) => `${Math.round(v * 100) / 100} h`;
      return { title: "Staff schedule", period: periodText(env, p), sections: [
        tableOf(DEF.shifts, rows, env, { keys: ["date", "person", "duty", "planFrom", "planTo", "actFrom", "actTo", "notes"] }),
        Object.keys(per).length ? { heading: "Hours by person", kind: "table", columns: [{ key: "n", label: "Staff member" }, { key: "p", label: "Planned", num: true }, { key: "a", label: "Worked", num: true }], rows: Object.keys(per).sort().map((n) => ({ n, p: hrs(per[n].plan), a: hrs(per[n].act) })) } : null,
      ].filter(Boolean), notes: ["Hours are the times you entered. This is not a payroll record or a legally required record of hours worked.", printed(env)] };
    } },
  { id: "stays", group: "Household", mod: "stays", title: "Arrivals and events", blurb: "Everything on the calendar in a period.", params: ["property", "range"], wholeYear: true,
    build: ({ data, env, p }) => {
      const rows = sortBy(byProperty(data.stays, p).filter((r) => (!p.from || (r.to ?? "") >= p.from) && (!p.to || (r.from ?? "") <= p.to)), "from");
      return { title: "Arrivals and events", period: periodText(env, p), sections: [tableOf(DEF.stays, rows, env, { keys: ["title", "kind", "status", "from", "to", "arrTime", "guestsN", "rooms", "lead"], extra: [{ key: "_n", label: "Nights", num: true, value: (r) => String(nights(r)) }] })], notes: ["A stay is listed when any of its days falls in the period.", printed(env)] };
    } },
  { id: "arrival-brief", group: "Household", mod: "stays", title: "Arrival brief", blurb: "A single-sheet summary of one stay or event: who, when, rooms, the preparation list and the preference sheets.", params: ["stay"],
    build: ({ data, env, p }) => {
      const r = one(data, "stays", p.stayId);
      if (!r) return need("Arrival brief", "a stay or event");
      const tasks = sortBy(data.stayTasks.filter((t) => t.stayId === r.id), "by");
      const prefs = sortBy(data.preferences.filter((t) => t.stayId === r.id), "guest");
      return { title: `Arrival brief: ${DEF.stays.name(r)}`, compact: true, period: `${vname(env, r.propertyId)}, ${fmtDate(env, r.from)} to ${fmtDate(env, r.to)}`, sections: [
        kvOf(DEF.stays, r, env, { keys: ["kind", "status", "from", "to", "arrTime", "guestsN", "host", "lead", "rooms", "transport"], heading: "The stay" }),
        r.menu ? text("Menus and dining plan", r.menu) : null,
        r.notes ? text("Notes", r.notes) : null,
        tableOf(DEF.stayTasks, tasks, env, { keys: ["title", "who", "by", "done"], heading: `Preparation list${tasks.length ? `, ${tasks.filter((t) => t.done).length} of ${tasks.length} ready` : ""}`, empty: "No preparation tasks yet." }),
        ...prefs.map((g) => kvOf(DEF.preferences, g, env, { heading: `Preferences: ${g.guest || "(no name)"}` })),
        prefs.length ? null : { heading: "Preferences", kind: "empty", text: "No preference sheets yet." },
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "kitchen-brief", group: "Household", mod: "stays", title: "Kitchen brief", blurb: "Diets, allergies, favorites and drinks for one stay, for the chef.", params: ["stay"],
    build: ({ data, env, p }) => {
      const r = one(data, "stays", p.stayId);
      if (!r) return need("Kitchen brief", "a stay or event");
      const prefs = sortBy(data.preferences.filter((t) => t.stayId === r.id), "guest");
      return { title: `Kitchen brief: ${DEF.stays.name(r)}`, period: `${vname(env, r.propertyId)}, ${fmtDate(env, r.from)} to ${fmtDate(env, r.to)}`, sections: [
        { heading: "", kind: "kv", rows: [["People", r.guestsN ? String(r.guestsN) : "Not set"], ["Arrives", [fmtDate(env, r.from), r.arrTime].filter(Boolean).join(", ")], ["Departs", fmtDate(env, r.to)]] },
        tableOf(DEF.preferences, prefs, env, { keys: ["guest", "diet", "allergies", "likes", "dislikes", "drinks", "breakfast", "occasion"], heading: "Guests", empty: "No preference sheets yet." }),
        r.menu ? text("Menus and dining plan", r.menu) : null,
      ].filter(Boolean), notes: ["Allergies are listed as they were entered. Confirm them with the guest or the host before service.", printed(env)] };
    } },
  { id: "checklist-blank", group: "Household", mod: "checklists", title: "Checklist, blank", blurb: "A checklist to check off by hand.", params: ["checklist"],
    build: ({ data, env, p }) => {
      const c = one(data, "checklists", p.checklistId);
      if (!c) return need("Checklist", "a checklist");
      const items = String(c.items ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
      return { title: nm(c.name, "Checklist"), period: c.kind || "", sections: [{ heading: "", kind: "table", columns: [{ key: "box", label: "Done" }, { key: "step", label: "Step" }], rows: items.map((s) => ({ box: "[   ]", step: s })) }, sign(["Done by", "Date and time"])], notes: [printed(env)] };
    } },
  { id: "checklist-done", group: "Household", mod: "checklists", title: "Checklist, completed", blurb: "A completed checklist with who did it and when.", params: ["run"],
    build: ({ data, env, p }) => {
      const r = one(data, "runs", p.runId);
      if (!r) return need("Completed checklist", "a completed checklist");
      const items = String(r.items ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
      const done = new Set(String(r.done ?? "").split(",").filter(Boolean).map(Number));
      return { title: nm(r.name, "Checklist"), period: `${vname(env, r.propertyId)}, ${fmtDate(env, r.date)}`, sections: [
        { heading: `${done.size} of ${items.length} done`, kind: "table", columns: [{ key: "box", label: "Done" }, { key: "step", label: "Step" }], rows: items.map((s, i) => ({ box: done.has(i) ? "Yes" : "No", step: s })) },
        { heading: "", kind: "kv", rows: [["Done by", r.by || ""], ["Notes", r.notes || ""]].filter(([, v]) => v) },
      ].filter((s) => s.kind !== "kv" || s.rows.length), notes: [printed(env)] };
    } },

  // ---- Upkeep
  { id: "maintenance-plan", group: "Upkeep", mod: "maintenance", title: "Maintenance plan", blurb: "Every task with its interval and when it is next due.", params: ["property"],
    build: ({ data, env, p }) => {
      const rows = sortBy(byProperty(data.tasks, p), "name");
      return { title: "Maintenance plan", period: periodText(env, p), sections: [tableOf(DEF.tasks, rows, env, { keys: ["name", "system", "season", "everyDays", "lastDate", "vendor"], extra: [{ key: "_d", label: "Next due", value: (r) => taskRow(r, data, env).dueText }, { key: "_s", label: "Status", value: (r) => taskRow(r, data, env).status }] })], notes: [printed(env)] };
    } },
  { id: "seasonal", group: "Upkeep", mod: "maintenance", title: "Seasonal maintenance calendar", blurb: "The maintenance plan grouped by season, to plan the year.", params: ["property"],
    build: ({ data, env, p }) => {
      const order = ["Spring", "Summer", "Fall", "Winter", "Any time"];
      const rows = byProperty(data.tasks, p);
      const sections = order.map((s) => ({ s, list: sortBy(rows.filter((r) => (r.season || "Any time") === s), "name") })).filter((x) => x.list.length).map((x) => tableOf(DEF.tasks, x.list, env, { keys: ["name", "system", "everyDays", "lastDate", "vendor", "parts"], heading: x.s, extra: [{ key: "_d", label: "Next due", value: (r) => taskRow(r, data, env).dueText }] }));
      return { title: "Seasonal maintenance calendar", period: periodText(env, p), sections: sections.length ? sections : [{ heading: "", kind: "empty", text: "No maintenance tasks yet." }], notes: [printed(env)] };
    } },
  { id: "maintenance-due", group: "Upkeep", mod: "maintenance", title: "Maintenance due and overdue", blurb: "Only what needs doing now or soon.", params: ["property"],
    build: ({ data, env, p }) => {
      const rows = byProperty(data.tasks, p).filter((t) => ["overdue", "soon"].includes(taskRow(t, data, env).due.state));
      return { title: "Maintenance due and overdue", period: periodText(env, p), sections: [tableOf(DEF.tasks, rows, env, { keys: ["name", "system", "vendor", "parts"], extra: [{ key: "_d", label: "Due", value: (r) => taskRow(r, data, env).dueText }, { key: "_s", label: "Status", value: (r) => taskRow(r, data, env).status }], empty: "Nothing is due or overdue." })], notes: [printed(env)] };
    } },
  { id: "service-history", group: "Upkeep", mod: "maintenance", title: "Service history", blurb: "Work done in a period, with costs.", params: ["property", "range"],
    build: ({ data, env, p }) => { const all = sortBy(byProperty(data.services, p).filter((r) => inRange(r.date, p)), "date"); const rows = all.filter(isDone); const open = all.filter((r) => !isDone(r)); return { title: "Service history", period: periodText(env, p), sections: [tableOf(DEF.services, rows, env, { keys: ["date", "title", "system", "vendor", "invoiceNo", "warrantyUntil", "amountMinor"], heading: "Work done", total: totalMoney(env, rows), empty: "No completed work in this period." }), open.length ? tableOf(DEF.services, open, env, { keys: ["date", "title", "system", "status", "vendor", "amountMinor"], heading: "Not finished yet (not in the total)" }) : null].filter(Boolean), notes: [MONEY_NOTE, printed(env)] }; } },
  { id: "work-order", group: "Upkeep", mod: "maintenance", title: "Work order", blurb: "One job on one sheet, to hand to a contractor.", params: ["service"],
    build: ({ data, env, p }) => {
      const r = one(data, "services", p.serviceId);
      if (!r) return need("Work order", "a service record");
      const v = env.refs.properties.get(r.propertyId);
      return { title: "Work order", period: `${vname(env, r.propertyId)}, ${fmtDate(env, r.date)}`, sections: [
        v ? kvOf(DEF.properties, v, env, { keys: ["name", "address", "city", "region", "country"], heading: "Property" }) : null,
        kvOf(DEF.services, r, env, { keys: ["title", "system", "status", "vendor", "partsUsed", "amountMinor", "invoiceNo", "warrantyUntil"], heading: "Work" }),
        r.notes ? text("Instructions and notes", r.notes) : null,
        sign(["Requested by", "Accepted by", "Completed on"]),
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "defects", group: "Upkeep", mod: "defects", title: "Repairs and jobs", blurb: "Open jobs by priority and due date.", params: ["property"],
    build: ({ data, env, p }) => {
      const rank = { High: 0, Medium: 1, Low: 2 };
      const all = byProperty(data.defects, p);
      const open = all.filter((r) => r.status !== "Done").sort((a, b) => (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1) || String(a.due ?? "9").localeCompare(String(b.due ?? "9")));
      return { title: "Repairs and jobs", period: periodText(env, p), sections: [tableOf(DEF.defects, open, env, { keys: ["title", "priority", "status", "found", "due", "roomId", "assignee", "vendor", "estimateMinor"], heading: "Open", empty: "No open jobs." }), tableOf(DEF.defects, all.filter((r) => r.status === "Done"), env, { keys: ["title", "found", "roomId", "assignee", "vendor"], heading: "Done", empty: "Nothing closed yet." })], notes: [printed(env)] };
    } },
  { id: "inventory", group: "Upkeep", mod: "supplies", title: "Supplies by location", blurb: "Every supply, grouped by where it is kept.", params: ["property"],
    build: ({ data, env, p }) => ({ title: "Supplies by location", period: periodText(env, p), sections: groupSections(DEF.supplies, byProperty(data.supplies, p), env, (r) => r.location || "No location set", { keys: ["name", "partNo", "bin", "qty", "minQty", "category"], sort: "bin" }), notes: [printed(env)] }) },
  { id: "reorder", group: "Upkeep", mod: "supplies", title: "Reorder list", blurb: "Supplies and wine below their minimum stock, with supplier and part number.", params: ["property"],
    build: ({ data, env, p, isOn }) => {
      const rows = byProperty(data.supplies, p).filter((r) => typeof r.minQty === "number" && typeof r.qty === "number" && r.qty < r.minQty);
      const low = (r) => typeof r.minQty === "number" && typeof r.qty === "number" && r.qty < r.minQty;
      const toOrder = [{ key: "_n", label: "To order", num: true, value: (r) => String(Math.round((r.minQty - r.qty) * 1000) / 1000) }];
      const wines = isOn("wine") ? byProperty(data.wine, p).filter(low) : [];
      return { title: "Reorder list", period: periodText(env, p), sections: [
        tableOf(DEF.supplies, sortBy(rows, "name"), env, { keys: ["name", "partNo", "supplier", "qty", "minQty"], heading: isOn("wine") ? "Supplies" : "", extra: toOrder, empty: "Nothing is below its minimum stock." }),
        isOn("wine") ? tableOf(DEF.wine, sortBy(wines, "name"), env, { keys: ["name", "producer", "vintage", "supplier", "qty", "minQty"], heading: "Wine", extra: toOrder, empty: "No wine is below its reorder level." }) : null,
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "project", group: "Upkeep", mod: "projects", title: "Project report", blurb: "Job list, budget and actual cost of a renovation or project.", params: ["project"],
    build: ({ data, env, p }) => {
      const r = one(data, "projects", p.projectId);
      if (!r) return need("Project report", "a project");
      const items = sortBy(data.projectItems.filter((i) => i.projectId === r.id), "title");
      return { title: `Project: ${r.name || "(no name)"}`, period: vname(env, r.propertyId), sections: [kvOf(DEF.projects, r, env, { keys: ["yard", "from", "to", "status", "permit", "amountMinor"] }), tableOf(DEF.projectItems, items, env, { heading: `Jobs, ${items.filter((i) => i.done).length} of ${items.length} done`, total: totalMoney(env, items, "Actual cost") }), r.notes ? text("Notes", r.notes) : null].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "vendors", group: "Upkeep", mod: "vendors", title: "Vendor directory", blurb: "Contractors and suppliers with contact details, license and certificate of insurance dates.", params: [],
    build: ({ data, env }) => ({ title: "Vendor directory", period: "", sections: [tableOf(DEF.vendors, sortBy(data.vendors, "trade"), env, { keys: ["trade", "name", "contact", "phone", "afterHours", "email", "licenceNo", "coiExpires", "rating"] })], notes: [printed(env)] }) },
  { id: "vehicles", group: "Upkeep", mod: "vehicles", title: "Vehicle register", blurb: "Every vehicle with plate, registration, insurance and next service.", params: ["property"],
    build: ({ data, env, p }) => ({ title: "Vehicle register", period: periodText(env, p), sections: [tableOf(DEF.vehicles, sortBy(byProperty(data.vehicles, p), "name"), env, { keys: ["name", "kind", "plate", "vin", "regExpires", "insExpires", "serviceDue", "keptAt", "driver"] })], notes: [printed(env)] }) },

  // ---- Collections
  { id: "insurance-schedule", group: "Collections", mod: "valuables", title: "Schedule of valuables", blurb: "Art and valuables by category with insured values and totals, to send to your insurer or broker.", params: ["property"],
    build: ({ data, env, p }) => {
      const rows = byProperty(data.valuables, p);
      const sections = groupSections(DEF.valuables, rows, env, (r) => r.category || "Other", { keys: ["title", "maker", "year", "refNo", "roomId", "appraised", "insuredMinor"], sort: "title", total: (list) => totalMoney(env, list.map((r) => ({ amountMinor: r.insuredMinor, cur: r.cur }))), empty: "No art or valuables recorded." });
      const missing = rows.filter((r) => !Number.isInteger(r.insuredMinor)).length;
      return { title: "Schedule of valuables", period: periodText(env, p), sections: [...sections, catTotals(env, sumByGroup(rows, "category", "insuredMinor"), "Insured value by category"), rows.length ? { heading: "Totals", kind: "kv", rows: [["Pieces", String(rows.length)], ["Pieces with no insured value", String(missing)], ["Total insured value", moneyOf(env, sumByCur(rows, "insuredMinor")), true]] } : null].filter(Boolean), notes: ["Values are the ones you entered. This schedule is not an appraisal and does not confirm that any item is covered.", MONEY_NOTE, printed(env)] };
    } },
  { id: "catalogue", group: "Collections", mod: "valuables", title: "Collection catalog", blurb: "Full detail for every piece: maker, dimensions, provenance, value and care notes.", params: ["property"],
    build: ({ data, env, p, isOn }) => {
      const rows = sortBy(byProperty(data.valuables, p), "title");
      return { title: "Collection catalog", period: periodText(env, p), sections: rows.length ? rows.flatMap((r) => [kvOf(DEF.valuables, r, env, { keys: ["category", "maker", "year", "medium", "dimensions", "refNo", "roomId", "location", "acquired", "source", "costMinor", "insuredMinor", "appraised", "appraiser", "appraisalDue", ...(isOn("documents") ? ["policy"] : []), "condition", "onLoan"], heading: DEF.valuables.name(r) || "(no title)" }), r.provenance ? { ...text("Provenance and papers", r.provenance), join: true } : null, r.notes ? { ...text("Care notes", r.notes), join: true } : null].filter(Boolean)) : [{ heading: "", kind: "empty", text: "No art or valuables recorded." }], notes: [printed(env)] };
    } },
  { id: "valuables-by-room", group: "Collections", mod: "valuables", title: "Art and valuables by room", blurb: "What should be where: a room-by-room list for a walk-through.", params: ["property"],
    build: ({ data, env, p }) => ({ title: "Art and valuables by room", period: periodText(env, p), sections: groupSections(DEF.valuables, byProperty(data.valuables, p), env, (r) => refName(env, "rooms", r.roomId) || "No room set", { keys: ["title", "category", "maker", "location", "refNo", "onLoan"], sort: "title", extra: [{ key: "_c", label: "Seen", value: () => "[   ]" }], empty: "No art or valuables recorded." }), notes: [printed(env)] }) },
  { id: "appraisals", group: "Collections", mod: "valuables", title: "Appraisals due", blurb: "Pieces whose appraisal is due soon, overdue, or was never dated.", params: ["property"],
    build: ({ data, env, p }) => {
      const rows = byProperty(data.valuables, p);
      const due = sortBy(rows.filter((r) => ["overdue", "soon"].includes(expiryState(r.appraisalDue, env.today).state)), "appraisalDue");
      return { title: "Appraisals due", period: periodText(env, p), sections: [
        tableOf(DEF.valuables, due, env, { keys: ["title", "category", "appraised", "appraiser", "appraisalDue", "insuredMinor"], heading: "Due soon or overdue", extra: [{ key: "_s", label: "Status", value: (r) => DUE[expiryState(r.appraisalDue, env.today).state] }], empty: "No appraisal is due soon or overdue." }),
        tableOf(DEF.valuables, sortBy(rows.filter((r) => !r.appraised), "title"), env, { keys: ["title", "category", "maker", "acquired", "insuredMinor"], heading: "Never appraised", empty: "Every piece has an appraisal date." }),
      ], notes: [printed(env)] };
    } },
  { id: "wine-cellar", group: "Collections", mod: "wine", title: "Wine cellar list", blurb: "The cellar by rack and bin, with bottle counts and drinking windows.", params: ["property"],
    build: ({ data, env, p }) => {
      const rows = byProperty(data.wine, p);
      const year = Number(env.today.slice(0, 4));
      const s = wineStats(rows, year);
      const win = { ready: "Ready to drink", hold: "Hold", past: "Past its window", "": "" };
      return { title: "Wine cellar list", period: periodText(env, p), sections: [
        tableOf(DEF.wine, sortBy(rows, "bin"), env, { keys: ["bin", "name", "producer", "vintage", "colour", "format", "qty", "drinkFrom", "drinkTo"], extra: [{ key: "_w", label: "Window", value: (r) => win[wineWindow(r, year)] }], empty: "No wine recorded." }),
        rows.length ? { heading: "Totals", kind: "kv", rows: [["Wines", String(s.labels)], ["Bottles", String(s.bottles)], ["Ready to drink", String(s.ready)], ["Past their window", String(s.past)], ["Cellar cost", moneyOf(env, sumTimesQty(rows, "amountMinor", "qty")), true]] } : null,
      ].filter(Boolean), notes: ["Drinking windows are the years you entered.", MONEY_NOTE, printed(env)] };
    } },
  { id: "wine-ready", group: "Collections", mod: "wine", title: "Wines ready to drink", blurb: "What is in its drinking window now, for the butler or the chef.", params: ["property"],
    build: ({ data, env, p }) => {
      const year = Number(env.today.slice(0, 4));
      const rows = byProperty(data.wine, p).filter((r) => (r.qty ?? 0) > 0);
      return { title: "Wines ready to drink", period: periodText(env, p), sections: [
        tableOf(DEF.wine, sortBy(rows.filter((r) => wineWindow(r, year) === "ready"), "colour"), env, { keys: ["colour", "name", "producer", "vintage", "bin", "qty", "drinkTo"], heading: "In their window", empty: "No wine is marked as in its window." }),
        tableOf(DEF.wine, sortBy(rows.filter((r) => wineWindow(r, year) === "past"), "drinkTo"), env, { keys: ["colour", "name", "producer", "vintage", "bin", "qty", "drinkTo"], heading: "Past their window: drink first", empty: "Nothing is past its window." }),
      ], notes: [printed(env)] };
    } },
  { id: "home-inventory", group: "Collections", mod: "contents", title: "Home inventory", blurb: "Household contents room by room with serial numbers and replacement values, for an insurance file.", params: ["property"],
    build: ({ data, env, p }) => {
      const rows = byProperty(data.contents, p);
      const timesQty = (list, k) => totalMoney(env, list.map((r) => ({ amountMinor: Number.isInteger(r[k]) ? Math.round(r[k] * (typeof r.qty === "number" ? r.qty : 1)) : null, cur: r.cur })), "Replacement value");
      return { title: "Home inventory", period: periodText(env, p), sections: [...groupSections(DEF.contents, rows, env, (r) => refName(env, "rooms", r.roomId) || "No room set", { keys: ["name", "category", "maker", "model", "serial", "qty", "bought", "replaceMinor"], sort: "name", total: (list) => timesQty(list, "replaceMinor"), empty: "No contents recorded." }), rows.length ? { heading: "Totals", kind: "kv", rows: [["Items", String(rows.length)], ["Purchase cost", moneyOf(env, sumTimesQty(rows, "costMinor", "qty"))], ["Total replacement value", moneyOf(env, sumTimesQty(rows, "replaceMinor", "qty")), true]] } : null].filter(Boolean), notes: ["Room totals multiply each replacement value by its quantity. Values are the ones you entered; this is not an appraisal.", MONEY_NOTE, printed(env)] };
    } },

  // ---- Office
  { id: "ledger", group: "Office", mod: "ledger", title: "Household expenses", blurb: "Every entry in a period, with totals.", params: ["property", "range"], yearEnd: true,
    build: ({ data, env, p }) => {
      const rows = sortBy(byProperty(data.ledger, p).filter((r) => inRange(r.date, p)), "date");
      const s = ledgerSummary(rows);
      return { title: "Household expenses", period: periodText(env, p), sections: [tableOf(DEF.ledger, rows, env, { keys: ["date", "kind", "category", "description", "vendor", "paidBy", "receipt", "amountMinor"] }), { heading: "Totals", kind: "kv", rows: [["Income", moneyOf(env, s.income)], ["Expenses", moneyOf(env, s.expense)], ["Net", moneyOf(env, s.net), true]] }], notes: [MONEY_NOTE, printed(env)] };
    } },
  { id: "approvals", group: "Office", mod: "ledger", title: "Expenses awaiting approval", blurb: "Expenses that are not marked as approved, for the principal or the family office.", params: ["property", "range"], allDates: true,
    build: ({ data, env, p }) => {
      const rows = sortBy(byProperty(data.ledger, p).filter((r) => r.kind === "Expense" && !r.approved && inRange(r.date, p)), "date");
      return { title: "Expenses awaiting approval", period: periodText(env, p), sections: [tableOf(DEF.ledger, rows, env, { keys: ["date", "category", "description", "vendor", "paidBy", "receipt", "amountMinor"], total: totalMoney(env, rows), empty: "Every expense in this period is approved." }), sign(["Approved by", "Date"])], notes: [MONEY_NOTE, printed(env)] };
    } },
  { id: "annual-cost", group: "Office", mod: "ledger", title: "Annual cost of the property", blurb: "A year's spending by category, against your budget.", params: ["property", "year"],
    build: ({ data, env, p, isOn }) => {
      const s = ledgerSummary(data.ledger, { year: p.year, propertyId: p.propertyId });
      const budget = isOn("budget") ? data.budget.filter((b) => String(b.year) === String(p.year) && (!p.propertyId || b.propertyId === p.propertyId)) : [];
      const keys = [...new Set([...Object.keys(s.byCategory), ...budget.map((b) => `${b.category}|${b.cur || ""}`)])].sort();
      return { title: `Annual cost of the property, ${p.year}`, period: vname(env, p.propertyId), sections: [
        keys.length ? { heading: "", kind: "table", columns: [{ key: "c", label: "Category" }, { key: "spent", label: "Spent", num: true }, ...(isOn("budget") ? [{ key: "budget", label: "Budget", num: true }, { key: "diff", label: "Left in budget", num: true }] : [])],
          rows: keys.map((k) => { const [c, cur] = k.split("|"); const spent = s.byCategory[k] ?? 0; const b = budget.filter((x) => x.category === c && (x.cur || "") === cur).reduce((a, x) => a + (x.amountMinor ?? 0), 0); const f = (v) => env.i18n.formatCurrency(v, cur || env.i18n.currency); return { c, spent: f(spent), budget: b ? f(b) : "", diff: b ? f(b - spent) : "" }; }) } : { heading: "", kind: "empty", text: "No expenses or budget for this year." },
        { heading: "Totals", kind: "kv", rows: totalLines(env, [["Income", s.income], ["Expenses", s.expense], ["Net", s.net]]) },
      ], notes: [MONEY_NOTE, printed(env)] };
    } },
  { id: "staff-pay", group: "Office", mod: "staffpay", title: "Staff pay log", blurb: "Payments to staff in a period, with a total for each person.", params: ["range"], yearEnd: true,
    build: ({ data, env, p }) => {
      const rows = sortBy(data.staffpay.filter((r) => inRange(r.date, p)), "date");
      const names = [...new Set(rows.map((r) => refName(env, "people", r.person) || "(no name)"))].sort();
      return { title: "Staff pay log", period: periodText(env, { from: p.from, to: p.to }), sections: [
        tableOf(DEF.staffpay, rows, env, { keys: ["date", "person", "kind", "period", "method", "amountMinor"], total: totalMoney(env, rows) }),
        names.length ? { heading: "By person", kind: "table", columns: [{ key: "n", label: "Staff member" }, { key: "v", label: "Paid", num: true }], rows: names.map((n) => ({ n, v: moneyOf(env, sumByCur(rows.filter((r) => (refName(env, "people", r.person) || "(no name)") === n))) })) } : null,
      ].filter(Boolean), notes: ["This is a log of what you entered. It does not calculate payroll or payroll taxes.", MONEY_NOTE, printed(env)] };
    } },
  { id: "estate-file", group: "Office", mod: "properties", title: "Property record file", blurb: "The full record for a new estate manager, an insurer or a buyer: facts, systems, documents, maintenance and service history.", params: ["property1"],
    build: ({ data, env, p, isOn }) => {
      const v = one(data, "properties", p.propertyId);
      if (!v) return need("Property record file", "a property");
      const q = { propertyId: v.id };
      const svc = sortBy(byProperty(data.services, q), "date").filter(isDone);
      return { title: "Property record file", period: DEF.properties.name(v), sections: [
        kvOf(DEF.properties, v, env, { keys: ["name", "type", "address", "city", "region", "country", "yearBuilt", "livingArea", "lot", "bedrooms", "bathrooms"], heading: "Property" }),
        isOn("rooms") ? tableOf(DEF.rooms, sortBy(byProperty(data.rooms, q), "floor"), env, { heading: "Rooms and finishes", keys: ["name", "floor", "kind", "paint", "flooring"] }) : null,
        isOn("equipment") ? tableOf(DEF.equipment, sortBy(byProperty(data.equipment, q), "system"), env, { heading: "Systems and appliances", keys: ["name", "system", "maker", "model", "serial", "installed", "warrantyEnd"] }) : null,
        isOn("documents") ? tableOf(DEF.documents, sortBy(byProperty(data.documents, q), "kind"), env, { heading: "Documents and policies", keys: ["name", "kind", "number", "issuer", "expires"] }) : null,
        isOn("maintenance") ? tableOf(DEF.tasks, sortBy(byProperty(data.tasks, q), "name"), env, { heading: "Maintenance plan", keys: ["name", "system", "season", "everyDays", "lastDate"] }) : null,
        isOn("maintenance") ? tableOf(DEF.services, svc, env, { heading: "Service history", keys: ["date", "title", "system", "vendor", "amountMinor"], total: totalMoney(env, svc) }) : null,
        isOn("projects") ? tableOf(DEF.projects, sortBy(byProperty(data.projects, q), "from"), env, { heading: "Projects and renovations", keys: ["name", "yard", "from", "to", "status", "permit"] }) : null,
      ].filter(Boolean), notes: ["This file lists the records kept in Estate Office by the owner or staff. It is not a survey, an inspection or a valuation.", printed(env)] };
    } },
];

export const REPORT = Object.fromEntries(REPORTS.map((r) => [r.id, r]));
export const REPORT_GROUPS = ["Estate", "Household", "Upkeep", "Collections", "Office"];

/** Genel liste ciktisi (her liste ekranindaki Yazdir dugmesi).
 *  Genel "Total" YOK: gelir ile gider, farkli yillar, iadeler ya da adetle carpilmamis birim fiyatlar tek toplamda birlestirilemez.
 *  Dogru toplamlar ilgili raporlardadir (gelir-gider, sigorta cizelgesi, ev envanteri). */
export function listDoc(def, rows, env, { parentName = "", propertyName = "" } = {}) {
  const keys = [...new Set([...def.cols, ...def.fields.filter((x) => x.type !== "long").map((x) => x.k)])].slice(0, 8);
  return { title: parentName ? `${def.nav}: ${parentName}` : def.nav, period: propertyName, sections: [tableOf(def, rows, env, { keys })], notes: [printed(env)] };
}
/** Tek kayit ciktisi (ayrinti sayfasindaki Yazdir dugmesi): alanlar + alt listeler. */
export function recordDoc(def, rec, env, data, isOn = () => true) {
  return { title: def.name(rec) || def.one, period: def.property ? vname(env, rec.propertyId) : "", sections: [kvOf(def, rec, env), ...(def.children ?? []).filter((c) => isOn(DEF[c].mod)).map((c) => tableOf(DEF[c], data[c].filter((x) => x[DEF[c].parent.k] === rec.id), env, { heading: DEF[c].nav }))], notes: [printed(env)] };
}
