// Pano analiz kartlari: konsinye bakiyeleri, "Karsilastir" tablosu, gunluk kazanc, yillar arasi grafik + erisilebilir tablo.
// Hesap logic/items.js'te (saf); burada yalniz cizim. Kullanici verisi YALNIZ metin dugumu (h()). Cubuk olculeri CSSOM ile (CSP: satir ici stil metni yok).
import { todayIso } from "../../../core/dates.js";
import { button, h, fitText } from "../../../core/ui.js";
import { selectField } from "../../ledger/views/common.js";
import { BREAKDOWN_KEYS, breakdown, consignBalances, daily, yearCompare } from "../logic/items.js";
import { openPayoutForm, openRenameOwnerForm } from "./inventory.js";

const pick = { compare: "category", metric: "sales" };
const DAY_ROWS = 10; // ilk gorunen gun sayisi; "Show more" ile donemin kalani acilir
let shownDays = DAY_ROWS;
const FEATURE_OF = { brand: "brand", bin: "bin", consignor: "consign" };

const dash = "—";
const pct = (ctx, v) => (v === null ? dash : ctx.i18n.formatPercent(Math.round(v * 1000) / 10));

/** Tek tablo bileseni: genis ekranda tablo, dar ekranda kart (app.css .an-table). cols: [{ label, cls? }], rows: [{ head, cells: [{ text, cls? }], cls? }] */
function anTable({ id, caption, head, cols, rows }) {
  return h("div", { class: "an-wrap" }, h("table", { class: "an-table", id },
    h("caption", { class: "sr-only", text: caption }),
    h("thead", {}, h("tr", {}, h("th", { scope: "col", text: head }), ...cols.map((c) => h("th", { scope: "col", class: "num", text: c })))),
    h("tbody", {}, ...rows.map((r) => h("tr", { class: r.cls }, h("th", { scope: "row", text: r.head }),
      ...r.cells.map((c, k) => h("td", { class: `num ${c.cls ?? ""}`.trim(), "data-label": cols[k] }, fitText(h("span", { class: "an-v", text: c.text })))))))));
}
const card = (id, title, ...kids) => h("section", { class: "card stack an-card", id, "aria-label": title }, h("h3", { text: title }), ...kids);
const signCls = (v) => (v < 0 ? "is-expense" : "");

function consignCard(ctx, data, redraw) {
  const { t, formatNumber, formatDate } = ctx.i18n;
  const fmt = ctx.money.format;
  const owners = consignBalances(data.items, data.payouts);
  if (!owners.length) return null;
  const rows = owners.map((c, k) => {
    const neg = c.balanceMinor < 0;
    const status = neg ? t("con.owesYou", { amount: fmt(-c.balanceMinor) }) : c.balanceMinor > 0 ? t("con.youOwe", { amount: fmt(c.balanceMinor) }) : t("con.settled");
    const stat = (label, value) => h("div", {}, h("dt", { text: label }), h("dd", { text: value }));
    return h("li", { class: `con-owner${neg ? " is-negative" : ""}`, "data-consignor": c.consignor },
      h("div", { class: "con-top" }, h("h4", { text: c.consignor }),
        h("p", { class: `con-balance${neg ? " is-expense" : ""}` }, h("span", { class: "muted", text: t("con.balance") }), h("strong", { text: fmt(c.balanceMinor) }))),
      h("p", { class: "con-status", text: status }),
      h("dl", { class: "con-stats" },
        stat(t("con.soldCount"), formatNumber(c.sold.length)), stat(t("con.activeCount"), formatNumber(c.activeCount)),
        stat(t("con.owedTotal"), fmt(c.owedMinor)), stat(t("con.paidTotal"), fmt(c.paidMinor))),
      c.payments.length ? h("details", { class: "con-history" }, h("summary", {}, h("span", { text: `${t("con.payments")} (${formatNumber(c.payments.length)})` })),
        h("ul", { class: "plain-list" }, ...c.payments.map((p) => h("li", { class: "con-pay" },
          h("span", { text: [formatDate(p.date), fmt(p.amountMinor), p.note].filter(Boolean).join(t("punct.sep")) })
          , button({ label: t("common.delete"), onClick: async () => {
            if (!(await ctx.confirm({ title: t("con.deletePayTitle"), message: t("con.deletePayText") }))) return;
            try { await ctx.store.remove("payouts", p.id); ctx.notify(t("msg.saved"), "success"); await redraw("#rd-consign"); } catch (e) { ctx.fail(e); }
          } }))))) : null,
      h("div", { class: "row action-row" }, button({ id: `con-pay-${k}`, label: t("con.pay"), variant: "primary", onClick: async () => { if (await openPayoutForm(ctx, c)) await redraw(`#con-pay-${k}`); } }),
        button({ id: `con-rename-${k}`, label: t("con.rename"), onClick: async () => { if (await openRenameOwnerForm(ctx, c)) await redraw("#rd-consign"); } })));
  });
  return card("rd-consign", t("con.title"),
    h("ul", { class: "con-list" }, ...rows),
    h("div", { class: "row" }, button({ id: "con-statement", label: t("con.statement"), onClick: () => ctx.navigate("reports/consignment") })));
}

