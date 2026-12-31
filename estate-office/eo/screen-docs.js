// Raporlar: liste (merkez) ve belge goruntuleyici (onizleme + yazdir / PDF + CSV).
import { downloadText } from "../core/files.js";
import { toCsv, csvCell } from "../core/backup.js";
import { printDocument } from "../core/print.js";
import { h, nextId } from "../core/ui.js";
import { DEF } from "./defs.js";
import { loadAll, scopeRows, sortRows } from "./engine.js";
import { icon } from "./icons.js";
import { REPORT, REPORTS, REPORT_GROUPS, listDoc, recordDoc } from "./reports.js";
import { holdsDates, addDays } from "./logic.js";
import { fieldOf } from "./defs.js";

export async function reportsHub(container, ctx) {
  const groups = REPORT_GROUPS.map((g) => ({ g, list: REPORTS.filter((r) => r.group === g && ctx.isOn(r.mod)) })).filter((x) => x.list.length);
  container.replaceChildren(h("section", { class: "screen" },
    h("div", { class: "screen-head" }, h("div", {}, h("h1", { text: "Reports and printing" }), h("p", { class: "sub", text: "Every report stands on its own. Open one, choose the property or the dates, then print it or save it as a PDF. A4 or Letter is set in Settings." }))),
    groups.map(({ g, list }) => [h("h2", { class: "group-title", text: g }), h("div", { class: "tiles" }, list.map((r) => h("a", { class: "tile", href: `#/reports/${r.id}` }, h("h3", { text: r.title }), h("p", { text: r.blurb }), h("span", { class: "muted" }, icon("print", { size: 16 }), " Open"))))])));
}

// Dates and telephone numbers are kept on one line wherever they appear in a document.
const UNBROKEN = /(\+\d[\d ()-]{5,18}\d|\(\d{3}\) \d{3}-\d{4}|\b[A-Z][a-z]{2} \d{1,2}, \d{4}\b|\b\d{1,2} [A-Z][a-z]{2,8} \d{4}\b)/;
const unbroken = (value) => String(value ?? "").split(UNBROKEN).map((part, i) => (i % 2 ? h("span", { class: "nw", text: part }) : part));
const PHONE_COLS = new Set(["phone", "afterHours"]);

/** A table. The last two rows stay with the total, so a total never starts a page on its own. */
function paperTable(s) {
  const row = (r) => h("tr", {}, s.columns.map((c) => h("td", { class: c.num ? "num" : PHONE_COLS.has(c.key) ? "nw" : "", translate: "no" }, unbroken(r[c.key]))));
  const cut = s.total ? Math.max(0, s.rows.length - 2) : s.rows.length;
  return h("table", { class: s.columns.length > 6 ? "dense" : "" },
    h("thead", {}, h("tr", {}, s.columns.map((c) => h("th", { scope: "col", class: c.num ? "num" : "", text: c.label })))),
    cut ? h("tbody", {}, s.rows.slice(0, cut).map(row)) : null,
    cut < s.rows.length ? h("tbody", { class: "keep" }, s.rows.slice(cut).map(row)) : null,
    s.total ? h("tfoot", {}, h("tr", {}, h("td", { colspan: String(Math.max(1, s.columns.length - 1)), text: s.total.label }), h("td", { class: "num", translate: "no", text: s.total.value }))) : null);
}

/** Belge modelini ekranda "kagit" olarak cizer. Kullanici verisi translate="no". */
export function renderPaper(doc, { brand = "UNVERCO Estate Office" } = {}) {
  // Blocks that must not be split over two pages: every label/value block, together with the text that belongs to it.
  const blocks = [];
  for (const s of doc.sections) {
    const head = s.heading ? h("h3", { translate: "no", text: s.heading }) : null;
    let body;
    if (s.kind === "table") body = paperTable(s);
    else if (s.kind === "kv") body = h("dl", {}, s.rows.map(([k, v, strong]) => [h("dt", { class: strong ? "strong" : "", text: k }), h("dd", { class: strong ? "strong" : "", translate: "no" }, unbroken(v))]));
    else body = h("p", { class: s.kind === "empty" ? "none" : "", translate: s.kind === "empty" ? null : "no" }, unbroken(s.text));
    if (s.join && blocks.length) blocks.at(-1).nodes.push(head, body);
    else blocks.push({ nodes: [head, body], keep: s.kind === "kv", totals: s.kind === "kv" && s.heading === "Totals" });
  }
  return h("article", { class: doc.compact ? "paper compact" : "paper", "aria-label": doc.title },
    h("div", { class: "mark" }, h("span", { translate: "no", text: brand }), h("span", { translate: "no", text: doc.period || "" })),
    h("h2", { translate: "no", text: doc.title }),
    blocks.map((b) => (b.keep ? h("div", { class: b.totals ? "keep totals" : "keep" }, b.nodes) : b.nodes)),
    doc.notes?.length ? h("div", { class: "notes" }, doc.notes.map((n) => h("p", { text: n }))) : null);
}

