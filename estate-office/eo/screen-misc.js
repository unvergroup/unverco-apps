// Diger ekranlar: bitis tarihleri, kontrol listeleri, ayarlar, yardim, telefon menusu; ornek veri yukle / kaldir.
import { backupNow, restoreNow, deleteAllNow } from "../core/data-actions.js";
import { CURRENCIES, LOCALES } from "../core/i18n.js";
import { confirmDialog, h, nextId } from "../core/ui.js";
import { DEF, DEFS, GROUPS, MODULES } from "./defs.js";
import { loadAll, openForm, removeRecord, chip, STATE_TEXT } from "./engine.js";
import { icon } from "./icons.js";
import { dueItems, dueLabel } from "./reports.js";
import { buildSample, isSample, sampleRemovalPlan } from "./sample.js";
import { singleFlight } from "../core/safe.js";
import { THEMES } from "./prefs.js";

// ---------------------------------------------------------------- Ornek veri

export async function loadSample(ctx) {
  try {
    const sample = buildSample((await loadAll(ctx)).env.today, ctx.i18n.currency);
    let already = false;
    await ctx.store.transform((all) => {
      already = Object.values(all).some((list) => list.some(isSample));
      if (already) return null;
      const merged = { ...all };
      for (const [col, rows] of Object.entries(sample)) merged[col] = [...(merged[col] ?? []), ...rows];
      return merged;
    });
    if (already) { ctx.notify("Sample data is already here. Remove it in Settings before loading it again.", "info"); return false; }
    ctx.setPrefs({ propertyId: sample.properties[0].id, sampleLoaded: true });
    ctx.notify("Sample data loaded. Remove it at any time in Settings.", "success");
    return true;
  } catch (e) { ctx.fail(e); return false; }
}
export async function removeSample(ctx) {
  try {
    const plan = sampleRemovalPlan(await ctx.store.exportAll(), DEFS);
    const lines = [`${plan.removed} sample ${plan.removed === 1 ? "record" : "records"} will be removed.`, "Nothing you added or changed is deleted."];
    if (plan.kept) lines.push(`${plan.kept} sample ${plan.kept === 1 ? "record stays" : "records stay"}, because you changed ${plan.kept === 1 ? "it" : "them"} or your own records belong to ${plan.kept === 1 ? "it" : "them"}. From now on ${plan.kept === 1 ? "it counts" : "they count"} as your own, and you can delete ${plan.kept === 1 ? "it" : "them"} yourself.`);
    const { confirmed } = await confirmDialog({ title: "Remove sample data?", message: lines.join(" "), confirmLabel: "Remove sample data", cancelLabel: "Cancel", danger: true });
    if (!confirmed) return false;
    // Onay sirasinda veri degismis olabilir: taze veriyle yeniden planla, tek kilit altinda uygula.
    let fresh = plan;
    await ctx.store.transform((all) => { fresh = sampleRemovalPlan(all, DEFS); return fresh.next; });
    const now = fresh.idMap[ctx.prefs.propertyId] ?? ctx.prefs.propertyId;
    const active = fresh.next.properties?.some((v) => v.id === now) ? now : "";
    ctx.setPrefs({ propertyId: active, sampleLoaded: false });
    ctx.notify(fresh.kept ? `Sample data removed. ${fresh.kept} sample ${fresh.kept === 1 ? "record was" : "records were"} kept.` : "Sample data removed.", "success");
    return true;
  } catch (e) { ctx.fail(e); return false; }
}

// ---------------------------------------------------------------- Bitis tarihleri

