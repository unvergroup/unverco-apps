import { canvasMeasure, deliverFile, paintPage } from "../../../core/canvas-doc.js";
import { downloadBlob } from "../../../core/files.js";
import { needsFileDelivery, requestPrint } from "../../../core/print.js";
import { validateCertName } from "../logic/validate.js";
import { openSheet } from "../dialogs.js";
import { btn, h, segment, streakText } from "../ui.js";
import { CERT_SIZE, POSTER_SIZE, certificateDoc, posterDoc } from "./docs.js";

async function ensureFonts() {
  try { await document.fonts.load('700 100px "Bricolage Grotesque"'); await document.fonts.load("600 40px Inter"); await document.fonts.load("700 40px Inter"); } catch { }
}

export function posterModel(ctx, c, { blank, ink }) {
  const { t, i18n, model } = ctx;
  const s = model.summary(c), recs = model.recordsOf(c).filter((r) => r.attempt === c.attempt);
  const upcoming = c.startDate > model.today();
  return { name: c.name, tasks: c.tasks.map((x) => x.text), blank, ink,
    grid: s.grid.map((g) => { const rec = recs.find((r) => r.date === g.date); return { day: g.day, status: g.status, part: g.status === "partial" ? `${rec?.doneTaskIds.length ?? 0}/${c.tasks.length}` : "" }; }),
    labels: { brand: "UNVERCO", lang: i18n.lang, restMark: t("poster.restMark"), tagline: t("poster.tagline"), footer: t("share.footer"), duration: ctx.tn("poster.duration", s.totalDays),
      start: t(upcoming ? "poster.startsOn" : "poster.startedOn", { date: i18n.formatDate(c.startDate, { dateStyle: "medium" }) }),
      streak: streakText(ctx, s.streak), startBlank: t("poster.startBlank"), streakBlank: t("poster.streakBlank"), hintBlank: t("poster.hintBlank", { mark: t("poster.restMark") }),
      legend: [["done", "day.done"], ["partial", "day.someTasks"], ["rest", "day.rest"], ["today", "day.today"], ["missed", "day.missed"], ["future", "day.future"]].map(([k, key]) => [k, i18n.cap(t(key))]) } };
}

export function certificateModel(ctx, c, name, ink = "full") {
  const { t, i18n, model } = ctx;
  const s = model.summary(c), fmt = (d) => i18n.formatDate(d, { dateStyle: "medium" });
  const end = s.finishedOn || c.finishedOn || s.grid[s.grid.length - 1]?.date || c.startDate;
  return { name, challenge: c.name, ink, labels: { brand: "UNVERCO", lang: i18n.lang, approved: t("cert.approved"), sealTop: ctx.config.appName, sealBottom: t("cert.sealBottom"), heading: t("cert.heading"), awarded: t("cert.awarded"), completed: t("cert.completed"),
    daysOf: ctx.tn("cert.daysOf", s.plannedDays, { n: s.completed, m: s.plannedDays }), range: t("cert.range", { start: fmt(c.startDate), end: fmt(end) }), footer: t("share.footer"), days: t("cele.days"), number: String(s.completed) } };
}

function previewCanvas(id, label) {
  const cv = h("canvas", { id, class: "pv", role: "img", "aria-label": label });
  return h("div", { class: "pv-wrap" }, cv);
}
function drawPreview(wrap, doc) {
  const cv = wrap.querySelector("canvas"), pg = doc.pages[0];
  cv.width = pg.width; cv.height = pg.height;
  cv.dataset.cells = String(pg.ops.filter((o) => o.tag === "cell").length);
  paintPage(cv.getContext("2d"), pg, null);
}

async function printVia(ctx, args) {
  try {
    await ensureFonts();
    const r = await requestPrint(args);
    if (r === "downloaded") ctx.toast(ctx.t("share.saved", { file: `${args.filename}.pdf` }), { kind: "success" });
  } catch (e) { console.error(e); ctx.toast(ctx.t("print.error"), { kind: "error" }); }
}

