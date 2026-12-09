// Reminders: ekle, duzenle, sil. Yalniz kullanicinin kendi hatirlaticilari; bildirim gonderilmez.
import { isReminderDate, todayIso } from "../../core/model.js";
import { C } from "../../core/repo.js";
import { singleFlight } from "../../core/safe.js";
import { button, confirmDialog, emptyState, field, h } from "../../core/ui.js";
import { pageHeader } from "./common.js";

let editingId = null;

export async function renderReminders(container, ctx) {
  const { t, formatDate } = ctx.i18n;
  const items = (await ctx.store.list(C.reminders)).filter((r) => (r.profileId ?? "main") === ctx.profileId).sort((a, b) => a.date.localeCompare(b.date));
  const editing = editingId ? items.find((x) => x.id === editingId) ?? null : null;
  const exclusive = singleFlight((fn) => fn());
  const redraw = () => renderReminders(container, ctx);

  const title = field({ label: t("rem.titleLabel"), value: editing?.title ?? "", required: true, maxlength: 120, autocomplete: "off", id: "rem-title" });
  const date = field({ label: t("rem.dateLabel"), type: "date", value: editing?.date ?? todayIso(), required: true, id: "rem-date" });
  const save = async () => {
    const ti = title.input.value.trim();
    title.setError(ti ? "" : t("error.nameRequired"));
    date.setError(isReminderDate(date.input.value) ? "" : t("error.dateInvalid"));
    if (!ti) return title.input.focus();
    if (!isReminderDate(date.input.value)) return date.input.focus();
    try {
      if (editing) await ctx.store.update(C.reminders, editing.id, { title: ti, date: date.input.value });
      else await ctx.store.add(C.reminders, { profileId: ctx.profileId, title: ti, date: date.input.value });
    } catch (e) { return ctx.fail(e); }
    ctx.notify(t(editing ? "rem.updated" : "rem.added"), "success");
    editingId = null;
    await redraw();
    container.querySelector("#rem-title")?.focus();
  };
  const del = (r) => exclusive(async () => {
    const { confirmed } = await confirmDialog({ title: t("rem.deleteTitle"), message: t("rem.deleteText", { title: r.title }), confirmLabel: t("common.delete"), cancelLabel: t("common.cancel"), danger: true });
    if (!confirmed) return;
    try { await ctx.store.remove(C.reminders, r.id); } catch (e) { return ctx.fail(e); }
    ctx.notify(t("rem.deleted"), "success");
    if (editingId === r.id) editingId = null;
    await redraw();
  }).catch(ctx.fail);

  container.replaceChildren(
    pageHeader({ title: t("rem.title"), sub: t("rem.sub") }),
    h(
      "div",
      { class: "two" },
      h(
        "div",
        { class: "panel" },
        items.length
          ? items.map((r) =>
              h(
                "div",
                { class: "rem" },
                h("div", {}, h("b", { text: r.title }), h("div", { class: "unit", text: formatDate(r.date) })),
                h("div", { class: "row" }, button({ label: t("common.edit"), ariaLabel: t("rem.editAria", { title: r.title }), onClick: async () => { editingId = r.id; await redraw(); container.querySelector("#rem-title")?.focus(); } }), button({ label: t("common.delete"), variant: "danger", ariaLabel: t("rem.deleteAria", { title: r.title }), onClick: () => del(r) }))
              )
            )
          : emptyState({ title: t("rem.emptyTitle"), text: t("rem.emptyText") })
      ),
      h(
        "form",
        { class: "panel stack", novalidate: true, "aria-label": editing ? t("rem.editTitle") : t("rem.add"), on: { submit: (e) => { e.preventDefault(); exclusive(save).catch(ctx.fail); } } },
        h("h2", { text: editing ? t("rem.editTitle") : t("rem.add") }),
        title.element,
        date.element,
        h("div", { class: "row" }, button({ label: editing ? t("common.save") : t("rem.add"), variant: "primary", type: "submit" }), editing ? button({ label: t("common.cancel"), onClick: async () => { editingId = null; await redraw(); } }) : null),
        h("p", { class: "note", text: t("rem.note") })
      )
    )
  );
  ctx.onExternalChange(() => redraw());
}