export async function dueScreen(container, ctx) {
  let area = "";
  const draw = async () => {
    const { data, env } = await loadAll(ctx);
    const all = dueItems(data, env, { propertyId: ctx.prefs.propertyId, isOn: ctx.isOn });
    const areas = [...new Set(all.map((i) => i.area))];
    if (area && !areas.includes(area)) area = "";
    const items = area ? all.filter((i) => i.area === area) : all;
    const block = (state, title) => {
      const list = items.filter((i) => i.state === state);
      if (!list.length) return null;
      return h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: `${title} (${list.length})` })),
        h("ul", { class: "att" }, list.map((i) => h("li", { class: i.state }, h("a", { href: i.route }, h("i"), h("div", {}, h("b", { translate: "no", text: i.name }), h("span", { translate: "no", text: [i.detail, i.property && !ctx.prefs.propertyId ? DEF.properties.name(env.refs.properties.get(i.property) ?? {}) : ""].filter(Boolean).join(", ") })), h("em", { text: dueLabel(i) || STATE_TEXT[i.state] }))))));
    };
    const id = nextId("a");
    const sel = h("select", { id, on: { change: () => { area = sel.value; draw(); } } }, h("option", { value: "", text: "Everything" }), areas.map((a) => h("option", { value: a, text: a })));
    sel.value = area;
    container.replaceChildren(h("section", { class: "screen" },
      h("div", { class: "screen-head" }, h("div", {}, h("h1", { text: "Due dates" }), h("p", { class: "sub", text: "Policies, safety tests, staff papers, vehicles, appraisals, jobs and maintenance on one screen, most urgent first." })),
        h("div", { class: "head-actions" }, h("button", { type: "button", class: "btn", on: { click: () => ctx.go("#/reports/due-dates") } }, icon("print", { size: 18 }), " Print"))),
      all.length ? h("div", { class: "viewer-tools" }, h("div", { class: "field" }, h("label", { for: id, text: "Show" }), sel)) : null,
      all.length ? [block("overdue", "Overdue"), block("soon", "Due soon"), block("ok", "Up to date")] : h("div", { class: "empty" }, h("h3", { text: "Nothing with a date yet" }), h("p", { text: "Add expiry dates to documents and safety equipment, certificates to staff, and intervals to maintenance tasks. They will line up here." }))));
  };
  ctx.onExternalChange(draw);
  await draw();
}

// ---------------------------------------------------------------- Kontrol listeleri

const lines = (s) => String(s ?? "").split("\n").map((x) => x.trim()).filter(Boolean);

