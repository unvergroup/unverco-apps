// Karsilastirma raporu (ayri PDF): ozet + degisen kalemler oda oda, iki fotograf yan yana. Degismeyen kalemler yalniz sayi olarak yazilir.
import { Doc, INK, MUTED, NAVY, RESULT_STYLE, RULE, SOFT, STATUS_STYLE, WHITE, ACCENT, finishPages, fitText, font, wrap } from "./doc.js";
import { summarize } from "../logic/compare.js";
import { formatWhen } from "../logic/image.js";
import { formatReportDate } from "../logic/dates.js";
import { typeLabel } from "../logic/model.js";
import { enNamer } from "../logic/default-t.js";
import { tpair } from "../logic/plural.js";

const CHANGE = new Set(["worse", "better", "added", "removed"]);

export function buildCompareModel({ before, after, property, cmp, photoMeta = {}, fingerprint, i18n, demo = false, names = enNamer }) {
  const { t } = i18n;
  const photo = (id) => { const m = photoMeta[id]; return m ? { id, when: formatWhen(m.takenAt, i18n.locale), w: m.tw, h: m.th } : null; };
  const side = (s) => (s ? { status: s.status, statusLabel: s.status ? t(`status.${s.status}`) : t("status.unrated"), note: s.note, photos: s.photos.map(photo).filter(Boolean) } : null);
  const rooms = cmp.rooms.map((r) => ({
    name: names.room(r), same: r.rows.filter((x) => !CHANGE.has(x.result)).length,
    rows: r.rows.filter((x) => CHANGE.has(x.result)).map((x) => ({ name: names.item(x), result: x.result, resultLabel: t(`compare.tag.${x.result}`), before: side(x.before), after: side(x.after) })),
  }));
  return {
    title: t("print.compareTitle"), property: property?.name || t("print.property"),
    address: [property?.address, property?.unit ? t("home.unit", { unit: property.unit }) : ""].filter(Boolean).join(" · "),
    beforeTitle: `${typeLabel(before.type, t)} · ${formatReportDate(before.date, i18n.locale)}`, afterTitle: `${typeLabel(after.type, t)} · ${formatReportDate(after.date, i18n.locale)}`,
    summary: summarize(cmp.counts, t), counts: cmp.counts, rooms, fingerprint, demo,
    labels: { worse: t("compare.kpi.worse"), better: t("compare.kpi.better"), same: t("compare.kpi.same"), added: t("compare.kpi.added"), removed: t("compare.kpi.removed"),
      noChanges: t("compare.noChangesRoom"), unchanged: (n) => t("compare.unchangedN", { n }), changesN: (n) => tpair(i18n, "compare.change1", "compare.changesN", n), fingerprint: t("print.fingerprint"), generated: t("print.generated"), page: t("print.page"), demo: t("print.demo"),
      noNote: t("compare.noNote"), notice: t("print.notice"), nothing: t("compare.nothingToShow"), missingSide: t("compare.notInReport"), colon: t("punct.colon"), listSep: t("list.sep") },
  };
}

function cover(doc, m) {
  const { L, R, CW, W } = doc;
  doc.rect(0, 0, W, 430, NAVY);
  doc.rect(0, 430, W, 10, ACCENT);
  doc.ops.push({ t: "logo", which: "gold", x: L, y: 80, w: 260 });
  doc.text(R, 120, "UNVERCO", font(26, true), "#c9d6f2", "right");
  doc.text(L, 260, m.title, font(76, true), WHITE);
  doc.text(L, 335, fitText(m.property, font(48, true), CW, doc.measure), font(48, true), "#dbe6ff");
  doc.text(L, 390, fitText(m.address || " ", font(28), CW, doc.measure), font(28), "#a9bbe3");
  let y = 520;
  const half = (CW - 20) / 2;
  [m.beforeTitle, m.afterTitle].forEach((title, i) => {
    const x = L + i * (half + 20);
    doc.box(x, y, half, 100, { fill: SOFT, r: 18 });
    doc.text(x + 24, y + 62, fitText(title, font(32, true), half - 48, doc.measure), font(32, true), INK);
  });
  y += 180;
  doc.text(L, y, m.summary, font(54, true), INK);
  y += 70;
  const kpis = [["worse", m.counts.worse, m.labels.worse], ["better", m.counts.better, m.labels.better], ["same", m.counts.same + m.counts.na + m.counts.unrated, m.labels.same]];
  if (m.counts.added) kpis.push(["added", m.counts.added, m.labels.added]);
  if (m.counts.removed) kpis.push(["removed", m.counts.removed, m.labels.removed]);
  const bw = (CW - (kpis.length - 1) * 18) / kpis.length;
  kpis.forEach(([k, n, label], i) => {
    const x = L + i * (bw + 18), st = RESULT_STYLE[k];
    doc.box(x, y, bw, 220, { fill: st.bg, r: 22 });
    doc.text(x + bw / 2, y + 122, String(n), font(100, true), st.fg, "center");
    doc.text(x + bw / 2, y + 180, label, font(28, true), st.fg, "center");
  });
  y += 280;
  const ny = doc.H - 190 - 150;
  doc.box(L, ny, CW, 120, { fill: "#f7f9fc", stroke: RULE, r: 16 });
  wrap(m.labels.notice, font(24), CW - 50, doc.measure).slice(0, 3).forEach((ln, i) => doc.text(L + 25, ny + 44 + i * 32, ln, font(24), MUTED));
}

