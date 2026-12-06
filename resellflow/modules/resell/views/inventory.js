// Stok ekrani ve satis akislari: urun ekle / duzenle, toplu alim, satisi kaydet (kesinti otomatik), iade, zarar yaz, platform kesintileri, CSV.
// Kullanici verisi YALNIZ metin dugumu olarak yazilir (core/ui.js h()).
import { todayIso } from "../../../core/dates.js";
import { downloadText } from "../../../core/files.js";
import { formatMinorPlain } from "../../../core/money.js";
import { localizeNumber, parseMoneyText, parseNumberText } from "../../../core/number-input.js";
import { guardWrite } from "../../../core/safe.js";
import { button, emptyState, field, h } from "../../../core/ui.js";
import { csvCell } from "../../../core/backup.js";
import { errText, fill, loadData, openForm, selectField, withId } from "../../ledger/views/common.js";
import { periodRange, PERIODS } from "../../ledger/views/entries.js";
import {
  ITEM_LIMITS, ITEM_STATUSES, ageDays, cleanItem, cleanPlatform, daysToSell, feeFor, filterItems, profitOf, splitCost,
  validateItem, validatePlatform, validateSale,
} from "../logic/items.js";

const PAGE = 100;
const state = { status: "active", platform: "", period: "all", q: "", shown: PAGE };
export const setInventoryFilter = (patch) => Object.assign(state, patch, { shown: PAGE });

const moneyIn = (ctx, minor) => (minor ? localizeNumber(formatMinorPlain(minor), ctx.i18n.decimal) : "");
// Bos = 0; gecersiz = -1 (dogrulama yakalar)
const readMoney = (ctx, f, { required = false } = {}) => {
  const text = f.input.value.trim();
  if (!text) return required ? -1 : 0;
  const v = parseMoneyText(text, { decimal: ctx.i18n.decimal });
  return Number.isNaN(v) || v < 0 ? -1 : v;
};
const moneyField = (ctx, id, label, minor, extra = {}) => withId(field({ label, value: moneyIn(ctx, minor), inputmode: "decimal", autocomplete: "off", placeholder: localizeNumber("0.00", ctx.i18n.decimal), ...extra }), id);
const platformOptions = (ctx, data, keep = "") => data.allPlatforms.filter((p) => !p.hidden || p.id === keep).map((p) => ({ value: p.id, label: data.pfName(p.id) }));
const limitCheck = (n) => { if (n >= ITEM_LIMITS.items) throw Object.assign(new Error("limit"), { code: "limit_reached" }); };

/** Oran metni: "13.25% + $0.30" (bos ise ""). */
export function rateText(ctx, p) {
  if (!p || (!p.feeBp && !p.fixedMinor)) return "";
  const parts = [];
  if (p.feeBp) parts.push(ctx.i18n.formatPercent(p.feeBp / 100));
  if (p.fixedMinor) parts.push(ctx.money.format(p.fixedMinor));
  return parts.join(" + ");
}

