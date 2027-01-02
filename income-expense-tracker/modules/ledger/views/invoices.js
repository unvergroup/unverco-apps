// Faturalar: liste, ekle / duzenle, odendi isaretle (gelir kaydi olusturur), yazdir / PDF (tek fatura ve liste).
// Vergi hesaplanmaz: istege bagli "ek tutar" satirini kullanici kendisi yazar. Kullanici verisi yalniz textContent.
import { addDays, todayIso } from "../../../core/dates.js";
import { formatMinorPlain } from "../../../core/money.js";
import { localizeNumber, parseMoneyText } from "../../../core/number-input.js";
import { requestPrint } from "../../../core/print.js";
import { guardWrite } from "../../../core/safe.js";
import { button, emptyState, field, h, nextId } from "../../../core/ui.js";
import { MAX_ITEMS, byNewest, invoiceStatus, invoiceTotal, lineTotal, nextInvoiceNumber, parseQty, qtyText } from "../logic/invoice.js";
import { RECORD_LIMITS, TEXT_LIMITS, cleanRecord, validateInvoice } from "../logic/schema.js";
import { invoiceDoc, invoiceListDoc } from "../print/docs.js";
import { renderDoc } from "../print/render.js";
import { disclaimer, errText, fill, labels, loadData, openForm, withId } from "./common.js";

const money = (text, dec) => (String(text ?? "").trim() === "" ? undefined : parseMoneyText(text, { decimal: dec }));
const plain = (minor, dec) => localizeNumber(formatMinorPlain(minor), dec);

export async function printInvoice(ctx, data, inv) {
  const L = labels(ctx, data);
  const status = invoiceStatus(inv, new Set(data.entries.map((e) => e.id)), todayIso());
  // Odeme tarihi, kullanicinin duzeltmis olabilecegi bagli gelir kaydindan okunur.
  const linked = data.entries.find((e) => e.id === inv.entryId);
  const doc = invoiceDoc(L, { invoice: linked ? { ...inv, paidOn: linked.date } : inv, paid: status === "paid" });
  await requestPrint(ctx, { title: doc.title, build: (paper) => renderDoc(doc, paper), doc });
}

