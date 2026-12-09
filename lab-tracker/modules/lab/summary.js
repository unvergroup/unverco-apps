// Doktor ozeti: secenekler + yazdirilabilir tek sayfa ("kagit"). Logo varsayilan KAPALI.
import { lineChart } from "../../core/chart.js";
import { markerView, markersWithResults, noteMarks, todayIso } from "../../core/model.js";
import { printDocument } from "../../core/print.js";
import { profileName } from "../../core/repo.js";
import { button, emptyState, h } from "../../core/ui.js";
import { link, markerName, pageHeader, rangeText, statusClass, statusText } from "./common.js";

const S = { mode: "all", charts: new Set(), notes: false, timeline: false, logo: false, questions: "" };

export async function renderSummary(container, ctx) {
  const { t, tp, formatNumber, formatDelta, formatDate, formatMonthYear, formatShortDate } = ctx.i18n;
  const model = await ctx.load();
  const views = markersWithResults(model).map((m) => markerView(model, m, ctx.settings.units));
  const paperHost = h("div", { class: "paper-wrap" });

  const buildPaper = () => {
    const shown = views.filter((v) => S.mode === "all" || v.status === "above" || v.status === "below");
    const dates = model.tests.map((x) => x.date);
    const kids = [];
    if (S.logo) kids.push(h("img", { class: "plogo", src: "brand/unverco-logo-siyah.svg", alt: "UNVERCO" }));
    kids.push(h("div", { class: "spread" }, h("h3", { text: t("summary.docTitle") }), h("span", { class: "small", text: t("summary.prepared", { date: formatDate(todayIso()) }) })));
    if (ctx.profiles.length > 1) kids.push(h("p", { class: "small", id: "paper-profile", text: t("profile.summaryFor", { name: profileName(ctx.profile, t) }) }));
    if (!views.length) {
      kids.push(h("p", { class: "small", text: t("summary.empty") }));
    } else {
      kids.push(h("p", { class: "small", text: t("summary.intro", { tests: tp("count.tests", model.tests.length), from: formatMonthYear(dates[0]), to: formatMonthYear(dates.at(-1)) }) }));
      kids.push(
        shown.length
          ? h(
              "div",
              { class: "table-wrap" },
              h(
                "table",
                { class: "data-table" },
                h("caption", { class: "sr-only", text: t("summary.docTitle") }),
                h("thead", {}, h("tr", {}, h("th", { scope: "col", text: t("col.marker") }), h("th", { scope: "col", text: t("summary.latestResult") }), h("th", { scope: "col", text: t("summary.rangeCol") }), h("th", { scope: "col", text: t("col.now") }), h("th", { scope: "col", class: "num", text: t("summary.changeFirst") }))),
                h(
                  "tbody",
                  {},
                  shown.map((v) =>
                    h(
                      "tr",
                      {},
                      h("td", { class: "name", "data-label": t("col.marker"), text: markerName(ctx, v.marker) }),
                      h("td", { class: v.status === "above" || v.status === "below" ? "o" : "", "data-label": t("summary.latestResult"), text: `${formatNumber(v.latest.value)} ${v.unit}` }),
                      h("td", { "data-label": t("summary.rangeCol"), text: rangeText(ctx, v.low, v.high, v.unit) }),
                      h("td", { class: v.status === "above" || v.status === "below" ? "o" : "", "data-label": t("col.now"), text: statusText(ctx, v.status) }),
                      h("td", { class: "num", "data-label": t("summary.changeFirst"), text: v.sinceFirst === null ? "—" : formatDelta(v.sinceFirst) })
                    )
                  )
                )
              )
            )
          : h("p", { class: "small", text: t("summary.noneOutside") })
      );
      const chartViews = views.filter((v) => S.charts.has(v.marker.id));
      if (chartViews.length) {
        kids.push(
          h(
            "div",
            { class: "pcharts" },
            chartViews.map((v) =>
              h(
                "div",
                { class: "pchart" },
                h("h4", { text: `${markerName(ctx, v.marker)} (${v.unit})` }),
                lineChart(v.points.map((p, i, arr) => ({ value: p.value, label: ctx.i18n.formatAxisDates(arr.map((q) => q.test.date))[i], status: p.status })), v.low, v.high, {
                  width: 320, height: 150, fmt: formatNumber,
                  topLabel: Number.isFinite(v.high) ? t("chart.top", { n: formatNumber(v.high) }) : "",
                  bottomLabel: Number.isFinite(v.low) ? t("chart.bottom", { n: formatNumber(v.low) }) : "",
                  ariaLabel: t("chart.aria", { name: markerName(ctx, v.marker), unit: v.unit, count: v.points.length }),
                  marks: S.timeline ? noteMarks(v.points.map((p) => p.test.date), model.notes) : [],
                })
              )
            )
          )
        );
      }
      if (S.notes) {
        const items = [];
        for (const x of model.tests) if (x.note) items.push(`${formatDate(x.date)}${x.lab ? `, ${x.lab}` : ""}: ${x.note}`);
        for (const v of shown) for (const p of v.points) if (p.result.note) items.push(`${markerName(ctx, v.marker)}, ${formatDate(p.test.date)}: ${p.result.note}`);
        if (items.length) kids.push(h("h4", { class: "sec", text: t("summary.notes") }), h("ul", {}, items.map((x) => h("li", { text: x }))));
      }
    }
    if (S.timeline && model.notes.length) kids.push(h("h4", { class: "sec", text: t("notes.title") }), h("ul", { id: "paper-timeline" }, model.notes.map((n) => h("li", { text: `${formatDate(n.date)}: ${n.text}` }))));
    const qs = S.questions.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    if (qs.length) kids.push(h("h4", { class: "sec", text: t("summary.questions") }), h("ul", {}, qs.map((x) => h("li", { text: x }))));
    kids.push(h("p", { class: "small", id: "paper-bring", text: t("summary.bringReports") }));
    kids.push(h("p", { class: "small footline", text: t("summary.footer") }));
    paperHost.replaceChildren(h("div", { class: "paper", id: "paper" }, kids));
  };

  const radio = (value, label) => h("label", { class: "check" }, h("input", { type: "radio", name: "sum-mode", value, checked: S.mode === value, on: { change: () => { S.mode = value; buildPaper(); } } }), label);
  const toggle = (key, label, id) => h("label", { class: "check", for: id }, h("input", { type: "checkbox", id, checked: S[key], on: { change: (e) => { S[key] = e.target.checked; buildPaper(); } } }), label);
  const chartBoxes = views.map((v, i) =>
    h("label", { class: "check", for: `sc-${i}` }, h("input", { type: "checkbox", id: `sc-${i}`, checked: S.charts.has(v.marker.id), on: { change: (e) => { if (e.target.checked) S.charts.add(v.marker.id); else S.charts.delete(v.marker.id); buildPaper(); } } }), markerName(ctx, v.marker))
  );
  const q = h("textarea", { id: "sum-questions", rows: 4, maxlength: 1000, value: S.questions, placeholder: t("summary.questionsPlaceholder"), on: { input: (e) => { S.questions = e.target.value; buildPaper(); } } });
  q.value = S.questions;

  buildPaper();
  const printBtn = button({ label: t("summary.print"), variant: "primary", disabled: !views.length, onClick: () => { try { printDocument({ title: `${t("summary.docTitle")} ${todayIso()}` }); } catch (e) { ctx.fail(e); } } });

  container.replaceChildren(
    pageHeader({ title: t("summary.title"), sub: t("summary.sub"), tag: model.tests.some((x) => x.sample) ? t("tag.sample") : null, actions: [printBtn] }),
    views.length
      ? h(
          "div",
          { class: "two summary-two", },
          paperHost,
          h(
            "div",
            { class: "col print-hide" },
            h("div", { class: "panel stack" }, h("h2", { text: t("summary.whatGoes") }), radio("all", t("summary.modeAll")), radio("out", t("summary.modeOut")), toggle("notes", t("summary.optNotes"), "sum-notes"), toggle("timeline", t("summary.optTimeline"), "sum-timeline"), toggle("logo", t("summary.optLogo"), "sum-logo")),
            h("div", { class: "panel stack" }, h("h2", { text: t("summary.optCharts") }), h("div", { class: "opts" }, chartBoxes)),
            h("div", { class: "panel stack" }, h("h2", { text: t("summary.questions") }), h("p", { class: "note", text: t("summary.questionsNote") }), h("div", { class: "field" }, h("label", { for: "sum-questions", text: t("summary.questionsLabel") }), q))
          )
        )
      : h("div", { class: "section-gap" }, emptyState({ title: t("summary.emptyTitle"), text: t("summary.emptyText"), action: link("#/test/new", t("tests.add"), "btn btn-primary") }))
  );
  ctx.onExternalChange(() => renderSummary(container, ctx));
}
