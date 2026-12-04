// Pencereler: mulk, rapor, rapor bilgisi, oda ekleme, imza, fotograf gorunumu, demo yonlendirmesi.
import { h, btn, field, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { ROOM_KINDS, REPORT_TYPES, LIMITS } from "../logic/constants.js";
import { addProperty, updateProperty, addReport, updateReportMeta, setSignature, ValidationError, mutateReport } from "../logic/actions.js";
import { copyStructure, makeRoom, cleanText } from "../logic/model.js";
import { formatWhen } from "../logic/image.js";

const close = (ctx) => ctx.i18n.t("common.close");

/** Demo derlemesinde sinir asilinca: Etsy'ye giden tek dugme (adres config.etsyUrl'den; tam surumde yoktur). */
export function openUpsell(ctx, message) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t("demo.title"), id: "upsell-dlg", closeLabel: close(ctx) });
  d.body.append(h("p", { text: message || t("demo.limit") }));
  d.foot.append(btn({ label: t("common.close"), id: "upsell-close", onClick: () => d.close() }), etsyLink(ctx, "upsell-etsy"));
  return d;
}
export const etsyLink = (ctx, id = "demo-etsy") => h("a", { class: "btn primary", id, href: ctx.config.etsyUrl || "#", target: "_blank", rel: "noopener noreferrer" }, icon("tag"), h("span", { text: ctx.i18n.t("demo.cta") }));

export function openPropertyDialog(ctx, property = null) {
  const { t } = ctx.i18n;
  return new Promise((resolve) => {
    const d = openDialog({ title: property ? t("prop.editTitle") : t("prop.addTitle"), id: "property-dlg", closeLabel: close(ctx), onClose: (v) => resolve(v) });
    const name = field({ label: t("prop.name"), id: "prop-name", value: property?.name ?? "", attrs: { maxlength: String(LIMITS.name), autocomplete: "off", placeholder: t("prop.namePh") } });
    const address = field({ label: t("prop.address"), id: "prop-address", value: property?.address ?? "", hint: t("prop.optional"), attrs: { maxlength: String(LIMITS.address), autocomplete: "off" } });
    const unit = field({ label: t("prop.unit"), id: "prop-unit", value: property?.unit ?? "", hint: t("prop.optional"), attrs: { maxlength: "12", autocomplete: "off" } });
    d.body.append(h("div", { class: "formgrid" }, name.el, address.el, unit.el));
    const save = btn({ label: t("common.save"), cls: "primary", id: "prop-save", onClick: async () => {
      try {
        if (!property && ctx.demoLimit("property")) { d.close(null); openUpsell(ctx); return; }
        const rec = property ? await updateProperty(ctx.store, property.id, { name: name.input.value, address: address.input.value, unit: unit.input.value })
          : await addProperty(ctx.store, { name: name.input.value, address: address.input.value, unit: unit.input.value });
        d.close(rec);
      } catch (e) { if (e instanceof ValidationError) name.setError(t("prop.nameRequired")); else ctx.fail(e); }
    } });
    d.foot.append(btn({ label: t("common.cancel"), id: "prop-cancel", onClick: () => d.close(null) }), save);
    name.input.focus();
  });
}