// Document name and page number at the foot of every printed page (@page margin boxes).
// Browsers without support ignore the rule; a constructed style sheet is not blocked by the content security policy.
let runningHead = null;
export function setRunningHead(title) {
  if (!globalThis.document?.adoptedStyleSheets) return;
  try {
    runningHead ??= new CSSStyleSheet();
    const name = String(title ?? "").replace(/\s+/g, " ").slice(0, 70).replace(/["\\]/g, "\\$&");
    const box = "font: 8pt system-ui, sans-serif; color: #555;";
    runningHead.replaceSync(title ? `@page { @bottom-left { content: "${name}"; ${box} } @bottom-right { content: "Page " counter(page) " of " counter(pages); ${box} } }` : "");
    if (!document.adoptedStyleSheets.includes(runningHead)) document.adoptedStyleSheets = [...document.adoptedStyleSheets, runningHead];
  } catch { /* the page prints without the footer */ }
}

/** Belgenin tablolarini ve ozet (etiket-deger) bolumlerini CSV yapar; toplam satirlari dahil (tablo yoksa null). */
export function docCsv(doc) {
  if (!doc.sections.some((s) => s.kind === "table")) return null;
  const line = (cells) => `${cells.map(csvCell).join(",")}\r\n`;
  return doc.sections.filter((s) => s.kind === "table" || s.kind === "kv").map((t) => {
    const head = t.heading ? line([t.heading]) : "";
    if (t.kind === "kv") return head + t.rows.map((r) => line([r[0], r[1]])).join("");
    // total = { label, value } (eo/reports.js totalMoney): etiket ilk sutuna, tutar SON sutuna yazilir.
    const total = t.total ? line(t.columns.map((c, i) => (i === 0 ? t.total.label ?? "Total" : i === t.columns.length - 1 ? t.total.value ?? "" : ""))) : "";
    return head + toCsv(t.rows, t.columns) + total;
  }).join("\r\n");
}

function setPaper(paper) {
  for (const p of ["a4", "letter"]) { const link = document.getElementById(`page-${p}`); if (link) link.media = p === paper ? "print" : "not all"; }
}

/**
 * Belge goruntuleyici. Secim denetimleri BIR KEZ kurulur; bir secim degisince yalniz belge yeniden cizilir.
 * (Her degisiklikte butun ekrani yeniden kurmak odagi dusuruyor, tarih klavyeyle yazilamiyordu.)
 */
async function viewer(container, ctx, { title, back, backLabel, params = [], build, preset = null, wholeYear = false, yearEnd = false, forward = 0, allDates = false }) {
  let p = null;
  const draw = async () => {
    const { data, env } = await loadAll(ctx);
    const year = Number(env.today.slice(0, 4));
    // Donem: yilin basi - bugun; takvim raporlarinda bugunden bir yil sonrasi; vardiya planinda bugun + 14 gun.
    p ??= { propertyId: ctx.prefs.propertyId || (params.includes("property1") ? data.properties[0]?.id ?? "" : ""), from: allDates ? "" : forward ? env.today : `${year}-01-01`, to: allDates ? "" : wholeYear ? addDays(env.today, 365) : yearEnd ? `${year}-12-31` : forward ? addDays(env.today, forward) : env.today, year, stayId: "", checklistId: "", runId: "", projectId: "", serviceId: "", ...(preset ?? {}) };
    let doc = null;
    const host = h("div", {});
    const csvBtn = h("button", { type: "button", class: "btn", on: { click: async () => { try { const csv = docCsv(doc); if (csv && (await downloadText(`${fileBase()}.csv`, csv, "text/csv")) !== "cancelled") ctx.notify("CSV file ready.", "success"); } catch (e) { ctx.fail(e); } } } }, icon("down", { size: 18 }), " Export CSV");
    const fileBase = () => doc.title.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "") || "report";
    const show = () => {
      doc = build({ data, env, p, isOn: ctx.isOn });
      host.replaceChildren(renderPaper(doc));
      setRunningHead(doc.title);
      csvBtn.hidden = !docCsv(doc);
    };
    const pick = (label, key, options, { all = "" } = {}) => {
      const id = nextId("p");
      if (!all && !options.some((o) => o.value === p[key])) p[key] = options[0]?.value ?? "";
      const sel = h("select", { id, on: { change: () => { p[key] = sel.value; show(); } } }, all ? h("option", { value: "", text: all }) : null, options.map((o) => h("option", { value: o.value, text: o.label, translate: "no" })));
      sel.value = p[key];
      return h("div", { class: "field" }, h("label", { for: id, text: label }), sel);
    };
    const dateField = (label, key) => { const id = nextId("p"); const inp = h("input", { id, type: "date", value: p[key], on: { input: () => { p[key] = inp.value; show(); } } }); return h("div", { class: "field" }, h("label", { for: id, text: label }), inp); };
    // Kayit secimi butun teknelerin kayitlarini gosterir (bu raporlarda tekne secici yok; etkin tekneye gore gizlemek kayit "yok" gibi gosterirdi).
    const many = data.properties.length > 1;
    const opts = (col, sortK, dir = 1) => sortRows(data[col], fieldOf(DEF[col], sortK), dir, env).map((r) => ({ value: r.id, label: [DEF[col].name(r) || DEF[col].one, r.date ? ctx.i18n.formatDate(r.date) : r.from && col === "stays" ? ctx.i18n.formatDate(r.from) : "", many && r.propertyId ? DEF.properties.name(env.refs.properties.get(r.propertyId) ?? {}) : ""].filter(Boolean).join(", ") }));
    const properties = data.properties.map((v) => ({ value: v.id, label: DEF.properties.name(v) })).sort((a, b) => a.label.localeCompare(b.label));
    const controls = [];
    for (const x of params) {
      if (x === "property") controls.push(pick("Property", "propertyId", properties, { all: "All properties" }));
      else if (x === "property1") controls.push(pick("Property", "propertyId", properties));
      else if (x === "property1opt") controls.push(pick("Property", "propertyId", properties, { all: "No property shown" }));
      else if (x === "range") controls.push(dateField("From", "from"), dateField("To", "to"));
      else if (x === "year") { const years = [...new Set([year, year - 1, year - 2, year + 1, ...data.ledger.map((r) => Number(String(r.date ?? "").slice(0, 4))).filter(Boolean), ...data.budget.map((r) => Number(r.year)).filter(Boolean)])].sort((a, b) => b - a); const id = nextId("p"); const sel = h("select", { id, on: { change: () => { p.year = Number(sel.value); show(); } } }, years.map((y) => h("option", { value: String(y), text: String(y), translate: "no" }))); if (!years.includes(p.year)) p.year = year; sel.value = String(p.year); controls.push(h("div", { class: "field" }, h("label", { for: id, text: "Year" }), sel)); }
      else if (x === "stay") {
        // Varsayilan: suren ya da siradaki konaklama (yoksa en son baslayan).
        if (!p.stayId) p.stayId = [...data.stays].filter((k) => holdsDates(k) && (k.to ?? "") >= env.today && (!p.propertyId || k.propertyId === p.propertyId)).sort((m, n) => String(m.from).localeCompare(String(n.from)))[0]?.id ?? "";
        controls.push(pick("Stay or event", "stayId", opts("stays", "from", -1)));
      }
      else if (x === "checklist") controls.push(pick("Checklist", "checklistId", opts("checklists", "name")));
      else if (x === "run") controls.push(pick("Completed checklist", "runId", opts("runs", "date", -1)));
      else if (x === "project") controls.push(pick("Project", "projectId", opts("projects", "name")));
      else if (x === "service") controls.push(pick("Service record", "serviceId", opts("services", "date", -1)));
    }
    setPaper(ctx.prefs.paper);
    const doPrint = async () => {
      try {
        const how = await printDocument({ title: doc.title, doc, paper: ctx.prefs.paper, filename: fileBase() });
        if (how === "downloaded") ctx.notify(ctx.i18n.t("print.downloaded"), "success");
      } catch (e) { ctx.fail(e); }
    };
    const paperId = nextId("p");
    const paperSel = h("select", { id: paperId, on: { change: () => { ctx.setPrefs({ paper: paperSel.value }); setPaper(paperSel.value); } } }, h("option", { value: "a4", text: "A4" }), h("option", { value: "letter", text: "Letter" }));
    paperSel.value = ctx.prefs.paper;
    show();
    container.replaceChildren(h("section", { class: "screen" },
      h("button", { type: "button", class: "back", on: { click: () => ctx.go(back) } }, icon("back", { size: 18 }), ` ${backLabel}`),
      h("div", { class: "screen-head no-print-head" }, h("div", {}, h("h1", { text: title })),
        h("div", { class: "head-actions" }, h("button", { type: "button", class: "btn btn-primary", id: "print-doc", on: { click: doPrint } }, icon("print", { size: 18 }), " Print or save as PDF"), csvBtn)),
      h("div", { class: "viewer-tools" }, controls, h("div", { class: "field" }, h("label", { for: paperId, text: "Paper size" }), paperSel)),
      host));
  };
  ctx.onExternalChange(draw);
  await draw();
}

const ID_PARAM = { property: "propertyId", stay: "stayId", checklist: "checklistId", run: "runId", project: "projectId", service: "serviceId", property1: "propertyId" };
/** #/reports/<rapor>[/<kayit>]: ikinci parca verilirse raporun kayit secimi onunla baslar. */
export function reportScreen(container, ctx, id, recId = "") {
  const r = REPORT[id];
  if (!r || !ctx.isOn(r.mod)) return reportsHub(container, ctx);
  const key = r.params.map((x) => ID_PARAM[x]).find(Boolean);
  return viewer(container, ctx, { title: r.title, back: "#/reports", backLabel: "Reports", params: r.params, build: (a) => r.build(r.params.includes("range") ? a : { ...a, p: { ...a.p, from: "", to: "" } }), // donem secimi olmayan rapora donem basilmaz
     wholeYear: r.wholeYear === true, yearEnd: r.yearEnd === true, forward: r.forward || 0, allDates: r.allDates === true, /* gelir-gider: yil sonuna kadar; Bridge ve yillik maliyetle ayni toplam */ preset: recId && key ? { [key]: recId, ...(key === "propertyId" ? {} : { propertyId: "" }) } : null });
}

export function listPrintScreen(container, ctx, defId, parentId) {
  const def = Object.hasOwn(DEF, defId) ? DEF[defId] : undefined;
  if (!def || !ctx.isOn(def.mod)) return reportsHub(container, ctx); // kapali bolum adresle de yazdirilamaz
  const pdef = def.parent ? DEF[def.parent.def] : null;
  return viewer(container, ctx, {
    title: def.nav, back: pdef && parentId ? `#/r/${pdef.id}/${parentId}` : `#/l/${def.id}`, backLabel: pdef ? pdef.nav : def.nav,
    build: ({ data, env }) => {
      const parentRec = pdef ? data[pdef.id].find((r) => r.id === parentId) : null;
      const rows = sortRows(scopeRows(def, data[def.id], ctx, parentRec ? { rec: parentRec } : null), fieldOf(def, def.sort?.k ?? def.cols[0]), def.sort?.dir ?? 1, env);
      const property = def.property && ctx.prefs.propertyId ? DEF.properties.name(env.refs.properties.get(ctx.prefs.propertyId) ?? {}) : def.property ? "All properties" : "";
      return listDoc(def, pdef && !parentRec ? [] : rows, env, { parentName: parentRec ? pdef.name(parentRec) : "", propertyName: property });
    },
  });
}

export function recordPrintScreen(container, ctx, defId, id) {
  const def = Object.hasOwn(DEF, defId) ? DEF[defId] : undefined;
  if (!def || !ctx.isOn(def.mod)) return reportsHub(container, ctx);
  return viewer(container, ctx, { title: def.nav, back: def.children ? `#/r/${def.id}/${id}` : `#/l/${def.id}`, backLabel: def.nav, build: ({ data, env }) => recordDoc(def, data[def.id].find((r) => r.id === id) ?? { id }, env, data, ctx.isOn) });
}
