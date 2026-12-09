// Oranlar: kullanicinin tanimladigi A / B belirteci (hazir oran yok). Kendi grafigi, tablosu ve (istege bagli) kendi araligi.
import { chartHost, lineChart } from "../../core/chart.js";
import { noteMarks, ratioView } from "../../core/model.js";
import { numberErrorKey, parseOptional, plainNumber } from "../../core/numbers.js";
import { C, saveRatio } from "../../core/repo.js";
import { singleFlight } from "../../core/safe.js";
import { button, confirmDialog, emptyState, field, h, table } from "../../core/ui.js";
import { link, markerName, pageHeader, rangeText, statusEl } from "./common.js";

let formFor = null; // "new" | oran kimligi | null

export async function renderRatios(container, ctx) {
  const { t, formatNumber, formatDate } = ctx.i18n;
  const model = await ctx.load();
  const exclusive = singleFlight((fn) => fn());
  const redraw = () => renderRatios(container, ctx);
  const views = model.ratios.map((r) => ratioView(model, r));
  const editing = formFor && formFor !== "new" ? model.ratios.find((r) => r.id === formFor) ?? null : null;

  const form = () => {
    const name = field({ label: t("ratios.name"), value: editing?.name ?? "", required: true, maxlength: 60, autocomplete: "off", id: "ratio-name" });
    const opts = (id) => model.markers.map((m) => h("option", { value: m.id, text: markerName(ctx, m), selected: m.id === id }));
    const num = h("select", { id: "ratio-num" }, h("option", { value: "", text: t("form.addMarkerPick") }), opts(editing?.numeratorId));
    const den = h("select", { id: "ratio-den" }, h("option", { value: "", text: t("form.addMarkerPick") }), opts(editing?.denominatorId));
    const low = field({ label: t("field.rangeLow"), value: Number.isFinite(editing?.rangeLow) ? plainNumber(editing.rangeLow) : "", inputmode: "decimal", autocomplete: "off", id: "ratio-low" });
    const high = field({ label: t("field.rangeHigh"), value: Number.isFinite(editing?.rangeHigh) ? plainNumber(editing.rangeHigh) : "", inputmode: "decimal", autocomplete: "off", id: "ratio-high" });
    const save = async () => {
      const nm = name.input.value.trim();
      const lo = parseOptional(low.input.value), hi = parseOptional(high.input.value);
      name.setError(nm ? "" : t("error.nameRequired"));
      low.setError(Number.isNaN(lo) ? t(numberErrorKey(low.input.value)) : "");
      high.setError(Number.isNaN(hi) ? t(numberErrorKey(high.input.value)) : "");
      if (!nm) return name.input.focus();
      if (Number.isNaN(lo) || Number.isNaN(hi)) return;
      if (!num.value || !den.value || num.value === den.value) return ctx.notify(t("ratios.pickTwo"), "error");
      if (lo !== null && hi !== null && lo > hi) return high.setError(t("error.rangeOrder"));
      try { await saveRatio(ctx.store, ctx.profileId, { name: nm, numeratorId: num.value, denominatorId: den.value, rangeLow: lo, rangeHigh: hi }, editing?.id ?? null); } catch (e) { return ctx.fail(e); }
      ctx.notify(t("ratios.saved"), "success");
      formFor = null;
      await redraw();
    };
    return h(
      "form",
      { class: "panel stack", novalidate: true, "aria-label": editing ? t("ratios.edit") : t("ratios.add"), on: { submit: (e) => { e.preventDefault(); exclusive(save).catch(ctx.fail); } } },
      h("h2", { text: editing ? t("ratios.edit") : t("ratios.add") }),
      name.element,
      h("div", { class: "grid-2" }, h("div", { class: "field" }, h("label", { for: "ratio-num", text: t("ratios.numerator") }), num), h("div", { class: "field" }, h("label", { for: "ratio-den", text: t("ratios.denominator") }), den)),
      h("h3", { text: t("ratios.rangeTitle") }),
      h("div", { class: "grid-2" }, low.element, high.element),
      h("p", { class: "field-hint", text: t("ratios.rangeHint") }),
      h("p", { class: "field-hint", text: t("ratios.unitsNote") }),
      h("div", { class: "row" }, button({ label: t("common.save"), variant: "primary", type: "submit" }), button({ label: t("common.cancel"), onClick: async () => { formFor = null; await redraw(); } }))
    );
  };

  const list = views.length
    ? h(
        "div",
        { class: "panel" },
        table({
          caption: t("ratios.title"),
          columns: [
            { key: "name", label: t("ratios.name"), render: (v) => h("div", {}, h("b", { text: v.ratio.name }), h("div", { class: "unit", text: v.a && v.b ? t("ratios.formula", { a: markerName(ctx, v.a), b: markerName(ctx, v.b) }) : "" })) },
            { key: "latest", label: t("ratios.latest"), align: "num", nowrap: true, render: (v) => (v.latest ? formatNumber(v.latest.value) : "—") },
            { key: "status", label: t("col.now"), render: (v) => statusEl(ctx, v.status) },
            { key: "open", label: t("col.actions"), actions: true, nowrap: true, render: (v) => h("div", { class: "row" }, h("a", { class: "btn btn-secondary btn-small", href: `#/ratio/${v.ratio.id}`, "aria-label": t("ratios.openAria", { name: v.ratio.name }), text: t("ratios.open") })) },
          ],
          rows: views,
        })
      )
    : emptyState({ title: t("ratios.emptyTitle"), text: t("ratios.emptyText") });

  container.replaceChildren(
    pageHeader({ title: t("ratios.title"), sub: t("ratios.sub"), actions: [button({ label: t("ratios.add"), variant: "primary", onClick: async () => { formFor = "new"; await redraw(); container.querySelector("#ratio-name")?.focus(); } })] }),
    h("div", { class: "stack section-gap" }, formFor ? form() : null, list)
  );
  ctx.onExternalChange(redraw);
}

