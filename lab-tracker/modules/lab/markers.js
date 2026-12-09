// Markers (gruplu liste, arama, ekle / duzenle) ve Marker detail (grafik, tum sonuclar, aralik duzenleme).
import { GROUPS } from "../../core/markers-data.js";
import { numberErrorKey, parseOptional, plainNumber } from "../../core/numbers.js";
import { markerView } from "../../core/model.js";
import { convert } from "../../core/units.js";
import { C, addCustomMarker, deleteCustomMarker } from "../../core/repo.js";
import { singleFlight } from "../../core/safe.js";
import { button, confirmDialog, emptyState, field, h, select, table } from "../../core/ui.js";
import { groupName, link, markerName, pageHeader, rangeText, statusEl, statusClass, statusText } from "./common.js";
import { chartFor } from "./overview.js";

const state = { query: "", only: false, adding: false, editing: null };
const norm = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const round4 = (n) => Math.round(n * 1e4) / 1e4;

// Iki aralik: "Lab reference range" (refLow/High) ve "My target range" (rangeLow/High). Girdiler gosterim biriminde; kayitta
// belirtecin birimine cevrilir. Dokunulmayan alan aynen korunur. kind: "target" | "lab".
function rangeFields(ctx, view, kind = "target") {
  const { t } = ctx.i18n;
  const lab = kind === "lab";
  const keys = lab ? ["refLow", "refHigh"] : ["rangeLow", "rangeHigh"];
  const shown = (n) => (Number.isFinite(n) ? plainNumber(round4(n)) : "");
  const p0 = lab ? { low: shown(view.refLow), high: shown(view.refHigh) } : { low: shown(view.targetLow), high: shown(view.targetHigh) };
  const pre = lab ? "ref" : "rng";
  const low = field({ label: t("field.rangeLow") + (view.unit ? ` (${view.unit})` : ""), value: p0.low, inputmode: "decimal", autocomplete: "off", id: `${pre}-low` });
  const high = field({ label: t("field.rangeHigh") + (view.unit ? ` (${view.unit})` : ""), value: p0.high, inputmode: "decimal", autocomplete: "off", id: `${pre}-high` });
  const read = () => {
    const out = { [keys[0]]: null, [keys[1]]: null };
    let ok = true;
    for (const [fld, key, orig, p] of [[low, keys[0], view.marker[keys[0]], p0.low], [high, keys[1], view.marker[keys[1]], p0.high]]) {
      const raw = fld.input.value;
      const n = parseOptional(raw);
      if (Number.isNaN(n)) { fld.setError(t(numberErrorKey(raw))); ok = false; continue; }
      fld.setError("");
      if (n === null) continue;
      if (raw.trim() === p.trim() && typeof orig === "number") { out[key] = orig; continue; } // dokunulmadi
      out[key] = view.unit === view.marker.unit ? n : round4(convert(n, view.unit, view.marker.unit, view.family).value);
    }
    if (ok && out[keys[0]] !== null && out[keys[1]] !== null && out[keys[0]] > out[keys[1]]) { high.setError(t("error.rangeOrder")); ok = false; }
    return ok ? out : null;
  };
  const block = h("div", { class: "stack", role: "group", "aria-label": t(lab ? "range.lab" : "range.target") }, h("h3", { text: t(lab ? "range.lab" : "range.target") }), h("div", { class: "grid-2" }, low.element, high.element), h("p", { class: "field-hint", text: t(lab ? "range.labHint" : "range.targetHint") }));
  return { low, high, read, block };
}
// Iki aralik birlikte: { block, read } -- read() her ikisi gecerliyse birlesik yama, degilse null.
function bothRanges(ctx, view) {
  const lab = rangeFields(ctx, view, "lab"), target = rangeFields(ctx, view, "target");
  return { block: h("div", { class: "stack" }, lab.block, target.block), read: () => { const a = lab.read(), b = target.read(); return a && b ? { ...a, ...b } : null; }, first: lab.low.input };
}

