// Overview: belirtec tablosu (aralik seridi + durum), secili belirtec grafigi, yaklasan hatirlaticilar.
import { chartHost, lineChart } from "../../core/chart.js";
import { markerView, markersWithResults, noteMarks, todayIso } from "../../core/model.js";
import { backupDue, dueKey } from "../../core/backup-reminder.js";
import { backupNow } from "../../core/data-actions.js";
import { C } from "../../core/repo.js";
import { button, emptyState, h } from "../../core/ui.js";
import { link, markerName, pageHeader, rangeText, ribbon, statusEl } from "./common.js";

let selected = null; // oturum boyunca secili belirtec

export function chartFor(ctx, view, { height = 170, valueLabels = false, notes = [] } = {}) {
  const { t, formatNumber, formatAxisDates } = ctx.i18n;
  const axis = formatAxisDates(view.points.map((p) => p.test.date));
  const pts = view.points.map((p, i) => ({ value: p.value, label: axis[i], status: p.status }));
  const name = markerName(ctx, view.marker);
  const marks = noteMarks(view.points.map((p) => p.test.date), notes);
  return chartHost((w) =>
    lineChart(pts, view.low, view.high, {
      width: w, height, valueLabels, fmt: formatNumber, marks,
      topLabel: Number.isFinite(view.high) ? t("chart.top", { n: formatNumber(view.high) }) : "",
      bottomLabel: Number.isFinite(view.low) ? t("chart.bottom", { n: formatNumber(view.low) }) : "",
      ariaLabel: t("chart.aria", { name, unit: view.unit, count: pts.length }),
    })
  );
}

export async function renderOverview(container, ctx) {
  const { t, tp, formatNumber, formatDelta, formatDate, formatMonthYear } = ctx.i18n;
  const model = await ctx.load();
  const withRes = markersWithResults(model);
  const sample = model.tests.some((x) => x.sample);
  const actions = [link("#/summary", t("overview.createSummary"), "btn btn-secondary hide-m"), link("#/test/new", t("tests.add"), "btn btn-primary")];

  if (!model.tests.length) {
    container.replaceChildren(
      pageHeader({ title: t("overview.title"), sub: t("overview.subEmpty"), actions: [link("#/test/new", t("tests.add"), "btn btn-primary")] }),
      h("div", { class: "stack", }, emptyState({ title: t("overview.emptyTitle"), text: t("overview.emptyText"), action: link("#/test/new", t("tests.add"), "btn btn-primary") }))
    );
    return;
  }
  const dates = model.tests.map((x) => x.date);
  const sub = t("overview.sub", {
    markers: tp("count.markers", withRes.length),
    tests: tp("count.tests", model.tests.length),
    from: formatMonthYear(dates[0]),
    to: formatMonthYear(dates.at(-1)),
  });
  const views = withRes.map((m) => markerView(model, m, ctx.settings.units));
  if (!selected || !views.some((v) => v.marker.id === selected)) selected = views[0]?.marker.id ?? null;
  const sel = views.find((v) => v.marker.id === selected);

  const rows = views.map((v) => {
    const name = markerName(ctx, v.marker);
    const btn = h("button", { type: "button", class: "linkbtn", text: name, "aria-pressed": String(v.marker.id === selected), on: { click: () => { selected = v.marker.id; renderOverview(container, ctx); } } });
    return h(
      "tr",
      {},
      h("td", {}, btn, h("div", { class: "unit", text: v.unit })),
      h("td", { class: "num" }, h("span", { class: "name", text: formatNumber(v.latest.value) })),
      h("td", { class: "rib-cell" }, ribbon(v)),
      h("td", {}, statusEl(ctx, v.status)),
      h("td", { class: "num since-cell", "data-label": t("col.sinceLast"), text: v.sinceLast === null ? "—" : formatDelta(v.sinceLast) })
    );
  });

  const upcoming = model.reminders.filter((r) => r.date >= todayIso()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  const selChart = sel
    ? h(
        "div",
        { class: "panel" },
        h("h2", { text: markerName(ctx, sel.marker) }),
        h("p", { class: "unit", text: t("overview.chartSub", { unit: sel.unit, tests: tp("count.tests", sel.points.length) }) }),
        chartFor(ctx, sel, { notes: model.notes }),
        h(
          "div",
          { class: "kv" },
          h("div", {}, h("b", { text: formatNumber(sel.latest.value) }), h("span", { text: t("overview.latestOn", { date: formatMonthYear(sel.latest.test.date) }) })),
          sel.sinceFirst === null ? null : h("div", {}, h("b", { text: formatDelta(sel.sinceFirst) }), h("span", { text: t("overview.sinceFirst") })),
          h("div", {}, h("b", { text: rangeText(ctx, sel.low, sel.high) }), h("span", { text: t("overview.yourRange") }))
        ),
        h("p", { class: "note" }, link(`#/marker/${sel.marker.id}`, t("overview.openMarker"), "linkbtn"))
      )
    : null;

  const remBox = h(
    "div",
    { class: "panel" },
    h("h2", { text: t("overview.comingUp") }),
    upcoming.length
      ? upcoming.map((r) => h("div", { class: "rem" }, h("div", {}, h("b", { text: r.title }), h("div", { class: "unit", text: t("overview.reminderYouSet") })), h("span", { text: formatDate(r.date) })))
      : h("p", { class: "muted" }, t("overview.noReminders"), " ", link("#/reminders", t("nav.reminders"), "linkbtn")),
    h("p", { class: "note", text: t("disclaimer") })
  );

  const realTests = (await ctx.store.list(C.tests)).filter((x) => !x.sample).length;
  const due = backupDue({ last: ctx.lastBackup ? ctx.lastBackup() : null, tests: realTests });
  const strip = due && !ctx.ui.backupDismissed
    ? h("div", { class: "banner row", id: "backup-strip", role: "status" }, h("span", { text: t(dueKey(due), { days: due.days, n: due.n }) }),
        button({ label: t("settings.backup"), variant: "primary", onClick: async () => { await backupNow(ctx); ctx.refresh(); } }),
        button({ label: t("common.close"), onClick: () => { ctx.ui.backupDismissed = true; strip.remove(); } }))
    : null;
  container.replaceChildren(
    pageHeader({ title: t("overview.title"), sub, tag: sample ? t("tag.sample") : null, actions }),
    ...(strip ? [strip] : []),
    h(
      "div",
      { class: "grid" },
      h(
        "div",
        { class: "panel" },
        h("div", { class: "spread" }, h("h2", { text: t("overview.markers") }), h("span", { class: "unit", text: t("overview.rangeNote") })),
        h(
          "div",
          { class: "table-wrap" },
          h(
            "table",
            { class: "tbl-over" },
            h("caption", { class: "sr-only", text: t("overview.markers") }),
            h("thead", {}, h("tr", {}, h("th", { scope: "col", text: t("col.marker") }), h("th", { scope: "col", class: "num", text: t("col.latest") }), h("th", { scope: "col", text: t("col.history") }), h("th", { scope: "col", text: t("col.now") }), h("th", { scope: "col", class: "num", text: t("col.sinceLast") }))),
            h("tbody", {}, rows)
          )
        )
      ),
      h("div", { class: "col" }, selChart, remBox)
    )
  );
  ctx.onExternalChange(() => renderOverview(container, ctx));
}