export async function checklistsScreen(container, ctx) {
  const draw = async () => {
    const { data, env } = await loadAll(ctx);
    const lists = [...data.checklists].sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const runs = data.runs.filter((r) => !ctx.prefs.propertyId || r.propertyId === ctx.prefs.propertyId).sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 50);
    const add = async () => { if (await openForm(ctx, DEF.checklists, null)) draw(); };
    container.replaceChildren(h("section", { class: "screen" },
      h("div", { class: "screen-head" }, h("div", {}, h("h1", { text: "Checklists" }), h("p", { class: "sub", text: "Write a checklist once, run it whenever you need it, and keep a dated record of each run." })),
        h("div", { class: "head-actions" }, h("button", { type: "button", class: "btn btn-primary", on: { click: add } }, icon("plus", { size: 18 }), " Add checklist"))),
      lists.length ? h("div", { class: "tiles" }, lists.map((c) => h("div", { class: "tile" },
        h("h3", { translate: "no", text: c.name }),
        h("p", { text: `${c.kind && c.kind.toLowerCase() !== String(c.name).trim().toLowerCase() ? `${c.kind}. ` : ""}${lines(c.items).length} ${lines(c.items).length === 1 ? "step" : "steps"}.` }),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn btn-primary btn-small", text: "Start", "aria-label": `Start ${c.name}`, on: { click: () => ctx.go(`#/checklists/start/${c.id}`) } }),
          h("button", { type: "button", class: "btn btn-small", text: "Edit", "aria-label": `Edit ${c.name}`, on: { click: async () => { if (await openForm(ctx, DEF.checklists, c)) draw(); } } }),
          h("button", { type: "button", class: "btn btn-small", text: "Print blank", on: { click: () => ctx.go(`#/reports/checklist-blank/${c.id}`) } }),
          h("button", { type: "button", class: "btn btn-small btn-quiet-danger", text: "Delete", "aria-label": `Delete ${c.name}`, on: { click: async () => { if (await removeRecord(ctx, DEF.checklists, c)) draw(); } } })))))
        : h("div", { class: "empty" }, h("h3", { text: "No checklists yet" }), h("p", { text: "Add your own, one step per line. Sample data includes arrival, closing, storm and weekly lists you can copy from." }), h("div", { class: "row center" }, h("button", { type: "button", class: "btn btn-primary", text: "Add checklist", on: { click: add } }))),
      h("h2", { class: "group-title", text: "Completed" }),
      runs.length ? h("div", { class: "table-wrap" }, h("table", { class: "data-table" }, h("caption", { text: "Completed checklists" }),
        h("thead", {}, h("tr", {}, ["Checklist", "Date", "Done by", "Steps done"].map((t) => h("th", { scope: "col", text: t })), h("th", { scope: "col", class: "actions-col" }, h("span", { class: "sr-only", text: "Actions" })))),
        h("tbody", {}, runs.map((r) => { const total = lines(r.items).length; const done = String(r.done ?? "").split(",").filter(Boolean).length; return h("tr", {},
          h("td", { "data-label": "Checklist" }, h("button", { type: "button", class: "row-open", translate: "no", text: r.name, on: { click: () => ctx.go(`#/checklists/run/${r.id}`) } })),
          h("td", { "data-label": "Date", translate: "no", text: env.i18n.formatDate(r.date) }),
          h("td", { class: r.by ? "" : "cell-empty", "data-label": "Done by", translate: "no", text: r.by ?? "" }),
          h("td", { "data-label": "Steps done" }, chip(done >= total ? "ok" : "soon", `${done} of ${total}`)),
          h("td", { class: "actions-col" }, h("div", { class: "row-actions" },
            h("button", { type: "button", class: "btn btn-small", text: "Print", on: { click: () => ctx.go(`#/reports/checklist-done/${r.id}`) } }),
            h("button", { type: "button", class: "btn btn-small btn-quiet-danger", text: "Delete", "aria-label": `Delete ${r.name}`, on: { click: async () => { if (await removeRecord(ctx, DEF.runs, r)) draw(); } } })))); }))))
        : h("p", { class: "muted", text: "Runs you save show here, with who did them and when." })));
  };
  ctx.onExternalChange(draw);
  await draw();
}