// ---------- urun formu ----------
export async function openItemForm(ctx, { item = null } = {}) {
  const { t } = ctx.i18n;
  const data = await loadData(ctx);
  const i = item;
  const title = withId(field({ label: t("item.title"), value: i?.title ?? "", maxlength: ITEM_LIMITS.title, required: true, autocomplete: "off" }), "item-title");
  const cost = moneyField(ctx, "item-cost", t("item.cost"), i?.costMinor ?? 0, { hint: t("item.costHint") });
  const acquired = withId(field({ label: t("item.acquired"), type: "date", value: i?.acquired ?? todayIso(), required: true }), "item-acquired");
  const listPrice = moneyField(ctx, "item-list", t("item.list"), i?.listMinor ?? 0);
  const listedOn = selectField({ id: "item-listed-on", label: t("item.listedOn"), value: i?.listedOn ?? "", options: [{ value: "", label: t("item.none") }, ...platformOptions(ctx, data, i?.listedOn)] });
  const category = withId(field({ label: t("item.category"), value: i?.category ?? "", maxlength: ITEM_LIMITS.category, autocomplete: "off" }), "item-category");
  const catList = h("datalist", { id: "item-category-list" }, ...[...new Set(data.items.map((x) => x.category).filter(Boolean))].slice(0, 100).map((c) => h("option", { value: c })));
  category.input.setAttribute("list", "item-category-list");
  const sku = withId(field({ label: t("item.sku"), value: i?.sku ?? "", maxlength: ITEM_LIMITS.sku, autocomplete: "off" }), "item-sku");
  const source = withId(field({ label: t("item.source"), value: i?.source ?? "", maxlength: ITEM_LIMITS.source, autocomplete: "off" }), "item-source");
  const note = withId(field({ label: t("item.note"), value: i?.note ?? "", multiline: true, maxlength: ITEM_LIMITS.note }), "item-note");
  note.input.rows = 2;

  const extra = [];
  if (i) {
    extra.push((close) => button({ id: "item-delete", label: t("common.delete"), variant: "danger", onClick: async () => {
      if (!(await ctx.confirm({ title: t("item.deleteTitle"), message: t("item.deleteText") }))) return;
      try { await ctx.store.remove("items", i.id); ctx.notify(t("item.deleted"), "success"); close(); } catch (e) { ctx.fail(e); }
    } }));
  }
  return openForm(ctx, {
    title: i ? t("item.edit") : t("item.new"),
    groups: [
      { legend: "", nodes: [title.element, cost.element, acquired.element, listPrice.element, listedOn.element] },
      { legend: t("item.more"), nodes: [category.element, catList, sku.element, source.element, note.element] },
    ],
    extraActions: extra,
    onSave: async () => {
      for (const f of [title, cost, acquired, listPrice, category, sku, source, note]) f.setError("");
      const listedId = listedOn.input.value;
      const rec = {
        ...(i ?? {}), businessId: i?.businessId ?? data.business.id, title: title.input.value, costMinor: readMoney(ctx, cost), acquired: acquired.input.value,
        listMinor: readMoney(ctx, listPrice), listedOn: listedId, category: category.input.value, sku: sku.input.value, source: source.input.value, note: note.input.value,
      };
      if (!i || i.status === "stock" || i.status === "listed") {
        rec.status = listedId ? "listed" : "stock";
        if (listedId && !(i?.listedDate)) rec.listedDate = todayIso();
      }
      const v = validateItem(rec);
      const show = { title, costMinor: cost, acquired, listMinor: listPrice, category, sku, source, note };
      for (const [k, code] of Object.entries(v.errors)) {
        const max = { title: ITEM_LIMITS.title, category: ITEM_LIMITS.category, sku: ITEM_LIMITS.sku, source: ITEM_LIMITS.source, note: ITEM_LIMITS.note }[k];
        show[k]?.setError(code === "invalid" ? t("msg.invalidValue") : errText(ctx, code, max));
      }
      if (!v.valid) return false;
      const clean = cleanItem(rec);
      if (i) await ctx.store.update("items", i.id, clean);
      else await ctx.store.add("items", clean, { check: limitCheck });
      ctx.notify(t(i ? "msg.saved" : "msg.created"), "success");
      return true;
    },
  });
}