function compareCard(ctx, data, range, redraw) {
  const { t, formatNumber } = ctx.i18n;
  const fmt = ctx.money.format;
  const keys = BREAKDOWN_KEYS.filter((k) => !FEATURE_OF[k] || data.features[FEATURE_OF[k]]);
  if (!keys.includes(pick.compare)) pick.compare = keys[0];
  const key = pick.compare;
  const sel = selectField({ id: "rd-compare-by", label: t("cmp.by"), value: key, options: keys.map((k) => ({ value: k, label: t(`cmp.key.${k}`) })), onChange: (v) => { pick.compare = v; redraw("#rd-compare-by"); } });
  const name = (v) => (key === "platform" ? data.pfName(v) : v || (key === "consignor" ? t("cmp.own") : t("common.none")));
  const rows = breakdown(data.items, range, key).map((r, k) => ({ head: name(r.value), cls: k === 0 && r.profitMinor > 0 ? "is-best" : undefined, cells: [
    { text: formatNumber(r.sold) }, { text: fmt(r.salesMinor) }, { text: fmt(r.profitMinor), cls: `an-main ${signCls(r.profitMinor)}` },
    { text: fmt(r.avgSaleMinor) }, { text: fmt(r.avgProfitMinor), cls: signCls(r.avgProfitMinor) }, { text: formatNumber(r.avgDays) }, { text: pct(ctx, r.roi), cls: signCls(r.roi ?? 0) }] }));
  const table = rows.length ? anTable({ id: "rd-compare-table", caption: t("cmp.title"), head: t(`cmp.key.${key}`),
    cols: [t("rd.col.sold"), t("rd.sales"), t("rd.col.profit"), t("rd.avgSale"), t("rd.avgProfit"), t("rd.col.days"), t("rd.roi")], rows })
    : h("p", { class: "muted an-empty", id: "rd-compare-empty", text: t("cmp.empty") });
  return card("rd-compare", t("cmp.title"), sel.element, table);
}

function dailyCard(ctx, data, range, redraw) {
  const { t, formatNumber, formatDate } = ctx.i18n;
  const fmt = ctx.money.format;
  const { days, best } = daily(data.items, range);
  if (!days.length) return card("rd-daily", t("day.title"), h("p", { class: "muted an-empty", text: t("day.empty") }));
  return card("rd-daily", t("day.title"),
    h("div", { class: "day-best", id: "rd-best-day" }, h("p", { class: "muted", text: t("day.best") }),
      h("p", { class: "day-best-value" }, fitText(h("strong", { class: signCls(best.profitMinor) || undefined, text: fmt(best.profitMinor) })), h("span", { text: formatDate(best.date, { dateStyle: "medium" }) }))),
    anTable({ id: "rd-daily-table", caption: t("day.title"), head: t("entry.date"), cols: [t("rd.col.sold"), t("rd.sales"), t("rd.col.profit")],
      rows: days.slice(0, shownDays).map((d) => ({ cls: d.date === best.date ? "is-best" : undefined, head: formatDate(d.date, { dateStyle: "medium" }),
        cells: [{ text: formatNumber(d.sold) }, { text: fmt(d.salesMinor) }, { text: fmt(d.profitMinor), cls: `an-main ${signCls(d.profitMinor)}` }] })) }),
    days.length > shownDays ? h("div", { class: "row" }, button({ id: "rd-daily-more", label: t("entries.more", { n: formatNumber(days.length - shownDays) }), onClick: () => { shownDays += 31; redraw("#rd-daily-more"); } })) : null);
}

