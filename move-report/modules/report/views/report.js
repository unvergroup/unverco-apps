// Rapor ekrani: ilerleme, oda kartlari, sayaclar, anahtarlar, imzalar, PDF ve karsilastirma eylemleri.
import { glueNum, keepTogether, tn } from "../logic/plural.js";
import { h, btn, field } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { DEFAULT_UNITS, KEY_ROWS, KIND_BY_ID, LIMITS, METERS } from "../logic/constants.js";
import { copyStructure, isSigned, roomProgress, reportProgress, statusCounts } from "../logic/model.js";
import { deleteReport, mutateReport, setKeyCount, setMeterReading, setMeterUnit } from "../logic/actions.js";
import { formatReportDate } from "../logic/dates.js";
import { bar, countsRow, ring, statusPill, thumbUrls, typeBadge } from "./common.js";
import { openAddRoomDialog, openMetaDialog, openPhotoViewer, openSignatureDialog, openUpsell } from "./dialogs.js";

export async function mountReport(ctx, root, { state, params }) {
  const { t } = ctx.i18n;
  ctx.setActions();
  const report = state.reports.find((r) => r.id === params[0]);
  if (!report) { root.append(h("p", { class: "banner-card warn", role: "alert", text: t("rep.notFound") }), h("a", { class: "btn primary", href: "#/home", text: t("nav.home") })); return; }
  const prop = state.properties.find((p) => p.id === report.propertyId);
  const prog = reportProgress(report), counts = statusCounts(report);
  const others = state.reports.filter((r) => r.propertyId === report.propertyId && r.id !== report.id);
  const counterpart = report.type === "move-in" ? others.find((r) => r.type === "move-out") : report.type === "move-out" ? others.find((r) => r.type === "move-in") : null;
  const hasMoveOut = others.some((r) => r.type === "move-out");

  // Baslik karti
  root.append(h("section", { class: "reporthead glass", id: "report-head" },
    h("a", { class: "backlink", href: "#/home", id: "back-home" }, icon("left", { size: 18 }), h("span", { text: t("nav.home") })),
    h("div", { class: "rh-top" },
      h("div", { class: "rh-title" }, h("div", { class: "rh-badges" }, typeBadge(t, report.type), report.sample ? h("span", { class: "badge sample", text: t("rep.sample") }) : null), h("h1", { text: glueNum(prop?.name ?? t("rep.property")) }),
        h("p", { class: "muted", text: [glueNum(prop?.address ?? ""), prop?.unit ? keepTogether(t("home.unit", { unit: prop.unit })) : ""].filter(Boolean).join("\u00A0· ") || t("home.noAddress") }),
        h("p", { class: "rh-meta" }, h("span", {}, icon("calendar", { size: 15 }), ` ${formatReportDate(report.date, ctx.i18n.locale)}`), h("span", {}, icon("user", { size: 15 }), ` ${report.tenant || "—"}`), h("span", {}, icon("key", { size: 15 }), ` ${report.landlord || "—"}`))),
      ring(prog.pct, { i18n: ctx.i18n, size: 92, stroke: 9, tone: "big" })),
    bar(prog.pct, "lg"),
    h("p", { class: "muted", id: "progress-text", text: glueNum(t("rep.progress", { done: prog.done, total: prog.total, rooms: tn(ctx.i18n, "count.room", prog.rooms) })) }),
    countsRow(t, counts),
    h("div", { class: "rh-actions" }, btn({ label: t("rep.editDetails"), icon: "pencil", id: "edit-meta", onClick: async () => { if (await openMetaDialog(ctx, report)) ctx.refresh(); } }))));

  // Odalar
  root.append(h("h2", { class: "sec", text: t("rep.rooms") }));
  const grid = h("div", { class: "roomgrid" });
  for (const r of report.rooms) {
    const p = roomProgress(r);
    grid.append(h("a", { class: `roomcard glass${p.complete ? " done" : ""}`, href: `#/room/${report.id}/${r.id}`, id: `room-${r.id}`, "aria-label": `${ctx.names.room(r)}${t("punct.colon")}${t("rep.roomAria", { done: p.done, total: p.total })}` },
      h("div", { class: "rc-top" }, h("span", { class: "rc-icon", "aria-hidden": "true" }, icon(KIND_BY_ID[r.kind]?.icon ?? "house", { size: 22 })), ring(p.pct, { i18n: ctx.i18n, size: 54, stroke: 6 })),
      h("b", { class: "rc-name", text: ctx.names.room(r) }), h("span", { class: "muted small", text: glueNum(t("rep.ofRated", { done: p.done, total: p.total })) }),
      h("div", { class: "rc-badges" }, p.issues ? h("span", { class: "pill st-damaged" }, icon("alert", { size: 13 }), h("span", { text: String(p.issues) })) : null, p.photos ? h("span", { class: "pill neutral" }, icon("camera", { size: 13 }), h("span", { text: String(p.photos) })) : null)));
  }
  grid.append(h("button", { type: "button", class: "roomcard add", id: "add-room", on: { click: async () => { if (await openAddRoomDialog(ctx, report)) ctx.refresh(); } } }, icon("plus", { size: 26 }), h("b", { text: t("room.add") })));
  root.append(grid);

  // Sayaclar
  const photoIds = report.meters.map((m) => m.photo).filter(Boolean);
  const urls = await thumbUrls(ctx, photoIds);
  const meters = h("section", { class: "card glass", id: "meters-card" }, h("h2", { text: t("rep.meters") }), h("p", { class: "muted small", text: t("rep.metersHint") }));
  const wide = typeof matchMedia === "function" && matchMedia("(min-width: 680px)").matches; // genis duzende okuma -> birim, dar duzende birim (ust satir) -> okuma: DOM = gorsel = sekme sirasi
  for (const spec of METERS) {
    const m = report.meters.find((x) => x.id === spec.id) ?? { id: spec.id, reading: "", photo: null };
    const unitId = spec.units.includes(m.unit) ? m.unit : DEFAULT_UNITS.us[spec.id];
    const input = h("input", { type: "text", inputmode: "decimal", id: `meter-${spec.id}`, class: "meter-input", value: m.reading, maxlength: String(LIMITS.reading), autocomplete: "off", "aria-label": t("punct.paren", { name: t(`meter.${spec.id}`), detail: t(`unit.${unitId}`) }), placeholder: "0" });
    input.addEventListener("change", async () => { try { await setMeterReading(ctx.store, report.id, spec.id, input.value); ctx.notify(t("done.saved")); } catch (e) { ctx.fail(e); } });
    const file = h("input", { type: "file", accept: "image/*", capture: "environment", class: "file-hidden", id: `meter-file-${spec.id}`, tabindex: "-1" });
    file.addEventListener("change", async () => {
      const [f] = [...file.files]; file.value = "";
      if (!f) return;
      const ids = await ctx.ingest([f]);
      if (!ids.length) return;
      const old = m.photo;
      await mutateReport(ctx.store, report.id, (r) => ({ meters: r.meters.map((x) => (x.id === spec.id ? { ...x, photo: ids[0] } : x)) }));
      if (old) await ctx.photos.remove([old]);
      ctx.refresh();
    });
    meters.append(h("div", { class: "meterrow" },
      h("span", { class: "mr-icon", "aria-hidden": "true" }, icon(spec.icon, { size: 20 })), h("label", { for: `meter-${spec.id}`, text: t(`meter.${spec.id}`) }),
      h("div", { class: "mr-input" }, ...(wide ? [input, unitControl(ctx, report, spec, unitId)] : [unitControl(ctx, report, spec, unitId), input])),
      m.photo && urls[m.photo] ? h("button", { type: "button", class: "thumb sm", id: `meter-thumb-${spec.id}`, "aria-label": t("photo.view"), on: { click: () => openPhotoViewer(ctx, m.photo, { caption: t(`meter.${spec.id}`), onDelete: async () => { await mutateReport(ctx.store, report.id, (r) => ({ meters: r.meters.map((x) => (x.id === spec.id ? { ...x, photo: null } : x)) })); await ctx.photos.remove([m.photo]); ctx.refresh(); } }) } }, h("img", { src: urls[m.photo], alt: "" })) : null,
      file, btn({ icon: "camera", cls: "iconbtn", ariaLabel: t("rep.meterPhoto", { name: t(`meter.${spec.id}`) }), id: `meter-cam-${spec.id}`, onClick: () => file.click() })));
  }
  root.append(meters);

  // Anahtarlar
  const keys = h("section", { class: "card glass", id: "keys-card" }, h("h2", { text: t("rep.keys") }), h("p", { class: "muted small", text: t("rep.keysHint") }));
  for (const spec of KEY_ROWS) {
    const k = report.keys.find((x) => x.id === spec.id) ?? { id: spec.id, count: 0 };
    const val = h("output", { class: "stepval", id: `keycount-${spec.id}`, text: String(k.count), "aria-live": "polite" });
    let n = k.count;
    const step = (d) => async () => { n = Math.max(0, Math.min(LIMITS.count, n + d)); val.textContent = String(n); try { await setKeyCount(ctx.store, report.id, spec.id, n); } catch (e) { ctx.fail(e); } };
    keys.append(h("div", { class: "keyrow", "data-rapid": "" }, h("span", { text: t(`keys.${spec.id}`) }), h("div", { class: "stepper" }, btn({ icon: "minus", cls: "iconbtn", ariaLabel: t("rep.fewer", { name: t(`keys.${spec.id}`) }), id: `key-dec-${spec.id}`, onClick: step(-1) }), val, btn({ icon: "plus", cls: "iconbtn", ariaLabel: t("rep.more", { name: t(`keys.${spec.id}`) }), id: `key-inc-${spec.id}`, onClick: step(1) }))));
  }
  root.append(keys);

  // Imzalar
  const sigs = h("section", { class: "card glass", id: "sign-card" }, h("h2", { text: t("rep.signatures") }), h("p", { class: "muted small", text: t("rep.signHint") }));
  const tiles = h("div", { class: "signtiles" });
  for (const role of ["tenant", "landlord"]) {
    const s = report.signatures?.[role];
    tiles.append(h("button", { type: "button", class: `signtile${isSigned(s) ? " signed" : ""}`, id: `sign-${role}`, on: { click: async () => { if (await openSignatureDialog(ctx, report, role) !== null) ctx.refresh(); } } },
      h("span", { class: "st-role", text: t(`sign.${role}`) }),
      isSigned(s) ? h("img", { src: s.image, alt: t("sign.alt", { name: s.name }) }) : h("span", { class: "st-empty" }, icon("pen", { size: 26 }), h("span", { text: t("sign.tap") })),
      h("span", { class: "muted small", text: isSigned(s) ? `${s.name}\u00A0· ${formatReportDate(s.date, ctx.i18n.locale)}` : t("sign.notSigned") })));
  }
  sigs.append(tiles);
  root.append(sigs);

  // Eylemler
  const actions = h("section", { class: "card glass", id: "actions-card" }, h("h2", { text: t("rep.pdf") }), h("p", { class: "muted small", text: t("rep.pdfHint") }),
    h("div", { class: "btnrow" },
      btn({ label: t("rep.printPdf"), cls: "primary", icon: "printer", id: "print-report", onClick: () => ctx.exportReport(report.id, "print") }),
      btn({ label: t("rep.downloadPdf"), icon: "download", id: "download-report", onClick: () => ctx.exportReport(report.id, "download") })));
  if (counterpart) actions.append(h("div", { class: "btnrow" }, h("a", { class: "btn ghost", id: "go-compare", href: report.type === "move-in" ? `#/compare/${report.id}/${counterpart.id}` : `#/compare/${counterpart.id}/${report.id}` }, icon("compare"), h("span", { text: t("rep.compare") }))));
  if (report.type === "move-in" && !hasMoveOut) actions.append(h("div", { class: "btnrow" }, btn({ label: t("rep.startMoveOut"), icon: "copy", id: "start-moveout", onClick: () => ctx.newReport(report.propertyId, "move-out") })));
  actions.append(h("div", { class: "btnrow" }, btn({ label: t("rep.delete"), cls: "danger", icon: "trash", id: "delete-report", onClick: async () => {
    if (await ctx.confirm({ title: t("rep.delete"), message: t("rep.deleteMsg"), confirmLabel: t("common.delete") })) { await deleteReport(ctx.store, ctx.photos, report.id); ctx.notify(t("rep.deleted")); ctx.navigate("home"); }
  } })));
  root.append(actions, h("p", { class: "note" }, icon("info", { size: 14 }), " ", t("disclaimer")));
}

/** Sayac birimi: tek secenek varsa metin, birden cok varsa secici (okuma CEVRILMEZ; yalniz etiket degisir). */
function unitControl(ctx, report, spec, unitId) {
  const { t } = ctx.i18n;
  if (spec.units.length < 2) return h("span", { class: "unit", id: `unit-${spec.id}`, text: t(`unit.${unitId}`) });
  const sel = h("select", { class: "unit-select", id: `unit-${spec.id}`, "aria-label": t("rep.meterUnit", { name: t(`meter.${spec.id}`) }) }, spec.units.map((u) => h("option", { value: u, text: t(`unit.${u}`), selected: u === unitId })));
  sel.addEventListener("change", async () => { try { await setMeterUnit(ctx.store, report.id, spec.id, sel.value); ctx.notify(t("done.saved")); ctx.refresh(); } catch (e) { ctx.fail(e); } });
  return sel;
}
