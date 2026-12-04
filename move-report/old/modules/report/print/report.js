// Tasinma raporu: model (saf metin + sayilar) ve yerlesim (cizim komutlari). Cizim print/paint.js'tedir.
// Sayfa duzeni: kapak (ozet) -> oda oda tablo + fotograf izgarasi -> sayaclar ve anahtarlar -> imzalar. Her blok bir sayfaya bir butun olarak yerlesir.
import { Doc, INK, MUTED, NAVY, RULE, SOFT, STATUS_STYLE, WHITE, ACCENT, finishPages, fitLabels, fitText, font, wrap } from "./doc.js";
import { photoIdsOf, reportProgress, roomProgress, statusCounts, typeLabel } from "../logic/model.js";
import { DEFAULT_UNITS, KEY_ROWS, METERS, REPORT_TYPES, STATUSES } from "../logic/constants.js";
import { enNamer } from "../logic/default-t.js";
import { formatWhen } from "../logic/image.js";
import { formatReportDate } from "../logic/dates.js";
import { glueNum, pctText, tpair } from "../logic/plural.js";

const METER_BY_ID = Object.fromEntries(METERS.map((m) => [m.id, m]));
export const LOGO_Y = 62;
const KEY_BY_ID = Object.fromEntries(KEY_ROWS.map((k) => [k.id, k]));

/** report + property + photoMeta ({ id: { w, h, tw, th, takenAt } }) -> belge modeli. */
export function buildReportModel({ report, property, photoMeta = {}, fingerprint, i18n, demo = false, names = enNamer }) {
  const { t } = i18n;
  const prog = reportProgress(report);
  const counts = statusCounts(report);
  const unitOf = (m) => t(`unit.${m.unit || DEFAULT_UNITS.us[m.id]}`);
  const photoInfo = (id, caption) => { const m = photoMeta[id]; return m ? { id, caption, when: formatWhen(m.takenAt, i18n.locale), w: m.tw, h: m.th } : null; };
  const rooms = report.rooms.map((r) => {
    const p = roomProgress(r);
    const photos = [];
    for (const it of r.items) for (const id of it.photos ?? []) { const ph = photoInfo(id, names.item(it)); if (ph) photos.push(ph); }
    return {
      name: names.room(r), done: p.done, total: p.total, pct: p.pct, issues: p.issues, photoCount: photos.length,
      rows: r.items.map((it) => ({ name: names.item(it), status: it.status, statusLabel: it.status ? t(`status.${it.status}`) : "—", note: it.note ?? "", photoCount: (it.photos ?? []).length })),
      photos,
    };
  });
  const meters = (report.meters ?? []).filter((m) => METER_BY_ID[m.id]).map((m) => ({ label: t(`meter.${m.id}`), reading: m.reading ? `${m.reading} ${unitOf(m)}` : "—", photo: m.photo ? photoInfo(m.photo, t(`meter.${m.id}`)) : null }));
  const keys = (report.keys ?? []).filter((k) => KEY_BY_ID[k.id]).map((k) => ({ label: t(`keys.${k.id}`), count: k.count ?? 0 }));
  const sign = (role, s) => ({ role: t(`sign.${role}`), name: s?.name || "", date: s?.date ? formatReportDate(s.date, i18n.locale) : "", image: s?.image || "" });
  return {
    title: REPORT_TYPES.includes(report.type) ? t(`type.title.${report.type}`) : t("print.defaultTitle"), type: typeLabel(report.type, t),
    property: property?.name || t("print.property"), address: [property?.address, property?.unit ? t("home.unit", { unit: property.unit }) : ""].filter(Boolean).join(" · "),
    date: formatReportDate(report.date, i18n.locale), tenant: report.tenant || "—", landlord: report.landlord || "—",
    prog, counts, photoTotal: photoIdsOf(report).length, rooms, meters, keys,
    signatures: [sign("tenant", report.signatures?.tenant), sign("landlord", report.signatures?.landlord)],
    fingerprint, demo,
    labels: {
      rated: t("print.rated"), rooms: t("print.rooms"), photos: t("print.photos"), issues: t("print.issues"), item: t("print.item"), status: t("print.status"), notes: t("print.notes"),
      meters: t("print.meters"), keys: t("print.keys"), signatures: t("print.signatures"), notSigned: t("print.notSigned"), date: t("print.date"), tenant: t("print.tenant"), landlord: t("print.landlord"),
      reportType: t("print.reportType"), cont: t("print.cont"), noPhotos: t("print.noPhotos"), unit: t("print.unit"), notice: t("print.notice"), overview: t("print.overview"), summary: t("print.summary"),
      statusNames: Object.fromEntries(STATUSES.map((s) => [s, t(`status.${s}`)])), unrated: t("status.unrated"),
      fingerprint: t("print.fingerprint"), generated: t("print.generated"), page: t("print.page"), demo: t("print.demo"), photosOf: (name) => t("print.photosOf", { name }),
      ofRated: (a, b) => glueNum(t("print.ofRated", { done: a, total: b })), issuesN: (n) => tpair(i18n, "print.issue1", "print.issuesN", n), photosN: (n) => tpair(i18n, "print.photo1", "print.photosN", n),
      colon: t("punct.colon"), pct: (n) => pctText(i18n, n), paren: (name, detail) => t("punct.paren", { name, detail }),
    },
  };
}

