// Overview: mulkun durumu tek bakista. Ev hazirligi, siradaki gelis, bugunku ev durumu, dikkat gerektirenler, takvim ve para.
import { h } from "../core/ui.js";
import { DEF } from "./defs.js";
import { loadAll, openForm, chip, STATE_TEXT } from "./engine.js";
import { icon, ring } from "./icons.js";
import { addDays, daysBetween, holdsDates, ledgerSummary, nights, occupies, readiness, shiftHours, sumByCur, sumTimesQty } from "./logic.js";
import { dueItems, dueLabel, moneyOf } from "./reports.js";
import { show } from "./fmt.js";
import { loadSample } from "./screen-misc.js";

const AREA = { maintenance: "Maintenance", safety: "Safety", documents: "Documents", staff: "Staff credentials" };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function bridgeScreen(container, ctx) {
  const draw = async () => {
    const { data, env } = await loadAll(ctx);
    const { i18n } = ctx;
    if (!data.properties.length) {
      container.replaceChildren(h("section", { class: "screen" }, h("div", { class: "card welcome" },
        h("div", {},
          h("h1", { text: "Welcome home" }),
          h("p", { class: "sub", text: "Estate Office keeps a property's maintenance, staff, guests, documents, art and valuables, wine and running costs in one place, on this device. Start with your property, or load sample data to look around first." }),
          h("div", { class: "row" }, h("button", { type: "button", class: "btn btn-primary", on: { click: async () => { if (await openForm(ctx, DEF.properties, null)) ctx.refresh(); } } }, icon("plus", { size: 18 }), " Add your property"),
            h("button", { type: "button", class: "btn", text: "Load sample data", on: { click: async () => { if (await loadSample(ctx)) ctx.refresh(); } } }))),
        h("ul", {},
          h("li", { text: "Private by design. Your records stay on this device and are not sent to us." }),
          h("li", { text: "One payment, no subscription, no per-user fee. Back up your records and export lists to CSV." }),
          h("li", { text: "Lists and reports print on Letter or A4, from a computer or a phone." }),
          h("li", { text: "A record-keeping tool. It does not control devices, give advice or value your property." })))));
      return;
    }
    const property = data.properties.find((v) => v.id === ctx.prefs.propertyId) ?? data.properties[0];
    const on = ctx.isOn;
    const mine = (r) => r.propertyId === property.id;
    const items = dueItems(data, env, { propertyId: property.id, isOn: on });
    const states = (bucket) => items.filter((i) => i.bucket === bucket).map((i) => i.state);
    const ready = readiness({ maintenance: states("maintenance"), safety: states("safety"), documents: states("documents"), staff: states("staff") });

    // ---- Ev hazirligi
    const dial = h("div", { class: "dial" },
      ring(ready.score, { label: ready.score === null ? "House readiness not tracked yet" : `House readiness ${ready.score} percent` }),
      h("div", { class: "dial-num" }, h("b", { translate: "no", text: ready.score === null ? "\u2013" : `${ready.score}%` }), h("span", { text: ready.score === null ? "Nothing tracked yet" : "House readiness" })),
      h("div", { class: "chips" }, Object.entries(AREA).filter(([k]) => ready.areas[k] !== "none").map(([k, label]) => chip(ready.areas[k], label))),
      ready.score === null ? h("p", { class: "muted", text: "Add policies, safety equipment and maintenance tasks to see what is up to date." }) : null);

    // ---- Siradaki gelis ya da siradaki is
    let middle;
    const upcoming = on("stays") ? data.stays.filter((b) => mine(b) && holdsDates(b) && b.status !== "Completed" && (b.to ?? "") >= env.today).sort((a, b) => String(a.from).localeCompare(String(b.from)))[0] : null;
    if (upcoming) {
      const inDays = daysBetween(env.today, upcoming.from);
      const tasks = data.stayTasks.filter((t) => t.stayId === upcoming.id);
      const done = tasks.filter((t) => t.done).length;
      const prefs = data.preferences.filter((p) => p.stayId === upcoming.id).length;
      const lead = env.refs.people.get(upcoming.lead);
      const line = [`${i18n.formatDate(upcoming.from)} to ${i18n.formatDate(upcoming.to)}`, nights(upcoming) ? plural(nights(upcoming), "night") : "Same day", upcoming.rooms].filter(Boolean).join(". ");
      const isEvent = upcoming.kind === "Dinner or reception" || upcoming.kind === "Event";
      middle = h("div", { class: "next" },
        h("p", { class: "cap", text: inDays > 0 ? `Next ${isEvent ? "event" : "arrival"}, in ${plural(inDays, "day")}` : inDays === 0 ? (isEvent ? "Event today" : "Arriving today") : "In residence now" }),
        h("b", { translate: "no", text: `${DEF.stays.name(upcoming)}${upcoming.guestsN ? `, ${plural(upcoming.guestsN, "person", "people")}` : ""}` }),
        h("p", { translate: "no", text: `${line}.${lead && on("people") ? ` Staff lead ${DEF.people.name(lead)}.` : ""}` }),
        h("div", { class: "chips" },
          chip(upcoming.status === "Planned" ? "soon" : "ok", upcoming.status),
          tasks.length ? chip(done === tasks.length ? "ok" : "soon", `Preparation ${done} of ${tasks.length} ready`) : chip("none", "No preparation list yet"),
          upcoming.guestsN ? chip(prefs >= upcoming.guestsN ? "ok" : "soon", `Preference sheets ${prefs} of ${upcoming.guestsN}`) : null,
          upcoming.arrTime ? chip("none", `Arrives ${upcoming.arrTime}`) : null),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn btn-primary", text: "Open details", on: { click: () => ctx.go(`#/r/stays/${upcoming.id}`) } }),
          h("button", { type: "button", class: "btn", text: "Print arrival brief", on: { click: () => ctx.go(`#/reports/arrival-brief/${upcoming.id}`) } })));
    } else {
      const next = items.find((i) => i.state !== "ok");
      middle = h("div", { class: "next" },
        // Hic kayit yokken "her sey yolunda" denmez: izlenen bir sey yoktur.
        h("p", { class: "cap", text: next ? "First thing to deal with" : items.length ? "All clear" : "No dates tracked yet" }),
        h("b", { translate: "no", text: next ? next.name : items.length ? "Nothing is due soon or overdue" : "Add your first dates" }),
        h("p", { text: next ? `${next.detail}. ${STATE_TEXT[next.state]}${dueLabel(next) ? `: ${dueLabel(next)}` : ""}.` : items.length ? "Based on the dates and intervals you have entered." : "Add policies, safety equipment and maintenance tasks to see what is due." }),
        h("div", { class: "row" },
          on("stays") ? h("button", { type: "button", class: "btn btn-primary", text: "Plan an arrival", on: { click: async () => { if (await openForm(ctx, DEF.stays, null, { preset: { from: env.today, to: env.today } })) draw(); } } }) : null,
          h("button", { type: "button", class: "btn", text: "See due dates", on: { click: () => ctx.go("#/due") } })));
    }

    // ---- Evin bugunku durumu
    const today = on("shifts") ? data.shifts.filter((s) => mine(s) && s.date === env.today && s.duty !== "Day off" && s.duty !== "Leave") : [];
    const dutyIds = [...new Set(today.map((s) => s.person).filter(Boolean))];
    const onDuty = on("people") ? dutyIds.map((id) => DEF.people.name(env.refs.people.get(id) ?? {})).filter(Boolean) : [];
    const openJobs = on("defects") ? data.defects.filter((r) => mine(r) && r.status !== "Done").length : 0;
    const keysOut = on("keys") ? data.keys.filter((k) => mine(k) && !k.returned && (k.holder || k.holderOther || k.issued)).length : 0;
    const statusForm = { ...DEF.properties, one: "status", fields: DEF.properties.fields.filter((x) => x.k === "status") };
    const fact = (value, label) => h("div", {}, h("b", { translate: "no", text: value }), h("span", { text: label }));
    const right = h("div", {},
      h("p", { class: "cap", text: "The house today" }),
      h("div", { class: "house-status" }, chip(property.status === "Vacant" || property.status === "Closed for the season" ? "none" : "ok", property.status || "Status not set")),
      h("div", { class: "hrs" },
        on("shifts") ? fact(String(dutyIds.length), "staff on duty") : null,
        on("defects") ? fact(String(openJobs), openJobs === 1 ? "open job" : "open jobs") : null,
        on("keys") ? fact(String(keysOut), keysOut === 1 ? "key out" : "keys out") : null),
      onDuty.length ? h("p", { class: "muted", translate: "no", text: onDuty.slice(0, 5).join(", ") + (onDuty.length > 5 ? ` and ${onDuty.length - 5} more` : "") }) : null,
      [property.city, property.country].filter(Boolean).length ? h("p", { class: "muted", translate: "no", text: [property.city, property.country].filter(Boolean).join(", ") }) : null,
      h("div", { class: "row" },
        h("button", { type: "button", class: "btn btn-small", text: "Change status", on: { click: async () => { if (await openForm(ctx, statusForm, property, { title: "Change the house status" })) draw(); } } }),
        h("button", { type: "button", class: "btn btn-small", text: "Emergency sheet", on: { click: () => ctx.go(`#/reports/emergency/${property.id}`) } })));

    // ---- Dikkat gerektirenler
    const urgent = items.filter((i) => i.state !== "ok");
    const extra = [];
    if (on("supplies")) { const low = data.supplies.filter((s) => mine(s) && typeof s.minQty === "number" && typeof s.qty === "number" && s.qty < s.minQty).length; if (low) extra.push({ state: "soon", name: `${low} ${low === 1 ? "supply is" : "supplies are"} below minimum stock`, detail: "Supplies and stock", when: "Reorder", route: `#/reports/reorder/${property.id}` }); }
    if (on("wine")) { const low = data.wine.filter((s) => mine(s) && typeof s.minQty === "number" && typeof s.qty === "number" && s.qty < s.minQty).length; if (low) extra.push({ state: "soon", name: `${low} ${low === 1 ? "wine is" : "wines are"} below the reorder level`, detail: "Wine cellar", when: "Reorder", route: on("supplies") ? `#/reports/reorder/${property.id}` : "#/l/wine" }); }
    if (on("ledger")) { const wait = data.ledger.filter((l) => mine(l) && l.kind === "Expense" && !l.approved).length; if (wait) extra.push({ state: "soon", name: `${plural(wait, "expense")} awaiting approval`, detail: "Household expenses", when: "Review", route: `#/reports/approvals/${property.id}` }); }
    const rows = [...urgent.map((i) => ({ state: i.state, name: i.name, detail: i.detail, when: dueLabel(i) || STATE_TEXT[i.state], route: i.route })), ...extra].sort((a, b) => (a.state === "overdue" ? 0 : 1) - (b.state === "overdue" ? 0 : 1));
    const attention = h("section", { class: "card" },
      h("div", { class: "card-head" }, h("h2", { text: "Needs attention" }), rows.length > 6 && ctx.prefs.propertyId ? h("a", { href: "#/due", text: `See all ${rows.length}` }) : h("a", { href: "#/due", text: "Due dates" })),
      rows.length ? h("ul", { class: "att" }, rows.slice(0, 6).map((r) => h("li", { class: r.state }, h("a", { href: r.route }, h("i"), h("div", {}, h("b", { translate: "no", text: r.name }), h("span", { translate: "no", text: r.detail })), h("em", { text: r.when })))))
        : h("p", { class: "muted", text: items.length ? "All clear. Nothing is due or overdue." : "Nothing tracked yet. Add policies, safety equipment and maintenance tasks, and anything close to its date will show here." }));

    // ---- Takvim + para
    const year = env.today.slice(0, 4);
    const led = on("ledger") ? ledgerSummary(data.ledger, { year, propertyId: property.id }) : null;
    const budget = on("budget") ? sumByCur(data.budget.filter((b) => mine(b) && String(b.year) === year)) : null;
    const moneyBox = led ? h("div", { class: "money" },
      h("div", {}, h("small", { text: `Spent, ${year}` }), h("b", { translate: "no", text: moneyOf(env, led.expense) })),
      budget && Object.keys(budget).length ? h("div", {}, h("small", { text: `Budget, ${year}` }), h("b", { translate: "no", text: moneyOf(env, budget) })) : null,
      Object.keys(led.income).length ? h("div", {}, h("small", { text: `Income, ${year}` }), h("b", { translate: "no", text: moneyOf(env, led.income) })) : null) : null;
    let side = null;
    if (on("stays")) {
      const days = [...Array(14).keys()].map((n) => addDays(env.today, n));
      const list = data.stays.filter((b) => mine(b) && b.status !== "Canceled" && b.from && b.to);
      // Same classes and words as the Arrivals calendar, so a mark never means two things.
      const cls = (day) => {
        const on = list.filter((x) => occupies(x, day)).map((x) => x.status);
        return !on.length ? "" : on.includes("In residence") ? "cal-option" : on.some((s) => s !== "Planned") ? "cal-confirmed" : "cal-enquiry";
      };
      side = h("section", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: "Next 14 days" }), h("a", { href: "#/l/stays", text: "Open the calendar" })),
        h("div", { class: "strip", role: "img", "aria-label": `${days.filter((d) => cls(d)).length} of the next 14 days have a stay or an event` }, days.map((d) => h("span", { text: new Intl.DateTimeFormat(i18n.locale, { weekday: "narrow" }).format(new Date(`${d}T12:00:00`)) })), days.map((d) => h("div", { class: cls(d) }))),
        h("div", { class: "legend" }, h("span", {}, h("i", { class: "cal-confirmed" }), "Confirmed"), h("span", {}, h("i", { class: "cal-option" }), "In residence"), h("span", {}, h("i", { class: "cal-enquiry" }), "Planned"), h("span", {}, h("i"), "Quiet")),
        moneyBox);
    } else if (led) {
      side = h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: `Running costs, ${year}` }), h("a", { href: `#/reports/annual-cost/${property.id}`, text: "Annual cost report" })), moneyBox);
    }

    // ---- Koleksiyon ozeti
    let assets = null;
    const vals = on("valuables") ? data.valuables.filter(mine) : [];
    const wines = on("wine") ? data.wine.filter(mine) : [];
    const cont = on("contents") ? data.contents.filter(mine) : [];
    if (vals.length || wines.length || cont.length) {
      const bottles = wines.reduce((a, w) => a + (typeof w.qty === "number" ? w.qty : 0), 0);
      assets = h("section", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: "Collections" }), on("valuables") ? h("a", { href: `#/reports/insurance-schedule/${property.id}`, text: "Schedule of valuables" }) : null),
        h("div", { class: "money" },
          on("valuables") ? h("div", {}, h("small", { text: `${plural(vals.length, "piece")}, insured value` }), h("b", { translate: "no", text: moneyOf(env, sumByCur(vals, "insuredMinor")) })) : null,
          on("wine") ? h("div", {}, h("small", { text: "Bottles in the cellar" }), h("b", { translate: "no", text: i18n.formatNumber(bottles, { maximumFractionDigits: 1 }) })) : null,
          on("contents") ? h("div", {}, h("small", { text: "Contents, replacement value" }), h("b", { translate: "no", text: moneyOf(env, sumTimesQty(cont, "replaceMinor", "qty")) })) : null));
    }

    // ---- Son servis kayitlari
    let log = null;
    if (on("maintenance")) {
      const last = data.services.filter((r) => mine(r) && (!r.status || r.status === "Done")).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
      const f = (k) => DEF.services.fields.find((x) => x.k === k);
      log = h("section", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: "Latest work done" }), h("a", { href: "#/l/services", text: "Open service history" })),
        last.length ? h("div", { class: "table-wrap plain" }, h("table", { class: "data-table" }, h("caption", { text: "Latest work done" }),
          h("thead", {}, h("tr", {}, ["Date", "Work done", "System", "Done by", "Cost"].map((t, n) => h("th", { scope: "col", class: n === 4 ? "num" : "", text: t })))),
          h("tbody", {}, last.map((p) => h("tr", {},
            h("td", { class: "fixed", "data-label": "Date", translate: "no", text: i18n.formatDate(p.date) }),
            h("td", { "data-label": "Work done", translate: "no", text: DEF.services.name(p) }),
            ...["system", "vendor"].map((k) => { const t = show(f(k), p, env); return h("td", { class: t ? "" : "cell-empty", "data-label": f(k).label, translate: "no", text: t }); }),
            (() => { const t = show(f("amountMinor"), p, env); return h("td", { class: `num${t ? "" : " cell-empty"}`, "data-label": "Cost", translate: "no", text: t }); })())))))
          : h("p", { class: "muted", text: "No work recorded yet." }));
    }

    const quick = h("div", { class: "quick" },
      on("defects") ? h("button", { type: "button", class: "btn", on: { click: async () => { if (await openForm(ctx, DEF.defects, null, { preset: { found: env.today }, title: "Report a repair or job" })) draw(); } } }, icon("alert", { size: 18 }), " Report a repair") : null,
      on("ledger") ? h("button", { type: "button", class: "btn", on: { click: async () => { if (await openForm(ctx, DEF.ledger, null, { preset: { date: env.today }, title: "Add an expense" })) draw(); } } }, icon("coin", { size: 18 }), " Add an expense") : null,
      on("stays") ? h("button", { type: "button", class: "btn", on: { click: async () => { if (await openForm(ctx, DEF.stays, null, { preset: { from: env.today, to: env.today } })) draw(); } } }, icon("cal", { size: 18 }), " Plan an arrival") : null,
      on("maintenance") ? h("button", { type: "button", class: "btn", on: { click: async () => { if (await openForm(ctx, DEF.services, null, { preset: { date: env.today } })) draw(); } } }, icon("clipboard", { size: 18 }), " Record work done") : null,
      on("checklists") ? h("button", { type: "button", class: "btn", on: { click: () => ctx.go("#/checklists") } }, icon("check", { size: 18 }), " Run a checklist") : null);

    const dateLine = new Intl.DateTimeFormat(i18n.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${env.today}T12:00:00`));
    const hoursToday = today.reduce((a, s) => a + (shiftHours(s.planFrom, s.planTo) ?? 0), 0);
    container.replaceChildren(h("section", { class: "screen" },
      h("div", { class: "screen-head" }, h("div", {}, h("h1", { text: "Overview" }), h("p", { class: "sub" }, `${dateLine}. `, h("span", { translate: "no", text: DEF.properties.name(property) }), ctx.prefs.propertyId ? "." : " (first property; pick one at the top to change).", hoursToday ? ` ${Math.round(hoursToday * 10) / 10} staff hours planned today.` : ""))),
      h("div", { class: "bridge" }, dial, middle, right),
      quick,
      side ? h("div", { class: "grid-2" }, attention, side) : attention,
      assets,
      log));
  };
  ctx.onExternalChange(draw);
  await draw();
}
