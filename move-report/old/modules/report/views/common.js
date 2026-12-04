// Ortak gorunum parcalari: baslik, ilerleme halkasi / cubugu, durum rozeti, kucuk resim adresleri.
import { h } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { STATUSES } from "../logic/constants.js";
import { pctText } from "../logic/plural.js";

const NS = "http://www.w3.org/2000/svg";
export const STATUS_ICON = Object.freeze({ good: "check", fair: "minus", damaged: "alert", missing: "search", na: "ban" });

export const hello = (title, sub, extra = null) => h("div", { class: "hello" }, h("div", {}, h("h1", { text: title }), sub ? h("p", { class: "sub", text: sub }) : null), extra);

// Halka ici yazi: CSS'teki .ring-text boyutu (12 px, buyuk halkada 22 px). Yazi ic capa sigmazsa (de "100 %" 46 px halkada 37 px idi)
// olcuye gore kuculur: genislik <= ic cap - 4 px. "%" isareti atilmaz (yerellestirme dogru kalir).
const RING_FONT = { "": 12, big: 22 };
let ringCanvas = null;
export function ringFontSize(text, inner, base, measure) {
  const w = measure(text, `800 ${base}px ${ringFamily()}`);
  return w > inner - 4 ? Math.floor((base * (inner - 4) / w) * 10) / 10 : base;
}
const ringFamily = () => (globalThis.getComputedStyle ? getComputedStyle(document.documentElement).getPropertyValue("--font").trim() : "") || "sans-serif";
const ringMeasure = (text, font) => { ringCanvas = ringCanvas || document.createElement("canvas").getContext("2d"); ringCanvas.font = font; return ringCanvas.measureText(text).width; };

/** Ilerleme halkasi (SVG). pct: 0-100. i18n: ctx.i18n (yuzde yazisi dilin biciminde: "54 %", "%54"). */
export function ring(pct, { i18n, size = 56, stroke = 6, label = true, tone = "" } = {}) {
  const txt = pctText(i18n, pct);
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`); svg.setAttribute("width", String(size)); svg.setAttribute("height", String(size));
  svg.setAttribute("class", `ring ${tone}`); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", txt);
  const mk = (cls, extra = {}) => { const e = document.createElementNS(NS, "circle"); e.setAttribute("cx", String(size / 2)); e.setAttribute("cy", String(size / 2)); e.setAttribute("r", String(r)); e.setAttribute("fill", "none"); e.setAttribute("stroke-width", String(stroke)); e.setAttribute("class", cls); for (const k in extra) e.setAttribute(k, extra[k]); return e; };
  svg.append(mk("ring-track"), mk("ring-bar", { "stroke-dasharray": `${(c * Math.max(0, Math.min(100, pct))) / 100} ${c}`, "stroke-linecap": "round", transform: `rotate(-90 ${size / 2} ${size / 2})` }));
  if (label) { const t = document.createElementNS(NS, "text"); t.setAttribute("x", "50%"); t.setAttribute("y", "50%"); t.setAttribute("class", "ring-text"); t.setAttribute("text-anchor", "middle"); t.setAttribute("dominant-baseline", "central"); t.textContent = txt; t.style.fontSize = `${ringFontSize(txt, size - 2 * stroke, RING_FONT[tone] ?? 12, ringMeasure)}px`; svg.append(t); }
  return svg;
}

/** Yatay ilerleme cubugu. */
export function bar(pct, cls = "") {
  const fill = h("i");
  fill.style.setProperty("--p", `${Math.max(0, Math.min(100, pct))}%`);
  return h("div", { class: `bar ${cls}`, role: "progressbar", "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct) }, fill);
}

export function statusPill(t, status, { icon: withIcon = true } = {}) {
  const key = status || "unrated";
  return h("span", { class: `pill st-${key}` }, withIcon && status ? icon(STATUS_ICON[status], { size: 14 }) : null, h("span", { text: t(`status.${key}`) }));
}

export const typeBadge = (t, type) => h("span", { class: `badge type-${type}`, text: t(`type.${type}`) });

/** { id: objectURL } kucuk resimler. Ekran yenilenince ctx.releaseUrls() hepsini serbest birakir. */
export async function thumbUrls(ctx, ids) {
  const out = {};
  if (!ctx.photos.available || !ids.length) return out;
  const metas = await ctx.photos.getMetas(ids);
  for (const [id, m] of Object.entries(metas)) out[id] = ctx.track(URL.createObjectURL(new Blob([m.thumb], { type: "image/jpeg" })));
  return out;
}

export function countsRow(t, counts, { only = null } = {}) {
  return h("div", { class: "counts" }, STATUSES.filter((s) => !only || only.includes(s)).map((s) => h("div", { class: `count st-${s}` }, h("b", { text: String(counts[s] ?? 0) }), h("span", { text: t(`status.${s}`) }))));
}

export const empty = ({ iconName = "house", title, text, actions = [] }) => h("section", { class: "empty glass" }, h("div", { class: "empty-art", "aria-hidden": "true" }, icon(iconName, { size: 40 })), h("h2", { text: title }), text ? h("p", { text }) : null, h("div", { class: "empty-actions" }, actions));
