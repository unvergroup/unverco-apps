// Kart gorunumunde (.is-stacked: display:block) tablo anlamini yitirir; ekran okuyucu icin ARIA rolleri eklenir, tablo
// normale donunce silinir. Saf DOM islevi (yalniz querySelector / setAttribute); ui.js fitTable() cagirir.
const ROLES = { table: "table", caption: "caption", thead: "rowgroup", tbody: "rowgroup", tfoot: "rowgroup", tr: "row", td: "cell" };

export function applyStackRoles(wrap, on) {
  const tbl = wrap.querySelector("table");
  if (!tbl) return;
  for (const el of [tbl, ...tbl.querySelectorAll("caption, thead, tbody, tfoot, tr, th, td")]) {
    const tag = el.tagName.toLowerCase();
    const role = tag === "th" ? (el.closest("thead") ? "columnheader" : "rowheader") : ROLES[tag];
    if (on) el.setAttribute("role", role);
    else if (el.getAttribute("role") === role) el.removeAttribute("role");
  }
}