function heading(doc, m, r, cont) {
  const { L, CW, R } = doc;
  doc.box(L, doc.y, CW, 74, { fill: NAVY, r: 16 });
  doc.text(L + 28, doc.y + 49, fitText(cont ? `${r.name} …` : r.name, font(36, true), CW - 420, doc.measure), font(36, true), WHITE);
  doc.text(R - 28, doc.y + 47, m.labels.changesN(r.rows.length), font(26, true), "#cfdcf7", "right");
  doc.y += 74 + 12;
}

function changeRow(doc, m, row) {
  const { L, CW } = doc;
  const gap = 24, cw = Math.floor((CW - gap) / 2), pad = 20;
  const noteLines = (s) => (s && s.note ? wrap(s.note, font(25), cw - 2 * pad, doc.measure).slice(0, 14) : []);
  const bl = noteLines(row.before), al = noteLines(row.after);
  const photoRow = Math.max(row.before?.photos.length ?? 0, row.after?.photos.length ?? 0) > 0;
  const tw = 214, th = 160;
  const h = 70 + 56 + Math.max(bl.length, al.length, 1) * 32 + 20 + (photoRow ? th + 78 : 0) + 18;
  return { h, draw() {
    const y = doc.y, st = RESULT_STYLE[row.result];
    doc.box(L, y, CW, h - 10, { fill: row.result === "worse" ? "#fff6f7" : row.result === "better" ? "#f5fcf8" : "#fbfcfe", stroke: st.fg === RESULT_STYLE.same.fg ? RULE : st.bg, lw: 3, r: 18 });
    doc.rect(L, y + 14, 8, h - 38, st.fg);
    doc.text(L + 30, y + 48, fitText(row.name, font(32, true), CW - 340, doc.measure), font(32, true), INK);
    doc.chip(L + CW - 250, y + 14, 226, 46, row.resultLabel, st, 24);
    [row.before, row.after].forEach((s, i) => {
      const x = L + i * (cw + gap) + 12, w = cw - 24;
      if (!s) { doc.text(x + pad, y + 112, m.labels.missingSide, font(26), MUTED); return; }
      doc.chip(x + pad, y + 76, 190, 42, s.statusLabel, s.status ? STATUS_STYLE[s.status] : STATUS_STYLE.none, 23);
      const lines = i === 0 ? bl : al;
      if (!lines.length) doc.text(x + pad + 210, y + 106, m.labels.noNote, font(24), "#9aa3b2");
      lines.forEach((ln, j) => doc.text(x + pad, y + 156 + j * 32, ln, font(25), INK));
      const py = y + 70 + 56 + Math.max(bl.length, al.length, 1) * 32 + 20 - 10;
      s.photos.slice(0, 2).forEach((p, k) => {
        doc.ops.push({ t: "photo", id: p.id, x: x + pad + k * (tw + 14), y: py, w: tw, h: th });
        const cut = p.when.lastIndexOf(", "), parts = cut > 0 ? [p.when.slice(0, cut), p.when.slice(cut + 2)] : [p.when];
        parts.forEach((part, n) => doc.text(x + pad + k * (tw + 14), py + th + 28 + n * 26, part, font(20), MUTED));
      });
    });
    doc.y += h;
  } };
}

export function layoutCompare(model, paper = "letter", measure) {
  const doc = new Doc(paper, measure);
  doc.y = 0;
  cover(doc, model);
  doc.newPage();
  let any = false;
  for (const r of model.rooms) {
    if (!r.rows.length) continue;
    any = true;
    const rows = r.rows.map((x) => changeRow(doc, model, x));
    doc.need(74 + 12 + rows[0].h);
    heading(doc, model, r, false);
    for (const row of rows) {
      doc.need(row.h, () => heading(doc, model, r, true));
      row.draw();
    }
    doc.y += 30;
  }
  if (!any) { doc.text(doc.L, doc.y + 50, model.labels.nothing, font(34, true), MUTED); doc.y += 90; }
  const quiet = model.rooms.filter((r) => !r.rows.length).map((r) => r.name);
  if (quiet.length) {
    const lines = wrap(`${model.labels.noChanges}${model.labels.colon}${quiet.join(model.labels.listSep)}`, font(26), doc.CW, doc.measure).slice(0, 4);
    doc.need(lines.length * 34 + 20);
    lines.forEach((ln, i) => doc.text(doc.L, doc.y + 30 + i * 34, ln, font(26), MUTED));
    doc.y += lines.length * 34 + 20;
  }
  return finishPages(doc, {
    header: `${model.property} · ${model.title}`, fingerprint: model.fingerprint, fingerprintLabel: model.labels.fingerprint, colon: model.labels.colon,
    generated: model.labels.generated, pageLabel: model.labels.page, demo: model.demo, watermark: model.labels.demo,
  });
}