export function openReportDialog(ctx, { propertyId = "", type = "move-in" } = {}) {
  const { t } = ctx.i18n;
  const st = ctx.state;
  return new Promise((resolve) => {
    const d = openDialog({ title: t("rep.newTitle"), id: "report-dlg", closeLabel: close(ctx), onClose: (v) => resolve(v) });
    const props = st.properties;
    const pf = field({ label: t("rep.property"), id: "rep-property", value: propertyId || props[0]?.id, options: props.map((p) => ({ value: p.id, label: p.name })) });
    let chosen = type;
    const seg = h("div", { class: "seg", role: "radiogroup", "aria-label": t("rep.type") }, REPORT_TYPES.map((k) => h("button", { type: "button", class: "btn ghost", role: "radio", id: `rep-type-${k}`, "aria-checked": String(k === chosen), on: { click: () => { chosen = k; seg.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.id === `rep-type-${k}`))); sync(); } } }, t(`type.${k}`))));
    const date = field({ label: t("rep.date"), id: "rep-date", type: "date", value: ctx.today() });
    const lastFor = (pid) => st.reports.find((r) => r.propertyId === pid);
    const tenant = field({ label: t("rep.tenant"), id: "rep-tenant", value: lastFor(pf.input.value)?.tenant ?? "", attrs: { maxlength: String(LIMITS.person), autocomplete: "off" } });
    const landlord = field({ label: t("rep.landlord"), id: "rep-landlord", value: lastFor(pf.input.value)?.landlord ?? "", attrs: { maxlength: String(LIMITS.person), autocomplete: "off" } });
    const copy = h("input", { type: "checkbox", id: "rep-copy", checked: true });
    const copyRow = h("label", { class: "check", for: "rep-copy" }, copy, h("span", { text: t("rep.copyRooms") }));
    const hasIn = () => st.reports.some((r) => r.propertyId === pf.input.value && r.type === "move-in");
    const sync = () => { copyRow.hidden = !(chosen === "move-out" && hasIn()); };
    pf.input.addEventListener("change", () => { const l = lastFor(pf.input.value); tenant.input.value = l?.tenant ?? ""; landlord.input.value = l?.landlord ?? ""; sync(); });
    d.body.append(h("div", { class: "formgrid" }, props.length > 1 || !propertyId ? pf.el : null, h("div", { class: "field" }, h("label", { text: t("rep.type") }), seg), date.el, tenant.el, landlord.el, copyRow));
    sync();
    const go = btn({ label: t("rep.create"), cls: "primary", id: "rep-create", onClick: async () => {
      try {
        const pid = pf.input.value;
        if (ctx.demoLimit("report")) { d.close(null); openUpsell(ctx); return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date.input.value)) { date.setError(t("rep.dateRequired")); return; }
        let rooms;
        if (chosen === "move-out" && !copyRow.hidden && copy.checked) {
          const src = st.reports.filter((r) => r.propertyId === pid && r.type === "move-in")[0];
          if (src) rooms = copyStructure(src);
        }
        const rec = await addReport(ctx.store, { propertyId: pid, type: chosen, date: date.input.value, tenant: tenant.input.value, landlord: landlord.input.value, rooms, t, names: ctx.names, units: ctx.units });
        d.close(rec);
      } catch (e) { ctx.fail(e); }
    } });
    d.foot.append(btn({ label: t("common.cancel"), id: "rep-cancel", onClick: () => d.close(null) }), go);
  });
}

export function openMetaDialog(ctx, report) {
  const { t } = ctx.i18n;
  return new Promise((resolve) => {
    const d = openDialog({ title: t("rep.editTitle"), id: "meta-dlg", closeLabel: close(ctx), onClose: (v) => resolve(v) });
    const date = field({ label: t("rep.date"), id: "meta-date", type: "date", value: report.date });
    const tenant = field({ label: t("rep.tenant"), id: "meta-tenant", value: report.tenant, attrs: { maxlength: String(LIMITS.person) } });
    const landlord = field({ label: t("rep.landlord"), id: "meta-landlord", value: report.landlord, attrs: { maxlength: String(LIMITS.person) } });
    d.body.append(h("div", { class: "formgrid" }, date.el, tenant.el, landlord.el));
    d.foot.append(btn({ label: t("common.cancel"), onClick: () => d.close(null) }), btn({ label: t("common.save"), cls: "primary", id: "meta-save", onClick: async () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date.input.value)) { date.setError(t("rep.dateRequired")); return; }
      try { d.close(await updateReportMeta(ctx.store, report.id, { date: date.input.value, tenant: tenant.input.value, landlord: landlord.input.value })); } catch (e) { ctx.fail(e); }
    } }));
  });
}

export function openAddRoomDialog(ctx, report) {
  const { t } = ctx.i18n;
  return new Promise((resolve) => {
    const d = openDialog({ title: t("room.addTitle"), id: "addroom-dlg", sheet: true, closeLabel: close(ctx), onClose: (v) => resolve(v) });
    d.body.append(h("p", { class: "muted", text: t("room.addHint") }), h("div", { class: "kindgrid" }, ROOM_KINDS.map((k) => h("button", { type: "button", class: "kind", id: `kind-${k.id}`, on: { click: async () => {
      if (report.rooms.length >= LIMITS.rooms) { ctx.notify(t("room.limit"), "error"); return; }
      try {
        const room = makeRoom(k.id, report.rooms, t, ctx.names);
        await mutateReport(ctx.store, report.id, (r) => ({ rooms: [...r.rooms, room] }));
        d.close(room);
      } catch (e) { ctx.fail(e); }
    } } }, icon(k.icon, { size: 26 }), h("span", { text: t(`tpl.room.${k.id}`) })))));
  });
}