/** Bir kontrol listesini calistir (yeni) ya da kayitli calistirmayi ac. */
let runDraft = { key: "", done: [], by: "", notes: "" };
export async function checklistRun(container, ctx, { templateId = "", runId = "" }) {
  const { data, env } = await loadAll(ctx);
  const run = runId ? data.runs.find((r) => r.id === runId) : null;
  const tpl = templateId ? data.checklists.find((c) => c.id === templateId) : null;
  if (!run && !tpl) return checklistsScreen(container, ctx);
  const items = lines(run ? run.items : tpl.items);
  const done = new Set(run ? String(run.done ?? "").split(",").filter(Boolean).map(Number) : []);
  // Yarim kalan doldurma korunur: ustten tekne degistirmek ya da ekranin yeniden cizilmesi isaretleri silmez.
  const draftKey = run ? "" : templateId;
  const draft = draftKey && runDraft.key === draftKey ? runDraft : null;
  if (draft) for (const i of draft.done) if (i < items.length) done.add(i);
  const keepDraft = () => { if (draftKey) setTimeout(() => { runDraft = { key: draftKey, done: [...done], by: by.value, notes: notes.value }; }, 0); };
  container.addEventListener("change", keepDraft);
  container.addEventListener("input", keepDraft);
  const properties = data.properties;
  const bar = h("i");
  const count = h("p", { class: "muted", role: "status" });
  const paint = () => { bar.style.width = `${items.length ? (done.size / items.length) * 100 : 0}%`; count.textContent = `${done.size} of ${items.length} done`; };
  const byId = nextId("f");
  const notesId = nextId("f");
  const propertyId = nextId("f");
  const by = h("input", { id: byId, type: "text", maxlength: 120, value: run?.by ?? draft?.by ?? "", autocomplete: "off" });
  const notes = h("textarea", { id: notesId, rows: 3, maxlength: 2000 });
  notes.value = run?.notes ?? draft?.notes ?? "";
  const vsel = h("select", { id: propertyId }, properties.map((v) => h("option", { value: v.id, text: DEF.properties.name(v), translate: "no" })));
  vsel.value = run?.propertyId ?? (ctx.prefs.propertyId || properties[0]?.id || "");
  // Cift tik tek kayit: ilk kayit bitmeden gelen ikinci cagri yok sayilir.
  const save = singleFlight(async () => {
    const fields = { date: run?.date ?? env.today, name: run?.name ?? tpl.name, by: by.value.trim(), items: items.join("\n"), done: [...done].sort((a, b) => a - b).join(","), notes: notes.value.trim(), propertyId: vsel.value || null };
    try {
      if (run) await ctx.store.update("runs", run.id, fields); else await ctx.store.add("runs", fields);
      runDraft = { key: "", done: [], by: "", notes: "" };
      ctx.notify("Checklist saved.", "success");
      ctx.go("#/checklists");
      await new Promise((r) => setTimeout(r, 1000)); // ekran degisene kadar ikinci tik kaydi yinelemesin
    } catch (e) { ctx.fail(e); }
  });
  paint();
  container.replaceChildren(h("section", { class: "screen" },
    h("button", { type: "button", class: "back", on: { click: () => ctx.go("#/checklists") } }, icon("back", { size: 18 }), " Checklists"),
    h("div", { class: "screen-head" }, h("div", {}, h("h1", { translate: "no", text: run?.name ?? tpl.name }), h("p", { class: "sub", translate: "no", text: env.i18n.formatDate(run?.date ?? env.today) }))),
    h("div", { class: "card" }, count, h("div", { class: "progress" }, bar),
      h("ul", { class: "steps" }, items.map((text, i) => { const id = nextId("s"); const box = h("input", { type: "checkbox", id, checked: done.has(i), on: { change: () => { if (box.checked) done.add(i); else done.delete(i); paint(); } } }); return h("li", {}, h("label", { for: id }, box, h("span", { translate: "no", text }))); }))),
    h("div", { class: "card" }, h("div", { class: "set-grid" },
      properties.length ? h("div", { class: "field" }, h("label", { for: propertyId, text: "Property" }), vsel) : null,
      h("div", { class: "field" }, h("label", { for: byId, text: "Done by" }), by),
      h("div", { class: "field wide" }, h("label", { for: notesId, text: "Notes" }), notes)),
      h("div", { class: "dialog-actions" }, h("button", { type: "button", class: "btn", text: "Cancel", on: { click: () => { runDraft = { key: "", done: [], by: "", notes: "" }; ctx.go("#/checklists"); } } }), h("button", { type: "button", class: "btn btn-primary", text: "Save checklist", on: { click: save } })))));
}

// ---------------------------------------------------------------- Ayarlar

