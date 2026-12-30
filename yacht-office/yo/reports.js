// Raporlar: her biri bir BELGE MODELI uretir { title, period, sections[], notes[] }.
// Ayni model ekranda onizlenir, tarayicidan yazdirilir ve iPhone ana ekran uygulamasinda PDF'e cevrilir (core/canvas-doc.js).
// Bolum: { heading, kind: "table", columns: [{ key, label, num? }], rows: [{...metin}], total? } | { kind: "kv", rows: [[etiket, deger]] } | { kind: "text" | "empty", text }
import { DEF, fieldOf } from "./defs.js";
import { labelOf, show } from "./fmt.js";
import { apaSummary, expiryState, feeSummary, fuelStats, isIso, ledgerSummary, meterHours, nights, sumByCur, taskDue, formatCoord } from "./logic.js";

const NUMERIC = new Set(["num", "int", "money", "pct"]);
const vname = (env, id) => (id ? DEF.vessels.name(env.refs.vessels.get(id) ?? {}) : "") || "All vessels";
const byVessel = (rows, p) => (p.vesselId ? rows.filter((r) => r.vesselId === p.vesselId) : rows);
const inRange = (d, p) => (!p.from || (isIso(d) && d >= p.from)) && (!p.to || (isIso(d) && d <= p.to));
const sortBy = (rows, k, dir = 1) => [...rows].sort((a, b) => String(a[k] ?? "\uFFFF").localeCompare(String(b[k] ?? "\uFFFF")) * dir);
const fmtDate = (env, d) => (d ? env.i18n.formatDate(d) || d : "");
export const moneyOf = (env, byCur) => {
  const parts = Object.entries(byCur).filter(([, v]) => v !== 0).map(([c, v]) => env.i18n.formatCurrency(v, c || env.i18n.currency));
  return parts.length ? parts.join(" + ") : env.i18n.formatCurrency(0, Object.keys(byCur).find(Boolean) || env.i18n.currency); // sifir bakiye kaydin kendi para biriminde
};
const periodText = (env, p, extra = "") => [p.vesselId !== undefined ? vname(env, p.vesselId) : "", p.from || p.to ? `${fmtDate(env, p.from) || "start"} to ${fmtDate(env, p.to) || "today"}` : "", extra].filter(Boolean).join(", ");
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
// APA bakiyesi: arti = charterer'a iade edilecek, eksi = charterer'dan tahsil edilecek (tutar isaretsiz yazilir).
const absCur = (byCur) => Object.fromEntries(Object.entries(byCur).map(([c, v]) => [c, Math.abs(v)]));
const balanceLabel = (byCur) => { const v = Object.values(byCur).filter((x) => x !== 0); return !v.length ? "Balance" : v.every((x) => x > 0) ? "Balance due to the charterer" : v.every((x) => x < 0) ? "Balance due from the charterer" : "Balance (a minus amount is due from the charterer)"; };
const totalMoney = (env, rows, label = "Total") => ({ label, value: moneyOf(env, sumByCur(rows)) });

function taskRow(task, data, env) {
  const meter = data.meters.find((m) => m.id === task.meterId);
  const now = meter ? meterHours(meter, data.passages) : null;
  const due = taskDue(task, now, env.today);
  const parts = [];
  if (due.dueHours !== null) parts.push(`at ${due.dueHours} h`);
  if (due.dueDate) parts.push(`by ${fmtDate(env, due.dueDate)}`);
  return { due, dueText: parts.join(" or "), status: DUE[due.state], meter: meter ? `${meter.name}: ${now} h` : "" };
}