export async function openInvoiceForm(ctx, { invoice = null } = {}) {
  const { t } = ctx.i18n;
  const dec = ctx.i18n.decimal;
  const data = await loadData(ctx);
  const today = todayIso();
  const f = (id, opts) => withId(field(opts), id);
  const number = f("inv-number", { label: t("inv.number"), value: invoice?.number ?? nextInvoiceNumber(data.invoices), maxlength: TEXT_LIMITS.invoiceNumber, required: true, autocomplete: "off" });
  const date = f("inv-date", { label: t("inv.date"), type: "date", value: invoice?.date ?? today, required: true });
  const due = f("inv-due", { label: t("inv.due"), type: "date", value: invoice ? invoice.dueDate : addDays(today, 14) });
  const client = f("inv-client", { label: t("inv.client"), value: invoice?.client ?? "", maxlength: TEXT_LIMITS.party, required: true, autocomplete: "off" });
  const clientInfo = f("inv-client-info", { label: t("inv.clientInfo"), value: invoice?.clientInfo ?? "", maxlength: TEXT_LIMITS.clientInfo, multiline: true, hint: t("inv.clientInfoHint") });
  const clients = h("datalist", { id: "inv-client-list" }, ...[...new Set(data.invoices.map((x) => x.client))].slice(0, 200).map((c) => h("option", { value: c })));
  client.input.setAttribute("list", "inv-client-list");
  client.input.addEventListener("change", () => {
    const last = data.invoices.filter((x) => x.client === client.input.value && x.clientInfo).sort(byNewest)[0];
    if (last && !clientInfo.input.value.trim()) clientInfo.input.value = last.clientInfo;
  });

  // ---- satirlar ----
  const list = h("div", { class: "inv-items", id: "inv-items" });
  const totalLine = h("p", { class: "inv-total", id: "inv-total", role: "status" });
  const itemsErr = h("p", { class: "field-error", id: "inv-items-err", role: "alert" });
  const rows = [];
  const read = () => rows.map((r) => ({ r, desc: r.desc.input.value.trim(), qty100: parseQty(r.qty.input.value), price: money(r.price.input.value, dec) }));
  const extraLabel = f("inv-extra-label", { label: t("inv.extraLabel"), value: invoice?.extra?.label ?? "", maxlength: TEXT_LIMITS.extraLabel, autocomplete: "off", hint: t("inv.extraHint") });
  const extra = f("inv-extra", { label: t("inv.extraAmount"), value: invoice?.extra?.amount ? plain(invoice.extra.amount, dec) : "", inputmode: "decimal", autocomplete: "off" });
  const paintTotal = () => {
    const items = read().filter((x) => x.qty100 && Number.isSafeInteger(x.price));
    const more = money(extra.input.value, dec);
    const sum = items.reduce((n, x) => n + lineTotal(x), 0) + (Number.isSafeInteger(more) && more > 0 ? more : 0);
    totalLine.textContent = [t("inv.total"), ctx.money.format(sum)].join(t("punct.colon"));
  };
  const addRow = (it = null) => {
    const n = nextId("it");
    const desc = field({ label: t("inv.itemDesc"), value: it?.desc ?? "", maxlength: TEXT_LIMITS.itemDesc, autocomplete: "off" });
    const qty = field({ label: t("inv.qty"), value: it ? qtyText(it.qty100) : "1", inputmode: "decimal", autocomplete: "off" });
    const price = field({ label: t("inv.price"), value: it ? plain(it.price, dec) : "", inputmode: "decimal", autocomplete: "off", placeholder: localizeNumber("0.00", dec) });
    desc.input.classList.add("inv-desc"); qty.input.classList.add("inv-qty"); price.input.classList.add("inv-price");
    const row = { desc, qty, price };
    const el = h("div", { class: "inv-item", "data-row": n }, desc.element, h("div", { class: "inv-pair" }, qty.element, price.element),
      button({ label: t("inv.removeItem"), onClick: () => { if (rows.length <= 1) return; rows.splice(rows.indexOf(row), 1); el.remove(); paintTotal(); } }));
    for (const x of [qty, price]) x.input.addEventListener("input", paintTotal);
    rows.push(row);
    list.append(el);
  };
  for (const it of invoice?.items ?? [null]) addRow(it);
  extra.input.addEventListener("input", paintTotal);
  paintTotal();
  const addBtn = button({ id: "inv-add-item", label: t("inv.addItem"), glyph: "plus", onClick: () => { if (rows.length < MAX_ITEMS) { addRow(); rows.at(-1).desc.input.focus(); } } });
  const note = f("inv-note", { label: t("inv.payNote"), value: invoice ? invoice.note : (data.invoices.slice().sort(byNewest)[0]?.note ?? ""), maxlength: TEXT_LIMITS.note, multiline: true, hint: t("inv.payNoteHint") });

  const remove = (close) => button({ id: "inv-delete", label: t("common.delete"), variant: "danger", onClick: async () => {
    if (!(await ctx.confirm({ title: t("inv.deleteTitle"), message: t("inv.deleteText") }))) return;
    try { await ctx.store.remove("invoices", invoice.id); ctx.notify(t("inv.deleted"), "success"); close(); } catch (e) { ctx.fail(e); }
  } });

  return openForm(ctx, {
    title: invoice ? t("inv.edit") : t("inv.add"),
    groups: [
      { legend: "", nodes: [number.element, h("div", { class: "inv-pair" }, date.element, due.element), client.element, clients, clientInfo.element] },
      { legend: t("inv.items"), nodes: [list, itemsErr, addBtn] },
      { legend: "", nodes: [extraLabel.element, extra.element, totalLine, note.element] },
    ],
    extraActions: invoice ? [remove] : [],
    onSave: async () => {
      for (const x of [number, date, due, client, clientInfo, extra, note, ...rows.flatMap((r) => [r.desc, r.qty, r.price])]) x.setError("");
      itemsErr.textContent = "";
      let bad = false;
      const items = [];
      for (const x of read()) {
        if (!x.desc && x.price === undefined && rows.length > 1) continue; // tamamen bos satir atlanir
        if (!x.desc) { x.r.desc.setError(t("msg.required")); bad = true; }
        if (!x.qty100) { x.r.qty.setError(t("inv.qtyInvalid")); bad = true; }
        if (!Number.isSafeInteger(x.price) || x.price < 0) { x.r.price.setError(x.price === undefined ? t("msg.required") : t("msg.invalidValue")); bad = true; }
        items.push({ desc: x.desc, qty100: x.qty100, price: x.price });
      }
      const more = money(extra.input.value, dec);
      if (more !== undefined && !(Number.isSafeInteger(more) && more >= 0)) { extra.setError(t("msg.invalidValue")); bad = true; }
      const rec = {
        businessId: invoice?.businessId ?? data.business.id, number: number.input.value, date: date.input.value, dueDate: due.input.value,
        client: client.input.value, clientInfo: clientInfo.input.value, items, extra: { label: extraLabel.input.value, amount: Number.isSafeInteger(more) ? more : 0 },
        note: note.input.value, paidOn: invoice?.paidOn ?? "", entryId: invoice?.entryId ?? "", source: invoice?.source ?? "",
      };
      const v = validateInvoice(bad ? { ...rec, items: [{ qty100: 100, price: 1 }] } : rec);
      if (v.errors.number) number.setError(errText(ctx, v.errors.number, TEXT_LIMITS.invoiceNumber));
      if (v.errors.date) date.setError(t("msg.required"));
      if (v.errors.dueDate) due.setError(t("msg.invalidValue"));
      if (v.errors.client) client.setError(errText(ctx, v.errors.client, TEXT_LIMITS.party));
      if (v.errors.items) itemsErr.textContent = t("msg.required");
      if (v.errors.total) itemsErr.textContent = t("msg.invalidAmount");
      if (bad || !v.valid) return false;
      const clean = cleanRecord("invoices", rec, { keepMeta: false }).record;
      if (invoice) {
        await ctx.store.transactMany(["invoices", "entries"], (tx) => {
          tx.update("invoices", invoice.id, clean);
          // Odenmis faturada yalniz degisen tutar / musteri bagli gelir kaydina yazilir; kayitta elle yapilan duzeltme korunur.
          const patch = {};
          if (invoiceTotal(clean) !== invoiceTotal(invoice)) patch.amount = invoiceTotal(clean);
          if (clean.client !== invoice.client) patch.party = clean.client;
          if (clean.paidOn && Object.keys(patch).length && tx.get("entries", clean.entryId)) tx.update("entries", clean.entryId, patch);
        });
      } else await ctx.store.add("invoices", clean, { check: (n) => { if (n >= RECORD_LIMITS.invoices) throw Object.assign(new Error("limit"), { code: "limit_reached" }); } });
      ctx.notify(t(invoice ? "msg.saved" : "msg.created"), "success");
      return true;
    },
  });
}