export function openPoster(ctx, c, opener = null) {
  const { t, model } = ctx;
  const s0 = model.summary(c);
  const st = { paper: model.state.prefs.paper === "a4" ? "a4" : "letter", blank: s0.state === "upcoming", ink: "full" };
  return openSheet(ctx, { title: t("poster.title"), id: "poster-dlg", opener, sheet: false, build(body, dlg) {
    const row = (label, ctl) => h("div", { class: "srow" }, h("span", { class: "lb", text: label }), ctl);
    const pv = previewCanvas("posterPreview", t("poster.preview"));
    let token = 0;
    const paint = async () => {
      const my = (token += 1);
      await ensureFonts();
      if (my !== token || !dlg.isConnected) return;
      drawPreview(pv, posterDoc(posterModel(ctx, c, st), st.paper, canvasMeasure()));
    };
    const paper = segment({ label: t("poster.paper"), value: st.paper, options: [{ value: "letter", label: t("poster.letter") }, { value: "a4", label: t("poster.a4") }], onChange: (v) => { st.paper = v; ctx.setPref({ paper: v }); paint(); } });
    paper.id = "posterPaper";
    const version = segment({ label: t("poster.version"), value: st.blank ? "blank" : "progress", options: [{ value: "progress", label: t("poster.progress") }, { value: "blank", label: t("poster.blank") }], onChange: (v) => { st.blank = v === "blank"; paint(); } });
    version.id = "posterVersion";
    const ink = h("input", { type: "checkbox", id: "posterInk" });
    ink.addEventListener("change", () => { st.ink = ink.checked ? "saver" : "full"; paint(); });
    const go = btn(t("print.go"), { glyph: "printer", id: "posterPrint", onClick: async () => {
      go.disabled = true;
      await printVia(ctx, { build: (paper2) => posterDoc(posterModel(ctx, c, st), paper2, canvasMeasure()), paper: st.paper, filename: `UNVERCO-${ctx.config.fileSlug}-poster`, title: c.name });
      go.disabled = false;
    } });
    body.append(h("p", { class: "hint", text: c.name }), row(t("poster.paper"), paper), row(t("poster.version"), version),
      h("label", { class: "check", for: "posterInk" }, ink, t("poster.ink")), pv, h("p", { class: "hint", text: t("poster.hint") }),
      h("div", { class: "dialog-actions" }, go, btn(t("common.close"), { variant: "s", id: "posterClose", onClick: () => dlg.close() })));
    paint();
  } });
}

export function openCertificate(ctx, c, opener = null) {
  const { t, model } = ctx;
  const st = { name: validateCertName(model.state.prefs.certName).value, ink: "full" };
  return openSheet(ctx, { title: t("cert.title"), id: "cert-dlg", opener, sheet: false, build(body, dlg) {
    const pv = previewCanvas("certPreview", t("cert.preview"));
    let token = 0;
    const paint = async () => {
      const my = (token += 1);
      await ensureFonts();
      if (my !== token || !dlg.isConnected) return;
      drawPreview(pv, certificateDoc(certificateModel(ctx, c, st.name, st.ink), canvasMeasure()));
    };
    const ink = h("input", { type: "checkbox", id: "certInk" });
    ink.addEventListener("change", () => { st.ink = ink.checked ? "saver" : "full"; paint(); });
    const err = h("p", { class: "field-error", id: "err-cert", role: "alert" });
    const nm = h("input", { id: "certName", type: "text", maxlength: "40", value: st.name, autocomplete: "off", "aria-describedby": "err-cert" });
    nm.addEventListener("input", () => { const v = validateCertName(nm.value); err.textContent = v.ok ? "" : t("cert.nameBad"); if (v.ok) { st.name = v.value; paint(); } });
    nm.addEventListener("change", () => { const v = validateCertName(nm.value); if (v.ok) ctx.setPref({ certName: v.value }); });
    const slug = `UNVERCO-${ctx.config.fileSlug}-certificate`;
    const go = btn(t("print.go"), { glyph: "printer", id: "certPrint", onClick: async () => {
      go.disabled = true;
      await printVia(ctx, { build: () => certificateDoc(certificateModel(ctx, c, st.name, st.ink), canvasMeasure()), paper: model.state.prefs.paper === "a4" ? "a4" : "letter", filename: slug, title: t("cert.heading") });
      go.disabled = false;
    } });
    const png = btn(t("share.download"), { variant: "s", glyph: "download", id: "certPng", onClick: async () => {
      png.disabled = true;
      try {
        await ensureFonts();
        const doc = certificateDoc(certificateModel(ctx, c, st.name, st.ink), canvasMeasure());
        const cv = document.createElement("canvas"); cv.width = CERT_SIZE.w; cv.height = CERT_SIZE.h;
        paintPage(cv.getContext("2d"), doc.pages[0], null);
        const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
        if (!blob) throw new Error("png_failed");
        if (needsFileDelivery()) await deliverFile({ bytes: new Uint8Array(await blob.arrayBuffer()), filename: `${slug}.png`, type: "image/png", title: t("cert.heading") });
        else downloadBlob(`${slug}.png`, blob);
        ctx.toast(t("share.saved", { file: `${slug}.png` }), { kind: "success" });
      } catch (e) { console.error(e); ctx.toast(t("share.failed"), { kind: "error" }); }
      png.disabled = false;
    } });
    body.append(h("p", { class: "hint", text: c.name }),
      h("div", { class: "field" }, h("label", { for: "certName", text: t("cert.name") }), nm, err, h("p", { class: "hint", text: t("cert.nameHint") })),
      h("label", { class: "check", for: "certInk" }, ink, t("poster.ink")), pv, h("div", { class: "dialog-actions" }, go, png, btn(t("common.close"), { variant: "g", id: "certClose", onClick: () => dlg.close() })));
    paint();
  } });
}
