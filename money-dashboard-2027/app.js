import { CONFIG } from "./config.js";
import { I18N } from "./lang.js";
import { calc } from "./calc.js";
import { REPORTS, reportName, buildReport, reportHtml } from "./report.js";
import { docToPdf } from "./canvas-doc.js";
import { printDocument } from "./print.js";
import { deliverFile, needsFileDelivery } from "./files.js";
/* Version of this code file; version.json on the server says whether a newer one exists. */
const BUILD = "1.1.0";
let report = null;
const KEY = "unverco-money-2027", $ = id => document.getElementById(id);
const blank = () => ({ income: { salary: "", side: "", otherin: "" }, expenses: [{ name: "", cat: -1, amount: "" }], debts: [{ name: "", bal: "", pay: "" }],
  goal: { name: "", target: "", saved: "", month: "" }, months: Array.from({ length: 12 }, () => ({ income: "", spent: "" })) });
const sample = s => {
  const ex = [[0,1200],[1,160],[1,95],[2,520],[2,180],[3,210],[3,90],[4,18],[4,12],[4,35],[5,40],[6,150]];
  return { ...blank(), income: { salary: "3600", side: "300", otherin: "0" },
    expenses: ex.map((x, k) => ({ name: s["e" + k], cat: x[0], amount: String(x[1]) })),
    debts: [{ name: s.card, bal: "2400", pay: "200" }, { name: s.loan, bal: "6500", pay: "280" }],
    goal: { name: s.emerg, target: "3000", saved: "600", month: "250" } };
};
const guess = (navigator.language || "en").slice(0, 2);
let st = { lang: I18N[guess] ? guess : "en", cur: null, show: { charts: true, debts: true, goal: true, warn: true }, data: blank() };
let canSave = true, tab = "dash", installEvent = null, db = null;
const request = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function load() {
  try {
    const open = indexedDB.open(KEY, 1);
    open.onupgradeneeded = () => open.result.createObjectStore("state");
    db = await request(open);
    const saved = await request(db.transaction("state").objectStore("state").get("v"));
    if (saved) st = merge(st, saved);
  } catch (e) { canSave = false; }
}
const CURRENCIES = ["", "$", "€", "£", "¥", "₺", "CHF ", "C$", "A$"];
const text = v => typeof v === "string" || (typeof v === "number" && isFinite(v)) ? String(v).slice(0, 80) : "";
const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const pickText = (v, keys) => Object.fromEntries(keys.map(k => [k, text(obj(v)[k])]));
const rows = v => v.filter(x => x && typeof x === "object" && !Array.isArray(x)).slice(0, 500);
function merge(base, x) {
  const d = x && x.data;
  if (!d || !d.income || !Array.isArray(d.expenses) || !Array.isArray(d.debts) || !d.goal || !Array.isArray(d.months) || d.months.length !== 12) throw new Error("bad");
  const show = Object.fromEntries(Object.keys(base.show).map(k => [k, typeof obj(x.show)[k] === "boolean" ? x.show[k] : base.show[k]]));
  return { lang: Object.prototype.hasOwnProperty.call(I18N, x.lang) ? x.lang : base.lang, cur: CURRENCIES.includes(x.cur) ? x.cur : null, show,
    data: { income: pickText(d.income, ["salary", "side", "otherin"]),
      expenses: rows(d.expenses).map(e => ({ ...pickText(e, ["name", "amount"]), cat: Number.isInteger(e.cat) && e.cat >= 0 && e.cat < 8 ? e.cat : -1 })),
      debts: rows(d.debts).map(e => pickText(e, ["name", "bal", "pay"])),
      goal: pickText(d.goal, ["name", "target", "saved", "month"]),
      months: d.months.map(m => pickText(m, ["income", "spent"])) } };
}
const save = () => {
  try {
    const tx = db.transaction("state", "readwrite");
    tx.objectStore("state").put(JSON.parse(JSON.stringify(st)), "v");
    tx.oncomplete = () => { canSave = true; notice(); };
    tx.onabort = () => { canSave = false; notice(); };
  } catch (e) { canSave = false; notice(); }
};
const S = () => I18N[st.lang];
const sym = () => st.cur !== null ? st.cur : st.lang === "en" ? "$" : "";
const money = v => (v < 0 && Math.round(-v) > 0 ? "-" : "") + sym() + new Intl.NumberFormat(st.lang, { maximumFractionDigits: 0, useGrouping: "always" }).format(Math.abs(v));
const esc = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const inp = (label, path, value, num = true, ph = "") => `<label>${esc(label)}<input data-p="${path}" value="${esc(value)}"${num ? ' inputmode="decimal"' : ""} placeholder="${esc(ph)}" autocomplete="off"></label>`;
const card = (label, v, color) => `<div class="card"><span>${label}</span><b class="${color}">${v}</b></div>`;
const repBtn = (id, s, name) => `<button type="button" class="rep noprint" data-report="${id}">${s.print}${name ? " · " + reportName(id, s) : ""}</button>`;
const views = {
  dash(s, r) {
    const show = st.show;
    let h = `<p class="hint noprint">${s.hint}</p>` + repBtn("summary", s) + (r.bad && show.warn ? `<p class="warn">${s.warn}</p>` : "") + `<div class="cards">` +
      card(s.in, money(r.inc), "k0") + card(s.out, money(r.out), "k1") + card(s.left, money(r.left), "k2") + card(s.subs, money(r.subs), "k3") +
      (show.debts ? card(s.free, r.free, "k4") : "") + (show.goal ? card(s.goalm, r.goal, "k5") : "") + `</div>`;
    const max = Math.max(1, ...r.cats);
    const where = r.cats.map((c, k) => `<div class="bar"><span>${s["c" + k]}</span><span><i data-w="${Math.max(0, c) / max * 100}"></i></span><span>${money(c)} · ${Math.round(r.share[k] * 100)}%</span></div>`).join("");
    h += `<section><h2>${show.charts ? s.chart1 : s.where}</h2>${show.charts ? where : r.cats.map((c, k) => `<p>${s["c" + k]}: ${money(c)}</p>`).join("")}</section>`;
    if (show.charts) {
      const top = Math.max(1, ...r.year.map(m => m.cum)), low = Math.max(0, ...r.year.map(m => -m.cum)), neg = low > 0, scale = Math.max(top, low);
      h += `<section><h2>${s.chart2}</h2><div class="cols">` + r.year.map((m, k) =>
        `<div title="${esc(money(m.cum))}"><span class="up"><i data-h="${Math.max(0, m.cum) / (neg ? scale : top) * 100}"></i></span><span class="dn"${neg ? "" : " hidden"}><i data-h="${Math.max(0, -m.cum) / scale * 100}"></i></span><small>${s.months[k]}</small></div>`).join("") +
        `</div><p class="hint">${s.cum}: ${money(r.year[11].cum)}</p></section>`;
    }
    return h;
  },
  money(s, r) {
    const d = st.data;
    let h = repBtn("money", s, true) + (r.bad && st.show.warn ? `<p class="warn">${s.warn}</p>` : "") + `<section><h2>${s.coming}</h2>` + ["salary", "side", "otherin"].map(k => inp(s[k], "income." + k, d.income[k])).join("") + `</section>`;
    h += `<section><h2>${s.payfor}</h2>` + d.expenses.map((e, i) => `<div class="line"><span class="full">${inp(s.name, `expenses.${i}.name`, e.name, false)}</span>
      <label>${s.cat}<select data-p="expenses.${i}.cat"><option value="-1">–</option>${[0,1,2,3,4,5,6,7].map(k => `<option value="${k}"${+e.cat === k ? " selected" : ""}>${s["c" + k]}</option>`).join("")}</select></label>
      ${inp(s.pm, `expenses.${i}.amount`, e.amount)}<button type="button" data-rm="expenses.${i}">${s.del}</button></div>`).join("") + `<button type="button" data-add="expenses">${s.add}</button></section>`;
    if (st.show.debts) h += `<section><h2>${s.debts}</h2><p class="hint">${s.dnote}</p>` + d.debts.map((x, i) => `<div class="line"><span class="full">${inp(s.debt, `debts.${i}.name`, x.name, false)}</span>
      ${inp(s.bal, `debts.${i}.bal`, x.bal)}${inp(s.mpay, `debts.${i}.pay`, x.pay)}<p class="hint">${s.mleft}: <b data-m="${i}">${r.debts[i]}</b></p><button type="button" data-rm="debts.${i}">${s.del}</button></div>`).join("") + `<button type="button" data-add="debts">${s.add}</button>${repBtn("debts", s, true)}</section>`;
    if (st.show.goal) h += `<section><h2>${s.goal}</h2>${inp(s.name, "goal.name", d.goal.name, false)}${inp(s.target, "goal.target", d.goal.target)}${inp(s.saved, "goal.saved", d.goal.saved)}${inp(s.permonth, "goal.month", d.goal.month)}<p class="hint">${s.togo}: <b id="togo">${r.goal}</b></p>${repBtn("goal", s, true)}</section>`;
    return h;
  },
  year(s, r) {
    return repBtn("year", s, true) + `<p class="hint noprint">${s.ynote}</p>` + r.year.map((m, k) => `<section class="month"><h2>${s.months[k]}</h2><div class="line">${inp(s.income, `months.${k}.income`, st.data.months[k].income, true, money(r.inc))}${inp(s.spent, `months.${k}.spent`, st.data.months[k].spent, true, money(r.out))}
      <p>${s.leftc}: <b data-l="${k}">${money(m.left)}</b></p><p>${s.cum}: <b data-c="${k}">${money(m.cum)}</b></p></div></section>`).join("");
  },
  set(s) {
    const sw = (k, label) => `<label class="sw"><input type="checkbox" data-sw="${k}"${st.show[k] ? " checked" : ""}>${label}</label>`;
    return `<section><h2>${s.reports}</h2><div class="row">${REPORTS.filter(k => (k !== "debts" || st.show.debts) && (k !== "goal" || st.show.goal)).map(k => repBtn(k, s, true)).join("")}</div></section>
      <section><label>${s.lang}<select id="lang">${[["en","English"],["de","Deutsch"],["fr","Français"],["es","Español"],["zh","中文"],["tr","Türkçe"]].map(l => `<option value="${l[0]}"${st.lang === l[0] ? " selected" : ""}>${l[1]}</option>`).join("")}</select></label>
      <label>${s.cur}<select id="cur">${CURRENCIES.map(c => `<option value="${c}"${sym() === c ? " selected" : ""}>${c || "–"}</option>`).join("")}</select></label></section>
      <section><h2>${s.show}</h2>${sw("charts", s.charts)}${sw("debts", s.debts)}${sw("goal", s.goal)}${sw("warn", s.warnset)}</section>
      <section><h2>${s.install}</h2><p class="hint">${s.ios}</p><p class="hint">${s.android}</p><p class="hint"><b>${s.first}</b></p>${installEvent ? `<button type="button" id="inst">${s.installbtn}</button>` : ""}</section>
      <section><p class="hint">${s.local}</p><div class="row"><button type="button" id="exp">${s.save}</button><button type="button" id="imp">${s.load}</button><button type="button" id="smp">${s.sample}</button><button type="button" id="clr">${s.clear}</button></div><input type="file" id="file" accept=".json,application/json" hidden><p class="hint">UNVERCO · v${BUILD}</p></section>`;
  }
};
/* Example names the user did not edit follow the chosen language. */
function translateNames(from, to) {
  const keys = ["e0","e1","e2","e3","e4","e5","e6","e7","e8","e9","e10","e11","card","loan","emerg"];
  [...st.data.expenses, ...st.data.debts, st.data.goal].forEach(x => { const k = keys.find(k => from[k] === x.name); if (k) x.name = to[k]; });
}
function notice() { const n = $("notice"); n.hidden = canSave; n.textContent = canSave ? "" : S().nosave; }
function render() {
  const s = S();
  document.documentElement.lang = st.lang; document.title = s.title; $("title").textContent = s.title; $("upd").setAttribute("aria-label", s.update);
  notice();
  if (!CONFIG.ACTIVE) { $("view").innerHTML = `<p class="warn">${s.paused}</p>`; $("nav").innerHTML = ""; return; }
  $("view").innerHTML = views[tab](s, calc(st.data, st.lang));
  document.querySelectorAll("[data-w]").forEach(e => e.style.width = e.dataset.w + "%");
  document.querySelectorAll("[data-h]").forEach(e => e.style.height = e.dataset.h + "%");
  $("nav").innerHTML = [["dash", s.dash], ["money", s.money], ["year", s.year], ["set", s.set]].map(t => `<button type="button" data-tab="${t[0]}"${t[0] === tab ? ' aria-current="page"' : ""}>${t[1]}</button>`).join("");
}
function widths(root) { root.querySelectorAll("[data-w]").forEach(e => e.style.width = e.dataset.w + "%"); }
function toast(msg, ms = 4000) { const t = $("toast"); t.textContent = msg; t.hidden = !msg; clearTimeout(toast.timer); if (msg && ms) toast.timer = setTimeout(() => { t.hidden = true; }, ms); }
let sharing = false, back = { y: 0, el: null };
function openReport(id) {
  const s = S(), doc = buildReport(id, { s, st, r: calc(st.data, st.lang), money });
  const name = `money-dashboard-2027-${id}.pdf`;
  back = { y: scrollY, el: document.activeElement };
  /* The PDF is built while the preview opens, so that sharing starts directly from the tap (iOS needs that). */
  const pdf = docToPdf({ doc, header: { name: "UNVERCO", logo: "icons/icon-192.png" }, mark: "UNVERCO", paper: /-(US|CA|MX)$/i.test(navigator.language || "") ? "letter" : "a4", title: doc.title });
  report = { doc, name, pdf, bytes: null };
  sharing = false;
  const mine = report;
  pdf.then(b => { mine.bytes = b; }).catch(() => {});
  $("paper").innerHTML = reportHtml(doc); widths($("paper"));
  $("rprint").textContent = s.printNow; $("rpdf").textContent = s.pdf; $("rclose").textContent = s.close;
  $("sheet").hidden = false; document.body.classList.add("report"); scrollTo(0, 0);
  history.pushState({ report: true }, ""); /* the Android back button closes the report, not the app */
  $("rclose").focus({ preventScroll: true });
}
function closeReport() {
  if (!report) return;
  report = null; $("sheet").hidden = true; document.body.classList.remove("report");
  scrollTo(0, back.y);
  if (back.el && back.el.isConnected) back.el.focus({ preventScroll: true });
}
function leaveReport() { closeReport(); if (history.state && history.state.report) history.back(); }
history.scrollRestoration = "manual"; /* closeReport puts the page back where it was */
addEventListener("popstate", closeReport);
addEventListener("keydown", e => { if (e.key === "Escape" && report) leaveReport(); });
async function savePdf() {
  const cur = report; if (!cur || sharing) return; /* a second tap while the share sheet is open does nothing */
  sharing = true;
  try {
    const data = cur.bytes || await cur.pdf;
    await deliverFile({ filename: cur.name, data, mime: "application/pdf", title: cur.doc.title }, { share: needsFileDelivery() || matchMedia("(pointer: coarse)").matches });
  } catch (e) { toast(S().fail); }
  if (report === cur) sharing = false;
}
async function printReport() {
  if (!report) return;
  if (needsFileDelivery()) return savePdf(); /* iPhone home-screen app ignores window.print() */
  await printDocument({ title: report.doc.title });
}
/* Waits until the new worker has taken over. The old offline copy is never deleted here. */
const activated = w => new Promise(done => {
  if (w.state === "activated") return done(true);
  const timer = setTimeout(() => done(false), 30000);
  w.addEventListener("statechange", () => { if (w.state === "activated" || w.state === "redundant") { clearTimeout(timer); done(w.state === "activated"); } });
});
async function checkUpdate() {
  const s = S();
  toast(s.checking, 0);
  let res, next;
  try { res = await fetch("version.json?" + Date.now(), { cache: "no-store" }); } catch (e) { return toast(s.offline); }
  try { if (res.ok) next = (await res.json()).version; } catch (e) { /* handled below */ }
  if (!next) return toast(s.later);
  if (next === BUILD) return toast(`${s.latest} (v${BUILD})`);
  toast(s.updating, 0);
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    await reg.update();
    const w = reg.installing || reg.waiting;
    if (w ? await activated(w) : await caches.has("unverco-money-" + next)) return location.reload();
  } catch (e) { /* said below */ }
  toast(s.later);
}
const set = (path, v) => { const k = path.split("."), last = k.pop(); k.reduce((o, p) => o[p], st.data)[last] = v; };
function refresh() {
  const r = calc(st.data, st.lang);
  document.querySelectorAll("[data-m]").forEach(e => e.textContent = r.debts[e.dataset.m]);
  document.querySelectorAll("[data-l]").forEach(e => e.textContent = money(r.year[e.dataset.l].left));
  document.querySelectorAll("[data-c]").forEach(e => e.textContent = money(r.year[e.dataset.c].cum));
  if ($("togo")) $("togo").textContent = r.goal;
}
document.addEventListener("input", e => { const p = e.target.dataset.p; if (p) { set(p, e.target.tagName === "SELECT" ? +e.target.value : e.target.value); save(); refresh(); } });
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "lang") { translateNames(I18N[st.lang], I18N[t.value]); st.lang = t.value; save(); render(); }
  else if (t.id === "cur") { st.cur = t.value; save(); render(); }
  else if (t.dataset.sw) { const k = t.dataset.sw; st.show[k] = t.checked; save(); render(); document.querySelector(`[data-sw="${k}"]`).focus({ preventScroll: true }); }
  else if (t.id === "file" && t.files[0]) t.files[0].text().then(x => { const next = merge(st, JSON.parse(x)); if (confirm(S().sure)) { st = next; save(); render(); } }).catch(() => alert(S().bad));
});
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const s = S();
  if (b.dataset.tab) { tab = b.dataset.tab; render(); scrollTo(0, 0); }
  else if (b.dataset.add) { st.data[b.dataset.add].push(b.dataset.add === "debts" ? { name: "", bal: "", pay: "" } : { name: "", cat: -1, amount: "" }); save(); render(); }
  else if (b.dataset.rm) { const [k, i] = b.dataset.rm.split("."); st.data[k].splice(+i, 1); save(); render(); }
  else if (b.id === "upd") checkUpdate();
  else if (b.dataset.report) openReport(b.dataset.report);
  else if (b.id === "rprint") printReport();
  else if (b.id === "rpdf") savePdf();
  else if (b.id === "rclose") leaveReport();
  else if (b.id === "smp") { if (confirm(s.sure)) { st.data = sample(s); save(); tab = "dash"; render(); } }
  else if (b.id === "clr") { if (confirm(s.sure)) { st.data = blank(); save(); tab = "dash"; render(); } }
  else if (b.id === "inst" && installEvent) { installEvent.prompt(); installEvent = null; render(); }
  else if (b.id === "imp") $("file").click();
  else if (b.id === "exp") {
    const name = "money-dashboard-2027-backup.json", text = JSON.stringify(st), f = window.File ? new File([text], name, { type: "application/json" }) : null;
    if (f && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(() => {});
    else { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = name; a.click(); }
  }
});
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installEvent = e; if (tab === "set") render(); });
if ("serviceWorker" in navigator) {
  let controlled = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (controlled) location.reload(); controlled = true; });
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
load().then(render);