/** Odendi: bugunun tarihiyle gelir kaydi olusturur. Geri al: o kaydi siler. Tek atomik islem. */
export async function setPaid(ctx, inv, paid) {
  const { t } = ctx.i18n;
  await ctx.store.transactMany(["invoices", "entries"], (tx) => {
    const cur = tx.get("invoices", inv.id);
    if (!cur) return;
    const linked = cur.entryId && tx.get("entries", cur.entryId);
    if (paid) {
      if (linked) return;
      const today = todayIso();
      const entry = tx.add("entries", { businessId: cur.businessId, type: "income", date: today, amount: invoiceTotal(cur), categoryId: "cat-services",
        party: cur.client, method: "", note: t("inv.entryNote", { n: cur.number }), scope: "business", receipt: "", source: cur.source === "sample" ? "sample" : "" },
      { check: (n) => { if (n >= RECORD_LIMITS.entries) throw Object.assign(new Error("limit"), { code: "limit_reached" }); } });
      tx.update("invoices", cur.id, { paidOn: today, entryId: entry.id });
    } else {
      if (linked) tx.remove("entries", cur.entryId);
      tx.update("invoices", cur.id, { paidOn: "", entryId: "" });
    }
  });
}

export async function mountInvoices(ctx, root) {
  const { t, formatDate, formatNumber } = ctx.i18n;
  const fmt = ctx.money.format;
  const guard = guardWrite((e) => ctx.fail(e));

  const draw = async (focusSel) => {
    const data = await loadData(ctx);
    const today = todayIso();
    const ids = new Set(data.entries.map((e) => e.id));
    const rows = [...data.invoices].sort(byNewest);
    const status = (v) => invoiceStatus(v, ids, today);
    const sum = (k) => rows.filter((v) => k.includes(status(v))).reduce((n, v) => n + invoiceTotal(v), 0);

    const item = (v) => {
      const s = status(v);
      return h("li", { class: "entry-item inv-row", "data-invoice": v.id, "data-status": s },
        h("button", { type: "button", class: "entry-btn", on: { click: async () => { if (await openInvoiceForm(ctx, { invoice: v })) await draw(); } } },
          h("span", { class: "entry-main" },
            h("span", { class: "entry-cat", text: v.client }),
            h("span", { class: "entry-sub", text: [v.number, formatDate(v.date), v.dueDate && s !== "paid" ? t("inv.dueOn", { date: formatDate(v.dueDate) }) : ""].filter(Boolean).join(t("punct.sep")) })),
          h("span", { class: `inv-badge is-${s}`, text: t(`inv.status.${s}`) }),
          h("span", { class: "entry-amt", text: fmt(invoiceTotal(v)) })),
        h("div", { class: "row inv-actions" },
          Object.assign(button({ label: t("inv.print"), glyph: "print", exportAction: true, onClick: guard(async () => printInvoice(ctx, data, v)) }), { className: "btn btn-secondary inv-print" }),
          button({ label: t(s === "paid" ? "inv.markUnpaid" : "inv.markPaid"), glyph: "check", onClick: guard(async () => {
            if (s === "paid" && !(await ctx.confirm({ title: t("inv.unpaidTitle"), message: t("inv.unpaidText") }))) return;
            await setPaid(ctx, v, s !== "paid");
            ctx.notify(t(s === "paid" ? "inv.unpaidDone" : "inv.paidDone"), "success");
            await draw();
          }) })));
    };

    const printList = guard(async () => {
      const L = labels(ctx, data);
      const doc = invoiceListDoc(L, { invoices: rows, entries: data.entries, today, now: new Date() });
      await requestPrint(ctx, { title: doc.title, build: (paper) => renderDoc(doc, paper), doc });
    });

    fill(root,
      h("div", { class: "screen-head" }, h("h2", { text: t("inv.title") }), h("p", { class: "muted biz-chip", text: data.business.name })),
      h("div", { class: "row action-row" },
        button({ id: "inv-new", label: t("inv.add"), variant: "primary", glyph: "plus", onClick: async () => { if (await openInvoiceForm(ctx)) await draw("#inv-new"); } }),
        rows.length ? button({ id: "inv-print-list", label: t("inv.printList"), glyph: "print", exportAction: true, onClick: printList }) : null),
      h("dl", { class: "card sum-strip", id: "inv-sum" },
        h("div", {}, h("dt", { text: t("inv.sumOpen") }), h("dd", { id: "inv-sum-open", text: fmt(sum(["open", "overdue"])) })),
        h("div", {}, h("dt", { text: t("inv.sumOverdue") }), h("dd", { class: "is-expense", id: "inv-sum-overdue", text: fmt(sum(["overdue"])) })),
        h("div", {}, h("dt", { text: t("inv.sumPaid") }), h("dd", { class: "is-income", id: "inv-sum-paid", text: fmt(sum(["paid"])) })),
        h("div", {}, h("dt", { text: t("inv.count") }), h("dd", { id: "inv-count", text: formatNumber(rows.length) }))),
      rows.length ? h("ul", { class: "entry-list", id: "inv-list", "aria-label": t("inv.title") }, ...rows.map(item))
        : emptyState({ title: t("inv.empty"), text: t("inv.emptyHint") }),
      disclaimer(ctx));
    if (focusSel) root.querySelector(focusSel)?.focus();
  };
  await draw();
  ctx.onExternalChange(() => draw());
}