function yearCard(ctx, data, redraw) {
  const { t, locale } = ctx.i18n;
  const fmt = ctx.money.format;
  const year = Number(todayIso().slice(0, 4));
  const c = yearCompare(data.items, year);
  if (!c.hasCur && !c.hasPrev) return card("rd-years", t("yoy.title"), h("p", { class: "muted an-empty", id: "rd-years-empty", text: t("yoy.empty", { year: String(year) }) }));
  const field = pick.metric === "profit" ? "profitMinor" : "salesMinor";
  const max = Math.max(1, ...c.months.flatMap((r) => [Math.abs(r.cur[field]), c.hasPrev ? Math.abs(r.prev[field]) : 0]));
  // Cubuk ustu rakam: tam birim (kurussuz); tam tutarlar alttaki tabloda.
  const compact = (v) => new Intl.NumberFormat(locale, { style: "currency", currency: ctx.i18n.currency, maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(v / 10 ** ctx.i18n.digits);
  const month = (m, style) => new Intl.DateTimeFormat(locale, { month: style }).format(new Date(2026, m - 1, 1));
  const bar = (v, cls) => {
    const b = h("span", { class: `yc-bar ${cls}${v < 0 ? " is-neg" : ""}${v === 0 ? " is-zero" : ""}` });
    b.style.setProperty("--v", `${Math.round((Math.abs(v) / max) * 1000) / 10}%`);
    return b;
  };
  const bestProfit = Math.max(...c.months.map((r) => r.cur.profitMinor));
  const sel = selectField({ id: "rd-years-metric", label: t("yoy.metric"), value: pick.metric, options: [{ value: "sales", label: t("rd.sales") }, { value: "profit", label: t("rd.col.profit") }], onChange: (v) => { pick.metric = v; redraw("#rd-years-metric"); } });
  const key = (cls, text) => h("span", { class: "yc-key" }, h("span", { class: `yc-dot ${cls}`, "aria-hidden": "true" }), h("span", { text }));
  return card("rd-years", t("yoy.title"), sel.element,
    h("div", { class: "yc-legend" }, key("is-cur", String(year)), c.hasPrev ? key("is-prev", String(year - 1)) : null),
    h("div", { class: "yc-chart", id: "rd-years-chart", "aria-hidden": "true" }, ...c.months.map((r) => h("div", { class: "yc-month" },
      h("span", { class: "yc-value", text: r.cur[field] ? compact(r.cur[field]) : "" }),
      h("div", { class: "yc-bars" }, c.hasPrev ? bar(r.prev[field], "is-prev") : null, bar(r.cur[field], "is-cur")),
      h("span", { class: "yc-label", text: month(r.month, "short") })))),
    c.hasPrev ? null : h("p", { class: "muted", id: "rd-years-noprev", text: t("yoy.noPrev", { year: String(year - 1) }) }),
    anTable({ id: "rd-years-table", caption: t("yoy.title"), head: t("report.month"),
      cols: [t("yoy.sales", { year: String(year) }), t("yoy.profit", { year: String(year) }), ...(c.hasPrev ? [t("yoy.sales", { year: String(year - 1) }), t("yoy.profit", { year: String(year - 1) })] : [])],
      rows: c.months.filter((r) => r.cur.sold || r.prev.sold || r.cur.profitMinor || r.prev.profitMinor).map((r) => ({ head: month(r.month, "long"), cls: r.cur.profitMinor > 0 && r.cur.profitMinor === bestProfit ? "is-best" : undefined, cells: [
        { text: fmt(r.cur.salesMinor) }, { text: fmt(r.cur.profitMinor), cls: signCls(r.cur.profitMinor) },
        ...(c.hasPrev ? [{ text: fmt(r.prev.salesMinor) }, { text: fmt(r.prev.profitMinor), cls: signCls(r.prev.profitMinor) }] : [])] })) }));
}

/** Panonun analiz kartlari (kapali ozellik cizilmez; veri silinmez). Hic urun yoksa kart yok. */
export function insightCards(ctx, data, range, redraw) {
  if (!data.items.length) return [];
  const on = data.features;
  return [on.consign ? consignCard(ctx, data, redraw) : null, on.compare ? compareCard(ctx, data, range, redraw) : null, on.daily ? dailyCard(ctx, data, range, redraw) : null, on.yoy ? yearCard(ctx, data, redraw) : null];
}