// ---------- toplu alim ----------
export async function openHaulForm(ctx) {
  const { t, formatNumber } = ctx.i18n;
  const data = await loadData(ctx);
  const count = withId(field({ label: t("haul.count"), value: "5", inputmode: "numeric", autocomplete: "off", required: true }), "haul-count");
  const total = moneyField(ctx, "haul-total", t("haul.total"), 0, { required: true });
  const acquired = withId(field({ label: t("item.acquired"), type: "date", value: todayIso(), required: true }), "haul-acquired");
  const source = withId(field({ label: t("item.source"), value: "", maxlength: ITEM_LIMITS.source, autocomplete: "off" }), "haul-source");
  const category = withId(field({ label: t("item.category"), value: "", maxlength: ITEM_LIMITS.category, autocomplete: "off" }), "haul-category");
  const titles = withId(field({ label: t("haul.titles"), value: "", multiline: true, hint: t("haul.hint") }), "haul-titles");
  titles.input.rows = 5;
  return openForm(ctx, {
    title: t("haul.title"),
    groups: [{ legend: "", nodes: [count.element, total.element, acquired.element, source.element, category.element, titles.element] }],
    saveLabel: t("haul.save"),
    onSave: async () => {
      for (const f of [count, total, acquired, source, category, titles]) f.setError("");
      const lines = titles.input.value.split("\n").map((s) => s.trim()).filter(Boolean);
      const nText = count.input.value.trim();
      const n = nText ? parseNumberText(nText, { decimal: ctx.i18n.decimal }) : lines.length;
      let ok = true;
      if (!Number.isInteger(n) || n < 1 || n > ITEM_LIMITS.haul) { count.setError(t("haul.countError", { max: ITEM_LIMITS.haul })); ok = false; }
      const totalMinor = readMoney(ctx, total, { required: true });
      if (totalMinor < 0) { total.setError(t("msg.invalidValue")); ok = false; }
      if (!acquired.input.value) { acquired.setError(t("msg.required")); ok = false; }
      if (lines.some((l) => l.length > ITEM_LIMITS.title)) { titles.setError(t("msg.tooLong", { max: ITEM_LIMITS.title })); ok = false; }
      if (source.input.value.trim().length > ITEM_LIMITS.source) { source.setError(t("msg.tooLong", { max: ITEM_LIMITS.source })); ok = false; }
      if (!ok) return false;
      const costs = splitCost(totalMinor, n);
      const recs = costs.map((c, k) => cleanItem({ businessId: data.business.id, title: lines[k] || (source.input.value.trim() ? t("haul.itemFrom", { n: formatNumber(k + 1), source: source.input.value.trim() }) : t("haul.itemName", { n: formatNumber(k + 1) })), costMinor: c,
        acquired: acquired.input.value, source: source.input.value, category: category.input.value, status: "stock" }));
      const now = data.items.length;
      if (now + recs.length > ITEM_LIMITS.items) throw Object.assign(new Error("limit"), { code: "limit_reached" });
      await ctx.store.transactMany(["items"], (tx) => { for (const r of recs) tx.add("items", r); });
      ctx.notify(t("haul.done", { n: formatNumber(recs.length) }), "success");
      return true;
    },
  });
}

