// Tanima ozel davranislar: ek sutunlar, satir eylemleri, dogrulama, liste basligi, ayrinti ozeti.
// Motor (eo/engine.js) bunlari tanim kimligine gore cagirir. Dongusel icermeyi onlemek icin motor islevleri calisma aninda `api` ile gelir.
import { h } from "../core/ui.js";
import { DEF } from "./defs.js";
import { addDays, expiryState, fromIso, isIso, meterHours, nights, occupies, sameDates, shiftHours, sumByCur, sumTimesQty, taskDue, toIso, wineStats, wineWindow } from "./logic.js";
import { icon } from "./icons.js";

let api = null; // { openForm, removeRecord, chip, dueText }
export const bindEngine = (engine) => { api = engine; };

const money = (env, byCur) => {
  const parts = Object.entries(byCur).filter(([, v]) => v !== 0).map(([c, v]) => env.i18n.formatCurrency(v, c || env.i18n.currency));
  return parts.length ? parts.join(" + ") : env.i18n.formatCurrency(0, Object.keys(byCur).find(Boolean) || env.i18n.currency); // sifir bakiye kaydin kendi para biriminde
};
export const moneyText = money;
const stat = (label, value, tone = "") => h("div", { class: `stat ${tone}`.trim() }, h("span", { class: "stat-label", text: label }), h("b", { class: "stat-value", translate: "no", text: value }));
const mineOf = (ctx) => (r) => !ctx.prefs.propertyId || r.propertyId === ctx.prefs.propertyId;
const datesOk = (v, label = "The end date is before the start date.") => (isIso(v.from) && isIso(v.to) && v.to < v.from ? { errors: { to: label } } : null);

/** Bir bakim gorevinin durumu ve aciklamasi. */
export function taskStatus(task, data, today) {
  const meter = data.meters.find((m) => m.id === task.meterId);
  const hoursNow = meter ? meterHours(meter) : null;
  const due = taskDue(task, hoursNow, today);
  const parts = [];
  if (due.hoursLeft !== null) parts.push(due.hoursLeft < 0 ? `${Math.abs(due.hoursLeft)} h overdue` : `${due.hoursLeft} h left`);
  if (due.daysLeft !== null) parts.push(api.dueText(due.daysLeft));
  return { ...due, hoursNow, text: parts.join(", ") || "Set an interval and when it was last done" };
}

/** Bir tarih alaninin durum rozeti (bos tarih -> bos hucre). */
const dateChip = (date, today, okText = "Up to date") => {
  const st = expiryState(date, today);
  return st.state === "none" ? "" : api.chip(st.state, st.state === "ok" ? okText : undefined);
};
const worst = (dates, today) => {
  const rank = { overdue: 0, soon: 1, ok: 2, none: 3 };
  return dates.map((d) => expiryState(d, today).state).sort((a, b) => rank[a] - rank[b])[0] ?? "none";
};

let calMonth = ""; // takvimde gosterilen ay ("YYYY-MM"); oturum boyunca hatirlanir
const STAY_CLASS = { Planned: "enquiry", Confirmed: "confirmed", "In residence": "option", Completed: "completed" };

