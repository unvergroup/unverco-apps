// Tests (liste) ve "Add a test" formu: tarih, laboratuvar, not; belirtec satirlari; CSV ice aktarma (sutun eslesmesi).
import { EditionLimitError } from "../../core/edition.js";
import { GROUPS, PANELS, presetId } from "../../core/markers-data.js";
import { isPastDate, todayIso } from "../../core/model.js";
import { plainNumber } from "../../core/numbers.js";
import { C, deleteTest, saveTest } from "../../core/repo.js";
import { singleFlight } from "../../core/safe.js";
import { collectEntries } from "../../core/test-form.js";
import { convert, displayUnit, normUnit, unitChoices } from "../../core/units.js";
import { familyOfMarker } from "../../core/markers-data.js";
import { button, confirmDialog, emptyState, field, h, table } from "../../core/ui.js";
import { groupName, link, markerName, pageHeader } from "./common.js";

const DEFAULT_ROWS = ["ldl", "hdl", "triglycerides", "hba1c", "glucose", "vitD"];
const round4 = (n) => Math.round(n * 1e4) / 1e4;

export async function renderTests(container, ctx) {
  const { t, tp, formatDate } = ctx.i18n;
  const model = await ctx.load();
  const counts = new Map();
  for (const r of model.results) counts.set(r.testId, (counts.get(r.testId) ?? 0) + 1);
  const rows = [...model.tests].reverse();
  const lim = ctx.edition.check(C.tests, model.tests.length);
  container.replaceChildren(
    pageHeader({ title: t("tests.title"), sub: tp("count.tests", model.tests.length), actions: [link("#/test/new", t("tests.add"), "btn btn-primary")] }),
    h(
      "div",
      { class: "stack section-gap" },
      ctx.edition.isDemo && Number.isFinite(lim.limit) ? h("p", { class: "banner", role: "status", text: t("demo.badge", { count: model.tests.length, limit: lim.limit }) }) : null,
      rows.length
        ? h(
            "div",
            { class: "panel" },
            table({
              caption: t("tests.title"),
              columns: [
                { key: "date", label: t("col.date"), nowrap: true, render: (x) => formatDate(x.date) },
                { key: "lab", label: t("col.lab"), render: (x) => x.lab || "" },
                { key: "n", label: t("col.results"), align: "num", render: (x) => String(counts.get(x.id) ?? 0) },
                { key: "note", label: t("col.note"), render: (x) => x.note || "" },
                { key: "open", label: t("col.actions"), actions: true, nowrap: true, render: (x) => h("div", { class: "row" }, h("a", { class: "btn btn-secondary btn-small", href: `#/test/${x.id}`, "aria-label": t("tests.openAria", { date: formatDate(x.date) }), text: t("tests.open") })) },
              ],
              rows,
            })
          )
        : emptyState({ title: t("tests.emptyTitle"), text: t("tests.emptyText"), action: link("#/test/new", t("tests.add"), "btn btn-primary") })
    )
  );
  ctx.onExternalChange(() => renderTests(container, ctx));
}