/** Kapak sayfasi (sayfa 1). */
function cover(doc, m) {
  const { L, R, CW, W } = doc;
  doc.rect(0, 0, W, 470, NAVY);
  doc.rect(0, 470, W, 10, ACCENT);
  // Logo 260 x ~125; ust kenari 62'de: alt kenari (~187) ile baslik buyuk harf ustu (~206) arasinda bosluk kalir (gorsel denetim 1.1.0).
  doc.ops.push({ t: "logo", which: "gold", x: L, y: LOGO_Y, w: 260 });
  doc.text(R, 120, "UNVERCO", font(26, true), "#c9d6f2", "right");
  doc.text(L, 270, m.title, font(88, true), WHITE);
  doc.text(L, 350, fitText(m.property, font(52, true), CW, doc.measure), font(52, true), "#dbe6ff");
  doc.text(L, 410, fitText(m.address || " ", font(30), CW, doc.measure), font(30), "#a9bbe3");
  let y = 560;
  // Bilgi izgarasi
  const info = [[m.labels.reportType, m.type], [m.labels.date, m.date], [m.labels.tenant, m.tenant], [m.labels.landlord, m.landlord]];
  const cw = (CW - 3 * 20) / 4;
  // Etiketler ayni puntoda; sigmayan iki satir olur (es / fr uzun ev sahibi etiketi digerlerinden kucuk punto olmaz).
  const labs = fitLabels(info.map(([k]) => k.toUpperCase()), 21, 17, cw - 44, doc.measure);
  info.forEach(([k, v], i) => {
    const x = L + i * (cw + 20);
    doc.box(x, y, cw, 130, { fill: SOFT, r: 18 });
    const lines0 = labs.lines[i], two = lines0.length > 1;
    lines0.forEach((ln, j) => doc.text(x + 22, (two ? y + 34 : y + 44) + j * (labs.size + 4), ln, font(labs.size, true), MUTED, "left", cw - 44));
    const lines = two ? [fitText(v, font(30, true), cw - 44, doc.measure)] : wrap(v, font(30, true), cw - 44, doc.measure).slice(0, 2);
    lines.forEach((ln, j) => doc.text(x + 22, (two ? y + 102 : y + 88 + j * 34 - (lines.length > 1 ? 14 : 0)), ln, font(30, true), INK, "left", cw - 44));
  });
  y += 190;
  // Ozet
  doc.text(L, y, m.labels.summary, font(40, true), INK);
  y += 36;
  const pct = m.prog.pct;
  doc.text(L, y + 112, m.labels.pct(pct), font(120, true), ACCENT);
  doc.text(L + 400, y + 70, m.labels.ofRated(m.prog.done, m.prog.total), font(34, true), INK);
  doc.text(L + 400, y + 114, `${m.labels.rooms}${m.labels.colon}${m.prog.rooms}   ·   ${m.labels.photos}${m.labels.colon}${m.photoTotal}   ·   ${m.labels.issues}${m.labels.colon}${m.prog.issues}`, font(28), MUTED);
  y += 160;
  doc.box(L, y, CW, 26, { fill: "#e3e8f0", r: 13 });
  if (pct > 0) doc.box(L, y, Math.max(26, Math.round((CW * pct) / 100)), 26, { fill: ACCENT, r: 13 });
  y += 70;
  // Durum kutulari
  const keys = ["good", "fair", "damaged", "missing", "na"];
  const bw = (CW - 4 * 16) / 5;
  keys.forEach((k, i) => {
    const x = L + i * (bw + 16), st = STATUS_STYLE[k];
    doc.box(x, y, bw, 150, { fill: st.bg, r: 20 });
    doc.text(x + bw / 2, y + 86, String(m.counts[k]), font(66, true), st.fg, "center");
    doc.text(x + bw / 2, y + 126, m.labels.statusNames[k], font(25, true), st.fg, "center");
  });
  y += 210;
  // Oda ozeti
  doc.text(L, y, m.labels.overview, font(36, true), INK);
  y += 22;
  const rowH = 54;
  const maxRows = Math.max(1, Math.floor((doc.H - 560 - y) / rowH) - 1);
  m.rooms.slice(0, maxRows).forEach((r, i) => {
    const yy = y + i * rowH;
    if (i % 2 === 0) doc.rect(L, yy, CW, rowH, "#f7f9fc");
    doc.text(L + 16, yy + 36, fitText(r.name, font(28, true), 520, doc.measure), font(28, true), INK);
    doc.box(L + 600, yy + 18, 320, 18, { fill: "#e3e8f0", r: 9 });
    if (r.pct > 0) doc.box(L + 600, yy + 18, Math.max(18, Math.round(3.2 * r.pct)), 18, { fill: ACCENT, r: 9 });
    doc.text(L + 940, yy + 36, m.labels.pct(r.pct), font(26, true), INK);
    doc.text(R - 16, yy + 36, `${m.labels.issuesN(r.issues)}  ·  ${m.labels.photosN(r.photoCount)}`, font(24), r.issues ? STATUS_STYLE.damaged.fg : MUTED, "right");
  });
  if (m.rooms.length > maxRows) doc.text(L + 16, y + maxRows * rowH + 36, `+${m.rooms.length - maxRows}`, font(24), MUTED);
  // Uyari kutusu
  const ny = doc.H - 190 - 150;
  doc.box(L, ny, CW, 120, { fill: "#f7f9fc", stroke: RULE, r: 16 });
  wrap(m.labels.notice, font(24), CW - 50, doc.measure).slice(0, 3).forEach((ln, i) => doc.text(L + 25, ny + 44 + i * 32, ln, font(24), MUTED));
}

