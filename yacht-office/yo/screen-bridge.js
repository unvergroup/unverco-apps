// Kopru: tekne durumu tek bakista. Denize hazirlik, siradaki charter, depolar ve motor saatleri, dikkat gerektirenler.
import { h } from "../core/ui.js";
import { DEF } from "./defs.js";
import { loadAll, openForm, chip, STATE_TEXT } from "./engine.js";
import { icon, ring } from "./icons.js";
import { addDays, daysBetween, expiryState, feeSummary, holdsDates, ledgerSummary, meterHours, nights, occupies, readiness, tankStates, apaSummary } from "./logic.js";
import { dueItems, dueLabel, moneyOf } from "./reports.js";
import { show } from "./fmt.js";
import { loadSample } from "./screen-misc.js";

const TANK_FIELDS = ["fuelPct", "waterPct", "holdPct", "location"];
const AREA = { maintenance: "Maintenance", safety: "Safety", documents: "Documents", tanks: "Tanks" };

export async function bridgeScreen(container, ctx) {
  const draw = async () => {
    const { data, env } = await loadAll(ctx);
    const { i18n } = ctx;
    if (!data.vessels.length) {
      container.replaceChildren(h("section", { class: "screen" }, h("div", { class: "card welcome" },
        h("div", {},
          h("h1", { text: "Welcome aboard" }),
          h("p", { class: "sub", text: "Yacht Office keeps the vessel's log, maintenance, documents, crew and charters in one place, on this device. Start with your vessel, or load sample data to look around first." }),
          h("div", { class: "row", }, h("button", { type: "button", class: "btn btn-primary", on: { click: async () => { if (await openForm(ctx, DEF.vessels, null)) ctx.refresh(); } } }, icon("plus", { size: 18 }), " Add your vessel"),
            h("button", { type: "button", class: "btn", text: "Load sample data", on: { click: async () => { if (await loadSample(ctx)) ctx.refresh(); } } }))),
        h("ul", {},
          h("li", { text: "Works offline. Your records stay on this device and are not sent to us." }),
          h("li", { text: "One payment, no subscription. Back up, export and print everything." }),
          h("li", { text: "Every list and report prints on A4 or Letter, from a computer or a phone." }),
          h("li", { text: "A record-keeping tool. It does not navigate, track or forecast." })))));
      return;
    }
    const vessel = data.vessels.find((v) => v.id === ctx.prefs.vesselId) ?? data.vessels[0];
    const on = ctx.isOn;
    const mine = (r) => r.vesselId === vessel.id;
    const items = dueItems(data, env, { vesselId: vessel.id, isOn: on });
    const states = (area) => items.filter((i) => i.area === area).map((i) => i.state);
    const ready = readiness({ maintenance: states("Maintenance"), safety: states("Safety"), documents: states("Documents"), tanks: on("fuel") ? tankStates(vessel) : [] });

    // ---- Denize hazirlik
    const dial = h("div", { class: "dial" },
      ring(ready.score, { label: ready.score === null ? "Readiness not tracked yet" : `Readiness ${ready.score} percent` }),
      h("div", { class: "dial-num" }, h("b", { translate: "no", text: ready.score === null ? "\u2013" : `${ready.score}%` }), h("span", { text: ready.score === null ? "Nothing tracked yet" : "Readiness" })),
      h("div", { class: "chips" }, Object.entries(AREA).filter(([k]) => ready.areas[k] !== "none").map(([k, label]) => chip(ready.areas[k], label))),
      ready.score === null ? h("p", { class: "muted", text: "Add documents, safety equipment and maintenance tasks to see how ready she is." }) : null);

    // ---- Siradaki charter ya da siradaki is
    let middle;
    const upcoming = on("charter") ? data.bookings.filter((b) => mine(b) && holdsDates(b) && b.status !== "Completed" && (b.to ?? "") >= env.today).sort((a, b) => String(a.from).localeCompare(String(b.from)))[0] : null;
    if (upcoming) {
      const inDays = daysBetween(env.today, upcoming.from);
      const fee = feeSummary(upcoming, data.payments);
      const apa = apaSummary(upcoming.id, data.payments, data.apa);
      const prefs = data.preferences.filter((p) => p.bookingId === upcoming.id).length;
      const captain = env.refs.people.get(upcoming.captain);
      const line = [`${i18n.formatDate(upcoming.from)} to ${i18n.formatDate(upcoming.to)}`, [upcoming.embarkPort, upcoming.disembarkPort].filter(Boolean).join(" to "), nights(upcoming) ? `${nights(upcoming)} ${nights(upcoming) === 1 ? "night" : "nights"}` : "Day charter"].filter(Boolean).join(". ");
      middle = h("div", { class: "next" },
        h("p", { class: "cap", text: inDays > 0 ? `Next charter, in ${inDays} ${inDays === 1 ? "day" : "days"}` : inDays === 0 ? "Charter starts today" : "Charter under way" }),
        h("b", { translate: "no", text: `${DEF.bookings.name(upcoming)}${upcoming.guestsN ? `, ${upcoming.guestsN} ${upcoming.guestsN === 1 ? "guest" : "guests"}` : ""}` }),
        h("p", { translate: "no", text: `${line}.${captain && on("people") ? ` Captain ${DEF.people.name(captain)}.` : ""}` }),
        h("div", { class: "chips" },
          chip(upcoming.status === "Confirmed" ? "ok" : "soon", upcoming.status),
          chip(upcoming.agreementSigned ? "ok" : "soon", upcoming.agreementSigned ? "Agreement signed" : "Agreement not signed"),
          fee.fee ? chip(fee.due <= 0 ? "ok" : "soon", fee.due <= 0 ? "Fee paid" : `Balance due ${i18n.formatCurrency(fee.due, fee.cur || i18n.currency)}`) : null,
          Object.keys(apa.received).length ? chip("ok", `APA received ${moneyOf(env, apa.received)}`) : chip("none", "No APA received"),
          upcoming.guestsN ? chip(prefs >= upcoming.guestsN ? "ok" : "soon", `Preference sheets ${prefs} of ${upcoming.guestsN}`) : null),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn btn-primary", text: "Open booking", on: { click: () => ctx.go(`#/r/bookings/${upcoming.id}`) } }),
          on("people") ? h("button", { type: "button", class: "btn", text: "Print guest list", on: { click: () => ctx.go("#/reports/guest-list") } }) : null));
    } else {
      const next = items.find((i) => i.state !== "ok");
      middle = h("div", { class: "next" },
        // Hic kayit yokken "her sey yolunda" denmez: izlenen bir sey yoktur.
        h("p", { class: "cap", text: next ? "First thing to deal with" : items.length ? "All clear" : "No dates tracked yet" }),
        h("b", { translate: "no", text: next ? next.name : items.length ? "Nothing is due soon or overdue" : "Add your first dates" }),
        h("p", { text: next ? `${next.detail}. ${STATE_TEXT[next.state]}${dueLabel(next) ? `: ${dueLabel(next)}` : ""}.` : items.length ? "Based on the dates and intervals you have entered." : (ready.score === null ? "" : "The readiness figure counts only the tank levels so far. ") + "Add documents, safety equipment and maintenance tasks to see what is due." }),
        h("div", { class: "row" },
          on("log") ? h("button", { type: "button", class: "btn btn-primary", text: "Log a passage", on: { click: async () => { if (await openForm(ctx, DEF.passages, null, { preset: { date: env.today } })) draw(); } } }) : null,
          h("button", { type: "button", class: "btn", text: "See due dates", on: { click: () => ctx.go("#/due") } })));
    }

    // ---- Depolar ve motor saatleri
    const tank = (label, v) => { const fill = h("i"); fill.style.height = `${typeof v === "number" ? v : 0}%`; return h("div", { class: "tank" }, h("div", { class: "tube" }, fill), h("b", { translate: "no", text: typeof v === "number" ? `${v}%` : "\u2013" }), label); };
    const meters = data.meters.filter(mine);
    const tankForm = { ...DEF.vessels, one: "tank levels", fields: DEF.vessels.fields.filter((x) => TANK_FIELDS.includes(x.k)) };
    const right = h("div", {},
      h("p", { class: "cap", text: "Tanks and engines" }),
      on("fuel") ? h("div", { class: "tanks" }, tank("Fuel", vessel.fuelPct), tank("Fresh water", vessel.waterPct), tank("Holding", vessel.holdPct)) : null,
      meters.length && on("maintenance") ? h("div", { class: "hrs" }, meters.slice(0, 4).map((m) => h("div", {}, h("b", { translate: "no", text: `${i18n.formatNumber(meterHours(m, data.passages), { maximumFractionDigits: 1 })} h` }), h("span", { translate: "no", text: m.name })))) : null,
      vessel.location ? h("p", { class: "muted", translate: "no", text: vessel.location }) : null,
      h("div", { class: "row" },
        on("fuel") ? h("button", { type: "button", class: "btn btn-small", text: "Update levels", on: { click: async () => { if (await openForm(ctx, tankForm, vessel, { title: "Update tank levels" })) draw(); } } }) : null,
        on("maintenance") ? h("button", { type: "button", class: "btn btn-small", text: "Engine hours", on: { click: () => ctx.go("#/l/tasks") } }) : null));

    // ---- Dikkat gerektirenler
    const urgent = items.filter((i) => i.state !== "ok");
    const extra = [];
    if (on("spares")) { const low = data.spares.filter((s) => mine(s) && typeof s.minQty === "number" && typeof s.qty === "number" && s.qty < s.minQty).length; if (low) extra.push({ state: "soon", name: `${low} ${low === 1 ? "spare is" : "spares are"} below minimum stock`, detail: "Spares and inventory", when: "Reorder", route: "#/reports/reorder" }); }
    if (on("charter")) for (const b of data.bookings.filter((x) => mine(x) && x.status === "Option")) { const st = expiryState(b.optionUntil, env.today, 7); if (st.state === "overdue" || st.state === "soon") extra.push({ state: st.state, name: `Option on "${DEF.bookings.name(b)}"`, detail: "Confirm or release the dates", when: st.daysLeft < 0 ? "Lapsed" : st.daysLeft === 0 ? "Ends today" : `Ends in ${st.daysLeft} ${st.daysLeft === 1 ? "day" : "days"}`, route: `#/r/bookings/${b.id}` }); }
    const rows = [...urgent.map((i) => ({ state: i.state, name: i.name, detail: i.detail, when: dueLabel(i) || STATE_TEXT[i.state], route: i.route })), ...extra].sort((a, b) => (a.state === "overdue" ? 0 : 1) - (b.state === "overdue" ? 0 : 1));
    const attention = h("section", { class: "card" },
      h("div", { class: "card-head" }, h("h2", { text: "Needs attention" }), rows.length > 6 ? h("a", { href: "#/due", text: `See all ${rows.length}` }) : h("a", { href: "#/due", text: "Due dates" })),
      rows.length ? h("ul", { class: "att" }, rows.slice(0, 6).map((r) => h("li", { class: r.state }, h("a", { href: r.route }, h("i"), h("div", {}, h("b", { translate: "no", text: r.name }), h("span", { translate: "no", text: r.detail })), h("em", { text: r.when })))))
        : h("p", { class: "muted", text: items.length ? "All clear. Nothing is due or overdue." : "Nothing tracked yet. Add documents, safety equipment and maintenance tasks, and anything close to its date will show here." }));

    // ---- Charter takvimi + para
    let side = null;
    if (on("charter")) {
      const days = [...Array(14).keys()].map((n) => addDays(env.today, n));
      const list = data.bookings.filter((b) => mine(b) && b.status !== "Cancelled" && b.from && b.to);
      const cls = (day) => { const b = list.find((x) => occupies(x, day) && (x.status === "Confirmed" || x.status === "Completed")); if (b) return "b"; return list.some((x) => occupies(x, day) && x.status === "Option") ? "o" : ""; };
      const year = env.today.slice(0, 4);
      const led = on("ledger") ? ledgerSummary(data.ledger, { year, vesselId: vessel.id }) : null;
      // Elde tutulan APA: iptal edilmemis HER charter'in sifir olmayan bakiyesi (tamamlanmis ama iadesi yapilmamis olan dahil).
      // Iptal edilen charter dahil: iade kaydi girilmedikce para eldedir. Arti ve eksi bakiyeler birbirini goturmez:
      // artilar "elde tutulan", eksiler (APA'yi asan harcama) "tahsil edilecek" olarak ayri gosterilir.
      const held = {};
      const owed = {};
      const firstCur = data.bookings.filter(mine).map((b) => b.cur).find(Boolean);
      for (const b of data.bookings.filter(mine)) for (const [c, v] of Object.entries(apaSummary(b.id, data.payments, data.apa).balance)) {
        if (v > 0) held[c] = (held[c] ?? 0) + v;
        else if (v < 0) owed[c] = (owed[c] ?? 0) - v;
      }
      side = h("section", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: "Next 14 days" }), h("a", { href: "#/l/bookings", text: "Open bookings" })),
        h("div", { class: "strip", role: "img", "aria-label": `${days.filter((d) => cls(d) === "b").length} of the next 14 days are booked` }, days.map((d) => h("span", { text: new Intl.DateTimeFormat(i18n.locale, { weekday: "narrow" }).format(new Date(`${d}T12:00:00`)) })), days.map((d) => h("div", { class: cls(d) }))),
        h("div", { class: "legend" }, h("span", {}, h("i", { class: "b" }), "Confirmed"), h("span", {}, h("i", { class: "cal-option" }), "Option"), h("span", {}, h("i"), "Open")),
        led ? h("div", { class: "money" },
          h("div", {}, h("small", { text: `Income, ${year}` }), h("b", { translate: "no", text: moneyOf(env, led.income) })),
          h("div", {}, h("small", { text: `Expenses, ${year}` }), h("b", { translate: "no", text: moneyOf(env, led.expense) })),
          h("div", {}, h("small", { text: "APA balance held" }), h("b", { translate: "no", text: moneyOf(env, Object.keys(held).length || !firstCur ? held : { [firstCur]: 0 }) })),
          Object.keys(owed).length ? h("div", {}, h("small", { text: "APA overspent, to collect" }), h("b", { translate: "no", text: moneyOf(env, owed) })) : null) : null);
    } else if (on("ledger")) {
      const year = env.today.slice(0, 4);
      const led = ledgerSummary(data.ledger, { year, vesselId: vessel.id });
      side = h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: `Running costs, ${year}` }), h("a", { href: "#/reports/annual-cost", text: "Annual cost report" })),
        h("div", { class: "money" }, h("div", {}, h("small", { text: "Income" }), h("b", { translate: "no", text: moneyOf(env, led.income) })), h("div", {}, h("small", { text: "Expenses" }), h("b", { translate: "no", text: moneyOf(env, led.expense) })), h("div", {}, h("small", { text: "Net" }), h("b", { translate: "no", text: moneyOf(env, led.net) }))));
    }

    // ---- Son seyirler
    let log = null;
    if (on("log")) {
      const last = data.passages.filter(mine).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
      const f = (k) => DEF.passages.fields.find((x) => x.k === k);
      log = h("section", { class: "card" },
        h("div", { class: "card-head" }, h("h2", { text: "Latest passages" }), h("a", { href: "#/l/passages", text: "Open ship's log" })),
        last.length ? h("div", { class: "table-wrap plain" }, h("table", { class: "data-table" }, h("caption", { text: "Latest passages" }),
          h("thead", {}, h("tr", {}, ["Date", "Passage", "Distance", "Engine hours", "Fuel used", "Skipper"].map((t, n) => h("th", { scope: "col", class: n >= 2 && n <= 4 ? "num" : "", text: t })))),
          h("tbody", {}, last.map((p) => h("tr", {},
            h("td", { "data-label": "Date" }, h("a", { href: `#/r/passages/${p.id}`, translate: "no", text: i18n.formatDate(p.date) })),
            h("td", { "data-label": "Passage", translate: "no", text: DEF.passages.name(p) }),
            ...["distanceNm", "engHours", "fuelL"].map((k) => { const t = show(f(k), p, env); return h("td", { class: `num${t ? "" : " cell-empty"}`, "data-label": f(k).label, translate: "no", text: k === "engHours" && t ? `${t} h` : t }); }),
            h("td", { class: p.skipper ? "" : "cell-empty", "data-label": "Skipper", translate: "no", text: p.skipper ?? "" }))))))
          : h("p", { class: "muted", text: "No passages logged yet." }));
    }

    const quick = h("div", { class: "quick" },
      on("log") ? h("button", { type: "button", class: "btn", on: { click: async () => { if (await openForm(ctx, DEF.passages, null, { preset: { date: env.today } })) draw(); } } }, icon("log", { size: 18 }), " Log a passage") : null,
      on("fuel") ? h("button", { type: "button", class: "btn", on: { click: async () => { if (await openForm(ctx, DEF.fuel, null, { preset: { date: env.today } })) draw(); } } }, icon("fuel", { size: 18 }), " Add a tank entry") : null,
      on("defects") ? h("button", { type: "button", class: "btn", on: { click: async () => { if (await openForm(ctx, DEF.defects, null, { preset: { found: env.today }, title: "Report a defect or job" })) draw(); } } }, icon("alert", { size: 18 }), " Report a defect") : null,
      on("ledger") ? h("button", { type: "button", class: "btn", on: { click: async () => { if (await openForm(ctx, DEF.ledger, null, { preset: { date: env.today }, title: "Add an expense" })) draw(); } } }, icon("coin", { size: 18 }), " Add an expense") : null,
      on("checklists") ? h("button", { type: "button", class: "btn", on: { click: () => ctx.go("#/checklists") } }, icon("check", { size: 18 }), " Run a checklist") : null);

    const dateLine = new Intl.DateTimeFormat(i18n.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${env.today}T12:00:00`));
    container.replaceChildren(h("section", { class: "screen" },
      h("div", { class: "screen-head" }, h("div", {}, h("h1", { text: "Bridge" }), h("p", { class: "sub" }, `${dateLine}. `, h("span", { translate: "no", text: DEF.vessels.name(vessel) }), ctx.prefs.vesselId ? "" : " (first vessel; pick one at the top to change)."))),
      h("div", { class: "bridge" }, dial, middle, right),
      quick,
      side ? h("div", { class: "grid-2" }, attention, side) : attention,
      log));
  };
  ctx.onExternalChange(draw);
  await draw();
}