// ---------- satis ----------
/** opts: { item? } (yoksa once urun secilir). */
export async function openSaleForm(ctx, opts = {}) {
  const { t } = ctx.i18n;
  const data = await loadData(ctx);
  const active = data.items.filter((x) => x.status === "stock" || x.status === "listed").sort((a, b) => a.title.localeCompare(b.title));
  let item = opts.item ?? null;
  if (!item && !active.length) { ctx.notify(t("sale.noItems"), "warn"); return false; }
  const editing = item?.status === "sold";
  const pick = item ? null : selectField({ id: "sale-item", label: t("sale.pick"), value: active[0].id, options: active.map((x) => ({ value: x.id, label: x.sku ? `${x.title} (${x.sku})` : x.title })) });
  const cur = () => item ?? active.find((x) => x.id === pick.input.value);
  const firstPf = cur()?.listedOn || data.allPlatforms.find((p) => p.key === "ebay")?.id || data.allPlatforms[0]?.id || "";
  const soldOn = selectField({ id: "sale-platform", label: t("sale.platform"), value: editing ? item.soldOn : firstPf, options: platformOptions(ctx, data, editing ? item.soldOn : firstPf) });
  const date = withId(field({ label: t("sale.date"), type: "date", value: editing ? item.saleDate : todayIso(), required: true }), "sale-date");
  const price = moneyField(ctx, "sale-price", t("sale.price"), editing ? item.saleMinor : cur()?.listMinor ?? 0, { required: true });
  const shipCharged = moneyField(ctx, "sale-ship-charged", t("sale.shipCharged"), editing ? item.shipChargedMinor : 0);
  const shipCost = moneyField(ctx, "sale-ship-cost", t("sale.shipCost"), editing ? item.shipCostMinor : 0);
  const fee = moneyField(ctx, "sale-fee", t("sale.fee"), editing ? item.feeMinor : 0);
  const other = moneyField(ctx, "sale-other", t("sale.other"), editing ? item.otherMinor : 0);
  const feeHint = h("p", { class: "field-hint", id: "sale-fee-hint" });
  fee.element.insertBefore(feeHint, fee.element.querySelector(".field-error"));
  const profitLine = h("p", { class: "sale-profit", id: "sale-profit", role: "status" });
  let feeTouched = editing;
  fee.input.addEventListener("input", () => { feeTouched = true; paint(); });

  const paint = () => {
    const p = data.pfById.get(soldOn.input.value);
    const rate = rateText(ctx, p);
    feeHint.textContent = rate ? t("sale.feeHint", { platform: data.pfName(soldOn.input.value), rate }) : t("sale.feeNone");
    const s = Math.max(0, readMoney(ctx, price));
    const sc = Math.max(0, readMoney(ctx, shipCharged));
    if (!feeTouched && rate) fee.input.value = moneyIn(ctx, feeFor(p, s, sc)) || localizeNumber("0.00", ctx.i18n.decimal);
    const it = cur();
    const prof = it ? s + sc - Math.max(0, readMoney(ctx, shipCost)) - Math.max(0, readMoney(ctx, fee)) - Math.max(0, readMoney(ctx, other)) - it.costMinor : 0;
    profitLine.textContent = s ? t("sale.profitLine", { profit: ctx.money.format(prof), cost: ctx.money.format(it?.costMinor ?? 0) }) : "";
    profitLine.classList.toggle("is-expense", prof < 0);
  };
  for (const f of [price, shipCharged, shipCost, other]) f.input.addEventListener("input", paint);
  soldOn.input.addEventListener("change", () => { feeTouched = false; paint(); });
  if (pick) pick.input.addEventListener("change", () => { const it = cur(); if (it?.listMinor) price.input.value = moneyIn(ctx, it.listMinor); if (it?.listedOn) soldOn.input.value = it.listedOn; feeTouched = false; paint(); });
  paint();

  const extra = editing ? [(close) => button({ id: "sale-undo", label: t("sale.undo"), variant: "danger", onClick: async () => {
    if (!(await ctx.confirm({ title: t("sale.undoTitle"), message: t("sale.undoText"), confirmLabel: t("sale.undo") }))) return;
    try { await ctx.store.update("items", item.id, cleanItem({ ...item, status: item.listedOn ? "listed" : "stock" })); ctx.notify(t("msg.saved"), "success"); close(); } catch (e) { ctx.fail(e); }
  } })] : [];

  return openForm(ctx, {
    title: editing ? t("sale.edit") : t("sale.title"),
    groups: [{ legend: item ? item.title : "", nodes: [...(pick ? [pick.element] : []), soldOn.element, date.element, price.element, shipCharged.element, shipCost.element, fee.element, other.element, profitLine] }],
    saveLabel: t("sale.save"),
    extraActions: extra,
    onSave: async () => {
      for (const f of [date, price, shipCharged, shipCost, fee, other]) f.setError("");
      const it = cur();
      const sale = { saleDate: date.input.value, saleMinor: readMoney(ctx, price, { required: true }), shipChargedMinor: readMoney(ctx, shipCharged),
        shipCostMinor: readMoney(ctx, shipCost), feeMinor: readMoney(ctx, fee), otherMinor: readMoney(ctx, other), soldOn: soldOn.input.value };
      const v = validateSale(sale, it.acquired);
      const show = { saleDate: date, saleMinor: price, shipChargedMinor: shipCharged, shipCostMinor: shipCost, feeMinor: fee, otherMinor: other };
      for (const [k, code] of Object.entries(v.errors)) {
        show[k]?.setError(code === "before_acquired" ? t("sale.beforeAcquired") : code === "required" ? t("msg.required") : k === "saleMinor" ? t("msg.invalidAmount") : t("msg.invalidValue"));
      }
      if (!v.valid) return false;
      await ctx.store.update("items", it.id, cleanItem({ ...it, ...sale, status: "sold" }));
      ctx.notify(t("sale.saved"), "success");
      return true;
    },
  });
}