export async function settingsScreen(container, ctx) {
  const draw = async () => {
    const all = await ctx.store.exportAll();
    const hasSample = Object.values(all).some((list) => list.some(isSample));
    const total = Object.values(all).reduce((a, l) => a + l.length, 0);
    const pick = (label, value, options, onChange, hint) => { const id = nextId("s"); const sel = h("select", { id, on: { change: () => onChange(sel.value) } }, options.map((o) => h("option", { value: o.value, text: o.label }))); sel.value = value; return h("div", { class: "field" }, h("label", { for: id, text: label }), sel, hint ? h("p", { class: "field-hint", text: hint }) : null); };
    const setP = (patch) => { ctx.setPrefs(patch); draw(); };
    const toggle = (m) => { const id = nextId("t"); const box = h("input", { type: "checkbox", id, checked: ctx.isOn(m.id), on: { change: () => { const off = new Set(ctx.prefs.off); if (box.checked) off.delete(m.id); else off.add(m.id); ctx.setPrefs({ off: [...off] }); } } }); return h("label", { class: "check", for: id }, box, h("span", { text: m.label })); };
    container.replaceChildren(h("section", { class: "screen" },
      h("div", { class: "screen-head" }, h("div", {}, h("h1", { text: "Settings" }))),
      h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: "Display and printing" })), h("div", { class: "set-grid" },
        pick("Theme", ctx.prefs.theme, THEMES.map((t) => ({ value: t, label: { day: "Ivory (light)", dusk: "Estate (deep green)", night: "Onyx (black)" }[t] })), (v) => setP({ theme: v })),
        pick("Date and number format", ctx.settings.locale, LOCALES.map((l) => ({ value: l.id, label: l.label })), (v) => ctx.updateSettings({ ...ctx.settings, locale: v })),
        pick("Currency for new entries", ctx.settings.currency, CURRENCIES.map((c) => ({ value: c, label: c })), (v) => ctx.updateSettings({ ...ctx.settings, currency: v }), "Each entry keeps its own currency. Totals are shown per currency; no exchange rate is applied."),
        pick("Paper size for printing", ctx.prefs.paper, [{ value: "a4", label: "A4" }, { value: "letter", label: "Letter" }], (v) => setP({ paper: v })))),
      h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: "Modules" })), h("p", { class: "muted", text: "Switch off what you do not use. A section that is off disappears from the menu, the Overview and the reports. Its records are kept and come back when you switch it on again." }), h("div", { class: "toggles" }, MODULES.map(toggle))),
      h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: "Your data" })),
        h("p", { class: "muted", text: `${total} ${total === 1 ? "record" : "records"} on this device. ${ctx.i18n.t("settings.privacy")} Back up often: a backup file is the only copy outside this browser.` }),
        h("div", { class: "row" },
          h("button", { type: "button", class: "btn btn-primary", text: "Back up data", on: { click: () => backupNow(ctx) } }),
          h("button", { type: "button", class: "btn", text: "Restore from backup", on: { click: async () => { await restoreNow(ctx); } } }),
          hasSample ? h("button", { type: "button", class: "btn", text: "Remove sample data", on: { click: async () => { if (await removeSample(ctx)) ctx.refresh(); } } }) : h("button", { type: "button", class: "btn", text: "Load sample data", on: { click: async () => { if (await loadSample(ctx)) ctx.refresh(); } } }),
          h("button", { type: "button", class: "btn btn-quiet-danger", text: "Delete all data", on: { click: async () => { await deleteAllNow(ctx); if (!Object.values(await ctx.store.exportAll()).some((l) => l.length)) { ctx.setPrefs({ propertyId: "", sampleLoaded: false }); ctx.refresh(); } } } }))),
      h("section", { class: "card" }, h("div", { class: "card-head" }, h("h2", { text: "About" })),
        h("p", { translate: "no", text: `${ctx.config.appName} ${ctx.config.version}` }),
        h("p", { class: "muted", text: "Copyright (c) UNVERCO. All rights reserved. English only; it works with your browser's Translate feature." }),
        h("div", { class: "row" }, h("button", { type: "button", class: "btn", text: "Check for updates", on: { click: () => ctx.checkUpdate() } }), h("a", { class: "btn", href: "#/help", text: "Help" })))));
  };
  await draw();
}

// ---------------------------------------------------------------- Yardim

