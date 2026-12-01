// Ekranlarin ortak parcalari (yalniz gorunum; hesap engine.js / data.js altindadir).
import { h } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { formatMinorPlain, parseMoneyLoose } from "../../../core/money.js";

export const md = (ctx, iso) => (iso ? ctx.i18n.formatDate(iso, { month: "short", day: "numeric" }) : "");
export const wmd = (ctx, iso) => ctx.i18n.formatDate(iso, { weekday: "short", month: "short", day: "numeric" });
export const money = (ctx, minor) => ctx.i18n.formatCurrency(minor);
export const readMoney = (value) => parseMoneyLoose(value);
export const plainMoney = (minor) => formatMinorPlain(minor);
export const isDemo = (ctx) => ctx.config.mode === "demo";

export function hello(title, desc) {
  return h("div", { class: "hello" }, h("h1", { text: title }), desc ? h("p", { class: "desc", text: desc }) : null);
}
export const disclaimerNote = (ctx) => h("p", { class: "note", id: "disclaimer" }, icon("shield", { size: 14 }), " ", ctx.i18n.t("disclaimer"));

/** Baş harf rozeti: renk satici anahtarindan (6 renk sinifi). */
export function badge(key, name) {
  let n = 0;
  for (const ch of String(key)) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
  return h("span", { class: `sf-badge h${n % 6}`, "aria-hidden": "true", text: (String(name).trim()[0] || "?").toUpperCase() });
}

/** Etsy'ye giden tek dugme (demo): kural 18, hedef yalniz config.etsyUrl. */
export function etsyButton(ctx, cls = "btn primary", label) {
  return h("a", { class: cls, href: ctx.config.etsyUrl, target: "_blank", rel: "noopener noreferrer", "data-etsy": "1" }, icon("sparkle"), h("span", { text: label || ctx.i18n.t("demo.get") }));
}

export function emptyState(iconName, title, text, action) {
  return h("div", { class: "empty" }, h("span", { class: "chipico" }, icon(iconName)), h("span", {}, h("b", { text: title }), text), action ?? null);
}

export const freqUnit = (ctx, interval) => ctx.i18n.t(`unit.${interval}`);

/** CSV hucresi guvenligi: =,+,-,@ ile baslayan metnin onune ' konur (formul enjeksiyonu). */
export function csvEscape(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