export const HOOKS = {
  properties: {
    emptyTitle: "Add your first property",
    emptyText: "Start with the property's name. You can fill in the rest later.",
    afterSave: async (rec, { ctx, editing, data }) => {
      if (!editing && (!ctx.prefs.propertyId || data.properties.length === 0)) ctx.setPrefs({ propertyId: rec.id });
    },
    actions: (r, { ctx }) => (ctx.prefs.propertyId === r.id ? [] : [{ label: "Make active", run: () => { ctx.setPrefs({ propertyId: r.id }); ctx.refresh(); } }]),
    cols: ({ ctx }) => [{ label: "Active", render: (r) => (ctx.prefs.propertyId === r.id ? api.chip("ok", "Active property") : "") }],
  },

  tasks: {
    emptyText: "Add a task with its interval in days, in run hours, or both.",
    cols: ({ data, env }) => [{ label: "Next due", render: (r) => { const s = taskStatus(r, data, env.today); return h("span", { class: "cell-due" }, api.chip(s.state), " ", h("span", { text: s.state === "unset" ? "" : s.text })); } }],
    actions: (r, { data, env, ctx, reload }) => [{
      label: "Mark done",
      run: async () => {
        const s = taskStatus(r, data, env.today);
        const saved = await api.openForm(ctx, DEF.services, null, { title: "Mark done", preset: { propertyId: r.propertyId, title: r.name, system: r.system, date: env.today, status: "Done", vendor: r.vendor, hoursAt: s.hoursNow ?? undefined, partsUsed: r.parts } });
        if (!saved) return;
        // Aralik yalniz is gercekten bittiyse yeniden baslar; gecmis tarihli kayit son yapilma tarihini geri almaz.
        if (saved.status && saved.status !== "Done") { ctx.notify("Saved as a service record. The task restarts when that record is marked Done and you choose Mark done again.", "info"); reload(); return; }
        try {
          const later = !isIso(r.lastDate) || saved.date >= r.lastDate;
          if (later) await ctx.store.update("tasks", r.id, { lastDate: saved.date, lastHours: typeof saved.hoursAt === "number" ? saved.hoursAt : s.hoursNow ?? r.lastHours ?? null });
        } catch (e) { ctx.fail(e); }
        reload();
      },
    }],
    header: async ({ data, env, ctx, reload }) => {
      const meters = data.meters.filter(mineOf(ctx));
      const card = (m) => h("div", { class: "meter" },
        h("span", { class: "stat-label", translate: "no", text: m.name }),
        h("b", { class: "stat-value", translate: "no", text: `${env.i18n.formatNumber(meterHours(m), { maximumFractionDigits: 1 })} h` }),
        h("span", { class: "muted", text: `Read ${env.i18n.formatDate(m.asOf) || "not dated"}` }),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn btn-small", text: "New reading", on: { click: async () => { if (await api.openForm(ctx, DEF.meters, m, { title: "New hour meter reading", override: { hours: null, asOf: env.today } })) reload(); } } }),
          h("button", { type: "button", class: "btn btn-small btn-quiet-danger", text: "Delete", on: { click: async () => { if (await api.removeRecord(ctx, DEF.meters, m)) reload(); } } })));
      return h("div", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: "Run hours" }), h("button", { type: "button", class: "btn btn-small", on: { click: async () => { if (await api.openForm(ctx, DEF.meters, null, { preset: { asOf: env.today } })) reload(); } } }, icon("plus", { size: 16 }), " Add hour meter")),
        meters.length
          ? h("div", { class: "meters" }, meters.map(card))
          : h("p", { class: "muted", text: "Optional. Add a meter for equipment serviced by running hours, such as a standby generator or a pool pump. Most household tasks only need an interval in days." }));
    },
  },

  services: { emptyText: "Record each visit and repair. Mark done on a maintenance task adds a record here for you." },

  supplies: {
    cols: () => [{ label: "Stock", render: (r) => (typeof r.minQty === "number" && typeof r.qty === "number" && r.qty < r.minQty ? api.chip("overdue", "Reorder") : typeof r.minQty === "number" ? api.chip("ok", "In stock") : "") }],
    actions: (r, { ctx, reload }) => [
      { label: "Use 1", run: async () => { try { await ctx.store.update("supplies", r.id, { qty: Math.max(0, Math.round(((r.qty ?? 0) - 1) * 1000) / 1000) }); reload(); } catch (e) { ctx.fail(e); } } },
      { label: "Add 1", run: async () => { try { await ctx.store.update("supplies", r.id, { qty: Math.round(((r.qty ?? 0) + 1) * 1000) / 1000 }); reload(); } catch (e) { ctx.fail(e); } } },
    ],
  },

  wine: {
    validate: (v) => (typeof v.drinkFrom === "number" && typeof v.drinkTo === "number" && v.drinkTo < v.drinkFrom ? { errors: { drinkTo: "The Drink by year is before the Drink from year." } } : null),
    emptyText: "Add each wine with its bin and bottle count. Open a bottle with one tap and the count follows.",
    cols: ({ env }) => {
      const year = Number(env.today.slice(0, 4));
      return [
        { label: "Window", render: (r) => { const w = wineWindow(r, year); return w === "ready" ? api.chip("ok", "Ready to drink") : w === "hold" ? api.chip("none", "Hold") : w === "past" ? api.chip("soon", "Past its window") : ""; } },
        { label: "Stock", render: (r) => (typeof r.minQty === "number" && typeof r.qty === "number" && r.qty < r.minQty ? api.chip("overdue", "Reorder") : "") },
      ];
    },
    actions: (r, { ctx, reload }) => [
      { label: "Use 1 bottle", run: async () => { try { await ctx.store.update("wine", r.id, { qty: Math.max(0, Math.round(((r.qty ?? 0) - 1) * 1000) / 1000) }); reload(); } catch (e) { ctx.fail(e); } } },
      { label: "Add 1", run: async () => { try { await ctx.store.update("wine", r.id, { qty: Math.round(((r.qty ?? 0) + 1) * 1000) / 1000 }); reload(); } catch (e) { ctx.fail(e); } } },
    ],
    header: async ({ data, env, ctx }) => {
      const rows = data.wine.filter(mineOf(ctx));
      if (!rows.length) return null;
      const s = wineStats(rows, Number(env.today.slice(0, 4)));
      return h("div", { class: "stats" },
        stat("Wines", String(s.labels)),
        stat("Bottles", env.i18n.formatNumber(s.bottles, { maximumFractionDigits: 1 })),
        stat("Ready to drink", env.i18n.formatNumber(s.ready, { maximumFractionDigits: 1 })),
        stat("Past their window", env.i18n.formatNumber(s.past, { maximumFractionDigits: 1 }), s.past ? "warn" : ""),
        stat("Cellar cost", money(env, sumTimesQty(rows, "amountMinor", "qty"))));
    },
  },

  valuables: {
    emptyText: "Add each piece with its location and insured value. The schedule of valuables report totals them by category.",
    cols: ({ env }) => [{ label: "Appraisal", render: (r) => dateChip(r.appraisalDue, env.today, "Up to date") }],
    header: async ({ data, env, ctx }) => {
      const rows = data.valuables.filter(mineOf(ctx));
      if (!rows.length) return null;
      const noValue = rows.filter((r) => !Number.isInteger(r.insuredMinor)).length;
      const away = rows.filter((r) => r.onLoan).length;
      return h("div", { class: "stats" },
        stat("Pieces", String(rows.length)),
        stat("Insured value", money(env, sumByCur(rows, "insuredMinor"))),
        stat("Purchase cost", money(env, sumByCur(rows, "costMinor"))),
        stat("No insured value yet", String(noValue), noValue ? "warn" : ""),
        away ? stat("On loan or away", String(away)) : null);
    },
  },

  contents: {
    emptyText: "Walk each room and add what is in it. The home inventory report prints it room by room.",
    header: async ({ data, env, ctx }) => {
      const rows = data.contents.filter(mineOf(ctx));
      if (!rows.length) return null;
      return h("div", { class: "stats" },
        stat("Items", String(rows.length)),
        stat("Replacement value", money(env, sumTimesQty(rows, "replaceMinor", "qty"))),
        stat("Purchase cost", money(env, sumTimesQty(rows, "costMinor", "qty"))));
    },
  },

  vehicles: {
    emptyText: "Add each vehicle with its registration, insurance and service dates. Anything close to its date shows on the Overview.",
    cols: ({ env }) => [{ label: "Dates", render: (r) => { const st = worst([r.regExpires, r.insExpires, r.serviceDue], env.today); return st === "none" ? "" : api.chip(st, st === "ok" ? "Up to date" : undefined); } }],
  },

  keys: {
    emptyText: "Add each key, fob and remote, and who holds it.",
    // Teslim edilmis ama geri alinmamis anahtar, kimde oldugu silinmis olsa da DISARIDADIR (kisi kaydi silinince alan bosalir).
    cols: () => [{ label: "Status", render: (r) => (r.returned ? api.chip("none", "Returned") : r.holder || r.holderOther ? api.chip("ok", "Out") : r.issued ? api.chip("soon", "Out, holder not recorded") : api.chip("none", "In the key safe")) }],
    actions: (r, { ctx, env, reload }) => (r.returned || !(r.holder || r.holderOther || r.issued) ? [] : [{ label: "Mark returned", run: async () => { try { await ctx.store.update("keys", r.id, { returned: env.today }); reload(); } catch (e) { ctx.fail(e); } } }]),
    validate: (v) => (isIso(v.issued) && isIso(v.returned) && v.returned < v.issued ? { errors: { returned: "The return date is before the hand-over date." } } : null),
  },

  utilities: { emptyText: "Add each account with its provider and renewal date. Do not store passwords here." },

  people: {
    emptyText: "Add staff, family and regular guests. Certificates and permits close to expiry show on the Overview.",
    cols: ({ env }) => [{ label: "Credentials", render: (r) => { const st = worst([r.certExpires, r.checkDate, r.visaExpires], env.today); return st === "none" ? "" : api.chip(st, st === "ok" ? "Up to date" : undefined); } }],
  },

  shifts: {
    emptyText: "Plan who is on duty. Enter the actual times afterwards to compare planned and actual hours.",
    cols: () => [{ label: "Hours", render: (r) => { const a = shiftHours(r.actFrom, r.actTo); const p = shiftHours(r.planFrom, r.planTo); return a !== null ? `${a} h worked` : p !== null ? `${p} h planned` : ""; } }],
  },

  vendors: {
    emptyText: "Add the trades and suppliers you rely on. Mark the ones to call in an emergency and they print on the emergency sheet.",
  },

  manual: { emptyText: "Write down how the family likes things done, one instruction at a time. The house manual report prints them by section." },

  projects: {
    validate: (v) => datesOk(v),
    detail: async (rec, { data, env }) => {
      const items = data.projectItems.filter((i) => i.projectId === rec.id);
      const actual = sumByCur(items);
      const done = items.filter((i) => i.done).length;
      const sameCur = Number.isInteger(rec.amountMinor) ? (actual[rec.cur || ""] ?? 0) : null;
      return h("div", { class: "stats" },
        stat("Budget", Number.isInteger(rec.amountMinor) ? env.i18n.formatCurrency(rec.amountMinor, rec.cur || env.i18n.currency) : "Not set"),
        stat("Spent so far", money(env, actual)),
        sameCur !== null ? stat("Left in budget", env.i18n.formatCurrency(rec.amountMinor - sameCur, rec.cur || env.i18n.currency), rec.amountMinor - sameCur < 0 ? "bad" : "") : null,
        stat("Jobs done", `${done} of ${items.length}`));
    },
  },

  stays: {
    emptyText: "Add a family arrival, a guest stay or an event. Open it to build the preparation list and the preference sheets.",
    validate: (v, { data, rec }) => {
      const bad = datesOk(v, "The departure date is before the arrival date.");
      if (bad) return bad;
      const clash = sameDates({ ...v, id: rec?.id ?? "new" }, data.stays);
      if (clash.length) return { warn: `"${DEF.stays.name(clash[0])}"${clash.length > 1 ? ` and ${clash.length - 1} more` : ""} ${clash.length > 1 ? "are" : "is"} at the same property on these dates.` };
      return null;
    },
    cols: ({ data }) => [
      { label: "Nights", render: (r) => (nights(r) ? String(nights(r)) : isIso(r.from) && r.from === r.to ? "Same day" : "") },
      { label: "Preparation", render: (r) => { const t = data.stayTasks.filter((x) => x.stayId === r.id); if (!t.length) return ""; const d = t.filter((x) => x.done).length; return api.chip(d === t.length ? "ok" : "soon", `${d} of ${t.length} ready`); } },
    ],
    header: async ({ data, env, ctx, reload }) => {
      const month = calMonth || env.today.slice(0, 7);
      const first = fromIso(`${month}-01`);
      const sunday = env.i18n.locale === "en-US"; // ABD takvimi pazarla baslar; digerleri pazartesi
      const start = addDays(`${month}-01`, -(sunday ? first.getDay() : (first.getDay() + 6) % 7));
      const list = data.stays.filter((b) => mineOf(ctx)(b) && b.status !== "Canceled" && isIso(b.from) && isIso(b.to));
      const step = (n) => { const d = new Date(first.getFullYear(), first.getMonth() + n, 1); calMonth = toIso(d).slice(0, 7); reload(); };
      const cells = [];
      for (let i = 0; i < 42; i++) {
        const day = addDays(start, i);
        if (i >= 35 && day.slice(0, 7) !== month) break;
        const here = list.filter((b) => occupies(b, day));
        cells.push(h("div", { class: `cal-day${day.slice(0, 7) !== month ? " out" : ""}${day === env.today ? " today" : ""}` },
          h("span", { class: "cal-num", text: String(Number(day.slice(8))) }),
          here.slice(0, 3).map((b) => h("button", { type: "button", class: `cal-bar cal-${STAY_CLASS[b.status] ?? "enquiry"}`, translate: "no", title: DEF.stays.name(b), text: b.from === day || i % 7 === 0 ? DEF.stays.name(b) : "\u00A0", on: { click: () => ctx.go(`#/r/stays/${b.id}`) } })),
          here.length > 3 ? h("span", { class: "muted", text: `+${here.length - 3}` }) : null));
      }
      const title = new Intl.DateTimeFormat(env.i18n.locale, { month: "long", year: "numeric" }).format(first);
      return h("div", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: title }),
          h("div", { class: "row" }, h("button", { type: "button", class: "btn btn-small", text: "Previous", on: { click: () => step(-1) } }), h("button", { type: "button", class: "btn btn-small", text: "This month", on: { click: () => { calMonth = ""; reload(); } } }), h("button", { type: "button", class: "btn btn-small", text: "Next", on: { click: () => step(1) } }))),
        h("div", { class: "cal", role: "group", "aria-label": `Arrivals and events in ${title}` }, (sunday ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]).map((d) => h("span", { class: "cal-head", text: d })), cells),
        h("div", { class: "legend" }, h("span", {}, h("i", { class: "cal-confirmed" }), "Confirmed"), h("span", {}, h("i", { class: "cal-option" }), "In residence"), h("span", {}, h("i", { class: "cal-enquiry" }), "Planned"), h("span", {}, h("i", { class: "cal-completed" }), "Completed")));
    },
    detail: async (rec, { data, env, ctx }) => {
      const tasks = data.stayTasks.filter((t) => t.stayId === rec.id);
      const ready = tasks.filter((t) => t.done).length;
      const prefs = data.preferences.filter((p) => p.stayId === rec.id).length;
      const spent = ctx.isOn("ledger") ? sumByCur(data.ledger.filter((l) => l.stayId === rec.id && l.kind === "Expense")) : {};
      const clash = sameDates(rec, data.stays);
      return h("div", {},
        clash.length ? h("div", { class: "banner", role: "status", text: `"${DEF.stays.name(clash[0])}"${clash.length > 1 ? ` and ${clash.length - 1} more` : ""} ${clash.length > 1 ? "are" : "is"} at the same property on these dates.` }) : null,
        h("div", { class: "stats" },
          stat("Nights", nights(rec) ? String(nights(rec)) : "Same day"),
          stat("People", rec.guestsN ? String(rec.guestsN) : "Not set"),
          stat("Preparation", tasks.length ? `${ready} of ${tasks.length} ready` : "No tasks yet", tasks.length && ready < tasks.length ? "warn" : ""),
          stat("Preference sheets", rec.guestsN ? `${prefs} of ${rec.guestsN}` : String(prefs)),
          Number.isInteger(rec.budgetMinor) ? stat("Budget", env.i18n.formatCurrency(rec.budgetMinor, rec.cur || env.i18n.currency)) : null,
          Object.keys(spent).length ? stat("Spent (household expenses)", money(env, spent)) : null));
    },
  },

  documents: {
    validate: (v) => (isIso(v.issued) && isIso(v.expires) && v.expires < v.issued ? { errors: { expires: "The expiry date is before the issue date." } } : null),
    emptyText: "Add each policy and document with its expiry or renewal date. Anything close to its date shows on the Overview.",
  },
  safety: { emptyText: "Add each item with its expiry or next test date. Anything close to its date shows on the Overview." },
  rooms: { emptyText: "Add each room. Paint colors, bulbs and filter sizes recorded here are on hand the next time something needs replacing." },
  equipment: { emptyText: "Add each system and appliance with its serial number and warranty date." },
  defects: { emptyText: "Report what needs fixing. Open jobs with a due date show on the Overview." },
  ledger: { emptyText: "Record each expense with its category. The annual cost report compares the year with your budget." },
  staffpay: { emptyText: "Keep a simple log of what was paid to whom. This is a record only; it does not calculate payroll or tax." },
};