/** Bitis / son tarihler: belgeler, emniyet, murettebat, garanti, baglama, isler, bakim. Kopru ve rapor ayni listeyi kullanir. */
export function dueItems(data, env, { vesselId = "", isOn = () => true } = {}) {
  const out = [];
  const push = (area, name, detail, date, vessel, route) => {
    const st = expiryState(date, env.today);
    if (st.state !== "none") out.push({ area, name, detail, date, vessel, route, state: st.state, daysLeft: st.daysLeft });
  };
  const mine = (r) => !vesselId || r.vesselId === vesselId;
  if (isOn("documents")) for (const r of data.documents.filter(mine)) push("Documents", r.name, r.kind || "Document", r.expires, r.vesselId, "#/l/documents");
  if (isOn("safety")) for (const r of data.safety.filter(mine)) push("Safety", r.name, [r.kind, r.location].filter(Boolean).join(", ") || "Safety equipment", r.due, r.vesselId, "#/l/safety");
  if (isOn("people")) for (const r of data.people) {
    push("Documents", `${r.name}: ${r.certName || "certificate"}`, "Crew certificate", r.certExpires, "", "#/l/people");
    push("Documents", `${r.name}: medical certificate`, "Crew certificate", r.medicalExpires, "", "#/l/people");
    push("Documents", `${r.name}: passport or ID`, "Travel document", r.docExpires, "", "#/l/people");
  }
  if (isOn("equipment")) for (const r of data.equipment.filter(mine)) { const st = expiryState(r.warrantyEnd, env.today); if (st.state === "soon") push("Documents", `${r.name}: warranty`, "Warranty ends", r.warrantyEnd, r.vesselId, "#/l/equipment"); }
  if (isOn("berths")) for (const r of data.berths.filter(mine)) { const st = expiryState(r.to, env.today); if (st.state === "soon") push("Documents", `${r.marina}: berth contract`, "Berth contract ends", r.to, r.vesselId, "#/l/berths"); }
  if (isOn("defects")) for (const r of data.defects.filter(mine)) if (r.status !== "Done") push("Maintenance", r.title, `${r.priority || "Medium"} priority job`, r.due, r.vesselId, "#/l/defects");
  if (isOn("maintenance")) for (const t of data.tasks.filter(mine)) {
    const s = taskRow(t, data, env);
    if (s.due.state === "overdue" || s.due.state === "soon" || s.due.state === "ok") {
      const bits = [];
      if (s.due.hoursLeft !== null) bits.push(s.due.hoursLeft < 0 ? `${Math.abs(s.due.hoursLeft)} h overdue` : `${s.due.hoursLeft} h left`);
      out.push({ area: "Maintenance", name: t.name, detail: s.dueText ? `Due ${s.dueText}` : "Maintenance task", date: s.due.dueDate, vessel: t.vesselId, route: "#/l/tasks", state: s.due.state, daysLeft: s.due.daysLeft, hoursText: bits.join("") });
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

const one = (data, col, id) => data[col].find((r) => r.id === id);
const need = (title, what) => ({ title, period: "", sections: [{ heading: "", kind: "empty", text: `Choose ${what} above to see this report.` }], notes: [] });

// params: "vessel" | "range" | "year" | "booking" | "passage" | "floatplan" | "run" | "checklist" | "project" | "service" | "handover"
export const REPORTS = [
  // ---- Vessel
  { id: "vessel-sheet", group: "Vessel", mod: "vessels", title: "Vessel particulars", blurb: "Identity, dimensions and capacities on one page.", params: ["vessel1"],
    build: ({ data, env, p, isOn }) => {
      const v = one(data, "vessels", p.vesselId);
      if (!v) return need("Vessel particulars", "a vessel");
      const meters = isOn("maintenance") ? data.meters.filter((m) => m.vesselId === v.id) : [];
      return { title: "Vessel particulars", period: DEF.vessels.name(v), sections: [
        kvOf(DEF.vessels, v, env, { keys: ["name", "type", "flag", "homePort", "regNo", "mmsi", "callSign", "hin", "builder", "model", "year"], heading: "Identity" }),
        kvOf(DEF.vessels, v, env, { keys: ["loaM", "beamM", "draftM", "fuelCapL", "waterCapL", "berthsN"], heading: "Dimensions and capacities" }),
        meters.length ? { heading: "Engine hours", kind: "kv", rows: meters.map((m) => [m.name, `${meterHours(m, data.passages)} h`]) } : null,
        v.notes ? text("Notes", v.notes) : null,
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "equipment", group: "Vessel", mod: "equipment", title: "Equipment and serial numbers", blurb: "Every system with maker, model, serial and warranty.", params: ["vessel"],
    build: ({ data, env, p }) => ({ title: "Equipment and serial numbers", period: periodText(env, p), sections: [tableOf(DEF.equipment, sortBy(byVessel(data.equipment, p), "system"), env, { keys: ["name", "system", "maker", "model", "serial", "location", "warrantyEnd"] })], notes: [printed(env)] }) },
  { id: "documents", group: "Vessel", mod: "documents", title: "Documents and certificates", blurb: "What is in date, what expires soon, what has lapsed.", params: ["vessel"],
    build: ({ data, env, p }) => ({ title: "Documents and certificates", period: periodText(env, p), sections: [tableOf(DEF.documents, sortBy(byVessel(data.documents, p), "expires"), env, { keys: ["name", "kind", "number", "issuer", "issued", "expires"], extra: [{ key: "_s", label: "Status", value: (r) => DUE[expiryState(r.expires, env.today).state] }] })], notes: [printed(env)] }) },
  { id: "safety", group: "Vessel", mod: "safety", title: "Safety equipment status", blurb: "Location, quantity and expiry of every safety item.", params: ["vessel"],
    build: ({ data, env, p }) => ({ title: "Safety equipment status", period: periodText(env, p), sections: [tableOf(DEF.safety, sortBy(byVessel(data.safety, p), "due"), env, { keys: ["name", "kind", "qty", "location", "serviced", "due"], extra: [{ key: "_s", label: "Status", value: (r) => DUE[expiryState(r.due, env.today).state] }] })], notes: ["This list is a record of what you entered. It does not replace the safety equipment rules of your flag state.", printed(env)] }) },
  { id: "due-dates", group: "Vessel", mod: "vessels", title: "Due dates", blurb: "Documents, safety gear, crew certificates, jobs and maintenance on one sheet.", params: ["vessel"],
    build: ({ data, env, p, isOn }) => {
      const items = dueItems(data, env, { vesselId: p.vesselId, isOn });
      return { title: "Due dates", period: periodText(env, p), sections: [items.length ? { heading: "", kind: "table", columns: [{ key: "name", label: "Item" }, { key: "area", label: "Area" }, { key: "detail", label: "Detail" }, { key: "date", label: "Date" }, { key: "status", label: "Status" }], rows: items.map((i) => ({ name: i.name, area: i.area, detail: i.detail, date: fmtDate(env, i.date), status: `${DUE[i.state]}${dueLabel(i) ? `: ${dueLabel(i)}` : ""}` })) } : { heading: "", kind: "empty", text: "Nothing with a date has been entered yet." }], notes: [printed(env)] };
    } },
  { id: "berths", group: "Vessel", mod: "berths", title: "Berths and marina contracts", blurb: "Where she has been berthed, for how long and at what cost.", params: ["vessel"],
    build: ({ data, env, p }) => { const rows = sortBy(byVessel(data.berths, p), "from", -1); return { title: "Berths and marina contracts", period: periodText(env, p), sections: [tableOf(DEF.berths, rows, env, { keys: ["marina", "berth", "from", "to", "amountMinor", "contact", "phone"], total: totalMoney(env, rows) })], notes: [printed(env)] }; } },

  // ---- Voyages
  { id: "log", group: "Voyages", mod: "log", title: "Ship's log", blurb: "All passages in a period, with distance, engine hours and fuel.", params: ["vessel", "range"],
    build: ({ data, env, p }) => {
      const rows = sortBy(byVessel(data.passages, p).filter((r) => inRange(r.date, p)), "date");
      const s = fuelStats(rows);
      return { title: "Ship's log", period: periodText(env, p), sections: [
        tableOf(DEF.passages, rows, env, { keys: ["date", "from", "to", "depTime", "arrTime", "distanceNm", "engHours", "fuelL", "skipper"] }),
        { heading: "Totals", kind: "kv", rows: [["Passages", String(rows.length)], ["Distance", show({ k: "v", type: "num", unit: "dist" }, { v: s.nm }, env) || "0"], ["Engine hours", `${s.hours} h`], ["Fuel used", show({ k: "v", type: "num", unit: "vol" }, { v: s.litres }, env) || "0"]] },
      ], notes: [printed(env)] };
    } },
  { id: "passage", group: "Voyages", mod: "log", title: "Passage report", blurb: "One passage with its hourly log entries.", params: ["passage"],
    build: ({ data, env, p }) => {
      const r = one(data, "passages", p.passageId);
      if (!r) return need("Passage report", "a passage");
      const entries = sortBy(data.entries.filter((e) => e.passageId === r.id), "time");
      return { title: `Passage: ${DEF.passages.name(r)}`, period: `${vname(env, r.vesselId)}, ${fmtDate(env, r.date)}`, sections: [
        kvOf(DEF.passages, r, env, { keys: ["date", "from", "to", "depTime", "arrTime", "distanceNm", "engHours", "fuelL", "skipper", "crew", "weather"] }),
        entries.length ? { heading: "Log entries", kind: "table", columns: [{ key: "time", label: "Time" }, { key: "pos", label: "Position" }, { key: "course", label: "Course", num: true }, { key: "speed", label: "Speed (kn)", num: true }, { key: "wind", label: "Wind" }, { key: "baro", label: "Baro", num: true }, { key: "note", label: "Remarks" }],
          rows: entries.map((e) => ({ time: e.time ?? "", pos: [formatCoord(e.lat, true), formatCoord(e.lon, false)].filter(Boolean).join(" "), course: e.course ?? "", speed: e.speedKn ?? "", wind: e.wind ?? "", baro: e.baro ?? "", note: [e.sea, e.note].filter(Boolean).join(". ") })) } : { heading: "Log entries", kind: "empty", text: "No hourly entries for this passage." },
        r.notes ? text("Remarks", r.notes) : null,
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "floatplan", group: "Voyages", mod: "floatplans", title: "Float plan", blurb: "Leave this with someone ashore before you sail.", params: ["floatplan"],
    build: ({ data, env, p }) => {
      const r = one(data, "floatplans", p.floatplanId);
      if (!r) return need("Float plan", "a float plan");
      const v = env.refs.vessels.get(r.vesselId);
      return { title: "Float plan", period: `${vname(env, r.vesselId)}, ${fmtDate(env, r.date)}`, sections: [
        v ? kvOf(DEF.vessels, v, env, { keys: ["name", "type", "flag", "regNo", "mmsi", "callSign", "loaM"], heading: "Vessel" }) : null,
        kvOf(DEF.floatplans, r, env, { keys: ["date", "from", "to", "depTime", "eta", "overdue"], heading: "Trip" }),
        r.route ? text("Route and stops", r.route) : null,
        r.persons ? text("People on board", r.persons) : null,
        kvOf(DEF.floatplans, r, env, { keys: ["contactName", "contactPhone", "comms"], heading: "Contact and equipment" }),
        r.notes ? text("Notes", r.notes) : null,
      ].filter(Boolean), notes: ["If the vessel is not heard from by the time shown, call the coastguard or rescue service for the area and give them this sheet.", printed(env)] };
    } },
  { id: "crew-list", group: "Voyages", mod: "people", title: "Crew list", blurb: "Names, roles, nationality and document numbers for port formalities.", params: ["vessel1opt"],
    build: ({ data, env, p }) => { const rows = sortBy(data.people.filter((r) => r.kind !== "Guest"), "name"); return { title: "Crew list", period: p.vesselId ? vname(env, p.vesselId) : "", sections: [tableOf(DEF.people, rows, env, { keys: ["name", "role", "nationality", "born", "docNo", "docExpires"] }), sign(["Master", "Date"])], notes: [printed(env)] }; } },
  { id: "guest-list", group: "Voyages", mod: "people", title: "Guest list", blurb: "Guests on board with nationality and document numbers.", params: ["vessel1opt"],
    build: ({ data, env, p }) => { const rows = sortBy(data.people.filter((r) => r.kind === "Guest"), "name"); return { title: "Guest list", period: p.vesselId ? vname(env, p.vesselId) : "", sections: [tableOf(DEF.people, rows, env, { keys: ["name", "nationality", "born", "docNo", "docExpires", "emergency"] })], notes: [printed(env)] }; } },
  { id: "crew-certs", group: "Voyages", mod: "people", title: "Crew certificates", blurb: "Each crew member's certificate and medical expiry.", params: [],
    build: ({ data, env }) => ({ title: "Crew certificates", period: "", sections: [tableOf(DEF.people, sortBy(data.people.filter((r) => r.kind !== "Guest"), "name"), env, { keys: ["name", "role", "certName", "certExpires", "medicalExpires"], extra: [{ key: "_s", label: "Certificate status", value: (r) => DUE[expiryState(r.certExpires, env.today).state] }] })], notes: [printed(env)] }) },
  { id: "watches", group: "Voyages", mod: "watches", title: "Watch schedule", blurb: "Planned and actual watches for a period.", params: ["vessel", "range"],
    build: ({ data, env, p }) => ({ title: "Watch schedule", period: periodText(env, p), sections: [tableOf(DEF.watches, sortBy(byVessel(data.watches, p).filter((r) => inRange(r.date, p)), "date"), env, { keys: ["date", "person", "duty", "planFrom", "planTo", "actFrom", "actTo", "notes"] })], notes: [printed(env)] }) },
  { id: "checklist-blank", group: "Voyages", mod: "checklists", title: "Checklist, blank", blurb: "A checklist to tick by hand.", params: ["checklist"],
    build: ({ data, env, p }) => {
      const c = one(data, "checklists", p.checklistId);
      if (!c) return need("Checklist", "a checklist");
      const items = String(c.items ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
      return { title: c.name, period: c.kind || "", sections: [{ heading: "", kind: "table", columns: [{ key: "box", label: "Done" }, { key: "step", label: "Step" }], rows: items.map((s) => ({ box: "[   ]", step: s })) }, sign(["Done by", "Date and time"])], notes: [printed(env)] };
    } },
  { id: "checklist-done", group: "Voyages", mod: "checklists", title: "Checklist, completed", blurb: "A completed checklist with who did it and when.", params: ["run"],
    build: ({ data, env, p }) => {
      const r = one(data, "runs", p.runId);
      if (!r) return need("Completed checklist", "a completed checklist");
      const items = String(r.items ?? "").split("\n").map((s) => s.trim()).filter(Boolean);
      const done = new Set(String(r.done ?? "").split(",").filter(Boolean).map(Number));
      return { title: r.name, period: `${vname(env, r.vesselId)}, ${fmtDate(env, r.date)}`, sections: [
        { heading: `${done.size} of ${items.length} done`, kind: "table", columns: [{ key: "box", label: "Done" }, { key: "step", label: "Step" }], rows: items.map((s, i) => ({ box: done.has(i) ? "Yes" : "No", step: s })) },
        { heading: "", kind: "kv", rows: [["Done by", r.by || ""], ["Notes", r.notes || ""]].filter(([, v]) => v) },
      ].filter((s) => s.kind !== "kv" || s.rows.length), notes: [printed(env)] };
    } },

  // ---- Upkeep
  { id: "maintenance-plan", group: "Upkeep", mod: "maintenance", title: "Maintenance plan", blurb: "Every task with its interval and when it is next due.", params: ["vessel"],
    build: ({ data, env, p }) => {
      const rows = sortBy(byVessel(data.tasks, p), "name");
      return { title: "Maintenance plan", period: periodText(env, p), sections: [tableOf(DEF.tasks, rows, env, { keys: ["name", "system", "everyHours", "everyDays", "lastHours", "lastDate"], extra: [{ key: "_d", label: "Next due", value: (r) => taskRow(r, data, env).dueText }, { key: "_s", label: "Status", value: (r) => taskRow(r, data, env).status }] })], notes: [printed(env)] };
    } },
  { id: "maintenance-due", group: "Upkeep", mod: "maintenance", title: "Maintenance due and overdue", blurb: "Only what needs doing now or soon.", params: ["vessel"],
    build: ({ data, env, p }) => {
      const rows = byVessel(data.tasks, p).filter((t) => ["overdue", "soon"].includes(taskRow(t, data, env).due.state));
      return { title: "Maintenance due and overdue", period: periodText(env, p), sections: [tableOf(DEF.tasks, rows, env, { keys: ["name", "system", "parts"], extra: [{ key: "_d", label: "Due", value: (r) => taskRow(r, data, env).dueText }, { key: "_m", label: "Engine hours now", value: (r) => taskRow(r, data, env).meter }, { key: "_s", label: "Status", value: (r) => taskRow(r, data, env).status }], empty: "Nothing is due or overdue." })], notes: [printed(env)] };
    } },
  { id: "service-history", group: "Upkeep", mod: "maintenance", title: "Service history", blurb: "Work done in a period, with costs.", params: ["vessel", "range"],
    build: ({ data, env, p }) => { const rows = sortBy(byVessel(data.services, p).filter((r) => inRange(r.date, p)), "date"); return { title: "Service history", period: periodText(env, p), sections: [tableOf(DEF.services, rows, env, { keys: ["date", "title", "system", "vendor", "hoursAt", "partsUsed", "amountMinor"], total: totalMoney(env, rows) })], notes: [printed(env)] }; } },
  { id: "work-order", group: "Upkeep", mod: "maintenance", title: "Work order", blurb: "One job on one sheet, to hand to a yard or mechanic.", params: ["service"],
    build: ({ data, env, p }) => {
      const r = one(data, "services", p.serviceId);
      if (!r) return need("Work order", "a service record");
      const v = env.refs.vessels.get(r.vesselId);
      return { title: "Work order", period: `${vname(env, r.vesselId)}, ${fmtDate(env, r.date)}`, sections: [
        v ? kvOf(DEF.vessels, v, env, { keys: ["name", "type", "regNo", "homePort", "location"], heading: "Vessel" }) : null,
        kvOf(DEF.services, r, env, { keys: ["title", "system", "status", "vendor", "hoursAt", "partsUsed", "amountMinor", "invoiceNo"], heading: "Work" }),
        r.notes ? text("Instructions and notes", r.notes) : null,
        sign(["Requested by", "Accepted by", "Completed on"]),
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "defects", group: "Upkeep", mod: "defects", title: "Defects and jobs", blurb: "Open jobs by priority and due date.", params: ["vessel"],
    build: ({ data, env, p }) => {
      const rank = { High: 0, Medium: 1, Low: 2 };
      const all = byVessel(data.defects, p);
      const open = all.filter((r) => r.status !== "Done").sort((a, b) => (rank[a.priority] ?? 1) - (rank[b.priority] ?? 1) || String(a.due ?? "9").localeCompare(String(b.due ?? "9")));
      return { title: "Defects and jobs", period: periodText(env, p), sections: [tableOf(DEF.defects, open, env, { keys: ["title", "priority", "status", "found", "due", "assignee", "system"], heading: "Open", empty: "No open jobs." }), tableOf(DEF.defects, all.filter((r) => r.status === "Done"), env, { keys: ["title", "found", "assignee", "system"], heading: "Done", empty: "Nothing closed yet." })], notes: [printed(env)] };
    } },
  { id: "inventory", group: "Upkeep", mod: "spares", title: "Inventory by location", blurb: "Every spare, tool and supply, grouped by locker and bin.", params: ["vessel"],
    build: ({ data, env, p }) => {
      const rows = byVessel(data.spares, p);
      const places = [...new Set(rows.map((r) => r.location || "No location set"))].sort();
      return { title: "Inventory by location", period: periodText(env, p), sections: places.length ? places.map((pl) => tableOf(DEF.spares, sortBy(rows.filter((r) => (r.location || "No location set") === pl), "bin"), env, { keys: ["name", "partNo", "bin", "qty", "minQty", "category"], heading: pl })) : [{ heading: "", kind: "empty", text: "Nothing recorded." }], notes: [printed(env)] };
    } },
  { id: "reorder", group: "Upkeep", mod: "spares", title: "Reorder list", blurb: "Items below their minimum stock, with supplier and part number.", params: ["vessel"],
    build: ({ data, env, p }) => {
      const rows = byVessel(data.spares, p).filter((r) => typeof r.minQty === "number" && typeof r.qty === "number" && r.qty < r.minQty);
      return { title: "Reorder list", period: periodText(env, p), sections: [tableOf(DEF.spares, sortBy(rows, "name"), env, { keys: ["name", "partNo", "supplier", "qty", "minQty"], extra: [{ key: "_n", label: "To order", num: true, value: (r) => String(Math.round((r.minQty - r.qty) * 1000) / 1000) }], empty: "Nothing is below its minimum stock." })], notes: [printed(env)] };
    } },
  { id: "fuel", group: "Upkeep", mod: "fuel", title: "Fuel, water and consumption", blurb: "Fills in a period, who paid, and fuel burn from the log.", params: ["vessel", "range"],
    build: ({ data, env, p, isOn }) => {
      const rows = sortBy(byVessel(data.fuel, p).filter((r) => inRange(r.date, p)), "date");
      const s = fuelStats(byVessel(data.passages, p).filter((r) => inRange(r.date, p)));
      const paid = ["Owner", "APA", "Charterer"].map((who) => [`Paid by ${who === "APA" ? "the APA" : `the ${who.toLowerCase()}`}`, moneyOf(env, sumByCur(rows.filter((r) => (r.paidBy || "Owner") === who)))]);
      const u = env.units.vol === "gal" ? "gal" : "L";
      const k = env.units.vol === "gal" ? 0.264172 : 1;
      const d = env.units.dist;
      const dk = { nm: 1, km: 1.852, mi: 1.150779 }[d] ?? 1;
      return { title: "Fuel, water and consumption", period: periodText(env, p), sections: [
        tableOf(DEF.fuel, rows, env, { keys: ["date", "kind", "qtyL", "amountMinor", "place", "paidBy", "receipt"], total: totalMoney(env, rows) }),
        { heading: "Who paid", kind: "kv", rows: paid },
        !isOn("log") ? null : { heading: "Consumption from the ship's log", kind: "kv", rows: [["Fuel per engine hour", s.perHour === null ? "Not enough data" : `${Math.round(s.perHour * k * 100) / 100} ${u} per hour`], [`Fuel per ${d}`, s.perNm === null ? "Not enough data" : `${Math.round(((s.perNm * k) / dk) * 100) / 100} ${u} per ${d}`]] },
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "provisions", group: "Upkeep", mod: "provisions", title: "Shopping list", blurb: "Everything marked as needed, by category.", params: ["vessel"],
    build: ({ data, env, p }) => ({ title: "Shopping list", period: periodText(env, p), sections: [tableOf(DEF.provisions, sortBy(byVessel(data.provisions, p).filter((r) => r.needed), "category"), env, { keys: ["item", "category", "qty", "unit", "notes"], empty: "Nothing is on the shopping list." })], notes: [printed(env)] }) },
  { id: "stores", group: "Upkeep", mod: "provisions", title: "Stores on board", blurb: "The full provisions list with where each item is stowed.", params: ["vessel"],
    build: ({ data, env, p }) => ({ title: "Stores on board", period: periodText(env, p), sections: [tableOf(DEF.provisions, sortBy(byVessel(data.provisions, p), "category"), env, { keys: ["item", "category", "qty", "unit", "storedIn"] })], notes: [printed(env)] }) },
  { id: "project", group: "Upkeep", mod: "projects", title: "Yard project report", blurb: "Job list, budget and actual cost of a haul-out or refit.", params: ["project"],
    build: ({ data, env, p }) => {
      const r = one(data, "projects", p.projectId);
      if (!r) return need("Yard project report", "a project");
      const items = sortBy(data.projectItems.filter((i) => i.projectId === r.id), "title");
      return { title: `Yard project: ${r.name || "(no name)"}`, period: vname(env, r.vesselId), sections: [kvOf(DEF.projects, r, env, { keys: ["yard", "from", "to", "status", "amountMinor"] }), tableOf(DEF.projectItems, items, env, { heading: "Jobs", total: totalMoney(env, items, "Actual cost") }), r.notes ? text("Notes", r.notes) : null].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "vendors", group: "Upkeep", mod: "vendors", title: "Vendor directory", blurb: "Yards, mechanics and suppliers with contact details.", params: [],
    build: ({ data, env }) => ({ title: "Vendor directory", period: "", sections: [tableOf(DEF.vendors, sortBy(data.vendors, "name"), env, { keys: ["name", "trade", "contact", "phone", "email", "place"] })], notes: [printed(env)] }) },

  // ---- Charter
  { id: "bookings", group: "Charter", mod: "charter", title: "Bookings", blurb: "All bookings in a period with status and fee.", params: ["vessel", "range"], wholeYear: true,
    build: ({ data, env, p }) => {
      const rows = sortBy(byVessel(data.bookings, p).filter((r) => (!p.from || (r.to ?? "") >= p.from) && (!p.to || (r.from ?? "") <= p.to)), "from");
      return { title: "Bookings", period: periodText(env, p), sections: [tableOf(DEF.bookings, rows, env, { keys: ["title", "status", "from", "to", "clientId", "guestsN", "amountMinor"], extra: [{ key: "_n", label: "Nights", num: true, value: (r) => String(nights(r)) }], total: totalMoney(env, rows.filter((r) => r.status === "Confirmed" || r.status === "Completed"), "Confirmed and completed") })], notes: ["A charter is listed when any of its days falls in the period.", printed(env)] };
    } },
  { id: "quote", group: "Charter", mod: "charter", title: "Charter quote", blurb: "Dates, vessel, fee and planned itinerary, to send to a client.", params: ["booking"],
    build: ({ data, env, p }) => {
      const b = one(data, "bookings", p.bookingId);
      if (!b) return need("Charter quote", "a booking");
      const v = env.refs.vessels.get(b.vesselId);
      return { title: "Charter quote", period: `${DEF.bookings.name(b)}, ${vname(env, b.vesselId)}`, sections: [
        v ? kvOf(DEF.vessels, v, env, { keys: ["name", "type", "loaM", "berthsN", "flag"], heading: "Vessel" }) : null,
        { heading: "Charter", kind: "kv", rows: [["Embark", `${fmtDate(env, b.from)}${b.embarkPort ? `, ${b.embarkPort}` : ""}`], ["Disembark", `${fmtDate(env, b.to)}${b.disembarkPort ? `, ${b.disembarkPort}` : ""}`], ["Nights", String(nights(b))], ["Guests", b.guestsN ? String(b.guestsN) : ""], ["Charter fee", show(fieldOf(DEF.bookings, "amountMinor"), b, env)], ["Option held until", fmtDate(env, b.optionUntil)]].filter(([, x]) => x) },
        b.itinerary ? text("Planned itinerary", b.itinerary) : null,
      ].filter(Boolean), notes: ["This is a summary of the offer, not a charter agreement. Terms are set by the signed agreement.", printed(env)] };
    } },
  { id: "charter-file", group: "Charter", mod: "charter", title: "Charter file", blurb: "Everything about one charter: dates, payments, APA, preferences, handovers.", params: ["booking"],
    build: ({ data, env, p }) => {
      const b = one(data, "bookings", p.bookingId);
      if (!b) return need("Charter file", "a booking");
      const kids = (col) => data[col].filter((r) => r.bookingId === b.id);
      const fee = feeSummary(b, data.payments);
      const cur = (x) => env.i18n.formatCurrency(x, fee.cur || env.i18n.currency);
      return { title: `Charter file: ${DEF.bookings.name(b)}`, period: `${vname(env, b.vesselId)}, ${fmtDate(env, b.from)} to ${fmtDate(env, b.to)}`, sections: [
        kvOf(DEF.bookings, b, env, { keys: ["status", "from", "to", "clientId", "brokerId", "guestsN", "embarkPort", "disembarkPort", "captain", "crewN", "amountMinor", "commissionPct", "agreementSigned"] }),
        { heading: "Charter fee", kind: "kv", rows: [["Charter fee", cur(fee.fee)], ["Paid", cur(fee.paid)], ...(Object.keys(fee.other).length ? [["Paid in another currency (not deducted)", moneyOf(env, fee.other)]] : []), ["Balance due", cur(fee.due), true]] },
        tableOf(DEF.payments, sortBy(kids("payments"), "date"), env, { heading: "Payments", empty: "No payments recorded." }),
        tableOf(DEF.apa, sortBy(kids("apa"), "date"), env, { heading: "APA spending", total: totalMoney(env, kids("apa")), empty: "No APA spending recorded." }),
        tableOf(DEF.preferences, sortBy(kids("preferences"), "guest"), env, { heading: "Guest preferences", keys: ["guest", "diet", "allergies", "drinks", "occasion"], empty: "No preference sheets." }),
        tableOf(DEF.handovers, sortBy(kids("handovers"), "at"), env, { heading: "Handovers", keys: ["kind", "at", "fuelPct", "waterPct", "engHours", "inventoryOk", "damage"], empty: "No handover records." }),
        b.itinerary ? text("Planned itinerary", b.itinerary) : null,
        b.notes ? text("Notes", b.notes) : null,
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "apa-statement", group: "Charter", mod: "charter", title: "APA statement", blurb: "Advance received, every expense with its receipt number, balance to refund or collect.", params: ["booking"],
    build: ({ data, env, p }) => {
      const b = one(data, "bookings", p.bookingId);
      if (!b) return need("APA statement", "a booking");
      const s = apaSummary(b.id, data.payments, data.apa);
      const spend = sortBy(data.apa.filter((r) => r.bookingId === b.id), "date");
      const fuel = sortBy(data.fuel.filter((r) => r.bookingId === b.id && r.paidBy === "APA"), "date");
      return { title: "APA statement", period: `${DEF.bookings.name(b)}, ${vname(env, b.vesselId)}, ${fmtDate(env, b.from)} to ${fmtDate(env, b.to)}`, sections: [
        tableOf(DEF.payments, sortBy(data.payments.filter((r) => r.bookingId === b.id && (r.kind === "APA" || r.kind === "APA refund")), "date"), env, { heading: "Advance received and refunded", keys: ["date", "kind", "amountMinor", "method", "ref"], empty: "No APA payment recorded." }),
        tableOf(DEF.apa, spend, env, { heading: "Spending", total: totalMoney(env, spend, "Total spent"), empty: "No spending recorded." }),
        fuel.length ? tableOf(DEF.fuel, fuel, env, { heading: "Fuel stops paid from the APA (listed for reference, not included in the total above)", keys: ["date", "kind", "qtyL", "amountMinor", "place", "receipt"] }) : null,
        { heading: "Balance", kind: "kv", rows: [["Advance received", moneyOf(env, s.received)], ["Spent", moneyOf(env, s.spent)], ["Already refunded", moneyOf(env, s.refunded)], [balanceLabel(s.balance), moneyOf(env, Object.values(s.balance).some((x) => x > 0) && Object.values(s.balance).some((x) => x < 0) ? s.balance : absCur(s.balance)), true]] },
        sign(["Captain", "Charterer"]),
      ].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "preference", group: "Charter", mod: "charter", title: "Guest preference sheets", blurb: "Diet, allergies, drinks and activities for each guest of a charter.", params: ["booking"],
    build: ({ data, env, p }) => {
      const b = one(data, "bookings", p.bookingId);
      if (!b) return need("Guest preference sheets", "a booking");
      const rows = sortBy(data.preferences.filter((r) => r.bookingId === b.id), "guest");
      return { title: "Guest preference sheets", period: `${DEF.bookings.name(b)}, ${fmtDate(env, b.from)} to ${fmtDate(env, b.to)}`, sections: rows.length ? rows.map((r) => kvOf(DEF.preferences, r, env, { heading: r.guest })) : [{ heading: "", kind: "empty", text: "No preference sheets for this charter yet." }], notes: [printed(env)] };
    } },
  { id: "handover", group: "Charter", mod: "charter", title: "Check-in and check-out record", blurb: "Fuel, water, engine hours, inventory and damage, with signature lines.", params: ["booking"],
    build: ({ data, env, p }) => {
      const b = one(data, "bookings", p.bookingId);
      if (!b) return need("Check-in and check-out record", "a booking");
      const rows = sortBy(data.handovers.filter((r) => r.bookingId === b.id), "at");
      return { title: "Check-in and check-out record", period: `${DEF.bookings.name(b)}, ${vname(env, b.vesselId)}`, sections: [...(rows.length ? rows.map((r) => kvOf(DEF.handovers, r, env, { heading: [r.kind, show(fieldOf(DEF.handovers, "at"), r, env)].filter(Boolean).join(", ") || "Handover", keys: ["fuelPct", "waterPct", "engHours", "inventoryOk", "missing", "damage", "by", "guestName", "notes"] })) : [{ heading: "", kind: "empty", text: "No handover recorded for this charter yet." }]), sign(["For the vessel", "For the charterer", "Date and time"])], notes: [printed(env)] };
    } },
  { id: "crew-pay", group: "Charter", mod: "charter", title: "Crew pay and tips", blurb: "Payments to crew in a period, with a total per person.", params: ["range"],
    build: ({ data, env, p }) => {
      const rows = sortBy(data.crewpay.filter((r) => inRange(r.date, p)), "date");
      const people = [...new Set(rows.map((r) => r.person))];
      return { title: "Crew pay and tips", period: periodText(env, { ...p, vesselId: undefined }), sections: [tableOf(DEF.crewpay, rows, env, { total: totalMoney(env, rows) }), rows.length ? { heading: "Per person", kind: "kv", rows: people.map((id) => [DEF.people.name(env.refs.people.get(id) ?? {}) || "(removed)", moneyOf(env, sumByCur(rows.filter((r) => r.person === id)))]) } : null].filter(Boolean), notes: [printed(env)] };
    } },
  { id: "clients", group: "Charter", mod: "charter", title: "Clients and brokers", blurb: "Contact list with agreed commission.", params: [],
    build: ({ data, env }) => ({ title: "Clients and brokers", period: "", sections: [tableOf(DEF.clients, sortBy(data.clients, "name"), env, { keys: ["name", "kind", "phone", "email", "country", "commissionPct"] })], notes: [printed(env)] }) },
  { id: "season", group: "Charter", mod: "charter", title: "Charter season summary", blurb: "Per vessel: charters, nights and fee income in a period.", params: ["range"], wholeYear: true,
    build: ({ data, env, p }) => {
      // Charter, BINIS tarihinin dustugu doneme yazilir: yil sonunu asan charter iki yilda birden sayilmaz.
      const rows = data.bookings.filter((r) => (r.status === "Confirmed" || r.status === "Completed") && inRange(r.from, p));
      const ids = [...new Set(rows.map((r) => r.vesselId))];
      return { title: "Charter season summary", period: periodText(env, { ...p, vesselId: undefined }), sections: [ids.length ? { heading: "", kind: "table", columns: [{ key: "v", label: "Vessel" }, { key: "n", label: "Charters", num: true }, { key: "nights", label: "Nights", num: true }, { key: "guests", label: "Guests", num: true }, { key: "fee", label: "Charter fees", num: true }],
        rows: ids.map((id) => { const mine = rows.filter((r) => r.vesselId === id); return { v: vname(env, id), n: String(mine.length), nights: String(mine.reduce((a, r) => a + nights(r), 0)), guests: String(mine.reduce((a, r) => a + (r.guestsN ?? 0), 0)), fee: moneyOf(env, sumByCur(mine)) }; }), total: totalMoney(env, rows, "All vessels") } : { heading: "", kind: "empty", text: "No confirmed or completed charters in this period." }], notes: ["Each charter is counted once, in the period of its embarkation date.", printed(env)] };
    } },

  // ---- Office
  { id: "ledger", group: "Office", mod: "ledger", title: "Income and expenses", blurb: "Every entry in a period, with totals.", params: ["vessel", "range"], yearEnd: true,
    build: ({ data, env, p }) => {
      const rows = sortBy(byVessel(data.ledger, p).filter((r) => inRange(r.date, p)), "date");
      const s = ledgerSummary(rows);
      return { title: "Income and expenses", period: periodText(env, p), sections: [tableOf(DEF.ledger, rows, env, { keys: ["date", "kind", "category", "description", "vendor", "receipt", "amountMinor"] }), { heading: "Totals", kind: "kv", rows: [["Income", moneyOf(env, s.income)], ["Expenses", moneyOf(env, s.expense)], ["Net", moneyOf(env, s.net), true]] }], notes: ["Amounts in different currencies are totalled separately. No exchange rate is applied.", printed(env)] };
    } },
  { id: "annual-cost", group: "Office", mod: "ledger", title: "Annual cost of ownership", blurb: "A year's spending by category, against your budget.", params: ["vessel", "year"],
    build: ({ data, env, p, isOn }) => {
      const s = ledgerSummary(data.ledger, { year: p.year, vesselId: p.vesselId });
      const budget = isOn("budget") ? data.budget.filter((b) => String(b.year) === String(p.year) && (!p.vesselId || b.vesselId === p.vesselId)) : [];
      const keys = [...new Set([...Object.keys(s.byCategory), ...budget.map((b) => `${b.category}|${b.cur || ""}`)])].sort();
      const days = p.vesselId && isOn("log") ? new Set(data.passages.filter((r) => r.vesselId === p.vesselId && String(r.date ?? "").startsWith(String(p.year))).map((r) => r.date)).size : 0;
      return { title: `Annual cost of ownership, ${p.year}`, period: vname(env, p.vesselId), sections: [
        keys.length ? { heading: "", kind: "table", columns: [{ key: "c", label: "Category" }, { key: "spent", label: "Spent", num: true }, ...(isOn("budget") ? [{ key: "budget", label: "Budget", num: true }, { key: "diff", label: "Left in budget", num: true }] : [])],
          rows: keys.map((k) => { const [c, cur] = k.split("|"); const spent = s.byCategory[k] ?? 0; const b = budget.filter((x) => x.category === c && (x.cur || "") === cur).reduce((a, x) => a + (x.amountMinor ?? 0), 0); const f = (v) => env.i18n.formatCurrency(v, cur || env.i18n.currency); return { c, spent: f(spent), budget: b ? f(b) : "", diff: b ? f(b - spent) : "" }; }) } : { heading: "", kind: "empty", text: "No expenses or budget for this year." },
        { heading: "Totals", kind: "kv", rows: [["Income", moneyOf(env, s.income)], ["Expenses", moneyOf(env, s.expense)], ["Net", moneyOf(env, s.net), true], ...(days ? [["Days under way (from the log)", String(days)]] : [])] },
      ], notes: ["Amounts in different currencies are totalled separately. No exchange rate is applied.", printed(env)] };
    } },
  { id: "history-file", group: "Office", mod: "vessels", title: "Vessel history file", blurb: "The full record for a buyer or surveyor: particulars, equipment, documents, maintenance and service history.", params: ["vessel1"],
    build: ({ data, env, p, isOn }) => {
      const v = one(data, "vessels", p.vesselId);
      if (!v) return need("Vessel history file", "a vessel");
      const q = { vesselId: v.id };
      const s = fuelStats(data.passages.filter((r) => r.vesselId === v.id));
      const svc = sortBy(byVessel(data.services, q), "date");
      return { title: "Vessel history file", period: DEF.vessels.name(v), sections: [
        kvOf(DEF.vessels, v, env, { keys: ["name", "type", "flag", "homePort", "regNo", "hin", "builder", "model", "year", "loaM", "beamM", "draftM"], heading: "Particulars" }),
        isOn("maintenance") || isOn("log") ? { heading: "Use", kind: "kv", rows: [...(isOn("maintenance") ? data.meters.filter((m) => m.vesselId === v.id).map((m) => [m.name, `${meterHours(m, data.passages)} h`]) : []), ...(isOn("log") ? [["Passages logged", String(data.passages.filter((r) => r.vesselId === v.id).length)], ["Distance logged", show({ k: "v", type: "num", unit: "dist" }, { v: s.nm }, env) || "0"]] : [])] } : null,
        isOn("equipment") ? tableOf(DEF.equipment, sortBy(byVessel(data.equipment, q), "system"), env, { heading: "Equipment", keys: ["name", "system", "maker", "model", "serial", "installed"] }) : null,
        isOn("documents") ? tableOf(DEF.documents, sortBy(byVessel(data.documents, q), "kind"), env, { heading: "Documents", keys: ["name", "kind", "number", "issuer", "expires"] }) : null,
        isOn("maintenance") ? tableOf(DEF.tasks, sortBy(byVessel(data.tasks, q), "name"), env, { heading: "Maintenance plan", keys: ["name", "system", "everyHours", "everyDays", "lastHours", "lastDate"] }) : null,
        isOn("maintenance") ? tableOf(DEF.services, svc, env, { heading: "Service history", keys: ["date", "title", "system", "vendor", "hoursAt", "amountMinor"], total: totalMoney(env, svc) }) : null,
        isOn("projects") ? tableOf(DEF.projects, sortBy(byVessel(data.projects, q), "from"), env, { heading: "Yard projects", keys: ["name", "yard", "from", "to", "status"] }) : null,
      ].filter(Boolean), notes: ["This file lists the records kept in Yacht Office by the owner or crew. It is not a survey.", printed(env)] };
    } },
];

export const REPORT = Object.fromEntries(REPORTS.map((r) => [r.id, r]));
export const REPORT_GROUPS = ["Vessel", "Voyages", "Upkeep", "Charter", "Office"];

/** Genel liste ciktisi (her liste ekranindaki Yazdir dugmesi).
 *  Genel "Total" YOK: gelir ile gider, farkli yillar, iadeler ya da adetle carpilmamis birim fiyatlar tek toplamda birlestirilemez.
 *  Dogru toplamlar ilgili raporlardadir (gelir-gider, APA dokumu, charter dosyasi). */
export function listDoc(def, rows, env, { parentName = "", vesselName = "" } = {}) {
  const keys = [...new Set([...def.cols, ...def.fields.filter((x) => x.type !== "long").map((x) => x.k)])].slice(0, 8);
  return { title: parentName ? `${def.nav}: ${parentName}` : def.nav, period: vesselName, sections: [tableOf(def, rows, env, { keys })], notes: [printed(env)] };
}
/** Tek kayit ciktisi (ayrinti sayfasindaki Yazdir dugmesi): alanlar + alt listeler. */
export function recordDoc(def, rec, env, data, isOn = () => true) {
  return { title: def.name(rec) || def.one, period: def.vessel ? vname(env, rec.vesselId) : "", sections: [kvOf(def, rec, env), ...(def.children ?? []).filter((c) => isOn(DEF[c].mod)).map((c) => tableOf(DEF[c], data[c].filter((x) => x[DEF[c].parent.k] === rec.id), env, { heading: DEF[c].nav }))], notes: [printed(env)] };
}