// ---------- iade ----------
export async function openReturnForm(ctx, item) {
  const { t } = ctx.i18n;
  const date = withId(field({ label: t("ret.date"), type: "date", value: todayIso(), required: true }), "ret-date");
  const loss = moneyField(ctx, "ret-loss", t("ret.loss"), item.feeMinor, { hint: t("ret.hint") });
  return openForm(ctx, {
    title: t("ret.title"),
    groups: [{ legend: item.title, nodes: [date.element, loss.element] }],
    saveLabel: t("ret.save"),
    onSave: async () => {
      date.setError(""); loss.setError("");
      const lossMinor = readMoney(ctx, loss);
      let ok = true;
      if (!date.input.value) { date.setError(t("msg.required")); ok = false; } else if (item.saleDate && date.input.value < item.saleDate) { date.setError(t("ret.beforeSale")); ok = false; }
      if (lossMinor < 0) { loss.setError(t("msg.invalidValue")); ok = false; }
      if (!ok) return false;
      const returns = [...(item.returns || []), { date: date.input.value, lossMinor }];
      await ctx.store.update("items", item.id, cleanItem({ ...item, status: item.listedOn ? "listed" : "stock", returns }));
      ctx.notify(t("ret.saved"), "success");
      return true;
    },
  });
}

// ---------- platform kesintileri ----------
export async function openPlatforms(ctx) {
  const { t } = ctx.i18n;
  const data = await loadData(ctx);
  const rows = data.allPlatforms.map((p) => {
    const pct = withId(field({ label: t("pfs.pct"), value: p.feeBp ? localizeNumber(String(p.feeBp / 100), ctx.i18n.decimal) : "", inputmode: "decimal", autocomplete: "off", placeholder: "0" }), `pf-pct-${p.id}`);
    const fixed = moneyField(ctx, `pf-fixed-${p.id}`, t("pfs.fixed"), p.fixedMinor);
    const name = p.key ? null : withId(field({ label: t("pfs.name"), value: p.name, maxlength: ITEM_LIMITS.platformName }), `pf-name-${p.id}`);
    const show = h("input", { type: "checkbox", id: `pf-show-${p.id}`, checked: !p.hidden });
    const node = h("div", { class: "pf-row", "data-platform": p.key || "custom" },
      h("p", { class: "pf-name", text: data.pfName(p.id) }), name?.element ?? null, h("div", { class: "pf-fields" }, pct.element, fixed.element),
      h("label", { class: "check", for: show.id }, show, h("span", { text: t("pfs.showInLists") })));
    return { p, pct, fixed, name, show, node };
  });
  const newName = withId(field({ label: t("pfs.addName"), value: "", maxlength: ITEM_LIMITS.platformName, autocomplete: "off" }), "pf-new-name");
  return openForm(ctx, {
    title: t("pfs.title"),
    groups: [{ legend: "", nodes: [h("p", { class: "muted", id: "pfs-about", text: t("pfs.about") }), ...rows.map((r) => r.node)] }, { legend: t("pfs.add"), nodes: [newName.element] }],
    onSave: async () => {
      let ok = true;
      const updates = [];
      for (const r of rows) {
        r.pct.setError(""); r.fixed.setError(""); r.name?.setError("");
        const txt = r.pct.input.value.trim();
        const pctNum = txt ? parseNumberText(txt, { decimal: ctx.i18n.decimal }) : 0;
        const rec = { ...r.p, feeBp: Number.isFinite(pctNum) ? Math.round(pctNum * 100) : -1, fixedMinor: readMoney(ctx, r.fixed), name: r.name ? r.name.input.value : r.p.name, hidden: !r.show.checked };
        const v = validatePlatform(rec);
        if (v.errors.feeBp) { r.pct.setError(t("pfs.pctError")); ok = false; }
        if (v.errors.fixedMinor) { r.fixed.setError(t("msg.invalidValue")); ok = false; }
        if (v.errors.name) { r.name?.setError(errText(ctx, v.errors.name, ITEM_LIMITS.platformName)); ok = false; }
        updates.push(rec);
      }
      const nn = newName.input.value.trim();
      newName.setError("");
      if (nn.length > ITEM_LIMITS.platformName) { newName.setError(t("msg.tooLong", { max: ITEM_LIMITS.platformName })); ok = false; }
      if (!ok) return false;
      await ctx.store.transactMany(["platforms"], (tx) => {
        for (const u of updates) tx.update("platforms", u.id, cleanPlatform(u));
        if (nn && tx.list("platforms").length < ITEM_LIMITS.platforms) tx.add("platforms", cleanPlatform({ name: nn, feeBp: 0, fixedMinor: 0 }));
      });
      ctx.notify(t("pfs.saved"), "success");
      return true;
    },
  });
}