export async function renderTestForm(container, ctx, { testId = null, markerId = null } = {}) {
  const { t, tp, formatNumber } = ctx.i18n;
  let model = await ctx.load();
  const editing = testId ? model.testById.get(testId) : null;
  if (testId && !editing) {
    container.replaceChildren(pageHeader({ title: t("tests.notFound") }), emptyState({ title: t("tests.notFound"), text: t("tests.notFoundText"), action: link("#/tests", t("nav.tests"), "btn btn-secondary") }));
    return;
  }
  const pref = ctx.settings.units;
  const exclusive = singleFlight((fn) => fn());
  const rowsBox = h("div", { id: "rows" });
  const rows = []; // { marker, value, unit, low, high, note, auto }

  // ---- Satir uretimi
  const unitControl = (marker, unit) => {
    const fam = familyOfMarker(marker);
    const choices = unitChoices(fam);
    if (choices) {
      const opts = choices.some((c) => normUnit(c) === normUnit(unit)) ? choices : [...choices, unit];
      const sel = h("select", { "aria-label": t("form.unitFor", { name: markerName(ctx, marker) }) }, opts.map((o) => h("option", { value: o, text: o, selected: normUnit(o) === normUnit(unit) })));
      return sel;
    }
    return h("input", { type: "text", value: unit, maxlength: 24, autocomplete: "off", "aria-label": t("form.unitFor", { name: markerName(ctx, marker) }) });
  };
  const shown = (n) => (Number.isFinite(n) ? plainNumber(round4(n)) : "");
  const addRow = (marker, init = null) => {
    if (rows.some((r) => r.marker.id === marker.id)) return rows.find((r) => r.marker.id === marker.id);
    const fam = familyOfMarker(marker);
    const dUnit = init?.unit || displayUnit(marker.unit, fam, pref);
    // Yeni satirda aralik, belirtecin kullanici araligindan (gosterim birimine cevrilerek) gelir.
    const cv = (n) => (Number.isFinite(n) ? convert(n, marker.unit, dUnit, fam).value : null);
    const lowInit = init ? init.low : shown(cv(marker.rangeLow));
    const highInit = init ? init.high : shown(cv(marker.rangeHigh));
    const name = markerName(ctx, marker);
    const value = h("input", { type: "text", class: "vin-input", inputmode: "decimal", autocomplete: "off", value: init?.value ?? "", "aria-label": t("form.resultFor", { name }), placeholder: t("form.result") });
    const unit = unitControl(marker, dUnit);
    const low = h("input", { type: "text", inputmode: "decimal", autocomplete: "off", value: lowInit ?? "", "aria-label": t("form.lowFor", { name }), placeholder: t("form.low") });
    const high = h("input", { type: "text", inputmode: "decimal", autocomplete: "off", value: highInit ?? "", "aria-label": t("form.highFor", { name }), placeholder: t("form.high") });
    const note = h("input", { type: "text", maxlength: 200, autocomplete: "off", value: init?.note ?? "", "aria-label": t("form.noteFor", { name }) });
    const row = { marker, value, unit, low, high, note, auto: { low: lowInit ?? "", high: highInit ?? "", unit: dUnit } };
    // Birim degisince (ve araligi kullanici elle degistirmediyse) aralik yeni birime cevrilir.
    if (unit.tagName === "SELECT") {
      unit.addEventListener("change", () => {
        const to = unit.value;
        for (const [inp, key, src] of [[low, "low", marker.rangeLow], [high, "high", marker.rangeHigh]]) {
          if (inp.value === row.auto[key]) { const c = Number.isFinite(src) ? convert(src, marker.unit, to, fam).value : null; inp.value = shown(c); row.auto[key] = inp.value; }
        }
      });
    }
    const el = h(
      "div",
      { class: "frow", dataset: { marker: marker.id } },
      h("div", {}, h("div", { class: "name", text: name }), h("div", { class: "unit", text: groupName(ctx, marker.group) })),
      h("div", { class: "vin" }, h("span", { class: "mlab", "aria-hidden": "true", text: t("form.result") }), value),
      h("div", { class: "uin" }, h("span", { class: "mlab", "aria-hidden": "true", text: t("form.unit") }), unit),
      h("div", { class: "lin" }, h("span", { class: "mlab", "aria-hidden": "true", text: t("form.colLow") }), low),
      h("div", { class: "hin" }, h("span", { class: "mlab", "aria-hidden": "true", text: t("form.colHigh") }), high),
      h("details", {}, h("summary", { text: t("form.noteToggle") }), h("div", { class: "field" }, note))
    );
    row.el = el;
    if (init?.note) el.querySelector("details").open = true;
    rows.push(row);
    rowsBox.append(el);
    value.addEventListener("input", updateCount);
    return row;
  };

  // ---- Baslangic satirlari
  const byOrder = new Map(model.markers.map((m, i) => [m.id, i]));
  const sortM = (a, b) => (byOrder.get(a.id) ?? 0) - (byOrder.get(b.id) ?? 0);
  if (editing) {
    for (const r of model.results.filter((x) => x.testId === editing.id)) {
      const m = model.markerById.get(r.markerId);
      if (m) addRow(m, { value: plainNumber(r.value), unit: r.unit, low: Number.isFinite(r.rangeLow) ? plainNumber(r.rangeLow) : "", high: Number.isFinite(r.rangeHigh) ? plainNumber(r.rangeHigh) : "", note: r.note ?? "" });
    }
    rows.sort((a, b) => sortM(a.marker, b.marker)).forEach((r) => rowsBox.append(r.el));
  } else {
    const first = markerId ? model.markerById.get(markerId) : null;
    if (first) addRow(first);
    const last = model.tests.at(-1);
    const prev = last ? model.results.filter((r) => r.testId === last.id).map((r) => model.markerById.get(r.markerId)).filter(Boolean).sort(sortM) : DEFAULT_ROWS.map((k) => model.markerById.get(presetId(k, ctx.profileId))).filter(Boolean);
    for (const m of prev.slice(0, 14)) addRow(m);
  }

  // ---- Sag sutun: tahlil bilgisi
  const date = field({ label: t("form.date"), type: "date", value: editing?.date ?? todayIso(), required: true, id: "test-date" });
  const labs = [...new Set(model.tests.map((x) => x.lab).filter(Boolean))];
  const lab = field({ label: t("form.lab"), value: editing?.lab ?? "", maxlength: 80, autocomplete: "off", list: "lab-list", id: "test-lab" });
  const labList = h("datalist", { id: "lab-list" }, labs.map((l) => h("option", { value: l })));
  const note = field({ label: t("form.note"), value: editing?.note ?? "", multiline: true, maxlength: 500, id: "test-note" });

  // ---- Belirtec ekle
  const addSel = h("select", { id: "add-marker", "aria-label": t("form.addMarker") });
  const fillAddSel = () => {
    const used = new Set(rows.map((r) => r.marker.id));
    addSel.replaceChildren(h("option", { value: "", text: t("form.addMarkerPick") }), ...GROUPS.map((g) => {
      const list = model.markers.filter((m) => m.group === g && !used.has(m.id));
      return list.length ? h("optgroup", { label: groupName(ctx, g) }, list.map((m) => h("option", { value: m.id, text: markerName(ctx, m) }))) : null;
    }).filter(Boolean));
  };
  fillAddSel();
  const addRowBtn = button({ label: t("form.addRow"), onClick: () => {
    const m = model.markerById.get(addSel.value);
    if (!m) return;
    const r = addRow(m);
    fillAddSel();
    r.value.focus();
    updateCount();
  } });

  const count = h("p", { class: "note", id: "fill-count", role: "status" });
  function updateCount() { count.textContent = t("form.filled", { filled: rows.filter((r) => r.value.value.trim()).length, total: rows.length }); }
  const summaryErr = h("p", { class: "field-error", id: "form-error", role: "alert" });

  // ---- Panel sablonu (yalniz ad + birim) ve "Copy markers from last test"
  const panelSel = h("select", { id: "add-panel", "aria-label": t("form.addPanel") }, h("option", { value: "", text: t("form.addPanelPick") }), Object.keys(PANELS).map((k) => h("option", { value: k, text: t(`panel.${k}`) })));
  const addMarkers = (list) => {
    let added = 0;
    for (const m of list) if (m && !rows.some((r) => r.marker.id === m.id)) { addRow(m); added++; }
    fillAddSel();
    updateCount();
    ctx.notify(t("form.rowsAdded", { n: added }), added ? "success" : "info");
  };
  const addPanelBtn = button({ label: t("form.addPanelBtn"), onClick: () => {
    if (!panelSel.value) return panelSel.focus();
    addMarkers(PANELS[panelSel.value].map((k) => model.markerById.get(presetId(k, ctx.profileId))));
  } });
  const copyBtn = button({ label: t("form.copyLast"), onClick: () => {
    const last = model.tests.filter((x) => x.id !== editing?.id).at(-1);
    if (!last) return ctx.notify(t("form.copyLastNone"), "info");
    addMarkers(model.results.filter((r) => r.testId === last.id).map((r) => model.markerById.get(r.markerId)).filter(Boolean).sort(sortM));
  } });

  // ---- Kaydet
  const save = async () => {
    summaryErr.textContent = "";
    for (const r of rows) for (const i of [r.value, r.low, r.high]) i.removeAttribute("aria-invalid");
    date.setError("");
    const dv = date.input.value;
    if (!isPastDate(dv)) { date.setError(t(/^\d{4}-\d{2}-\d{2}$/.test(dv) ? "error.dateRange" : "error.dateInvalid")); return date.input.focus(); }
    const { entries, errors, negative } = collectEntries(rows.map((r) => ({ markerId: r.marker.id, value: r.value.value, unit: r.unit.value, low: r.low.value, high: r.high.value, note: r.note.value })));
    if (errors.length) {
      for (const e of errors) rows[e.index][e.field === "value" ? "value" : e.field === "low" ? "low" : "high"].setAttribute("aria-invalid", "true");
      for (const e of errors.filter((x) => x.field === "range")) rows[e.index].high.setAttribute("aria-invalid", "true");
      summaryErr.textContent = t(errors.some((x) => x.limit === "size") ? "form.fixLimit" : errors.some((x) => x.limit === "decimals") ? "form.fixDecimals" : "form.fixFields");
      const bad = rows[errors[0].index];
      return (errors[0].field === "value" ? bad.value : bad.low).focus();
    }
    if (!entries.length) { summaryErr.textContent = t("form.needOne"); return rows[0]?.value.focus(); }
    if (negative) {
      const { confirmed } = await confirmDialog({ title: t("form.negTitle"), message: t("form.negText"), confirmLabel: t("form.negConfirm"), cancelLabel: t("common.cancel") });
      if (!confirmed) return rows.find((r) => Number.parseFloat(r.value.value.replace(",", ".")) < 0)?.value.focus();
    }
    try {
      await saveTest({ store: ctx.store, edition: ctx.edition, fields: { date: dv, lab: lab.input.value.trim(), note: note.input.value.trim() }, entries, editingId: editing?.id ?? null, profileId: ctx.profileId });
    } catch (err) {
      if (err instanceof EditionLimitError) return ctx.notify(t("demo.limitTests", { limit: err.limit }), "warn");
      return ctx.fail(err);
    }
    if (ctx.requestPersist) ctx.requestPersist();
    ctx.notify(t(editing ? "form.updated" : "form.saved"), "success");
    location.hash = "#/overview";
  };

  const del = editing
    ? button({ label: t("form.delete"), variant: "danger", onClick: () => exclusive(async () => {
        const { confirmed } = await confirmDialog({ title: t("form.deleteTitle"), message: t("form.deleteText", { date: ctx.i18n.formatDate(editing.date) }), confirmLabel: t("common.delete"), cancelLabel: t("common.cancel"), danger: true });
        if (!confirmed) return;
        await deleteTest(ctx.store, editing.id);
        ctx.notify(t("form.deleted"), "success");
        location.hash = "#/tests";
      }).catch(ctx.fail) })
    : null;

  const form = h(
    "form",
    { novalidate: true, "aria-label": editing ? t("form.editTitle") : t("tests.add"), on: { submit: (e) => { e.preventDefault(); exclusive(save).catch(ctx.fail); } } },
    pageHeader({
      crumb: [h("a", { href: "#/tests", text: t("nav.tests") }), ` / ${editing ? ctx.i18n.formatDate(editing.date) : t("form.newCrumb")}`],
      title: editing ? t("form.editTitle") : t("tests.add"),
      sub: t("form.sub"),
      actions: [link("#/import", t("csv.import"), "btn btn-secondary"), del, button({ label: t("form.save"), variant: "primary", type: "submit" })].filter(Boolean),
    }),
    h(
      "div",
      { class: "two" },
      h(
        "div",
        { class: "panel" },
        h("div", { class: "frow head" }, h("span", { text: t("form.colMarker") }), h("span", { text: t("form.result") }), h("span", { text: t("form.unit") }), h("span", { text: t("form.colLow") }), h("span", { text: t("form.colHigh") })),
        rowsBox,
        h("div", { class: "row" }, h("div", { class: "field" }, addSel), addRowBtn),
        h("div", { class: "row" }, h("div", { class: "field" }, panelSel), addPanelBtn, copyBtn),
        count,
        h("p", { class: "note", text: t("form.leaveEmpty") }),
        summaryErr
      ),
      h("div", { class: "col" }, h("div", { class: "panel stack" }, h("h2", { text: t("form.about") }), date.element, lab.element, labList, note.element), h("div", { class: "panel" }, h("h2", { text: t("form.unitsTitle") }), h("p", { class: "note", text: t("form.unitsNote") })))
    )
  );
  container.replaceChildren(form);
  updateCount();
  if (!editing) (rows.find((r) => r.marker.id === markerId) ?? rows[0])?.value.focus();
}