export function openSignatureDialog(ctx, report, role) {
  const { t } = ctx.i18n;
  return new Promise((resolve) => {
    const cur = report.signatures?.[role];
    const d = openDialog({ title: t(`sign.title.${role}`), id: "sign-dlg", closeLabel: close(ctx), onClose: (v) => resolve(v) });
    const canvas = h("canvas", { id: "sign-canvas", class: "sign-canvas", width: "720", height: "280", "aria-label": t("sign.canvasLabel"), role: "img" });
    const name = field({ label: t("sign.name"), id: "sign-name", value: cur?.name || (role === "tenant" ? report.tenant : report.landlord) || "", attrs: { maxlength: String(LIMITS.person), autocomplete: "off" } });
    const date = field({ label: t("sign.date"), id: "sign-date", type: "date", value: cur?.date || ctx.today() });
    const c = canvas.getContext("2d");
    c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = "#0b1f4d"; c.lineWidth = 5;
    let drawing = false, strokes = 0, last = null;
    const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) * canvas.width) / r.width, y: ((e.clientY - r.top) * canvas.height) / r.height }; };
    const hint = h("p", { class: "sign-hint", text: t("sign.hint") });
    const save = btn({ label: t("sign.save"), cls: "primary", id: "sign-save", disabled: true, onClick: async () => {
      if (!name.input.value.trim()) { name.setError(t("sign.nameRequired")); return; }
      try { d.close(await setSignature(ctx.store, report.id, role, { name: cleanText(name.input.value, LIMITS.person), date: date.input.value || ctx.today(), image: canvas.toDataURL("image/png") })); } catch (e) { ctx.fail(e); }
    } });
    canvas.addEventListener("pointerdown", (e) => { drawing = true; last = pos(e); canvas.setPointerCapture?.(e.pointerId); c.beginPath(); c.arc(last.x, last.y, 2.5, 0, 7); c.fillStyle = "#0b1f4d"; c.fill(); e.preventDefault(); });
    canvas.addEventListener("pointermove", (e) => { if (!drawing) return; const p = pos(e); c.beginPath(); c.moveTo(last.x, last.y); c.lineTo(p.x, p.y); c.stroke(); last = p; });
    const end = () => { if (!drawing) return; drawing = false; strokes += 1; save.disabled = false; hint.hidden = true; };
    canvas.addEventListener("pointerup", end); canvas.addEventListener("pointercancel", end); canvas.addEventListener("pointerleave", end);
    const clear = () => { c.clearRect(0, 0, canvas.width, canvas.height); strokes = 0; save.disabled = true; hint.hidden = false; };
    d.body.append(h("div", { class: "sign-wrap" }, canvas, hint), h("div", { class: "formgrid two" }, name.el, date.el), h("p", { class: "muted small", text: t("sign.note") }));
    d.foot.append(cur ? btn({ label: t("sign.remove"), cls: "danger", id: "sign-remove", onClick: async () => { try { d.close(await setSignature(ctx.store, report.id, role, null)); } catch (e) { ctx.fail(e); } } }) : null, btn({ label: t("sign.clear"), id: "sign-clear", onClick: clear }), save);
  });
}

const ASK_DELETE = Symbol("ask-delete");
/** Buyuk fotograf. opts.onDelete verilirse "Delete photo" gorunur. */
export async function openPhotoViewer(ctx, id, { caption = "", onDelete = null } = {}) {
  const { t } = ctx.i18n;
  const meta = await ctx.photos.getMeta(id), full = await ctx.photos.getFull(id);
  if (!meta || !full) { ctx.notify(t("photo.gone"), "error"); return null; }
  const url = ctx.track(URL.createObjectURL(new Blob([full], { type: "image/jpeg" })));
  const d = openDialog({ title: caption || t("photo.title"), id: "photo-dlg", closeLabel: close(ctx), onClose: () => URL.revokeObjectURL(url) });
  d.dialog.classList.add("wide");
  d.body.append(h("img", { class: "photo-big", id: "photo-big", src: url, alt: caption || t("photo.title") }),
    h("p", { class: "muted", id: "photo-when", text: `${meta.source === "file" ? t("photo.taken") : t("photo.added")}${t("punct.colon")}${formatWhen(meta.takenAt, ctx.i18n.locale)}${meta.stamped ? ` · ${t("photo.stamped")}` : ""}` }),
    h("p", { class: "muted small", text: `${meta.w} × ${meta.h} px · ${t("photo.hash")}${t("punct.colon")}${meta.hash.slice(0, 12)}` }));
  d.foot.append(onDelete ? btn({ label: t("photo.delete"), cls: "danger", icon: "trash", id: "photo-delete", onClick: async () => { if (await ctx.confirm({ title: t("photo.delete"), message: t("photo.deleteMsg"), confirmLabel: t("common.delete") })) { await onDelete(); d.close(true); } } }) : null, btn({ label: t("common.close"), id: "photo-close", onClick: () => d.close(false) }));
  const res = await d.done;
  if (res !== ASK_DELETE) return res;
  // Tek pencere kurali: goruntuleyici kapandi, onay tek basina sorulur; vazgecilirse (ve rota ayniysa) goruntuleyici geri acilir.
  const hash = location.hash;
  if (await ctx.confirm({ title: t("photo.delete"), message: t("photo.deleteMsg"), confirmLabel: t("common.delete") })) { await onDelete(); return true; }
  return location.hash === hash ? openPhotoViewer(ctx, id, { caption, onDelete }) : false;
}