const COL = { item: 0, status: 540, note: 790 };

function roomHeading(doc, m, r, cont) {
  const { L, CW, R } = doc;
  doc.box(L, doc.y, CW, 74, { fill: NAVY, r: 16 });
  doc.text(L + 28, doc.y + 49, fitText(cont ? `${r.name} ${m.labels.cont}` : r.name, font(36, true), CW - 480, doc.measure), font(36, true), WHITE);
  doc.text(R - 28, doc.y + 47, `${m.labels.ofRated(r.done, r.total)}${r.issues ? ` · ${m.labels.issuesN(r.issues)}` : ""}`, font(26, true), "#cfdcf7", "right");
  doc.y += 74 + 10;
  doc.rect(L, doc.y, CW, 46, SOFT);
  doc.text(L + 16, doc.y + 32, m.labels.item.toUpperCase(), font(21, true), MUTED);
  doc.text(L + COL.status, doc.y + 32, m.labels.status.toUpperCase(), font(21, true), MUTED);
  doc.text(L + COL.note, doc.y + 32, m.labels.notes.toUpperCase(), font(21, true), MUTED);
  doc.y += 46;
}

function itemRow(doc, m, row) {
  const { L, CW } = doc;
  const noteW = CW - COL.note - 16;
  const noteLines = row.note ? wrap(row.note, font(26), noteW, doc.measure).slice(0, 24) : [];
  const nameLines = wrap(row.photoCount ? m.labels.paren(row.name, m.labels.photosN(row.photoCount)) : row.name, font(28, true), COL.status - 40, doc.measure).slice(0, 3);
  const h = Math.max(70, 26 + Math.max(noteLines.length * 34, nameLines.length * 36) + 14);
  return { h, draw() {
    const y = doc.y;
    nameLines.forEach((ln, i) => doc.text(L + 16, y + 44 + i * 36, ln, font(28, true), INK));
    const st = row.status ? STATUS_STYLE[row.status] : STATUS_STYLE.none;
    doc.chip(L + COL.status, y + 14, 210, 44, row.statusLabel, st, 24);
    noteLines.forEach((ln, i) => doc.text(L + COL.note, y + 42 + i * 34, ln, font(26), INK));
    doc.line(L, y + h, L + CW, y + h, RULE, 2);
    doc.y += h;
  } };
}

function photoGrid(doc, m, r) {
  if (!r.photos.length) return;
  const { L, CW } = doc;
  const cols = 3, gap = 24, cw = Math.floor((CW - gap * (cols - 1)) / cols), ih = Math.round(cw * 0.75), ch = ih + 74;
  doc.y += 18;
  const head = () => doc.text(L, doc.y + 30, m.labels.photosOf(r.name), font(30, true), INK);
  if (doc.need(44 + ch)) { /* yeni sayfa */ }
  head(); doc.y += 52;
  for (let i = 0; i < r.photos.length; i += cols) {
    if (doc.need(ch + 14)) { head(); doc.y += 52; }
    r.photos.slice(i, i + cols).forEach((p, j) => {
      const x = L + j * (cw + gap);
      doc.ops.push({ t: "photo", id: p.id, x, y: doc.y, w: cw, h: ih });
      doc.text(x, doc.y + ih + 30, fitText(p.caption, font(24, true), cw, doc.measure), font(24, true), INK);
      doc.text(x, doc.y + ih + 62, fitText(p.when, font(22), cw, doc.measure), font(22), MUTED);
    });
    doc.y += ch + 14;
  }
}