function markerForm(ctx, { marker, view, onDone }) {
  const { t } = ctx.i18n;
  const custom = !marker || marker.custom;
  const name = custom ? field({ label: t("field.markerName"), value: marker?.name ?? "", required: true, maxlength: 80, autocomplete: "off" }) : null;
  const unit = custom ? field({ label: t("field.unit"), value: marker?.unit ?? "", maxlength: 24, autocomplete: "off" }) : null;
  const grp = custom ? select({ label: t("field.group"), value: marker?.group ?? "other", options: GROUPS.map((g) => ({ value: g, label: groupName(ctx, g) })) }) : null;
  const fakeView = view ?? { marker: { unit: "", rangeLow: null, rangeHigh: null, refLow: null, refHigh: null }, unit: "", family: null };
  const rng = bothRanges(ctx, fakeView);
  const exclusive = singleFlight((fn) => fn());
  const save = async () => {
    if (name) {
      const nm = name.input.value.trim();
      name.setError(nm ? "" : t("error.nameRequired"));
      if (!nm) return name.input.focus();
    }
    const range = rng.read();
    if (!range) return;
    try {
      if (!marker) {
        await addCustomMarker(ctx.store, { name: name.input.value.trim(), unit: unit.input.value.trim(), group: grp.input.value, profileId: ctx.profileId, ...range });
        ctx.notify(t("markers.added"), "success");
      } else {
        const patch = { ...range };
        if (marker.custom) Object.assign(patch, { name: name.input.value.trim(), unit: unit.input.value.trim(), group: grp.input.value });
        await ctx.store.update(C.markers, marker.id, patch);
        ctx.notify(t("markers.updated"), "success");
      }
      onDone();
    } catch (e) {
      ctx.fail(e);
    }
  };
  return h(
    "form",
    { class: "panel stack", novalidate: true, "aria-label": marker ? t("markers.edit") : t("markers.add"), on: { submit: (e) => { e.preventDefault(); exclusive(save).catch(ctx.fail); } } },
    h("h2", { text: marker ? t("markers.editTitle", { name: markerName(ctx, marker) }) : t("markers.add") }),
    name ? name.element : null,
    unit || grp ? h("div", { class: "grid-2" }, unit.element, grp.element) : h("p", { class: "muted", text: t("markers.presetNote", { unit: view.unit }) }),
    rng.block,
    h("p", { class: "field-hint", text: t("markers.rangeHint") }),
    h("div", { class: "row" }, button({ label: t("common.save"), variant: "primary", type: "submit" }), button({ label: t("common.cancel"), onClick: onDone }))
  );
}

export async function renderMarkers(container, ctx) {
  const { t, tp } = ctx.i18n;
  const model = await ctx.load();
  const done = () => { state.adding = false; state.editing = null; renderMarkers(container, ctx); };

  const q = norm(state.query);
  const visible = model.markers.filter((m) => {
    if (state.only && !model.series.has(m.id)) return false;
    return !q || norm(markerName(ctx, m)).includes(q) || norm(m.name).includes(q);
  });
  const search = field({ label: t("markers.search"), type: "search", value: state.query, autocomplete: "off", id: "marker-search" });
  search.input.addEventListener("input", () => {
    state.query = search.input.value;
    const pos = search.input.selectionStart;
    renderMarkers(container, ctx).then(() => { const i = document.getElementById("marker-search"); i?.focus(); i?.setSelectionRange(pos, pos); });
  });
  const only = h("label", { class: "check", for: "marker-only" }, h("input", { type: "checkbox", id: "marker-only", checked: state.only, on: { change: (e) => { state.only = e.target.checked; renderMarkers(container, ctx); } } }), t("markers.onlyWithResults"));

  const groups = GROUPS.map((g) => {
    const list = visible.filter((m) => m.group === g);
    if (!list.length) return null;
    return h(
      "section",
      { class: "panel list-panel", "aria-labelledby": `g-${g}` },
      h("h2", { id: `g-${g}`, text: groupName(ctx, g) }),
      h(
        "ul",
        { class: "mlist" },
        list.map((m) => {
          const v = markerView(model, m, ctx.settings.units);
          return h(
            "li",
            {},
            h("div", {}, h("a", { class: "linkbtn name", href: `#/marker/${m.id}`, text: markerName(ctx, m) }), h("div", { class: "unit", text: v.unit })),
            h("span", { class: "unit", text: rangeText(ctx, v.low, v.high, v.unit) }),
            h("span", { class: "unit", text: model.series.has(m.id) ? tp("count.results", model.series.get(m.id).length) : "" }),
            h("div", { class: "actions" }, button({ label: t("common.edit"), ariaLabel: t("markers.editAria", { name: markerName(ctx, m) }), onClick: () => { state.editing = m.id; state.adding = false; renderMarkers(container, ctx).then(() => container.querySelector("form input")?.focus()); } }))
          );
        })
      )
    );
  }).filter(Boolean);

  const editing = state.editing ? model.markerById.get(state.editing) : null;
  const form = state.adding
    ? markerForm(ctx, { marker: null, view: null, onDone: done })
    : editing
    ? markerForm(ctx, { marker: editing, view: markerView(model, editing, ctx.settings.units), onDone: done })
    : null;

  container.replaceChildren(
    pageHeader({ title: t("markers.title"), sub: tp("count.markers", model.markers.length), actions: [button({ label: t("markers.add"), variant: "primary", onClick: () => { state.adding = true; state.editing = null; renderMarkers(container, ctx).then(() => container.querySelector("form input")?.focus()); } })] }),
    h("div", { class: "stack", }, form, h("div", { class: "grid-2" }, search.element, only), groups.length ? groups : emptyState({ title: t("markers.noMatchTitle"), text: t("markers.noMatchText") }))
  );
  ctx.onExternalChange(() => renderMarkers(container, ctx));
}

