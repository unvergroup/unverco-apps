// Bills: hangi faturayi hangi maas oder. Gruplar logic/paycheck.js paycheckPlan'dan (atama motorla ayni: engine.periodBills).
// Her grup: maas tarihi, beklenen / gelen tutar (duzensiz gelirde "Enter when it arrives"), o maastan odenecek faturalar
// (odendi / odenmedi), "Left after bills" = maas - faturalar. Faturalar maasi asarsa olgu rozeti (tavsiye degil).
import { h, btn, field, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { addDays, isIsoDate } from "../../../core/dates.js";
import { REPEATS, BILL_TYPES } from "../logic/schema.js";
import { markBillPaid, removeBill, saveBill, unmarkBillPaid } from "../logic/actions.js";
import { paycheckPlan, billTypeOf, BILL_TYPE_ICONS } from "../logic/paycheck.js";
import { dateChip, disclaimerNote, emptyState, hello, md, money, plainMoney, readMoney } from "./common.js";
import { amountErrorKey } from "../logic/amount.js";
import { MAX_AMOUNT } from "../logic/schema.js";

export async function mountBills(ctx, root, { state, result: res, today }) {
  const { t } = ctx.i18n;
  const addBtn = btn({ label: t("bills.add"), cls: "primary", icon: "plus", id: "bill-add", ariaLabel: t("bills.add"), onClick: () => openBillForm(ctx, null, today) });
  // "Add bill" baslik satirinda (ust cubukta guncelle + Ayarlar her ekranda; 320 px'te ucuncu dugme markayi sikistiriyordu)
  ctx.setActions();
  const head = hello(t("bills.title"), null, t("bills.sub"));
  head.classList.add("with-action");
  head.prepend(h("div", { class: "hello-act" }, addBtn));
  root.append(head);
  if (!state.bills.length) {
    root.append(emptyState("receipt", t("bills.emptyTitle"), t("bills.emptyText")), disclaimerNote(ctx)); // tek "Add bill": baslik satirindaki dugme (ikinci kopya yok)
    return;
  }
  const { groups } = paycheckPlan(state, today, 3);
  const grid = h("div", { class: "cols3" });
  for (const g of groups) {
    const k = g.k;
    const title = k === 0 ? t("bills.thisPeriod") : t("bills.payTitle", { date: md(ctx, g.payday) });
    const range = `${md(ctx, g.payday)} – ${md(ctx, addDays(g.until, -1))}`;
    const sub = k === 0 ? t("bills.thisSub", { from: md(ctx, g.payday), to: md(ctx, addDays(g.until, -1)), pay: md(ctx, g.payday) }) : range;
    const amtLabel = g.amountMinor === null ? (k === 0 ? t("pp.noAmount") : t("pp.whenArrives")) : g.received ? t("pp.received") : t("pp.expected");
    const sec = h("section", { class: `period glass${g.overMinor ? " over" : ""}`, id: `period-${k}`, "aria-labelledby": `p${k}` },
      h("div", { class: "period-head" },
        h("div", {}, h("h3", { id: `p${k}`, text: title }), h("p", { text: sub })),
        h("div", { class: "tot" }, g.amountMinor === null ? null : h("b", { class: "num", id: `pay-${k}`, text: money(ctx, g.amountMinor) }), h("small", { text: amtLabel }))));
    const list = h("ul", { class: "list" });
    for (const o of g.bills) {
      const type = billTypeOf(o.bill);
      // Kart (asgari odeme) turunde tur etiketi yerine "Minimum payment" rozeti (ayni bilgi iki kez yazilmaz)
      const tags = o.bill.kind === "debtMin" ? [h("span", { class: "tag gold", text: t("bills.minimum") })] : [h("span", { class: "tag type", text: t(`billType.${type}`) })];
      if (!o.paid && o.due < today) tags.push(h("span", { class: "tag coral", text: t("bills.overdue") }));
      if (o.paid) tags.push(h("span", { class: "tag mint", text: t("bills.paidOn", { date: md(ctx, o.paidDate) }) }));
      list.append(h("li", { class: `item bill${o.paid ? " is-paid" : ""}` }, dateChip(ctx, o.due),
        h("span", { class: "tx" }, h("span", { class: "l1" }, h("button", { type: "button", class: "linklike", "aria-label": t("bills.editNamed", { name: o.bill.name }), on: { click: () => openBillForm(ctx, o.bill, today) } }, h("b", { text: o.bill.name })), h("span", { class: "amt num", text: money(ctx, o.amountMinor) })),
          h("span", { class: "meta" }, ...tags)),
        h("button", { type: "button", class: `paid${o.paid ? " done" : ""}`, id: `bp-${o.bill.id}-${o.due}`, "aria-pressed": String(o.paid), "aria-label": t("bills.markPaidNamed", { name: `${o.bill.name}, ${md(ctx, o.due)}` }), on: { click: async () => {
          try {
            if (o.paid) await ctx.change(() => unmarkBillPaid(ctx.store, o.bill.id, o.due), t("done.unpaid", { name: o.bill.name }));
            else await ctx.change(() => markBillPaid(ctx.store, o.bill.id, o.due, today), t("bills.paidToast", { name: o.bill.name }));
            ctx.refresh();
          } catch (e) { if (e.code === "over_debt") ctx.notify(t("debt.err.over", { amount: money(ctx, e.balanceMinor ?? 0) }), "error"); else ctx.fail(e); }
        } } }, icon("check"))));
    }
    if (!list.children.length) list.append(h("li", { class: "item" }, h("span", { class: "listempty", text: t("bills.noneInPeriod") })));
    sec.append(list);
    sec.append(h("div", { class: "leftrow" },
      h("span", { text: t("pp.billsTotal") }), h("b", { class: "num", id: `bills-${k}`, text: money(ctx, g.billsMinor) })));
    if (g.leftMinor !== null) sec.append(h("div", { class: `leftrow big${g.leftMinor < 0 ? " short" : ""}` },
      h("span", { text: t("pp.left") }), h("b", { class: "num", id: `left-${k}`, text: money(ctx, g.leftMinor) })));
    if (g.overMinor) sec.append(h("p", { class: "fact", id: `over-${k}`, role: "note" }, icon("info"), h("span", { text: t("pp.over", { amount: money(ctx, g.overMinor) }) })));
    if (k > 0 && res.reserveK === k && res.reason.key === "reserve") sec.append(h("div", { class: "alert", role: "note" }, icon("lock"), h("span", {}, h("b", { class: "num", text: money(ctx, res.reserveMinor) }), " ", t("bills.asideAlert", { bill: res.reason.params.bill }))));
    grid.append(sec);
  }
  root.append(grid);
  // Tum faturalar (ufukta olmayanlar dahil): duzenleme listesi
  root.append(h("section", { class: "card glass", "aria-labelledby": "h-all" }, h("h2", { id: "h-all", text: t("bills.all") }),
    h("ul", { class: "list", id: "all-bills-list" }, [...state.bills].sort((a, b) => a.name.localeCompare(b.name)).map((b) => h("li", { class: "item" },
      h("span", { class: "chipico" }, icon(BILL_TYPE_ICONS[billTypeOf(b)])),
      h("span", { class: "tx" }, h("button", { type: "button", class: "linklike", id: `bill-edit-${b.id}`, on: { click: () => openBillForm(ctx, b, today) } }, h("b", { text: b.name })), h("small", { text: [t(`billType.${billTypeOf(b)}`), t(`repeat.${b.repeat}`, { n: b.everyN }), t(b.payFrom === "earlier" ? "payFrom.earlier" : "payFrom.auto")].join(t("list.sep")) })),
      h("span", { class: "amt num", text: money(ctx, b.amountMinor) }))))));
  root.append(disclaimerNote(ctx));
}

export function openBillForm(ctx, bill, today) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t(bill ? "bills.edit" : "bills.add"), id: "bill-dlg", closeLabel: t("common.close") });
  const name = field({ label: t("bills.name"), id: "bill-name", value: bill?.name ?? "", attrs: { maxlength: 60, autocomplete: "off" } });
  const amount = field({ label: t("bills.amount"), id: "bill-amount", value: bill ? plainMoney(bill.amountMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" } });
  const kind = field({ label: t("bills.kind"), id: "bill-type", value: bill ? billTypeOf(bill) : "other", options: BILL_TYPES.map((v) => ({ value: v, label: t(`billType.${v}`) })), hint: t("bills.kindHint") });
  const repeat = field({ label: t("bills.repeat"), id: "bill-repeat", value: bill?.repeat ?? "monthly", options: REPEATS.map((r) => ({ value: r, label: t(`repeat.${r}`, { n: "N" }) })) });
  const first = field({ label: t("bills.firstDue"), id: "bill-first", type: "date", value: bill?.firstDue ?? today });
  const everyN = field({ label: t("bills.everyN"), id: "bill-everyn", type: "number", value: String(bill?.everyN ?? 3), attrs: { min: 2, max: 12, inputmode: "numeric" } });
  const end = field({ label: t("bills.end"), id: "bill-end", type: "date", value: bill?.endDate ?? "", hint: t("bills.endHint") });
  const payFrom = field({ label: t("bills.payFrom"), id: "bill-payfrom", value: bill?.payFrom ?? "auto", options: [{ value: "auto", label: t("payFrom.auto") }, { value: "earlier", label: t("payFrom.earlier") }], hint: t("bills.payFromHint") });
  const showN = () => { everyN.el.hidden = repeat.input.value !== "everyNMonths"; };
  repeat.input.addEventListener("change", showN);
  showN();
  d.body.append(name.el, h("div", { class: "formgrid two" }, amount.el, kind.el, repeat.el, everyN.el, first.el, end.el), payFrom.el);
  if (bill) d.foot.append(btn({ label: t("common.delete"), cls: "danger", icon: "trash", id: "bill-delete", onClick: async () => {
    if (!(await ctx.confirm({ title: t("bills.deleteTitle"), message: t("bills.deleteMsg", { name: bill.name }) }))) return;
    try { await ctx.change(() => removeBill(ctx.store, bill.id), t("done.deleted")); d.close(true); ctx.refresh(); } catch (e) { ctx.fail(e); }
  } }));
  d.foot.append(btn({ label: t("common.cancel"), id: "bill-cancel", onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "bill-save", onClick: async () => {
    const v = readMoney(amount.input.value);
    let bad = false;
    const need = (fl, ok, key) => { fl.setError(ok ? "" : t(key)); if (!ok) bad = true; };
    need(name, name.input.value.trim().length > 0, "bills.err.name");
    need(amount, Number.isInteger(v) && v > 0 && v <= MAX_AMOUNT, amountErrorKey(amount.input.value, v) || "amount.tooBig");
    need(first, isIsoDate(first.input.value), "setup.err.date");
    const n = Number(everyN.input.value);
    if (repeat.input.value === "everyNMonths") need(everyN, Number.isInteger(n) && n >= 2 && n <= 12, "bills.err.everyN");
    need(end, !end.input.value || (isIsoDate(end.input.value) && end.input.value >= first.input.value), "bills.err.end");
    if (bad) { d.body.querySelector('[aria-invalid="true"]')?.focus(); return; }
    try {
      await ctx.change(() => saveBill(ctx.store, bill?.id, { name: name.input.value, amountMinor: v, type: kind.input.value, repeat: repeat.input.value, firstDue: first.input.value, everyN: repeat.input.value === "everyNMonths" ? n : 2, endDate: end.input.value, payFrom: payFrom.input.value, active: true }));
      d.close(true); ctx.refresh();
    } catch (e) { ctx.fail(e); }
  } }));
  name.input.focus();
  return d.done;
}