const HELP = [
  ["What Estate Office is", ["A record-keeping and management app for a private estate, a large home or several homes. It keeps maintenance, service history, staff, schedules, arrivals and guest preferences, the house manual, documents and policies, keys, vehicles, art and valuables, the wine cellar, the home inventory and running costs in one place.", "It runs in your web browser, on a computer, a tablet or a phone, and after the first visit it works without an internet connection."]],
  ["What it is not", ["It has no cloud sync, no accounts and no staff logins. Data entered on one device stays on that device until you move it with a backup file. Two people cannot work on the same records at the same time.", "It does not control alarms, cameras, locks, lights or any smart-home device, and it does not send reminders by email, text or notification. Due dates show when you open the app.", "It records document details and dates. You cannot attach scans, photos or files.", "It does not run payroll, calculate tax, pay bills, take payments or convert currencies.", "It does not value art, wine or property, and it does not give legal, tax, insurance, employment or safety advice. A schedule of valuables printed here is a list of what you entered, not an appraisal."]],
  ["Where your data is", ["Everything is saved in this browser, on this device. Your records are not sent to UNVERCO or to anyone else.", "Safari may delete a website's data if you do not open it for a while. Adding the app to the Home Screen or Dock, and backing up often, helps protect your records.", "Clearing the browser's site data, or removing the app from a phone's home screen, deletes the data. Use Settings, Back up data, and keep the file somewhere safe.", "To use another device, back up on the first one and restore on the second. Restoring replaces what is there.", "The app has no password, and backup files are not encrypted. Anyone who can use this device or open a backup file can read your records. Use a device that locks, keep backup files in a protected place, and do not store passwords, alarm codes, safe combinations or bank details in the app."]],
  ["Properties", ["Add each home under Properties. Pick the active property at the top of the screen; lists and the Overview then show that property. Choose All properties to see every list in full; the Overview then shows your first property.", "Staff, vendors and checklists are shared by all properties."]],
  ["Maintenance", ["Each maintenance task has an interval in days. It is due when that many days have passed since it was last done. Mark done creates a service record and restarts the interval.", "For equipment serviced by running hours, such as a standby generator, add a hour meter under Maintenance and give the task an interval in run hours as well. The task is then due when the first of the two is reached. Update the meter with New reading.", "Give a task a season to see it in the seasonal maintenance calendar."]],
  ["The house readiness figure on the Overview", ["It counts everything with a date or an interval: maintenance tasks and open jobs, safety equipment, policies and documents, staff certificates and permits, vendor insurance certificates, vehicle dates, appraisals, and warranties and account renewals that end soon. Each overdue item counts in full and each item due soon counts for about a third. 100% means nothing is due soon or overdue. It is a summary of your own records, not a judgment that the house is safe or compliant."]],
  ["Arrivals and events", ["Add a family arrival, a guest stay, a dinner or an event under Arrivals and events. Open it to build the preparation list and to keep a preference sheet for each person.", "The arrival brief prints the whole stay on one document. The kitchen brief prints diets, allergies and drinks for the chef.", "Two stays at the same property on the same dates are allowed; the app tells you so you can plan rooms and staff."]],
  ["Art, valuables, wine and home inventory", ["Record each piece with its room, exact location, insured value and appraisal dates. The schedule of valuables totals insured values by category.", "In the wine cellar, Use 1 bottle takes a bottle off the count. Drinking windows are the years you enter.", "The home inventory lists household contents room by room with replacement values. Totals multiply each value by its quantity.", "Every value is the one you typed. Amounts in different currencies are totaled separately."]],
  ["Printing and PDF", ["Every list except Checklists has a Print button, and Reports and printing has a full set of stand-alone reports. Each opens as a preview; press Print or save as PDF. Checklists print one at a time, blank or completed.", "On a computer and on Android, the browser's print window opens. Choose Save as PDF there to keep a file.", "On an iPhone or iPad, if you added the app to the Home Screen, the report is turned into a PDF and the share sheet opens: choose Print or Save to Files.", "Set Letter or A4 in Settings."]],
  ["Spreadsheets", ["Every list except Checklists exports to a CSV file that opens in Excel, Numbers and Google Sheets.", "To bring a list in, use Import CSV. The first row must hold column names that match the field names you see in the form, for example Item, Brand or part number, Quantity in stock."]],
  ["Using another language", ["The app is in English. To read it in another language, use your browser's Translate feature (in Chrome and Edge: right-click the page, Translate; in Safari: the page menu in the address bar). Your own entries, names, numbers and amounts are left as you typed them.", "Your browser's Translate feature is provided by the browser maker and may send page text to its service.", "On an iPhone or iPad, the Home Screen app has no Translate option. Safari can translate the page, but it keeps its own separate data: back up in the Home Screen app and restore in Safari to see your records there.", "Printed reports and PDFs made on an iPhone are in English."]],
  ["Install on a phone or computer", ["iPhone and iPad: open the app's address in Safari, tap Share, then Add to Home Screen. Do this before you enter your records: the Home Screen app and Safari do not share data.", "Android: open it in Chrome, tap the menu, then Add to Home screen or Install app.", "Computer: in Chrome or Edge, use the install icon in the address bar.", "After the first visit it opens without a connection."]],
  ["Updates", ["Use the update button at the top right of any screen. Updating does not delete your records, but back up first."]],
];
export async function helpScreen(container) {
  container.replaceChildren(h("section", { class: "screen prose" }, h("div", { class: "screen-head" }, h("div", {}, h("h1", { text: "Help" }), h("p", { class: "sub", text: "How Estate Office works, what you get and what it does not do." }))),
    HELP.map(([title, paras]) => [h("h2", { text: title }), paras.length > 1 ? h("ul", {}, paras.map((p) => h("li", { text: p }))) : h("p", { text: paras[0] })])));
}
export const HELP_TEXT = HELP;