let editingRange = null;

export async function renderMarkerDetail(container, ctx, id) {
  const { t, tp, formatNumber, formatDelta, formatDate, formatMonthYear } = ctx.i18n;
  const model = await ctx.load();
  const marker = model.markerById.get(id);
  if (!marker) {
    container.replaceChildren(pageHeader({ title: t("detail.notFound") }), emptyState({ title: t("detail.notFound"), text: t("detail.notFoundText"), action: link("#/markers", t("nav.markers"), "btn btn-secondary") }));
    return;
  }
  const v = markerView(model, marker, ctx.settings.units);
  const name = markerName(ctx, marker);
  const labs = new Set(v.points.map((p) => p.test.lab).filter(Boolean));
  const sample = v.points.some((p) => p.test.sample);
  const rerender = () => { editingRange = null; renderMarkerDetail(container, ctx, id); };

  const editBtn = button({ label: t("detail.editRange"), onClick: () => { editingRange = id; renderMarkerDetail(container, ctx, id).then(() => container.querySelector("#ref-low")?.focus()); } });
  const delBtn = marker.custom && !v.points.length
    ? button({ label: t("detail.deleteMarker"), variant: "danger", onClick: async () => {
        const { confirmed } = await confirmDialog({ title: t("detail.deleteMarkerTitle"), message: t("detail.deleteMarkerText", { name }), confirmLabel: t("common.delete"), cancelLabel: t("common.cancel"), danger: true });
        if (!confirmed) return;
        try { await deleteCustomMarker(ctx.store, id); ctx.notify(t("markers.deleted"), "success"); location.hash = "#/markers"; } catch (e) { ctx.fail(e); }
      } })
    : null;

  const rangePanel = editingRange === id
    ? (() => {
        const rng = bothRanges(ctx, v);
        const exclusive = singleFlight((fn) => fn());
        const submit = async () => {
          const r = rng.read();
          if (!r) return;
          try {
            await ctx.store.update(C.markers, id, r);
            ctx.notify(t("markers.updated"), "success");
            rerender();
          } catch (err) {
            ctx.fail(err);
          }
        };
        return h(
          "form",
          { class: "panel stack", novalidate: true, "aria-label": t("detail.editRange"), on: { submit: (e) => { e.preventDefault(); exclusive(submit).catch(ctx.fail); } } },
          h("h2", { text: t("detail.rangesTitle") }),
          rng.block,
          h("p", { class: "field-hint", text: t("markers.rangeHint") }),
          h("div", { class: "row" }, button({ label: t("common.save"), variant: "primary", type: "submit" }), button({ label: t("common.cancel"), onClick: rerender }))
        );
      })()
    : h(
        "div",
        { class: "panel stack", id: "ranges-panel" },
        h("h2", { text: t("detail.rangesTitle") }),
        h("div", {}, h("div", { class: "unit", text: t("range.lab") }), h("p", { id: "range-lab", text: rangeText(ctx, v.refLow, v.refHigh, v.unit) })),
        h("div", {}, h("div", { class: "unit", text: t("range.target") }), h("p", { id: "range-target", text: rangeText(ctx, v.targetLow, v.targetHigh, v.unit) })),
        h("p", { class: "note", id: "range-used", text: t(v.rangeSource === "target" ? "range.usedTarget" : v.rangeSource === "lab" ? "range.usedLab" : "range.usedNone") }),
        h("p", { class: "note", text: t("detail.rangeNote") })
      );

  const latest = v.latest;
  const side = latest
    ? h(
        "div",
        { class: "panel" },
        h("div", { class: "unit", text: t("detail.latestOn", { date: formatMonthYear(latest.test.date) }) }),
        h("div", { class: "big" }, formatNumber(latest.value), " ", h("small", { text: v.unit })),
        h("p", {}, h("span", { class: `pill ${statusClass(v.status)}`.trim(), text: statusText(ctx, v.status) })),
        h("div", { class: "kv" }, v.sinceFirst === null ? null : h("div", {}, h("b", { text: formatDelta(v.sinceFirst) }), h("span", { text: t("overview.sinceFirst") })), v.sinceLast === null ? null : h("div", {}, h("b", { text: formatDelta(v.sinceLast) }), h("span", { text: t("col.sinceLast") })))
      )
    : null;

  const rowsDesc = [...v.points].reverse();
  const resultsTable = rowsDesc.length
    ? h(
        "div",
        { class: "panel" },
        h("h2", { text: t("detail.allResults") }),
        table({
          caption: t("detail.allResults"),
          columns: [
            { key: "date", label: t("col.date"), nowrap: true, render: (p) => formatDate(p.test.date) },
            { key: "lab", label: t("col.lab"), render: (p) => p.test.lab },
            { key: "value", label: t("col.result"), align: "num", nowrap: true, render: (p) => h("div", {}, h("b", { text: `${formatNumber(p.value)} ${v.unit}` }), p.converted ? h("div", { class: "unit", text: t("detail.asEntered", { value: formatNumber(p.result.value), unit: p.enteredUnit }) }) : null) },
            { key: "range", label: t("col.reportRange"), render: (p) => (p.reportLow === null && p.reportHigh === null ? "" : rangeText(ctx, p.reportLow, p.reportHigh, v.unit)) },
            { key: "status", label: t("col.now"), render: (p) => statusEl(ctx, p.status) },
            { key: "note", label: t("col.note"), render: (p) => p.result.note || "" },
          ],
          rows: rowsDesc,
        })
      )
    : emptyState({ title: t("detail.noResultsTitle"), text: t("detail.noResultsText"), action: link(`#/test/new/${id}`, t("detail.addResult"), "btn btn-primary") });

  container.replaceChildren(
    pageHeader({
      crumb: [h("a", { href: "#/markers", text: t("nav.markers") }), ` / ${name}`],
      title: name,
      sub: v.points.length ? t("detail.sub", { results: tp("count.results", v.points.length), labs: tp("count.labs", labs.size) }) : t("detail.subEmpty", { unit: v.unit }),
      tag: sample ? t("tag.sample") : null,
      actions: [editBtn, delBtn, link(`#/test/new/${id}`, t("detail.addResult"), "btn btn-primary")].filter(Boolean),
    }),
    h("div", { class: "two" }, v.points.length ? h("div", { class: "panel" }, chartFor(ctx, v, { height: 280, valueLabels: true, notes: model.notes })) : h("div", { class: "panel muted", text: t("detail.noChart") }), h("div", { class: "col" }, side, rangePanel)),
    h("div", { class: "section-gap" }, resultsTable)
  );
  ctx.onExternalChange(() => renderMarkerDetail(container, ctx, id));
}
