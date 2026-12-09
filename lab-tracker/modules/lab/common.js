// Ekranlar arasi ortak parcalar: ad, durum, aralik metni, aralik seridi, sayfa basligi.
import { rangeParts } from "../../core/ranges.js";
import { button, h } from "../../core/ui.js";

export const markerName = (ctx, m) => (m.preset ? ctx.i18n.t(`marker.${m.preset}`) : m.name);
export const groupName = (ctx, g) => ctx.i18n.t(`group.${g}`);
export const statusText = (ctx, s) => ctx.i18n.t(`status.${s}`);
const STATUS_CLASS = { in: "i", above: "o", below: "o", none: "" };
export const statusClass = (s) => STATUS_CLASS[s] ?? "";

// "0 to 130 mg/dL", "30 or more", "up to 3", "No range set"
export function rangeText(ctx, low, high, unit = "") {
  const { t, formatNumber: f } = ctx.i18n;
  const p = rangeParts(low, high);
  if (p.kind === "none") return t("range.none");
  const u = unit ? ` ${unit}` : "";
  if (p.kind === "both") return t("range.both", { low: f(p.low), high: f(p.high) }) + u;
  if (p.kind === "min") return t("range.min", { low: f(p.low) }) + u;
  return t("range.max", { high: f(p.high) }) + u;
}

export const statusEl = (ctx, status) => h("span", { class: `st ${statusClass(status)}`.trim(), text: statusText(ctx, status) });

// Aralik seridi: gri iz + kullanicinin araligi + her tahlil icin nokta (son nokta buyuk).
export function ribbon(view) {
  const vals = view.points.map((p) => p.value);
  const lo = Number.isFinite(view.low) ? view.low : null, hi = Number.isFinite(view.high) ? view.high : null;
  const all = [...vals, ...[lo, hi].filter((n) => n !== null)];
  const mn = Math.min(...all), mx = Math.max(...all);
  const pad = (mx - mn || 1) * 0.18;
  const a = mn - pad, b = mx + pad;
  const pos = (v) => `${(((v - a) / (b - a)) * 100).toFixed(1)}%`;
  const rib = h("div", { class: "rib", "aria-hidden": "true" }, h("i"));
  if (lo !== null || hi !== null) {
    const u = h("u");
    const l = lo === null ? 0 : ((lo - a) / (b - a)) * 100, r = hi === null ? 100 : ((hi - a) / (b - a)) * 100;
    u.style.left = `${l.toFixed(1)}%`;
    u.style.width = `${Math.max(1, r - l).toFixed(1)}%`;
    rib.append(u);
  }
  view.points.forEach((p, i) => {
    const last = i === view.points.length - 1;
    const s = h("s", { class: last ? `last ${p.status === "in" ? "" : p.status === "none" ? "n" : "o"}`.trim() : "" });
    s.style.left = pos(p.value);
    rib.append(s);
  });
  return rib;
}

// Sayfa basligi: { crumb?, title, sub?, tag?, actions? }
export function pageHeader({ crumb, title, sub, tag, actions }) {
  return h(
    "div",
    {},
    crumb ? h("div", { class: "crumb" }, crumb) : null,
    h(
      "div",
      { class: "top" },
      h("div", {}, h("h1", { text: title }), sub || tag ? h("p", { class: "sub" }, sub ?? "", sub && tag ? " " : "", tag ? h("span", { class: "tag", text: tag }) : null) : null),
      actions && actions.length ? h("div", { class: "actions" }, actions) : null
    )
  );
}

export const link = (href, label, cls = "btn btn-secondary") => h("a", { href, class: cls, text: label });
export const linkBtn = (label, onClick, cls = "btn btn-secondary") => button({ label, onClick, variant: cls.replace("btn btn-", "") });
