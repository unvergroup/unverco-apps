// Pano ust bolumu: gercek kar, satis ozeti, stok degeri, "hangi platform daha cok kazandiriyor" tablosu, dikkat listesi, kesinti kurulum karti.
import { addDays, todayIso } from "../../../core/dates.js";
import { button, h } from "../../../core/ui.js";
import { periodRange, PERIODS } from "../../ledger/views/entries.js";
import { selectField } from "../../ledger/views/common.js";
import { totals } from "../../ledger/logic/calc.js";
import { AGING_DAYS, agingItems, ageDays, byPlatform, cleanItem, summary } from "../logic/items.js";
import { openPlatforms, openSaleForm, setInventoryFilter } from "./inventory.js";

const pick = { period: "thisMonth" };

export function resellPanel(ctx, data, redraw) {
  const { t, formatNumber, formatPercent } = ctx.i18n;
  const fmt = ctx.money.format;
  const today = todayIso();
  const range = periodRange(pick.period);
  const s = summary(data.items, range, today);
  // Gercek kar = urun satis kari - iade / zarar + diger isletme gelirleri - isletme giderleri (defterdeki elle girilen kayitlar).
  const other = totals(data.entries, range);
  const trueProfit = s.profitMinor + other.incomeMinor - other.expenseMinor;
  const periodSel = selectField({ id: "rd-period", label: t("filter.period"), value: pick.period, options: PERIODS.map((p) => ({ value: p, label: t(`period.${p}`) })), onChange: (v) => { pick.period = v; redraw("#rd-period"); } });

  const kpi = (id, label, value, cls = "") => h("div", { class: "rd-kpi", id }, h("dt", { text: label }), h("dd", { class: cls || undefined, text: value }));
  const plat = byPlatform(data.items, range);
  const th = (text, cls = "") => h("th", { scope: "col", class: cls || undefined, text });
  const platTable = plat.length ? h("div", { class: "mini-wrap" }, h("table", { class: "mini-table", id: "rd-platforms" },
    h("caption", { text: t("rd.platforms") }),
    h("thead", {}, h("tr", {}, th(t("rd.col.platform")), th(t("rd.col.sold"), "num"), th(t("rd.col.profit"), "num"), th(t("rd.col.feeShare"), "num"), th(t("rd.col.days"), "num"))),
    h("tbody", {}, ...plat.map((r) => h("tr", {},
      h("th", { scope: "row", class: "mt-month", text: data.pfName(r.platform) }),
      h("td", { class: "num rd-sub", "data-label": t("rd.col.sold"), text: formatNumber(r.sold) }),
      h("td", { class: `num mt-net${r.profitMinor < 0 ? " is-expense" : ""}`, text: fmt(r.profitMinor) }),
      h("td", { class: "num rd-sub", "data-label": t("rd.col.feeShare"), text: formatPercent(Math.round(r.feeShare * 1000) / 10) }),
      h("td", { class: "num rd-sub", "data-label": t("rd.col.days"), text: formatNumber(r.avgDays) })))))) : h("p", { class: "muted", id: "rd-no-sales", text: t("rd.noSales") });

  const aging = agingItems(data.items, today).slice(0, 5);
  const feesSet = data.platforms.some((p) => p.feeBp || p.fixedMinor);

  return h("section", { class: "card stack rd-panel", id: "rd-panel", "aria-label": t("rd.title") },
    h("div", { class: "row rd-head" }, h("h3", { text: t("rd.title") }), periodSel.element),
    h("div", { class: "rd-hero", id: "rd-true-profit" },
      h("p", { class: "rd-hero-label", text: t("rd.trueProfit") }),
      h("p", { class: `rd-hero-value${trueProfit < 0 ? " is-expense" : ""}`, text: fmt(trueProfit) }),
      h("p", { class: "muted rd-hero-note", text: t("rd.trueProfitNote") })),
    h("dl", { class: "rd-kpis" },
      kpi("rd-sold", t("rd.sold"), formatNumber(s.sold)),
      kpi("rd-sales", t("rd.sales"), fmt(s.salesMinor + s.shipChargedMinor)),
      kpi("rd-fees", t("rd.fees"), fmt(s.feeMinor)),
      kpi("rd-item-profit", t("rd.itemProfit"), fmt(s.profitMinor), s.profitMinor < 0 ? "is-expense" : "is-income"),
      kpi("rd-days", t("rd.avgDays"), s.avgDays === null ? "—" : formatNumber(s.avgDays)),
      kpi("rd-stock", t("rd.stock"), formatNumber(s.stockCount)),
      kpi("rd-stock-cost", t("rd.stockCost"), fmt(s.stockCostMinor)),
      kpi("rd-listed", t("rd.listedValue"), fmt(s.listedValueMinor))),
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
}

/** Ornek urunler (uydurma; "Sample data" olarak isaretli). Bugune gore tarihli; satilan / listelenen / eski stok karisik. */
export function buildItemSample(today, t, businessId, pf) {
  const d = (n) => addDays(today, -n);
  const row = (k, cost, acquiredAgo, extra = {}) => cleanItem({ businessId, title: t(`sample.item.${k}`), source: t(`sample.item.src${(k % 3) + 1}`), category: t(`sample.item.cat${(k % 2) + 1}`),
    costMinor: cost, acquired: d(acquiredAgo), status: "stock", source2: "sample", ...extra });
  const sold = (platform, price, ship, label, feeMinor, soldAgo) => ({ status: "sold", soldOn: pf(platform), saleDate: d(soldAgo), saleMinor: price, shipChargedMinor: ship, shipCostMinor: label, feeMinor, otherMinor: 80 });
  return [
    row(1, 1200, 40, sold("ebay", 6800, 0, 950, 920, 12)),
    row(2, 800, 35, sold("poshmark", 4500, 0, 0, 900, 9)),
    row(3, 1500, 30, sold("mercari", 5200, 0, 780, 520, 6)),
    row(4, 600, 25, sold("vinted", 2900, 0, 0, 0, 4)),
    row(5, 2500, 50, sold("etsy", 8900, 699, 899, 860, 3)),
    row(6, 400, 20, { status: "listed", listedOn: pf("depop"), listMinor: 3200, listedDate: d(18) }),
    row(7, 900, 120, { status: "listed", listedOn: pf("ebay"), listMinor: 5500, listedDate: d(110) }),
    row(8, 300, 10),
    row(1, 900, 45, sold("vinted", 4200, 0, 0, 0, 30)),
    row(4, 500, 40, sold("depop", 3400, 450, 450, 380, 26)),
    row(3, 1100, 38, sold("ebay", 5900, 0, 890, 810, 22)),
    row(6, 350, 33, sold("poshmark", 2800, 0, 0, 560, 18)),
    row(2, 1400, 28, sold("mercari", 6400, 0, 820, 640, 2)),
    row(8, 700, 24, sold("facebook", 2500, 0, 0, 0, 1)),
    row(5, 1800, 15, { status: "listed", listedOn: pf("etsy"), listMinor: 7900, listedDate: d(12) }),
  ];
}