// ---------------------------------------------------------------- Gezinme ogeleri (yan menu + telefon menusu ayni kaynaktan)

export function navItems(ctx) {
  const out = [{ group: "", items: [{ route: "#/bridge", label: "Overview", icon: "estate" }, { route: "#/due", label: "Due dates", icon: "bell" }] }];
  for (const g of GROUPS) {
    const items = DEFS.filter((d) => d.group === g.id && !d.hidden && !d.parent && ctx.isOn(d.mod)).map((d) => ({ route: `#/l/${d.id}`, label: d.nav, icon: d.icon }));
    if (g.id === "household" && ctx.isOn("checklists")) items.push({ route: "#/checklists", label: "Checklists", icon: "check" });
    if (g.id === "office") items.push({ route: "#/reports", label: "Reports and printing", icon: "chart" }, { route: "#/settings", label: "Settings", icon: "gear" }, { route: "#/help", label: "Help", icon: "help" });
    if (items.length) out.push({ group: g.label, items });
  }
  return out;
}

export async function moreScreen(container, ctx) {
  const id = nextId("th");
  const sel = h("select", { id, on: { change: () => ctx.setPrefs({ theme: sel.value }) } }, THEMES.map((t) => h("option", { value: t, text: { day: "Ivory", dusk: "Estate", night: "Onyx" }[t] })));
  sel.value = ctx.prefs.theme;
  container.replaceChildren(h("section", { class: "screen" }, h("div", { class: "screen-head" }, h("div", {}, h("h1", { text: "Menu" }))),
    h("div", { class: "card" }, h("div", { class: "field" }, h("label", { for: id, text: "Theme" }), sel)),
    navItems(ctx).map((g) => h("nav", { class: "card nav", "aria-label": g.group || "Main" }, g.group ? h("h2", { text: g.group }) : null, g.items.map((it) => h("a", { href: it.route }, icon(it.icon), it.label))))));
}
