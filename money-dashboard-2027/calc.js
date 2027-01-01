/* Same rules as the 2027 Money Dashboard workbook (v8). */
export function parseAmount(s, lang) {
  if (typeof s === "number") return s;
  s = String(s == null ? "" : s).replace(/[\s\u00a0\u202f'’]/g, "").replace(/，/g, ",").replace(/．/g, ".");
  if (s === "") return null;
  const dot = lang === "en" || lang === "zh", th = dot ? "," : ".", dec = dot ? "." : ",";
  if (new RegExp("^\\d{1,3}(\\" + th + "\\d{3})+(\\" + dec + "\\d+)?$").test(s)) s = s.split(th).join("").replace(dec, ".");
  else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(s)) s = s.split(",").join("");
  else if (/^\d{1,3}(\.\d{3})+,\d+$/.test(s)) s = s.split(".").join("").replace(",", ".");
  else if (/^\d*[.,]?\d+$|^\d+[.,]$/.test(s)) s = s.replace(",", ".");
  else return NaN;
  return Number(s);
}
export function calc(d, lang) {
  let bad = false;
  const n = v => { const x = parseAmount(v, lang); if (x === null) return null; if (!(x >= 0)) { bad = true; return null; } return x; };
  const inc = ["salary", "side", "otherin"].reduce((a, k) => a + (n(d.income[k]) || 0), 0);
  const cats = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  let spend = 0;
  d.expenses.forEach(e => { const a = n(e.amount) || 0; spend += a; if (e.cat >= 0 && e.cat < 8) cats[e.cat] += a; });
  let pay = 0, count = 0, owing = 0, maxm = 0;
  const debts = d.debts.map(x => {
    const b = n(x.bal), p = n(x.pay);
    if (p > 0 && b !== 0) pay += p;
    if (b > 0) owing++;
    const m = b > 0 && p > 0 ? Math.ceil(b / p - 1e-9) : "";
    if (m !== "") { count++; maxm = Math.max(maxm, m); }
    return m;
  });
  const out = spend + pay;
  cats[7] = Math.round((out - cats.slice(0, 7).reduce((a, b) => a + b, 0) - pay) * 100) / 100;
  cats[8] = pay;
  const t = n(d.goal.target) || 0, s = n(d.goal.saved) || 0, pm = n(d.goal.month) || 0;
  const goal = t <= 0 ? "-" : t <= s ? 0 : pm > 0 ? Math.ceil((t - s) / pm - 1e-9) : "-";
  let cum = 0;
  const year = d.months.map(m => {
    const pick = (v, plan) => v === "" || v == null ? plan : (n(v) || 0);
    const i = pick(m.income, inc), o = pick(m.spent, out);
    cum += i - o;
    return { income: i, spent: o, left: i - o, cum };
  });
  const u = c => Math.round(c * 1e6) / 1e6 + 0;
  return { inc: u(inc), out: u(out), left: u(inc - out), subs: u(cats[4] * 12), free: count === 0 || owing > count ? "-" : maxm, goal, cats: cats.map(u), share: cats.map(c => out > 0 ? c / out : 0), debts,
    year: year.map(m => ({ income: u(m.income), spent: u(m.spent), left: u(m.left), cum: u(m.cum) })), bad };
}
