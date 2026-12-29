// Tanima ozel davranislar: ek sutunlar, satir eylemleri, dogrulama, liste basligi, ayrinti ozeti.
// Motor (yo/engine.js) bunlari tanim kimligine gore cagirir. Dongusel icermeyi onlemek icin motor islevleri calisma aninda `api` ile gelir.
import { h } from "../core/ui.js";
import { DEF } from "./defs.js";
import { apaSummary, feeSummary, findConflicts, isIso, meterHours, nights, occupies, sumByCur, taskDue, toIso, fromIso, addDays } from "./logic.js";
import { icon } from "./icons.js";

let api = null; // { openForm, removeRecord, chip, dueText }
export const bindEngine = (engine) => { api = engine; };

const money = (env, byCur) => {
  const parts = Object.entries(byCur).filter(([, v]) => v !== 0).map(([c, v]) => env.i18n.formatCurrency(v, c || env.i18n.currency));
  return parts.length ? parts.join(" + ") : env.i18n.formatCurrency(0, Object.keys(byCur).find(Boolean) || env.i18n.currency); // sifir bakiye kaydin kendi para biriminde
};
export const moneyText = money;
const stat = (label, value, tone = "") => h("div", { class: `stat ${tone}`.trim() }, h("span", { class: "stat-label", text: label }), h("b", { class: "stat-value", translate: "no", text: value }));

/** Bir bakim gorevinin durumu ve aciklamasi. */
export function taskStatus(task, data, today) {
  const meter = data.meters.find((m) => m.id === task.meterId);
  const hoursNow = meter ? meterHours(meter, data.passages) : null;
  const due = taskDue(task, hoursNow, today);
  const parts = [];
  if (due.hoursLeft !== null) parts.push(due.hoursLeft < 0 ? `${Math.abs(due.hoursLeft)} h overdue` : `${due.hoursLeft} h left`);
  if (due.daysLeft !== null) parts.push(api.dueText(due.daysLeft));
  return { ...due, hoursNow, text: parts.join(", ") || "Set an interval and when it was last done" };
}

let calMonth = ""; // rezervasyon takviminde gosterilen ay ("YYYY-MM"); oturum boyunca hatirlanir