function roomSection(doc, m, r) {
  const rows = r.rows.map((row) => itemRow(doc, m, row));
  const first = rows[0] ? rows[0].h : 70;
  doc.need(74 + 10 + 46 + first + 20);
  roomHeading(doc, m, r, false);
  for (const row of rows) {
    if (doc.need(row.h + 4, () => roomHeading(doc, m, r, true))) { /* devam basligi cizildi */ }
    row.draw();
  }
  if (!rows.length) { doc.text(doc.L + 16, doc.y + 44, "—", font(28), MUTED); doc.y += 70; }
  photoGrid(doc, m, r);
  doc.y += 44;
}

function metersAndKeys(doc, m) {
  const { L, CW } = doc;
  const metersH = 74 + 10 + m.meters.reduce((n, x) => n + (x.photo ? 130 : 66), 0);
  doc.need(metersH + 20);
  doc.box(L, doc.y, CW, 74, { fill: NAVY, r: 16 });
  doc.text(L + 28, doc.y + 49, m.labels.meters, font(36, true), WHITE);
  doc.y += 84;
  for (const x of m.meters) {
    const h = x.photo ? 130 : 66;
    doc.text(L + 16, doc.y + (x.photo ? 70 : 43), x.label, font(28, true), INK);
    doc.text(L + 420, doc.y + (x.photo ? 70 : 43), x.reading, font(30), INK);
    if (x.photo) {
      doc.ops.push({ t: "photo", id: x.photo.id, x: L + 900, y: doc.y + 8, w: 160, h: 114 });
      doc.text(L + 1090, doc.y + 60, fitText(x.photo.when, font(22), CW - 1090, doc.measure), font(22), MUTED);
    }
    doc.line(L, doc.y + h, L + CW, doc.y + h, RULE, 2);
    doc.y += h;
  }
  doc.y += 40;
  doc.need(74 + 10 + m.keys.length * 62 + 20);
  doc.box(L, doc.y, CW, 74, { fill: NAVY, r: 16 });
  doc.text(L + 28, doc.y + 49, m.labels.keys, font(36, true), WHITE);
  doc.y += 84;
  for (const k of m.keys) {
    doc.text(L + 16, doc.y + 42, k.label, font(28, true), INK);
    doc.text(L + 900, doc.y + 42, String(k.count), font(32, true), INK);
    doc.line(L, doc.y + 62, L + CW, doc.y + 62, RULE, 2);
    doc.y += 62;
  }
  doc.y += 44;
}

function signatures(doc, m) {
  const { L, CW } = doc;
  const bh = 380;
  doc.need(74 + 20 + bh + 20);
  doc.box(L, doc.y, CW, 74, { fill: NAVY, r: 16 });
  doc.text(L + 28, doc.y + 49, m.labels.signatures, font(36, true), WHITE);
  doc.y += 94;
  const gap = 30, bw = Math.floor((CW - gap) / 2);
  m.signatures.forEach((s, i) => {
    const x = L + i * (bw + gap), y = doc.y;
    doc.box(x, y, bw, bh, { fill: "#ffffff", stroke: RULE, r: 18 });
    doc.text(x + 24, y + 46, s.role.toUpperCase(), font(22, true), MUTED);
    if (s.image) doc.ops.push({ t: "sig", src: s.image, x: x + 24, y: y + 64, w: bw - 48, h: 190 });
    else doc.text(x + bw / 2, y + 170, m.labels.notSigned, font(30), "#9aa3b2", "center");
    doc.line(x + 24, y + 270, x + bw - 24, y + 270, INK, 2);
    doc.text(x + 24, y + 316, fitText(s.name || "—", font(30, true), bw - 48, doc.measure), font(30, true), INK);
    doc.text(x + 24, y + 354, s.date || "—", font(24), MUTED);
  });
  doc.y += bh + 30;
}

/** Model -> { width, height, pages: [ops[]] } */
export function layoutReport(model, paper = "letter", measure) {
  const doc = new Doc(paper, measure);
  doc.y = 0;
  cover(doc, model);
  doc.newPage();
  for (const r of model.rooms) roomSection(doc, model, r);
  metersAndKeys(doc, model);
  signatures(doc, model);
  return finishPages(doc, {
    header: `${model.property} · ${model.title} · ${model.date}`, fingerprint: model.fingerprint, fingerprintLabel: model.labels.fingerprint, colon: model.labels.colon,
    generated: model.labels.generated, pageLabel: model.labels.page, demo: model.demo, watermark: model.labels.demo,
  });
}
