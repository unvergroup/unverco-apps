// Oda ekrani: kalem kalem tek dokunusla durum, not, fotograf. Degisiklikler aninda cihaza yazilir (sirali kuyruk).
import { glueNum, tn, tpair } from "../logic/plural.js";
import { h, btn, field, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { LIMITS, STATUSES } from "../logic/constants.js";
import { addItem, cleanNote, duplicateRoom, markRestGood, removeItem, renameRoom, roomProgress, setItem, toggleStatus } from "../logic/model.js";
import { mutateReport } from "../logic/actions.js";
import { formatWhen } from "../logic/image.js";
import { STATUS_ICON, ring, thumbUrls } from "./common.js";
import { openPhotoViewer } from "./dialogs.js";

export async function mountRoom(ctx, root, { state, params }) {
  const { t } = ctx.i18n;
  ctx.setActions();
  const report = state.reports.find((r) => r.id === params[0]);
  const found = report?.rooms.find((r) => r.id === params[1]);
  if (!found) { root.append(h("p", { class: "banner-card warn", role: "alert", text: t("room.notFound") }), h("a", { class: "btn primary", href: "#/home", text: t("nav.home") })); return; }
  let room = structuredClone(found);
  const siblings = report.rooms;
  const idx = siblings.findIndex((r) => r.id === room.id);
  const urls = await thumbUrls(ctx, room.items.flatMap((i) => i.photos ?? []));

  let chain = Promise.resolve();
  const persist = () => {
    const snap = structuredClone(room);
    chain = chain.then(() => mutateReport(ctx.store, report.id, (r) => ({ rooms: r.rooms.map((x) => (x.id === snap.id ? snap : x)) }))).catch((e) => ctx.fail(e));
    ctx.pending = chain;
    return chain;
  };
  const update = (id, patch) => { room = setItem(room, id, patch); };
  const itemOf = (id) => room.items.find((i) => i.id === id);

  // ---- Baslik ----
  const headRing = h("span", { class: "rh-ring" });
  const headText = h("p", { class: "muted", id: "room-progress" });
  const paintHead = () => { const p = roomProgress(room); headRing.replaceChildren(ring(p.pct, { i18n: ctx.i18n, size: 64, stroke: 7 })); headText.textContent = glueNum(t("rep.ofRated", { done: p.done, total: p.total })) + (p.issues ? `\u00A0· ${tpair(ctx.i18n, "print.issue1", "print.issuesN", p.issues)}` : ""); };
  const shown = (r) => ctx.names.room(r), itemShown = (i) => ctx.names.item(i);
  const title = h("h1", { id: "room-title", text: shown(room) });
  root.append(h("section", { class: "roomhead glass" },
    h("a", { class: "backlink", href: `#/report/${report.id}`, id: "back-report" }, icon("left", { size: 18 }), h("span", { text: t("room.backToReport") })),
    h("div", { class: "rm-top" }, h("div", {}, title, headText), headRing),
    h("div", { class: "rm-tools" },
      btn({ label: t("room.rename"), icon: "pencil", id: "rename-room", onClick: () => renameDialog() }),
      btn({ label: t("room.markGood"), icon: "check", id: "mark-good", onClick: () => { room = markRestGood(room); persist(); paintHead(); list.querySelectorAll(".item").forEach((el) => paintStatus(el, itemOf(el.dataset.id))); ctx.notify(t("room.markedGood")); } }),
      btn({ label: t("room.duplicate"), icon: "copy", id: "dup-room", onClick: async () => {
        const copy = duplicateRoom(room, siblings, t, ctx.names);
        await mutateReport(ctx.store, report.id, (r) => ({ rooms: [...r.rooms, copy] }));
        ctx.notify(t("room.duplicated", { name: shown(copy) })); ctx.navigate(`room/${report.id}/${copy.id}`);
      } }),
      btn({ label: t("room.delete"), icon: "trash", cls: "danger", id: "delete-room", onClick: async () => {
        const p = roomProgress(room);
        if (!(await ctx.confirm({ title: t("room.delete"), message: t("room.deleteMsg", { name: shown(room), items: tn(ctx.i18n, "count.item", p.total), photos: tn(ctx.i18n, "count.photo", p.photos) }), confirmLabel: t("common.delete") }))) return;
        await chain;
        const ids = room.items.flatMap((i) => i.photos ?? []);
        await mutateReport(ctx.store, report.id, (r) => ({ rooms: r.rooms.filter((x) => x.id !== room.id) }));
        if (ctx.photos.available) await ctx.photos.remove(ids);
        ctx.notify(t("room.deleted")); ctx.navigate(`report/${report.id}`);
      } }))));

  function renameDialog() {
    const d = openDialog({ title: t("room.rename"), id: "rename-dlg", closeLabel: t("common.close") });
    const f = field({ label: t("room.name"), id: "rename-input", value: shown(room), attrs: { maxlength: String(LIMITS.name), autocomplete: "off" } });
    d.body.append(f.el);
    d.foot.append(btn({ label: t("common.cancel"), onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "rename-save", onClick: () => {
      if (!f.input.value.trim()) { f.setError(t("room.nameRequired")); return; }
      room = renameRoom(room, f.input.value, siblings, ctx.names); title.textContent = shown(room); persist(); d.close();
    } }));
    f.input.focus(); f.input.select();
  }

  // ---- Kalemler ----
  const list = h("div", { class: "items", id: "items" });
  const paintStatus = (el, item) => {
    el.dataset.status = item.status || "";
    el.querySelectorAll(".st").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.status === item.status)));
    el.querySelector(".item-state").textContent = item.status ? t(`status.${item.status}`) : t("status.unrated");
  };
  const paintPhotos = (el, item) => {
    const strip = el.querySelector(".thumbs");
    strip.replaceChildren(...(item.photos ?? []).filter((id) => urls[id]).map((id) => {
      const b = h("button", { type: "button", class: "thumb", "aria-label": t("photo.viewOf", { name: itemShown(item) }), "data-photo": id, on: { click: async () => {
        const gone = await openPhotoViewer(ctx, id, { caption: `${shown(room)} › ${itemShown(item)}`, onDelete: async () => { update(item.id, { photos: itemOf(item.id).photos.filter((x) => x !== id) }); persist(); await chain; await ctx.photos.remove([id]); } });
        if (gone) { paintPhotos(el, itemOf(item.id)); paintHead(); }
      } } }, h("img", { src: urls[id], alt: "" }));
      return b;
    }));
    const n = (item.photos ?? []).length;
    el.querySelector(".photocount").textContent = n ? tn(ctx.i18n, "room.photoCount", n) : "";
  };

  async function addFiles(item, files) {
    const left = LIMITS.photosPerItem - (itemOf(item.id).photos?.length ?? 0);
    if (left <= 0) { ctx.notify(t("photo.limit", { n: LIMITS.photosPerItem }), "error"); return; }
    const ids = await ctx.ingest(files.slice(0, left));
    if (files.length > left) ctx.notify(t("photo.limit", { n: LIMITS.photosPerItem }), "error");
    if (!ids.length) return;
    Object.assign(urls, await thumbUrls(ctx, ids));
    update(item.id, { photos: [...(itemOf(item.id).photos ?? []), ...ids] });
    persist();
    const el = list.querySelector(`[data-id="${item.id}"]`);
    if (el) paintPhotos(el, itemOf(item.id));
    paintHead();
  }

  function buildItem(item) {
    const el = h("article", { class: "item", id: `item-${item.id}`, "data-id": item.id });
    const btns = STATUSES.map((s) => h("button", { type: "button", class: `st st-${s}`, "data-status": s, "aria-pressed": "false", id: `st-${item.id}-${s}`, on: { click: () => {
      update(item.id, { status: toggleStatus(itemOf(item.id), s).status });
      paintStatus(el, itemOf(item.id)); paintHead(); persist();
    } } }, icon(STATUS_ICON[s], { size: 18 }), h("span", { text: t(`status.${s}`) })));
    const note = h("textarea", { class: "note-input", id: `note-${item.id}`, rows: "2", maxlength: String(LIMITS.note), placeholder: t("room.notePh"), "aria-label": t("room.noteFor", { name: itemShown(item) }) });
    note.value = item.note ?? "";
    const counter = h("span", { class: "muted small notecount", text: "" });
    const paintCount = () => { counter.textContent = note.value.length > 400 ? `${note.value.length}/${LIMITS.note}` : ""; };
    let timer = 0;
    const saveNote = () => { clearTimeout(timer); const v = cleanNote(note.value); if (v !== (itemOf(item.id).note ?? "")) { update(item.id, { note: v }); persist(); } };
    note.addEventListener("input", () => { paintCount(); clearTimeout(timer); timer = setTimeout(saveNote, 500); });
    note.addEventListener("change", saveNote);
    note.addEventListener("blur", saveNote);
    paintCount();
    const cam = h("input", { type: "file", accept: "image/*", capture: "environment", class: "file-hidden", tabindex: "-1", id: `cam-${item.id}`, "data-kind": "camera" });
    const lib = h("input", { type: "file", accept: "image/*", multiple: true, class: "file-hidden", tabindex: "-1", id: `lib-${item.id}`, "data-kind": "library" });
    for (const inp of [cam, lib]) inp.addEventListener("change", async () => { const files = [...inp.files]; inp.value = ""; if (files.length) await addFiles(item, files); });
    const openCamera = async () => {
      if (!ctx.photos.available) { ctx.notify(t("photo.unavailable"), "error"); return; }
      try { const q = await navigator.permissions?.query({ name: "camera" }); if (q && q.state === "denied") ctx.notify(t("photo.cameraBlocked"), "error", { timeout: 9000 }); } catch { /* izin sorgusu desteklenmiyor */ }
      cam.click();
    };
    el.append(
      h("header", { class: "item-head" }, h("h3", { text: itemShown(item) }), h("span", { class: "item-state muted small" }),
        btn({ icon: "trash", cls: "iconbtn", ariaLabel: t("room.removeItem", { name: itemShown(item) }), id: `rm-${item.id}`, onClick: async () => {
          const cur = itemOf(item.id);
          if ((cur.status || cur.note || cur.photos?.length) && !(await ctx.confirm({ title: t("room.removeItemTitle"), message: t("room.removeItemMsg", { name: itemShown(cur) }), confirmLabel: t("common.delete") }))) return;
          room = removeItem(room, item.id); persist(); await chain;
          if (cur.photos?.length) await ctx.photos.remove(cur.photos);
          el.remove(); paintHead();
        } })),
      h("div", { class: "status-row", role: "group", "aria-label": t("room.conditionOf", { name: itemShown(item) }) }, btns),
      h("div", { class: "note-wrap" }, note, counter),
      h("div", { class: "photorow" }, h("div", { class: "thumbs" }),
        h("div", { class: "photobtns" }, cam, lib,
          btn({ label: t("photo.take"), icon: "camera", cls: "sm", id: `take-${item.id}`, onClick: openCamera }),
          btn({ label: t("photo.choose"), icon: "image", cls: "sm", id: `choose-${item.id}`, onClick: () => { if (!ctx.photos.available) { ctx.notify(t("photo.unavailable"), "error"); return; } lib.click(); } }),
          h("span", { class: "muted small photocount" }))));
    paintStatus(el, item); paintPhotos(el, item);
    return el;
  }
  for (const it of room.items) list.append(buildItem(it));
  root.append(list);
  paintHead();

  // ---- Kalem ekle ----
  const addInput = h("input", { type: "text", id: "new-item", class: "grow", maxlength: String(LIMITS.itemName), placeholder: t("room.addItemPh"), autocomplete: "off", "aria-label": t("room.addItem") });
  const doAdd = () => {
    const name = addInput.value.trim();
    if (!name) return;
    if (room.items.length >= LIMITS.items) { ctx.notify(t("room.itemLimit"), "error"); return; }
    room = addItem(room, name); persist();
    const el = buildItem(room.items.at(-1)); list.append(el); addInput.value = ""; paintHead(); el.scrollIntoView({ block: "nearest" });
  };
  addInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); doAdd(); } });
  root.append(h("div", { class: "additem card glass" }, addInput, btn({ label: t("room.addItem"), icon: "plus", id: "add-item", onClick: doAdd })));

  // ---- Sonraki oda ----
  const next = siblings[idx + 1];
  root.append(h("div", { class: "nextrow" }, next
    ? h("a", { class: "btn primary", id: "next-room", href: `#/room/${report.id}/${next.id}` }, h("span", { text: t("room.next", { name: shown(next) }) }), icon("right"))
    : h("a", { class: "btn primary", id: "finish-rooms", href: `#/report/${report.id}` }, icon("check"), h("span", { text: t("room.finish") }))));
}
