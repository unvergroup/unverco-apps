/* One document model per report: the preview, the browser print and the PDF all use it. */
import { parseAmount } from "./calc.js";
export const REPORTS = ["summary", "money", "debts", "goal", "year", "all"];
export const reportName = (id, s) => ({ summary: s.dash, money: s.rMoney, debts: s.debts, goal: s.goal, year: s.year, all: s.rAll })[id];
export function buildReport(id, { s, st, r, money }) {
  const d = st.data;
  const amt = v => { const x = parseAmount(v, st.lang); return x === null ? "" : x >= 0 ? money(x) : "–"; };
  const table = (heading, columns, rows, total) => rows.length
    ? { kind: "table", heading, columns: columns.map(([key, label, num]) => ({ key, label, num })), rows, total }
    : { kind: "empty", heading, text: s.empty };
  const used = (x, keys) => keys.some(k => String(x[k] || "") !== "");
  const parts = {
    summary() {
      const kv = [[s.in, money(r.inc)], [s.out, money(r.out)], [s.left, money(r.left), true], [s.subs, money(r.subs)]];
      if (st.show.debts) kv.push([s.free, String(r.free)]);
      if (st.show.goal) kv.push([s.goalm, String(r.goal)]);
      const max = Math.max(1, ...r.cats), top = Math.max(1, ...r.year.map(m => Math.abs(m.cum)));
      return [{ kind: "kv", rows: kv },
        { kind: "bars", heading: s.chart1, rows: r.cats.map((c, k) => [s["c" + k], `${money(c)} · ${Math.round(r.share[k] * 100)}%`, Math.max(0, c) / max]) },
        { kind: "bars", heading: s.chart2, rows: r.year.map((m, k) => [s.months[k], money(m.cum), Math.abs(m.cum) / top, m.cum < 0]) }];
    },
    money() {
      const inc = ["salary", "side", "otherin"].map(k => ({ n: s[k], a: amt(d.income[k]) || money(0) }));
      const exp = d.expenses.filter(e => used(e, ["name", "amount"])).map(e => ({ n: e.name, c: e.cat >= 0 && e.cat < 8 ? s["c" + e.cat] : "–", a: amt(e.amount) }));
      return [table(s.coming, [["n", s.name], ["a", s.pm, true]], inc, { label: s.total, value: money(r.inc) }),
        table(s.payfor, [["n", s.name], ["c", s.cat], ["a", s.pm, true]], exp, { label: s.total, value: money(r.out - r.cats[8]) })];
    },
    debts() {
      const rows = d.debts.map((x, i) => ({ x, m: r.debts[i] })).filter(o => used(o.x, ["name", "bal", "pay"]))
        .map(o => ({ n: o.x.name, b: amt(o.x.bal), p: amt(o.x.pay), m: String(o.m) }));
      return [table(s.debts, [["n", s.debt], ["b", s.bal, true], ["p", s.mpay, true], ["m", s.mleft, true]], rows, { label: s.total + " · " + s.mpay, value: money(r.cats[8]) })];
    },
    goal() {
      const g = d.goal;
      if (!used(g, ["name", "target", "saved", "month"])) return [{ kind: "empty", heading: s.goal, text: s.empty }];
      return [{ kind: "kv", heading: s.goal, rows: [[s.name, g.name], [s.target, amt(g.target)], [s.saved, amt(g.saved)], [s.permonth, amt(g.month)], [s.togo, String(r.goal), true]] }];
    },
    year() {
      return [table(s.year, [["k", s.month], ["i", s.income, true], ["o", s.spent, true], ["l", s.leftc, true], ["c", s.cum, true]],
        r.year.map((m, k) => ({ k: s.months[k], i: money(m.income), o: money(m.spent), l: money(m.left), c: money(m.cum) })), { label: s.cum, value: money(r.year[11].cum) })];
    }
  };
  const ids = id === "all" ? ["summary", "money", "debts", "goal", "year"].filter(k => (k !== "debts" || st.show.debts) && (k !== "goal" || st.show.goal)) : [id];
  return { title: `${s.title} · ${reportName(id, s)}`, period: "2027", sections: ids.flatMap(k => parts[k]()), notes: r.bad && st.show.warn ? [s.warn] : [] };
}
const esc = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/* Widths are set through data attributes: the CSP forbids inline styles. */
export function reportHtml(doc) {
  return `<div class="rhead"><img src="icons/icon-192.png" alt="UNVERCO"><div><h2>${esc(doc.title)}</h2><p>${esc(doc.period)}</p></div></div>` + doc.sections.map(sec => {
    const h = sec.heading ? `<h3>${esc(sec.heading)}</h3>` : "";
    if (sec.kind === "kv") return `<div class="rsec">${h}<table>${sec.rows.map(([k, v, b]) => `<tr${b ? ' class="strong"' : ""}><th>${esc(k)}</th><td class="num">${esc(v)}</td></tr>`).join("")}</table></div>`;
    if (sec.kind === "bars") return `<div class="rsec">${h}${sec.rows.map(([k, v, f, neg]) => `<div class="bar${neg ? " neg" : ""}"><span>${esc(k)}</span><span><i data-w="${f * 100}"></i></span><span>${esc(v)}</span></div>`).join("")}</div>`;
    if (sec.kind !== "table") return `<div class="rsec">${h}<p>${esc(sec.text)}</p></div>`;
    const cell = (tag, c, v) => `<${tag}${c.num ? ' class="num"' : ""}>${esc(v)}</${tag}>`;
    return `<div class="rsec">${h}<table><thead><tr>${sec.columns.map(c => cell("th", c, c.label)).join("")}</tr></thead><tbody>${sec.rows.map(row => `<tr>${sec.columns.map(c => cell("td", c, row[c.key])).join("")}</tr>`).join("")}</tbody></table>${sec.total ? `<p class="total"><span>${esc(sec.total.label)}</span><span>${esc(sec.total.value)}</span></p>` : ""}</div>`;
  }).join("") + doc.notes.map(n => `<p class="note">${esc(n)}</p>`).join("");
}
