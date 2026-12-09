// Tablo yapistir / CSV ice aktar: sutun eslesmesi, ONIZLEME, eslesmeyen satir uyarisi. Onay verilmeden hicbir sey yazilmaz.
import { buildRows, groupByDate, guessMapping, makeMatcher, parseCsv } from "../../core/csv-import.js";
import { EditionLimitError } from "../../core/edition.js";
import { pickTextFile } from "../../core/files.js";
import { familyOfMarker } from "../../core/markers-data.js";
import { isPastDate, todayIso } from "../../core/model.js";
import { addCustomMarker, saveTest } from "../../core/repo.js";
import { singleFlight } from "../../core/safe.js";
import { normUnit, unitChoices } from "../../core/units.js";
import { button, field, h, table } from "../../core/ui.js";
import { markerName, pageHeader } from "./common.js";

const MAP_FIELDS = [["date", "csv.date"], ["marker", "csv.marker"], ["value", "csv.value"], ["unit", "csv.unit"], ["low", "csv.lowCol"], ["high", "csv.highCol"], ["range", "csv.range"]];

// Birimi belirtecin birim ailesine gore denetler: tanimsizsa belirtecin kendi birimi.
export function unitFor(marker, unit) {
  const fam = familyOfMarker(marker);
  const ok = unitChoices(fam);
  if (!unit) return marker.unit;
  if (!ok) return unit.slice(0, 24);
  return ok.find((c) => normUnit(c) === normUnit(unit)) ?? marker.unit;
}

