// Zaman cizelgesi notlari: tarih + kisa metin. Yorum / tavsiye uretilmez; metin yalniz kullanicinindir.
import { isPastDate, todayIso } from "../../core/model.js";
import { C, addNote } from "../../core/repo.js";
import { singleFlight } from "../../core/safe.js";
import { button, confirmDialog, emptyState, field, h } from "../../core/ui.js";
import { pageHeader } from "./common.js";

let editingId = null;

export async function renderNotes(container, ctx) {
  const { t, formatDate } = ctx.i18n;
  const model = await ctx.load();
  const items = [...model.notes].reverse();
  const editing = editingId ? items.find((x) => x.id === editingId) ?? null : null;
  const exclusive = singleFlight((fn) => fn());
  const redraw = () => renderNotes(container, ctx);

  const text = field({ label: t("notes.text"), value: editing?.text ?? "", required: true, maxlength: 200, autocomplete: "off", id: "note-text" });
  const date = field({ label: t("rem.dateLabel"), type: "date", value: editing?.date ?? todayIso(), required: true, id: "note-date" });
  const save = async () => {
    const tx = text.input.value.trim();
    text.setError(tx ? "" : t("error.nameRequired"));
    date.setError(isPastDate(date.input.value) ? "" : t("error.dateRange"));
    if (!tx) return text.input.focus();
    if (!isPastDate(date.input.value)) return date.input.focus();
    try {
      if (editing) await ctx.store.update(C.notes, editing.id, { text: tx.slice(0, 200), date: date.input.value });
      else await addNote(ctx.store, ctx.profileId, date.input.value, tx);
    } catch (e) { return ctx.fail(e); }
    ctx.notify(t(editing ? "notes.updated" : "notes.added"), "success");
    editingId = null;
    await redraw();
    container.querySelector("#note-text")?.focus();
  };
  const del = (n) => exclusive(async () => {
    const { confirmed } = await confirmDialog({ title: t("notes.deleteTitle"), message: t("notes.deleteText", { text: n.text }), confirmLabel: t("common.delete"), cancelLabel: t("common.cancel"), danger: true });
    if (!confirmed) return;
    try { await ctx.store.remove(C.notes, n.id); } catch (e) { return ctx.fail(e); }
    ctx.notify(t("notes.deleted"), "success");
    if (editingId === n.id) editingId = null;
    await redraw();
  }).catch(ctx.fail);

  container.replaceChildren(
    pageHeader({ title: t("notes.title"), sub: t("notes.sub") }),
    h(
      "div",
      { class: "two" },
      h(
        "div",
        { class: "panel" },
        items.length
          ? items.map((n) =>
              h(
                "div",
                { class: "rem" },
                h("div", {}, h("b", { text: n.text }), h("div", { class: "unit", text: formatDate(n.date) })),
                h("div", { class: "row" }, button({ label: t("common.edit"), ariaLabel: t("notes.editAria", { date: formatDate(n.date) }), onClick: async () => { editingId = n.id; await redraw(); container.querySelector("#note-text")?.focus(); } }), button({ label: t("common.delete"), variant: "danger", ariaLabel: t("notes.deleteAria", { date: formatDate(n.date) }), onClick: () => del(n) }))
              )
            )
          : emptyState({ title: t("notes.emptyTitle"), text: t("notes.emptyText") }),
        items.length ? h("p", { class: "note", text: t("notes.chartHint") }) : null
      ),
      h(
        "form",
        { class: "panel stack", novalidate: true, "aria-label": editing ? t("notes.editTitle") : t("notes.add"), on: { submit: (e) => { e.preventDefault(); exclusive(save).catch(ctx.fail); } } },
        h("h2", { text: editing ? t("notes.editTitle") : t("notes.add") }),
        date.element,
        text.element,
        h("div", { class: "row" }, button({ label: t("common.save"), variant: "primary", type: "submit" }), editing ? button({ label: t("common.cancel"), onClick: async () => { editingId = null; await redraw(); } }) : null)
      )
    )
  );
  ctx.onExternalChange(redraw);
}