export const HOOKS = {
  vessels: {
    emptyTitle: "Add your first vessel",
    emptyText: "Start with the vessel's name. You can fill in the rest later.",
    afterSave: async (rec, { ctx, editing, data }) => {
      if (!editing && (!ctx.prefs.vesselId || data.vessels.length === 0)) ctx.setPrefs({ vesselId: rec.id });
    },
    actions: (r, { ctx }) => (ctx.prefs.vesselId === r.id ? [] : [{ label: "Make active", run: () => { ctx.setPrefs({ vesselId: r.id }); ctx.refresh(); } }]),
    cols: ({ ctx }) => [{ label: "Active", render: (r) => (ctx.prefs.vesselId === r.id ? api.chip("ok", "Active vessel") : "") }],
  },

  tasks: {
    emptyText: "Add a task with its interval in engine hours, in days, or both.",
    cols: ({ data, env }) => [{ label: "Next due", render: (r) => { const s = taskStatus(r, data, env.today); return h("span", { class: "cell-due" }, api.chip(s.state), " ", h("span", { text: s.state === "unset" ? "" : s.text })); } }],
    actions: (r, { data, env, ctx, reload }) => [{
      label: "Mark done",
      run: async () => {
        const s = taskStatus(r, data, env.today);
        const saved = await api.openForm(ctx, DEF.services, null, { title: "Mark done", preset: { vesselId: r.vesselId, title: r.name, system: r.system, date: env.today, status: "Done", hoursAt: s.hoursNow ?? undefined, partsUsed: r.parts } });
        if (!saved) return;
        try {
          await ctx.store.update("tasks", r.id, { lastDate: saved.date, lastHours: typeof saved.hoursAt === "number" ? saved.hoursAt : s.hoursNow ?? r.lastHours ?? null });
        } catch (e) { ctx.fail(e); }
        reload();
      },
    }],
    header: async ({ data, env, ctx, reload }) => {
      const meters = data.meters.filter((m) => !ctx.prefs.vesselId || m.vesselId === ctx.prefs.vesselId);
      const card = (m) => h("div", { class: "meter" },
        h("span", { class: "stat-label", translate: "no", text: m.name }),
        h("b", { class: "stat-value", translate: "no", text: `${env.i18n.formatNumber(meterHours(m, data.passages), { maximumFractionDigits: 1 })} h` }),
        h("span", { class: "muted", text: `Read ${env.i18n.formatDate(m.asOf) || "not dated"}` }),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn btn-small", text: "New reading", on: { click: async () => { if (await api.openForm(ctx, DEF.meters, m, { title: "New hours reading", override: { hours: null, asOf: env.today } })) reload(); } } }),
          h("button", { type: "button", class: "btn btn-small btn-quiet-danger", text: "Delete", on: { click: async () => { if (await api.removeRecord(ctx, DEF.meters, m)) reload(); } } })));
      return h("div", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: "Engine hours" }), h("button", { type: "button", class: "btn btn-small", on: { click: async () => { if (await api.openForm(ctx, DEF.meters, null, { preset: { asOf: env.today } })) reload(); } } }, icon("plus", { size: 16 }), " Add hours meter")),
        meters.length
          ? h("div", { class: "meters" }, meters.map(card))
          : h("p", { class: "muted", text: "Add an hours meter for each engine and generator. Hours you log on passages are added to the last reading, so tasks due by engine hours stay up to date." }));
    },
  },

  spares: {
    cols: () => [{ label: "Stock", render: (r) => (typeof r.minQty === "number" && typeof r.qty === "number" && r.qty < r.minQty ? api.chip("overdue", "Reorder") : typeof r.minQty === "number" ? api.chip("ok", "In stock") : "") }],
    actions: (r, { ctx, reload }) => [
      { label: "Use 1", run: async () => { try { await ctx.store.update("spares", r.id, { qty: Math.max(0, Math.round(((r.qty ?? 0) - 1) * 1000) / 1000) }); reload(); } catch (e) { ctx.fail(e); } } },
      { label: "Add 1", run: async () => { try { await ctx.store.update("spares", r.id, { qty: Math.round(((r.qty ?? 0) + 1) * 1000) / 1000 }); reload(); } catch (e) { ctx.fail(e); } } },
    ],
  },

  provisions: {
    actions: (r, { ctx, reload }) => [{ label: r.needed ? "Bought" : "Add to list", run: async () => { try { await ctx.store.update("provisions", r.id, { needed: !r.needed }); reload(); } catch (e) { ctx.fail(e); } } }],
  },

  berths: { validate: (v) => (isIso(v.from) && isIso(v.to) && v.to < v.from ? { errors: { to: "The end date is before the start date." } } : null) },
  projects: {
    validate: (v) => (isIso(v.from) && isIso(v.to) && v.to < v.from ? { errors: { to: "The end date is before the start date." } } : null),
    detail: async (rec, { data, env }) => {
      const items = data.projectItems.filter((i) => i.projectId === rec.id);
      const actual = sumByCur(items);
      const done = items.filter((i) => i.done).length;
      return h("div", { class: "stats" },
        stat("Budget", Number.isInteger(rec.amountMinor) ? env.i18n.formatCurrency(rec.amountMinor, rec.cur || env.i18n.currency) : "Not set"),
        stat("Spent so far", money(env, actual)),
        stat("Jobs done", `${done} of ${items.length}`));
    },
  },

  bookings: {
    emptyText: "Add an enquiry, an option or a confirmed charter. Overlapping dates on the same vessel are flagged.",
    validate: (v, { data, rec }) => {
      if (isIso(v.from) && isIso(v.to) && v.to < v.from) return { errors: { to: "Disembark is before embark." } };
      const probe = { ...v, id: rec?.id ?? "new" };
      const clash = findConflicts(probe, data.bookings);
      if (clash.length) return { warn: `These dates overlap with "${DEF.bookings.name(clash[0])}"${clash.length > 1 ? ` and ${clash.length - 1} more` : ""} on the same vessel.` };
      return null;
    },
    cols: ({ data }) => [
      { label: "Nights", render: (r) => (nights(r) ? String(nights(r)) : isIso(r.from) && r.from === r.to ? "Day charter" : "") },
      { label: "Check", render: (r) => (findConflicts(r, data.bookings).length ? api.chip("overdue", "Overlaps") : "") },
    ],
    header: async ({ data, env, ctx, reload }) => {
      const month = calMonth || env.today.slice(0, 7);
      const first = fromIso(`${month}-01`);
      const start = addDays(`${month}-01`, -((first.getDay() + 6) % 7)); // pazartesi
      const list = data.bookings.filter((b) => (!ctx.prefs.vesselId || b.vesselId === ctx.prefs.vesselId) && b.status !== "Cancelled" && isIso(b.from) && isIso(b.to));
      const step = (n) => { const d = new Date(first.getFullYear(), first.getMonth() + n, 1); calMonth = toIso(d).slice(0, 7); reload(); };
      const cells = [];
      for (let i = 0; i < 42; i++) {
        const day = addDays(start, i);
        if (i >= 35 && day.slice(0, 7) !== month) break;
        const here = list.filter((b) => occupies(b, day));
        cells.push(h("div", { class: `cal-day${day.slice(0, 7) !== month ? " out" : ""}${day === env.today ? " today" : ""}` },
          h("span", { class: "cal-num", text: String(Number(day.slice(8))) }),
          here.slice(0, 3).map((b) => h("button", { type: "button", class: `cal-bar cal-${b.status.toLowerCase()}`, translate: "no", title: DEF.bookings.name(b), text: b.from === day || i % 7 === 0 ? DEF.bookings.name(b) : "\u00A0", on: { click: () => ctx.go(`#/r/bookings/${b.id}`) } })),
          here.length > 3 ? h("span", { class: "muted", text: `+${here.length - 3}` }) : null));
      }
      const title = new Intl.DateTimeFormat(env.i18n.locale, { month: "long", year: "numeric" }).format(first);
      return h("div", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: title }),
          h("div", { class: "row" }, h("button", { type: "button", class: "btn btn-small", text: "Previous", on: { click: () => step(-1) } }), h("button", { type: "button", class: "btn btn-small", text: "This month", on: { click: () => { calMonth = ""; reload(); } } }), h("button", { type: "button", class: "btn btn-small", text: "Next", on: { click: () => step(1) } }))),
        h("div", { class: "cal", role: "group", "aria-label": `Bookings in ${title}` }, ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => h("span", { class: "cal-head", text: d })), cells),
        h("div", { class: "legend" }, h("span", {}, h("i", { class: "cal-confirmed" }), "Confirmed"), h("span", {}, h("i", { class: "cal-option" }), "Option"), h("span", {}, h("i", { class: "cal-enquiry" }), "Enquiry"), h("span", {}, h("i", { class: "cal-completed" }), "Completed")));
    },
    detail: async (rec, { data, env }) => {
      const fee = feeSummary(rec, data.payments);
      const apa = apaSummary(rec.id, data.payments, data.apa);
      const cur = (v) => env.i18n.formatCurrency(v, fee.cur || env.i18n.currency);
      const clash = findConflicts(rec, data.bookings);
      const commission = Number.isInteger(rec.amountMinor) && typeof rec.commissionPct === "number" ? Math.round((rec.amountMinor * Math.round(rec.commissionPct * 1000)) / 100000) /* yuzde binde bire cevrilir: 15.00 x %2.3 = 0.35 (kayan nokta 0.34 verirdi) */ : null;
      return h("div", {},
        clash.length ? h("div", { class: "banner banner-error", role: "alert", text: `These dates overlap with "${DEF.bookings.name(clash[0])}" on the same vessel.` }) : null,
        h("div", { class: "stats" },
          stat("Nights", nights(rec) ? String(nights(rec)) : "Day charter"),
          stat("Charter fee", cur(fee.fee)),
          stat("Paid", cur(fee.paid)),
          stat("Balance due", cur(fee.due), fee.due > 0 ? "warn" : ""),
          Object.keys(fee.other).length ? stat("Paid in another currency (not deducted)", money(env, fee.other), "warn") : null,
          commission !== null ? stat("Commission", cur(commission)) : null,
          stat("APA received", money(env, apa.received)),
          stat("APA spent", money(env, apa.spent)),
          stat("APA balance", money(env, apa.balance), Object.values(apa.balance).some((v) => v < 0) ? "bad" : "")));
    },
  },

  floatplans: { emptyText: "Write the plan, print it, and leave it with someone ashore." },
  passages: { emptyText: "Log each passage. Engine hours you enter here are added to the hours meter you pick." },
  documents: { emptyText: "Add each document with its expiry date. Anything close to expiry shows on the Bridge." },
  safety: { emptyText: "Add each item with its expiry or next service date. Anything close to expiry shows on the Bridge." },
};