// ---------- CSV ----------
export function exportItemsCsv(ctx, data, rows) {
  const { t } = ctx.i18n;
  if (!rows.length) { ctx.notify(t("csv.empty"), "warn"); return false; }
  const d = ctx.i18n.csv.delimiter;
  const m = (v) => localizeNumber(formatMinorPlain(v), ctx.i18n.csv.decimal);
  const head = [t("item.title"), t("item.sku"), t("item.category"), t("item.source"), t("item.acquired"), t("item.cost"), t("inv.status"), t("item.listedOn"), t("item.list"),
    t("sale.platform"), t("sale.date"), t("sale.price"), t("sale.shipCharged"), t("sale.shipCost"), t("sale.fee"), t("sale.other"), t("item.profit"), t("item.daysCol"), t("item.note")];
  const lines = [head.map((x) => csvCell(x, d)).join(d)];
  for (const i of rows) {
    const sold = i.status === "sold";
    lines.push([i.title, i.sku, i.category, i.source, i.acquired, m(i.costMinor), t(`status.${i.status}`), data.pfName(i.listedOn), i.listMinor ? m(i.listMinor) : "",
      sold ? data.pfName(i.soldOn) : "", sold ? i.saleDate : "", sold ? m(i.saleMinor) : "", sold ? m(i.shipChargedMinor) : "", sold ? m(i.shipCostMinor) : "", sold ? m(i.feeMinor) : "",
      sold ? m(i.otherMinor) : "", sold ? m(profitOf(i)) : "", sold ? String(daysToSell(i)) : "", i.note].map((x) => csvCell(String(x ?? ""), d)).join(d));
  }
  if (downloadText(`${ctx.config.fileSlug}-items-${todayIso()}.csv`, `﻿${lines.join("\r\n")}\r\n`, "text/csv")) { ctx.notify(t("csv.done"), "success"); return true; }
  return false;
}