export async function renderImport(container, ctx) {
  const { t } = ctx.i18n;
  const model = await ctx.load();
  const exclusive = singleFlight((fn) => fn());
  const stage = h("div", { class: "stack section-gap", id: "import-stage" });
  const paste = h("textarea", { id: "import-paste", rows: 6, autocomplete: "off", spellcheck: "false" });
  const read = (text) => {
    const { rows: grid } = parseCsv(text);
    if (grid.length < 1 || grid[0].length < 2) return ctx.notify(t("csv.empty"), "error");
    mapping(grid);
  };

  const mapping = (grid) => {
    const guess = guessMapping(grid[0]);
    const colLabel = (i) => (grid[0][i] && String(grid[0][i]).trim()) || t("csv.column", { n: i + 1 });
    const opts = [{ value: "-1", label: t("csv.none") }, ...grid[0].map((_, i) => ({ value: String(i), label: colLabel(i) }))];
    const sels = {};
    const mk = ([key, labelKey]) => {
      const el = h("select", { id: `csv-${key}` }, opts.map((o) => h("option", { value: o.value, text: o.label, selected: o.value === String(guess[key]) })));
      sels[key] = el;
      return h("div", { class: "field" }, h("label", { for: `csv-${key}`, text: t(labelKey) }), el);
    };
    const header = h("input", { type: "checkbox", id: "csv-header", checked: true });
    const create = h("input", { type: "checkbox", id: "csv-create", checked: true });
    const day = field({ label: t("form.date"), type: "date", value: todayIso(), id: "csv-day" });
    const next = () => {
      const map = Object.fromEntries(Object.entries(sels).map(([k, s]) => [k, Number(s.value)]));
      if (map.marker < 0 || map.value < 0) return ctx.notify(t("csv.needColumns"), "error");
      if (map.date < 0 && !isPastDate(day.input.value)) { day.setError(t("error.dateRange")); return day.input.focus(); }
      preview(grid, map, { hasHeader: header.checked, create: create.checked, day: day.input.value });
    };
    stage.replaceChildren(
      h(
        "div",
        { class: "panel stack", role: "group", "aria-label": t("csv.title") },
        h("h2", { text: t("csv.title") }),
        h("p", { class: "muted", text: t("csv.intro", { rows: grid.length }) }),
        h("div", { class: "grid-2" }, MAP_FIELDS.map(mk)),
        day.element,
        h("label", { class: "check", for: "csv-header" }, header, t("csv.hasHeader")),
        h("label", { class: "check", for: "csv-create" }, create, t("csv.createMarkers")),
        h("div", { class: "row" }, button({ label: t("csv.apply"), variant: "primary", onClick: next }))
      )
    );
    stage.querySelector("select")?.focus();
  };

  const preview = (grid, map, opt) => {
    const match = makeMatcher(model.markers, (m) => markerName(ctx, m));
    const out = buildRows(grid, map, { hasHeader: opt.hasHeader, match });
    const items = out.items.map((it) => ({ ...it, date: it.date ?? opt.day }));
    const matched = items.filter((it) => it.markerId);
    const unmatched = items.filter((it) => !it.markerId);
    const skipped = out.skipped.empty + out.skipped.notNumber + out.skipped.noName + out.skipped.badDate;
    const usable = opt.create ? items : matched;
    const groups = groupByDate(usable);
    const lim = ctx.edition.check("tests", model.tests.length);
    const rows = items.map((it) => ({ ...it, m: it.markerId ? model.markerById.get(it.markerId) : null }));
    const confirm = async () => {
      try {
        const made = new Map();
        if (opt.create) {
          for (const it of unmatched) {
            const key = it.name.toLowerCase();
            if (!made.has(key)) made.set(key, await addCustomMarker(ctx.store, { name: it.name.slice(0, 80), unit: it.unit.slice(0, 24), group: "other", profileId: ctx.profileId }));
          }
        }
        let tests = 0, results = 0;
        try {
          for (const g of groups) {
            const byMarker = new Map();
            for (const it of g.items) {
              const m = it.markerId ? model.markerById.get(it.markerId) : made.get(it.name.toLowerCase());
              if (m) byMarker.set(m.id, { markerId: m.id, value: it.value, unit: unitFor(m, it.unit), rangeLow: it.low, rangeHigh: it.high, note: "" });
            }
            if (!byMarker.size) continue;
            await saveTest({ store: ctx.store, edition: ctx.edition, profileId: ctx.profileId, fields: { date: g.date, lab: "", note: "" }, entries: [...byMarker.values()] });
            tests++;
            results += byMarker.size;
          }
        } catch (err) {
          if (!(err instanceof EditionLimitError)) throw err;
          ctx.notify(t("demo.limitTests", { limit: err.limit }), "warn");
        }
        if (tests) { ctx.notify(t("csv.saved", { tests, results }), "success"); location.hash = "#/tests"; }
      } catch (e) { ctx.fail(e); }
    };
    const resultCount = groups.reduce((n, g) => n + new Set(g.items.map((i) => i.markerId ?? i.name.toLowerCase())).size, 0);
    stage.replaceChildren(
      h(
        "div",
        { class: "panel stack", role: "group", "aria-label": t("csv.preview") },
        h("h2", { text: t("csv.preview") }),
        h("p", { id: "import-summary", text: t("csv.previewIntro", { matched: matched.length, unmatched: unmatched.length, skipped }) }),
        groups.length ? h("p", { id: "import-will", text: t("csv.willCreate", { tests: groups.length, results: resultCount }) }) : h("p", { class: "muted", text: t("csv.nothing") }),
        unmatched.length ? h("p", { class: "banner banner-warn", id: "import-warn", role: "alert", text: t("csv.unmatchedWarn", { n: unmatched.length }) }) : null,
        ctx.edition.isDemo && Number.isFinite(lim.limit) && model.tests.length + groups.length > lim.limit ? h("p", { class: "banner", role: "status", text: t("demo.limitTests", { limit: lim.limit }) }) : null,
        rows.length
          ? table({
              caption: t("csv.preview"),
              columns: [
                { key: "date", label: t("col.date"), nowrap: true, render: (x) => ctx.i18n.formatDate(x.date) },
                { key: "name", label: t("col.marker"), render: (x) => x.name },
                { key: "value", label: t("col.result"), align: "num", render: (x) => `${ctx.i18n.formatNumber(x.value)} ${x.unit}`.trim() },
                { key: "match", label: t("csv.colMatch"), render: (x) => (x.m ? `${t("csv.matched")}: ${markerName(ctx, x.m)}` : t("csv.notMatched")) },
              ],
              rows: rows.slice(0, 200),
            })
          : null,
        h("p", { class: "note", text: t("csv.confirmNote") }),
        h("div", { class: "row" }, button({ label: t("csv.confirm"), variant: "primary", disabled: !groups.length, onClick: () => exclusive(confirm).catch(ctx.fail) }), button({ label: t("csv.back"), onClick: () => mapping(grid) }))
      )
    );
  };

  const pickFile = async () => { try { const f = await pickTextFile(".csv,.tsv,.txt,text/csv,text/plain"); if (f) read(f.text); } catch (e) { ctx.fail(e); } };
  container.replaceChildren(
    pageHeader({ crumb: [h("a", { href: "#/tests", text: t("nav.tests") }), ` / ${t("csv.import")}`], title: t("csv.import"), sub: t("csv.paste"), actions: [button({ label: t("csv.import"), onClick: pickFile })] }),
    h(
      "div",
      { class: "panel stack" },
      h("div", { class: "field" }, h("label", { for: "import-paste", text: t("csv.pasteLabel") }), paste),
      h("div", { class: "row" }, button({ label: t("csv.readPasted"), variant: "primary", onClick: () => { if (paste.value.trim()) read(paste.value); else paste.focus(); } }))
    ),
    stage
  );
}
