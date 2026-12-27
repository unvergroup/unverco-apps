// Pano ust bolumu: gercek kar, satis ozeti, stok degeri, "hangi platform daha cok kazandiriyor" tablosu, dikkat listesi, kesinti kurulum karti.
import { todayIso } from "../../../core/dates.js";
import { button, h, fitText } from "../../../core/ui.js";
import { periodRange, PERIODS } from "../../ledger/views/entries.js";
import { selectField } from "../../ledger/views/common.js";
import { totals } from "../../ledger/logic/calc.js";
import { AGING_DAYS, agingItems, ageDays, byPlatform, performance, sellThrough, summary } from "../logic/items.js";
import { openPlatforms, openSaleForm, setInventoryFilter } from "./inventory.js";
import { insightCards } from "./insights.js";

const pick = { period: "thisMonth" };

export function resellPanel(ctx, data, redraw) {
  const { t, formatNumber, formatPercent } = ctx.i18n;
  const fmt = ctx.money.format;
  const today = todayIso();
  const range = periodRange(pick.period);
  const s = summary(data.items, range, today);
  const st = sellThrough(data.items, range, today);
  const perf = performance(data.items, range);
  // Gercek kar = urun satis kari - iade / zarar + diger isletme gelirleri - isletme giderleri (defterdeki elle girilen kayitlar).
  const other = totals(data.entries, range);
  const trueProfit = s.profitMinor + other.incomeMinor - other.expenseMinor;
  const periodSel = selectField({ id: "rd-period", label: t("filter.period"), value: pick.period, options: PERIODS.map((p) => ({ value: p, label: t(`period.${p}`) })), onChange: (v) => { pick.period = v; redraw("#rd-period"); } });

  const kpi = (id, label, value, cls = "") => h("div", { class: "rd-kpi", id }, h("dt", { text: label }), fitText(h("dd", { class: cls || undefined, text: value })));
  const plat = byPlatform(data.items, range);
  const th = (text, cls = "") => h("th", { scope: "col", class: cls || undefined, text });
  const platTable = plat.length ? h("div", { class: "mini-wrap" }, h("table", { class: "mini-table", id: "rd-platforms" },
    h("caption", { text: t("rd.platforms") }),
    h("thead", {}, h("tr", {}, th(t("rd.col.platform")), th(t("rd.col.sold"), "num"), th(t("rd.col.profit"), "num"), th(t("rd.col.feeShare"), "num"), th(t("rd.col.days"), "num"))),
    h("tbody", {}, ...plat.map((r, k) => h("tr", { class: k === 0 && r.profitMinor > 0 ? "is-best" : undefined },
      h("th", { scope: "row", class: "mt-month", text: data.pfName(r.platform) }),
      h("td", { class: "num rd-sub", "data-label": t("rd.col.sold"), text: formatNumber(r.sold) }),
      h("td", { class: `num mt-net${r.profitMinor < 0 ? " is-expense" : ""}`, text: fmt(r.profitMinor) }),
      h("td", { class: "num rd-sub", "data-label": t("rd.col.feeShare"), text: formatPercent(Math.round(r.feeShare * 1000) / 10) }),
      h("td", { class: "num rd-sub", "data-label": t("rd.col.days"), text: formatNumber(r.avgDays) })))))) : h("p", { class: "muted", id: "rd-no-sales", text: t("rd.noSales") });

  const aging = agingItems(data.items, today).slice(0, 5);
  // Kurulum karti yalniz kullanicinin kendi urunleri varken (ya da hic urun yokken) gosterilir; ornek veride kesintiler hazir islenmistir.
  const feesSet = data.platforms.some((p) => p.feeBp || p.fixedMinor) || (data.items.length > 0 && data.items.every((i) => i.source2 === "sample"));

  const main = h("section", { class: "card stack rd-panel", id: "rd-panel", "aria-label": t("rd.title") },
    h("div", { class: "row rd-head" }, h("h3", { text: t("rd.title") }), periodSel.element),
    h("div", { class: "rd-hero", id: "rd-true-profit" },
      h("p", { class: "rd-hero-label", text: t("rd.trueProfit") }),
      fitText(h("p", { class: `rd-hero-value${trueProfit < 0 ? " is-expense" : ""}`, text: fmt(trueProfit) })),
      h("p", { class: "muted rd-hero-note", text: t("rd.trueProfitNote") })),
    h("dl", { class: "rd-kpis" },
      kpi("rd-sold", t("rd.sold"), formatNumber(s.sold)),
      kpi("rd-sales", t("rd.sales"), fmt(s.salesMinor + s.shipChargedMinor)),
      kpi("rd-fees", t("rd.fees"), fmt(s.feeMinor)),
      kpi("rd-item-profit", t("rd.itemProfit"), fmt(s.profitMinor), s.profitMinor < 0 ? "is-expense" : "is-income"),
      kpi("rd-days", t("rd.avgDays"), s.avgDays === null ? "—" : formatNumber(s.avgDays)),
      kpi("rd-stock", t("rd.stock"), formatNumber(s.stockCount)),
      kpi("rd-stock-cost", t("rd.stockCost"), fmt(s.stockCostMinor)),
      kpi("rd-listed", t("rd.listedValue"), fmt(s.listedValueMinor)),
      data.features.sellthrough ? kpi("rd-sellthrough", t("rd.sellThrough"), st.rate === null ? "—" : formatPercent(Math.round(st.rate * 1000) / 10)) : null,
      kpi("rd-avg-sale", t("rd.avgSale"), perf.avgSaleMinor === null ? "—" : fmt(perf.avgSaleMinor)),
      kpi("rd-avg-profit", t("rd.avgProfit"), perf.avgProfitMinor === null ? "—" : fmt(perf.avgProfitMinor), perf.avgProfitMinor < 0 ? "is-expense" : ""),
      kpi("rd-roi", t("rd.roi"), perf.roi === null ? "—" : formatPercent(Math.round(perf.roi * 1000) / 10), perf.roi < 0 ? "is-expense" : "")),
    feesSet ? null : h("div", { class: "banner stack", id: "rd-fee-setup" },
      h("strong", { text: t("pfs.setupTitle") }), h("p", { text: t("pfs.setupText") }),
      h("div", { class: "row" }, button({ id: "rd-fee-setup-open", label: t("pfs.open"), variant: "primary", onClick: async () => { if (await openPlatforms(ctx)) redraw("#rd-true-profit"); } }))),
    platTable,
    aging.length ? h("div", { class: "stack", id: "rd-aging" },
      h("h4", { text: t("rd.attention") }),
      h("p", { class: "muted", text: t("rd.attentionText", { n: formatNumber(AGING_DAYS), count: formatNumber(s.aging) }) }),
      h("ul", { class: "plain-list" }, ...aging.map((i) => h("li", {}, h("span", { text: i.title }), h("span", { class: "muted", text: ` ${t("punct.sep")}${t("item.age", { n: formatNumber(ageDays(i, today)) })}` })))),
      button({ id: "rd-aging-open", label: t("rd.attentionOpen"), onClick: () => { setInventoryFilter({ status: "active", period: "all", platform: "", q: "" }); ctx.navigate("inventory"); } })) : null,
    h("div", { class: "row action-row" },
      button({ id: "rd-sell", label: t("inv.sell"), variant: "primary", glyph: "plus", onClick: async () => { if (await openSaleForm(ctx)) redraw("#rd-sell"); } }),
      button({ id: "rd-inventory", label: t("rd.openInventory"), onClick: () => ctx.navigate("inventory") })));
  return [main, ...insightCards(ctx, data, range, redraw)];
}

/** Ornek urunler (uydurma; "Sample data" olarak isaretli). Bugune gore tarihli; satilan / listelenen / eski stok karisik. */
