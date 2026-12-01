import { h as coreH } from "../../core/ui.js";
import { icon } from "../../core/icons.js";
import { markSvg } from "./fx.js";

export const h = coreH;
export const ic = (name, cls = "", size = 20) => icon(name, { size, cls: `i${cls ? ` ${cls}` : ""}`, sw: 2 });

export const streakText = (ctx, n) => (n === 0 ? ctx.t("today.noStreak") : ctx.tn("streak.days", n));

export function rise(el, i = 0) { el.classList.add("rise"); el.style.setProperty("--i", String(i)); return el; }

export function btn(label, { variant = "p", glyph, id, onClick, full = false, cls = "", disabled = false, ...rest } = {}) {
  const b = h("button", { type: "button", id, class: `btn btn-${variant}${full ? " btn-w" : ""}${cls ? ` ${cls}` : ""}`, disabled, on: onClick ? { click: onClick } : undefined, ...rest },
    glyph ? ic(glyph) : null, label ? h("span", { text: label }) : null);
  return b;
}

export function topbar(ctx, { back = null, overlay = false } = {}) {
  const { t } = ctx;
  const left = back
    ? h("a", { class: "back", href: back.href, "aria-label": back.aria ?? back.label }, ic("left"), back.label)
    : h("div", { class: "abrand" }, markSvg(), h("span", { class: "wordmark", text: "UNVERCO" }));
  const ids = (a, b) => (overlay ? {} : { id: a, ...b });
  const upd = h("button", { type: "button", class: "ibtn js-update", ...ids("top-update"), "aria-label": t("upd.check"), title: t("upd.check") }, ic("refresh"));
  upd.addEventListener("click", async () => {
    if (upd.getAttribute("aria-busy") === "true") return;
    upd.setAttribute("aria-busy", "true");
    upd.classList.remove("spin"); void upd.offsetWidth; upd.classList.add("spin");
    try { await ctx.checkUpdate(); } finally { upd.classList.remove("spin"); upd.setAttribute("aria-busy", "false"); }
  });
  const set = h("button", { type: "button", class: "ibtn js-settings", ...ids("top-settings"), "aria-label": t("nav.settings"), title: t("nav.settings") }, ic("settings"));
  set.addEventListener("click", () => ctx.openSettings(set));
  return h("header", { class: "ahead" }, left, h("div", { class: "aactions" }, upd, set));
}

export function emptyIllustration() {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "ill"); svg.setAttribute("viewBox", "0 0 160 160"); svg.setAttribute("aria-hidden", "true");
  const add = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); svg.append(e); return e; };
  const defs = add("defs", {});
  const g = document.createElementNS(NS, "linearGradient"); g.setAttribute("id", "ilg"); g.setAttribute("x1", "0"); g.setAttribute("y1", "0"); g.setAttribute("x2", "1"); g.setAttribute("y2", "1");
  for (const [o, c] of [["0", "var(--f1)"], ["1", "var(--f3)"]]) { const s = document.createElementNS(NS, "stop"); s.setAttribute("offset", o); s.setAttribute("stop-color", c); g.append(s); }
  defs.append(g);
  add("circle", { cx: 80, cy: 80, r: 70, fill: "var(--glow-a)" });
  add("circle", { cx: 80, cy: 80, r: 46, fill: "none", stroke: "var(--ring-track)", "stroke-width": 14 });
  add("path", { d: "M80 34 A46 46 0 0 1 126 80", fill: "none", stroke: "url(#ilg)", "stroke-width": 14, "stroke-linecap": "round" });
  add("use", { href: "#star4", x: 66, y: 66, width: 28, height: 28, fill: "var(--text)" });
  add("circle", { cx: 132, cy: 34, r: 6, fill: "var(--amber)" });
  add("rect", { x: 22, y: 118, width: 10, height: 10, rx: 2, fill: "var(--rose)", transform: "rotate(20 27 123)" });
  return svg;
}

export function emptyBlock({ title, text, children = [], h1 = false }) {
  return h("div", { class: "empty" }, emptyIllustration(), h(h1 ? "h1" : "h2", h1 ? { text: title, class: "h1focus", tabindex: "-1" } : { text: title }), text ? h("p", { text }) : null, ...children);
}

export function segment({ label, value, options, onChange, full = false }) {
  const wrap = h("div", { class: `seg${full ? " full" : ""}`, role: "group", "aria-label": label });
  const mark = (v) => { for (const b of wrap.children) b.setAttribute("aria-pressed", String(b.dataset.val === v)); };
  for (const o of options) wrap.append(h("button", { type: "button", "data-val": o.value, "aria-pressed": String(o.value === value), text: o.label, on: { click: () => { mark(o.value); onChange(o.value); } } }));
  return wrap;
}

export const planDots = (n, on) => h("span", { class: "lv", "aria-hidden": "true" }, [1, 2, 3].map((k) => h("i", { class: k <= on ? "on" : "" })));
export const level = (days, tasks) => (days >= 75 ? 3 : days >= 30 || tasks >= 4 ? 2 : 1);

export const TINTS = ["#8FD3FF", "#8AF2C0", "#FFA3C6", "#C9B3FF", "#FFD873"];
export const TASK_ICONS = ["sparkles", "footprints", "heart", "book-open", "moon", "sun", "target", "leaf", "star", "coffee"];