// ---------- ekran ----------
export async function mountInventory(ctx, root) {
  const { t, formatDate, formatNumber } = ctx.i18n;
  const fmt = ctx.money.format;
  const guard = guardWrite((e) => ctx.fail(e));
  const today = todayIso();

  const draw = async (focusSel) => {
    const data = await loadData(ctx);
    const range = periodRange(state.period);
    if (state.platform && !data.pfById.has(state.platform)) state.platform = "";
    const rows = filterItems(data.items, { status: state.status === "all" ? "" : state.status, platform: state.platform, q: state.q, range });
    const sel = (id, label, value, options, key) => selectField({ id, label, value, options, onChange: (v) => { state[key] = v; state.shown = PAGE; draw(`#${id}`); } }).element;
    const search = withId(field({ label: t("common.search"), type: "search", value: state.q, autocomplete: "off" }), "inv-search");
    search.input.addEventListener("change", () => { state.q = search.input.value; state.shown = PAGE; draw("#inv-search"); });
    const after = (fn, sel) => async () => { if (await fn()) await draw(sel); };

    const actions = (i) => {
      const a = [];
      if (i.status === "stock" || i.status === "listed") {
        a.push(button({ label: t("inv.sell"), variant: "primary", onClick: after(() => openSaleForm(ctx, { item: i })) }));
        a.push(button({ label: t("item.writeOff"), onClick: after(async () => {
          if (!(await ctx.confirm({ title: t("item.writeOffTitle"), message: t("item.writeOffText", { date: formatDate(today) }), confirmLabel: t("item.writeOff") }))) return false;
          await ctx.store.update("items", i.id, cleanItem({ ...i, status: "gone", goneDate: today })); ctx.notify(t("msg.saved"), "success"); return true;
        }) }));
      } else if (i.status === "sold") {
        a.push(button({ label: t("sale.edit"), onClick: after(() => openSaleForm(ctx, { item: i })) }));
        a.push(button({ label: t("ret.button"), onClick: after(() => openReturnForm(ctx, i)) }));
      } else if (i.status === "gone") {
        a.push(button({ label: t("item.restock"), onClick: after(async () => { await ctx.store.update("items", i.id, cleanItem({ ...i, status: i.listedOn ? "listed" : "stock" })); ctx.notify(t("msg.saved"), "success"); return true; }) }));
      }
      return a;
    };
    const line = (i) => {
      const sold = i.status === "sold";
      const sub = sold
        ? [formatDate(i.saleDate), data.pfName(i.soldOn), t("item.days", { n: formatNumber(daysToSell(i)) })]
        : [i.status === "gone" ? formatDate(i.goneDate) : t("item.age", { n: formatNumber(ageDays(i, today)) }), i.listedOn ? data.pfName(i.listedOn) : "", i.sku];
      const amount = sold ? profitOf(i) : i.costMinor;
      return h("li", { class: "item-row", "data-item": i.id, "data-status": i.status },
        h("button", { type: "button", class: "entry-btn", on: { click: after(() => openItemForm(ctx, { item: i })) } },
          h("span", { class: "entry-main" },
            h("span", { class: "entry-cat", text: i.title }),
            h("span", { class: "entry-sub", text: [t(`status.${i.status}`), ...sub].filter(Boolean).join(t("punct.sep")) })),
          h("span", { class: `entry-amt ${sold ? (amount < 0 ? "is-expense" : "is-income") : ""}`.trim(), title: sold ? t("item.profit") : t("item.cost"),
            text: sold ? fmt(amount) : `${fmt(i.costMinor)}${i.listMinor ? ` → ${fmt(i.listMinor)}` : ""}` })),
        h("div", { class: "row item-actions" }, ...actions(i)));
    };
    const list = rows.length
      ? h("ul", { class: "entry-list", id: "item-list", "aria-label": t("inv.list") }, ...rows.slice(0, state.shown).map(line))
      : emptyState({ title: data.items.length ? t("inv.noMatch") : t("inv.empty"), text: data.items.length ? t("inv.noMatchHint") : t("inv.emptyHint") });
    const more = rows.length > state.shown ? button({ id: "inv-more", label: t("entries.more", { n: formatNumber(rows.length - state.shown) }), onClick: () => { state.shown += PAGE; draw("#inv-more"); } }) : null;
    const sumCost = rows.reduce((n, i) => n + i.costMinor, 0);
    const sumProfit = rows.reduce((n, i) => n + profitOf(i), 0);

    fill(root,
      h("div", { class: "screen-head" }, h("h2", { text: t("inv.title") }), h("p", { class: "muted biz-chip", text: data.business.name })),
      h("div", { class: "row action-row" },
        button({ id: "inv-add", label: t("inv.add"), variant: "primary", glyph: "plus", onClick: after(() => openItemForm(ctx), "#inv-add") }),
        button({ id: "inv-haul", label: t("inv.haul"), glyph: "plus", onClick: after(() => openHaulForm(ctx), "#inv-haul") }),
        button({ id: "inv-sell", label: t("inv.sell"), glyph: "plus", onClick: after(() => openSaleForm(ctx), "#inv-sell") }),
        button({ id: "inv-platforms", label: t("pfs.open"), onClick: after(() => openPlatforms(ctx), "#inv-platforms") }),
        button({ id: "inv-export", label: t("inv.export"), exportAction: true, onClick: guard(async () => exportItemsCsv(ctx, data, rows)) })),
      h("div", { class: "card filters", id: "inv-filters" },
        sel("inv-status", t("inv.status"), state.status, [{ value: "active", label: t("status.active") }, ...ITEM_STATUSES.map((s) => ({ value: s, label: t(`status.${s}`) })), { value: "all", label: t("common.all") }], "status"),
        sel("inv-platform", t("sale.platform"), state.platform, [{ value: "", label: t("common.all") }, ...platformOptions(ctx, data)], "platform"),
        sel("inv-period", t("filter.period"), state.period, PERIODS.map((p) => ({ value: p, label: t(`period.${p}`) })), "period"),
        search.element),
      h("dl", { class: "card sum-strip", id: "inv-sum" },
        h("div", {}, h("dt", { text: t("inv.list") }), h("dd", { id: "inv-count", text: formatNumber(rows.length) })),
        h("div", {}, h("dt", { text: t("item.cost") }), h("dd", { id: "inv-cost", text: fmt(sumCost) })),
        h("div", {}, h("dt", { text: t("item.profit") }), h("dd", { id: "inv-profit", class: sumProfit < 0 ? "is-expense" : "is-income", text: fmt(sumProfit) }))),
      list, more);
    if (focusSel) root.querySelector(focusSel)?.focus();
  };
  await draw();
  ctx.onExternalChange(() => draw());
}