export async function renderRatioDetail(container, ctx, id) {
  const { t, formatNumber, formatDate, formatShortDate } = ctx.i18n;
  const model = await ctx.load();
  const ratio = model.ratios.find((r) => r.id === id);
  if (!ratio) {
    container.replaceChildren(pageHeader({ title: t("ratios.notFound") }), emptyState({ title: t("ratios.notFound"), text: "", action: link("#/ratios", t("ratios.title"), "btn btn-secondary") }));
    return;
  }
  const v = ratioView(model, ratio);
  const marks = noteMarks(v.points.map((p) => p.test.date), model.notes);
  const axis = ctx.i18n.formatAxisDates(v.points.map((p) => p.test.date));
  const pts = v.points.map((p, i) => ({ value: p.value, label: axis[i], status: p.status }));
  const del = button({ label: t("ratios.deleteBtn"), variant: "danger", onClick: async () => {
    const { confirmed } = await confirmDialog({ title: t("ratios.deleteTitle"), message: t("ratios.deleteText", { name: ratio.name }), confirmLabel: t("common.delete"), cancelLabel: t("common.cancel"), danger: true });
    if (!confirmed) return;
    try { await ctx.store.remove(C.ratios, id); ctx.notify(t("ratios.deleted"), "success"); location.hash = "#/ratios"; } catch (e) { ctx.fail(e); }
  } });
  const chart = pts.length
    ? chartHost((w) => lineChart(pts, v.low, v.high, {
        width: w, height: 280, valueLabels: true, fmt: formatNumber, marks,
        topLabel: Number.isFinite(v.high) ? t("chart.top", { n: formatNumber(v.high) }) : "",
        bottomLabel: Number.isFinite(v.low) ? t("chart.bottom", { n: formatNumber(v.low) }) : "",
        ariaLabel: t("chart.aria", { name: ratio.name, unit: "", count: pts.length }),
      }))
    : h("p", { class: "muted", text: t("ratios.noPoints") });
  container.replaceChildren(
    pageHeader({
      crumb: [h("a", { href: "#/ratios", text: t("ratios.title") }), ` / ${ratio.name}`],
      title: ratio.name,
      sub: v.a && v.b ? t("ratios.formula", { a: markerName(ctx, v.a), b: markerName(ctx, v.b) }) : "",
      actions: [button({ label: t("ratios.edit"), onClick: () => { formFor = id; location.hash = "#/ratios"; } }), del],
    }),
    h(
      "div",
      { class: "two" },
      h("div", { class: "panel" }, chart),
      h("div", { class: "col" }, h("div", { class: "panel stack" }, h("h2", { text: t("ratios.rangeTitle") }), h("p", { text: rangeText(ctx, v.low, v.high) }), h("p", { class: "note", text: t("ratios.unitsNote") })))
    ),
    v.points.length
      ? h("div", { class: "section-gap panel" }, table({
          caption: t("ratios.title"),
          columns: [
            { key: "date", label: t("col.date"), nowrap: true, render: (p) => formatDate(p.test.date) },
            { key: "value", label: t("ratios.value"), align: "num", render: (p) => formatNumber(p.value) },
            { key: "status", label: t("col.now"), render: (p) => statusEl(ctx, p.status) },
          ],
          rows: [...v.points].reverse(),
        }))
      : null
  );
  ctx.onExternalChange(() => renderRatioDetail(container, ctx, id));
}
