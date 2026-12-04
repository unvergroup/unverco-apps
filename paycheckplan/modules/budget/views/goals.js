// Goals: (a) birikim hedefleri = kumbaralar (funds): hedef / tarih, ilerleme cubugu, para ekle / harca;
// (b) borclar: ad, baslangic ve guncel bakiye, istege bagli yillik faiz, asgari odeme, istege bagli bagli fatura; "Record payment";
// tahmini bitis ayi (logic/debts.js payoffEstimate; yalniz girilen sayilardan). Strateji, siralama, tavsiye YOK.
import { h, btn, field, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { isIsoDate } from "../../../core/dates.js";
import { moneyTooBig } from "../../../core/money.js";
import { MAX_AMOUNT } from "../logic/schema.js";
import { addToFund, archiveFund, recordDebtPayment, removeDebt, saveDebt, saveFund, spendFromFund } from "../logic/actions.js";
import { fundSaved, fundShareAt } from "../logic/engine.js";
import { payTimeline } from "../logic/schedule.js";
import { debtBalance, debtProgress, linkedDue, payoffEstimate } from "../logic/debts.js";
import { bar, disclaimerNote, emptyState, hello, md, monthName, money, plainMoney, readMoney } from "./common.js";
import { amountErrorKey } from "../logic/amount.js";

export async function mountGoals(ctx, root, { state, today }) {
  const { t } = ctx.i18n;
  ctx.setActions();
  root.append(hello(t("goals.title"), null, t("goals.desc")));
  const saveSec = h("section", { class: "goalsec", id: "sec-savings", "aria-labelledby": "h-savings" });
  const debtSec = h("section", { class: "goalsec", id: "sec-debts", "aria-labelledby": "h-debts" });
  root.append(h("div", { class: "goalcols" }, saveSec, debtSec));

  // ---- Birikim hedefleri (kumbaralar) ----
  saveSec.append(h("div", { class: "sect" }, h("h2", { id: "h-savings", text: t("goals.savings") }), btn({ label: t("common.add"), cls: "ghost sm", icon: "plus", id: "fund-add", ariaLabel: t("fund.add"), onClick: () => openFundForm(ctx, null) })));
  const tl = payTimeline(state.payPlan, state.transactions, today);
  const active = state.funds.filter((f) => !f.archived);
  for (const f of active) {
    const saved = fundSaved(state.fundMoves, f.id);
    const share = fundShareAt(f, Math.max(0, saved), tl.next, state.payPlan, tl);
    const pct = f.targetMinor > 0 ? Math.min(100, Math.round((saved / f.targetMinor) * 100)) : 0;
    const reached = f.targetMinor > 0 && saved >= f.targetMinor;
    saveSec.append(h("article", { class: "fund gcard glass", id: `fund-${f.id}` },
      h("div", { class: "gc-head" }, h("span", { class: "chipico save" }, icon("piggy")),
        h("h3", {}, h("button", { type: "button", class: "linklike", id: `fund-edit-${f.id}`, "aria-label": t("fund.editNamed", { name: f.name }), on: { click: () => openFundForm(ctx, f) } }, f.name)),
        f.targetMinor > 0 ? h("span", { class: "pct num", text: `${pct}%` }) : null),
      h("p", { class: "gc-big num" }, h("b", { text: money(ctx, saved) }), f.targetMinor > 0 ? ` ${t("fund.of")} ${money(ctx, f.targetMinor)}` : ` ${t("fund.savedPlain")}`),
      f.targetMinor > 0 ? bar(pct, "", "pbar") : null,
      h("p", { class: "num gc-sub" }, reached ? h("span", { class: "tag mint", text: t("fund.reached") }) : t("fund.perPay", { amount: money(ctx, share) }), f.targetDate ? `${t("list.sep")}${t("fund.by", { date: md(ctx, f.targetDate) })}` : ""),
      h("div", { class: "row2" },
        btn({ label: t("fund.addMoney"), cls: "ghost sm", id: `fund-money-${f.id}`, onClick: () => openFundMoney(ctx, f, "add", today) }),
        btn({ label: t("fund.spend"), cls: "ghost sm", id: `fund-spend-${f.id}`, onClick: () => openFundMoney(ctx, f, "spend", today) }))));
  }
  if (!active.length) saveSec.append(emptyState("piggy", t("fund.emptyTitle"), t("fund.emptyText")));

  // ---- Borclar ----
  debtSec.append(h("div", { class: "sect" }, h("h2", { id: "h-debts", text: t("goals.debts") }), btn({ label: t("common.add"), cls: "ghost sm", icon: "plus", id: "debt-add", ariaLabel: t("debt.add"), onClick: () => openDebtForm(ctx, state, null) })));
  for (const d of state.debts ?? []) {
    const bal = debtBalance(d, state.transactions);
    const pct = debtProgress(d, state.transactions);
    const est = payoffEstimate({ balanceMinor: bal, aprBp: d.aprBp || 0, paymentMinor: d.minPaymentMinor || 0 }, today);
    const linked = d.billId ? state.bills.find((b) => b.id === d.billId) : null;
    const estLine = est.status === "ok"
      ? h("p", { class: "gc-est", id: `debt-est-${d.id}` }, h("span", { text: t("debt.estimate") }), h("b", { text: monthName(ctx, est.month) }))
      : est.status === "noCover"
        ? h("p", { class: "fact", id: `debt-est-${d.id}`, role: "note" }, icon("info"), h("span", { text: `${t("debt.noCover")}. ${t("debt.noCoverDetail", { amount: money(ctx, est.interestMinor) })}` }))
        : h("p", { class: "gc-est muted", id: `debt-est-${d.id}`, text: t(est.status === "done" ? "debt.done" : est.status === "tooLong" ? "debt.tooLong" : "debt.noPayment") });
    const facts = [d.minPaymentMinor ? t("debt.minShow", { amount: money(ctx, d.minPaymentMinor) }) : "", d.aprBp ? t("debt.aprShow", { rate: ctx.i18n.formatPercent(d.aprBp / 100) }) : "", linked ? t("debt.linkedShow", { bill: linked.name }) : ""].filter(Boolean).join(t("list.sep"));
    debtSec.append(h("article", { class: "debt gcard glass", id: `debt-${d.id}` },
      h("div", { class: "gc-head" }, h("span", { class: "chipico debt" }, icon("coins")),
        h("h3", {}, h("button", { type: "button", class: "linklike", id: `debt-edit-${d.id}`, "aria-label": t("debt.editNamed", { name: d.name }), on: { click: () => openDebtForm(ctx, state, d) } }, d.name)),
        h("span", { class: "pct num", text: `${Math.floor(pct)}%` })),
      h("p", { class: "gc-big num", id: `debt-bal-${d.id}` }, h("b", { text: money(ctx, bal) }), ` ${t("debt.leftOf", { start: money(ctx, Math.max(d.startBalanceMinor, d.balanceMinor)) })}`),
      bar(pct, "debt", "pbar"),
      facts ? h("p", { class: "gc-sub num", text: facts }) : null,
      estLine,
      h("div", { class: "row2" }, btn({ label: t("debt.record"), cls: "primary sm", icon: "check", id: `debt-pay-${d.id}`, onClick: () => openDebtPayment(ctx, state, d, today) }))));
  }
  if (!(state.debts ?? []).length) debtSec.append(emptyState("coins", t("debt.emptyTitle"), t("debt.emptyText")));
  debtSec.append(h("p", { class: "note left" }, icon("info", { size: 14 }), " ", t("debt.estimateNote")));
  root.append(disclaimerNote(ctx));
}

function openDebtForm(ctx, state, debt) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t(debt ? "debt.edit" : "debt.add"), id: "debt-dlg", closeLabel: t("common.close") });
  const money0 = (v) => (v ? plainMoney(v) : "");
  const name = field({ label: t("debt.name"), id: "debt-name", value: debt?.name ?? "", attrs: { maxlength: 60, autocomplete: "off" } });
  const start = field({ label: t("debt.start"), id: "debt-start", value: money0(debt?.startBalanceMinor), attrs: { inputmode: "decimal", autocomplete: "off" }, hint: t("debt.startHint") });
  const balance = field({ label: t("debt.balance"), id: "debt-balance", value: debt ? plainMoney(debt.balanceMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" } });
  const apr = field({ label: t("debt.apr"), id: "debt-apr", value: debt?.aprBp ? plainMoney(debt.aprBp) : "", attrs: { inputmode: "decimal", autocomplete: "off" }, hint: t("debt.aprHint") });
  const min = field({ label: t("debt.min"), id: "debt-min", value: money0(debt?.minPaymentMinor), attrs: { inputmode: "decimal", autocomplete: "off" } });
  const taken = new Set((state.debts ?? []).filter((x) => x.billId && (!debt || x.id !== debt.id)).map((x) => x.billId));
  const bill = field({ label: t("debt.bill"), id: "debt-bill", value: debt?.billId ?? "", options: [{ value: "", label: t("debt.billNone") }, ...state.bills.filter((b) => !taken.has(b.id)).map((b) => ({ value: b.id, label: b.name }))], hint: t("debt.billHint") });
  d.body.append(name.el, h("div", { class: "formgrid two" }, start.el, balance.el, apr.el, min.el), bill.el);
  if (debt) d.foot.append(btn({ label: t("common.delete"), cls: "danger", icon: "trash", id: "debt-delete", onClick: async () => {
    if (!(await ctx.confirm({ title: t("debt.deleteTitle"), message: t("debt.deleteMsg", { name: debt.name }) }))) return;
    try { await ctx.change(() => removeDebt(ctx.store, debt.id), t("done.deleted")); d.close(true); ctx.refresh(); } catch (e) { ctx.fail(e); }
  } }));
  d.foot.append(btn({ label: t("common.cancel"), id: "debt-cancel", onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "debt-save", onClick: async () => {
    const opt = (fl) => (fl.input.value.trim() ? readMoney(fl.input.value) : 0);
    const s = readMoney(start.input.value), b = balance.input.value.trim() ? readMoney(balance.input.value) : s, a = opt(apr), m = opt(min);
    let bad = false;
    const need = (fl, ok, key) => { fl.setError(ok ? "" : t(key)); if (!ok) bad = true; };
    need(name, name.input.value.trim().length > 0, "bills.err.name");
    need(start, Number.isInteger(s) && s > 0 && s <= MAX_AMOUNT, amountErrorKey(start.input.value, s));
    need(balance, Number.isInteger(b) && b >= 0 && b <= MAX_AMOUNT, moneyTooBig(balance.input.value) || b > MAX_AMOUNT ? "amount.tooBig" : "debt.err.zeroOrMore");
    need(apr, Number.isInteger(a) && a >= 0 && a <= 10000, "debt.err.apr");
    need(min, Number.isInteger(m) && m >= 0 && m <= MAX_AMOUNT, moneyTooBig(min.input.value) || m > MAX_AMOUNT ? "amount.tooBig" : "debt.err.zeroOrMore");
    if (bad) { d.body.querySelector('[aria-invalid="true"]')?.focus(); return; }
    try {
      await ctx.change(() => saveDebt(ctx.store, debt?.id, { name: name.input.value, startBalanceMinor: s, balanceMinor: b, aprBp: a, minPaymentMinor: m, billId: bill.input.value }));
      d.close(true); ctx.refresh();
    } catch (e) { ctx.fail(e); }
  } }));
  name.input.focus();
}

function openDebtPayment(ctx, state, debt, today) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t("debt.recordTitle", { name: debt.name }), id: "debtpay-dlg", closeLabel: t("common.close") });
  const due = linkedDue(state, debt, today);
  const amt = field({ label: t("debt.amount"), id: "dp-amount", value: debt.minPaymentMinor ? plainMoney(debt.minPaymentMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" }, hint: t("debt.payHint") });
  const date = field({ label: t("tx.date"), id: "dp-date", type: "date", value: today });
  const box = due ? h("input", { type: "checkbox", id: "dp-bill", checked: true }) : null;
  d.body.append(...[amt.el, date.el, box ? h("label", { class: "check", for: "dp-bill" }, box, t("debt.alsoBill", { bill: due.bill.name, date: md(ctx, due.due) })) : null].filter(Boolean)); // null yerel append'te "null" METNI olur
  d.foot.append(btn({ label: t("common.cancel"), id: "dp-cancel", onClick: () => d.close() }), btn({ label: t("debt.record"), cls: "primary", id: "dp-save", onClick: async () => {
    const v = readMoney(amt.input.value);
    const ak = amountErrorKey(amt.input.value, v);
    if (ak) { amt.setError(t(ak)); return; }
    const left = debtBalance(debt, state.transactions);
    if (v > left) { amt.setError(t("debt.err.over", { amount: money(ctx, left) })); return; }
    if (!isIsoDate(date.input.value)) { date.setError(t("setup.err.date")); return; }
    try {
      await ctx.change(() => recordDebtPayment(ctx.store, debt.id, { amountMinor: v, date: date.input.value, linkDue: box && box.checked ? due.due : "" }), t("debt.recorded"));
      d.close(true); ctx.refresh();
    } catch (e) { if (e.code === "over_debt") amt.setError(t("debt.err.over", { amount: money(ctx, e.balanceMinor ?? 0) })); else ctx.fail(e); }
  } }));
  amt.input.focus();
}

export function openFundForm(ctx, fund) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t(fund ? "fund.edit" : "fund.add"), id: "fund-dlg", closeLabel: t("common.close") });
  const name = field({ label: t("fund.name"), id: "fund-name", value: fund?.name ?? "", attrs: { maxlength: 40, autocomplete: "off" } });
  const mode = field({ label: t("fund.mode"), id: "fund-mode", value: fund?.mode ?? "fixed", options: [{ value: "fixed", label: t("fund.mode.fixed") }, { value: "toDate", label: t("fund.mode.toDate") }] });
  const per = field({ label: t("fund.per"), id: "fund-per", value: fund?.perPeriodMinor ? plainMoney(fund.perPeriodMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" } });
  const target = field({ label: t("fund.target"), id: "fund-target", value: fund?.targetMinor ? plainMoney(fund.targetMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" }, hint: t("fund.targetHint") });
  const date = field({ label: t("fund.date"), id: "fund-date", type: "date", value: fund?.targetDate ?? "" });
  const sync = () => { per.el.hidden = mode.input.value !== "fixed"; };
  mode.input.addEventListener("change", sync);
  sync();
  d.body.append(name.el, mode.el, h("div", { class: "formgrid two" }, per.el, target.el, date.el));
  if (fund) d.foot.append(btn({ label: t("fund.archive"), cls: "danger", icon: "archive", id: "fund-archive", onClick: async () => {
    if (!(await ctx.confirm({ title: t("fund.archiveTitle"), message: t("fund.archiveMsg"), confirmLabel: t("fund.archive") }))) return;
    try { await ctx.change(() => archiveFund(ctx.store, fund.id, ctx.today()), t("done.archived")); d.close(true); ctx.refresh(); } catch (e) { ctx.fail(e); }
  } }));
  d.foot.append(btn({ label: t("common.cancel"), id: "fund-cancel", onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "fund-save", onClick: async () => {
    const num = (fl) => (fl.input.value.trim() ? readMoney(fl.input.value) : 0);
    const p = num(per), tg = num(target);
    let bad = false;
    const need = (fl, ok, key) => { fl.setError(ok ? "" : t(key)); if (!ok) bad = true; };
    need(name, name.input.value.trim().length > 0, "bills.err.name");
    need(target, Number.isInteger(tg) && tg >= 0 && tg <= MAX_AMOUNT && (mode.input.value !== "toDate" || tg > 0), moneyTooBig(target.input.value) || tg > MAX_AMOUNT ? "amount.tooBig" : "fund.err.target");
    if (mode.input.value === "fixed") need(per, Number.isInteger(p) && p > 0 && p <= MAX_AMOUNT, amountErrorKey(per.input.value, p) || "amount.tooBig");
    else need(date, isIsoDate(date.input.value) && date.input.value > ctx.today(), "fund.err.date");
    if (bad) return;
    try { await ctx.change(() => saveFund(ctx.store, fund?.id, { name: name.input.value, mode: mode.input.value, perPeriodMinor: mode.input.value === "fixed" ? p : 0, targetMinor: tg, targetDate: date.input.value })); d.close(true); ctx.refresh(); } catch (e) { ctx.fail(e); }
  } }));
  name.input.focus();
}

export function openFundMoney(ctx, fund, kind, today) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t(kind === "add" ? "fund.addMoneyTitle" : "fund.spendTitle", { name: fund.name }), id: "fundmoney-dlg", closeLabel: t("common.close") });
  const amt = field({ label: t("tx.amount"), id: "fm-amount", attrs: { inputmode: "decimal", autocomplete: "off" }, hint: kind === "spend" ? t("fund.spendHint") : t("fund.addHint") });
  const note = kind === "spend" ? field({ label: t("tx.note"), id: "fm-note", attrs: { maxlength: 120 } }) : null;
  d.body.append(...[amt.el, note?.el].filter(Boolean)); // null yerel append'te "null" METNI olur
  d.foot.append(btn({ label: t("common.cancel"), id: "fm-cancel", onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "fm-save", onClick: async () => {
    const v = readMoney(amt.input.value);
    const ak = amountErrorKey(amt.input.value, v);
    if (ak) { amt.setError(t(ak)); return; }
    try {
      if (kind === "add") await ctx.change(() => addToFund(ctx.store, fund.id, v, today));
      else await ctx.change(() => spendFromFund(ctx.store, fund.id, { amountMinor: v, date: today, note: note.input.value || fund.name }));
      d.close(true); ctx.refresh();
    } catch (e) { if (e.code === "over_fund") amt.setError(t("fund.err.over")); else ctx.fail(e); }
  } }));
  amt.input.focus();
}
