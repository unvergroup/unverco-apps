// Ekranlarin ortak parcalari (yalniz gorunum; hesap logic/ altindadir).
import { h } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { PRESET_ENVELOPES } from "../logic/schema.js";
import { formatMinorPlain, moneyDigits, parseMoneyLoose } from "../../../core/money.js";
import { decimalFor, localizeNumber } from "../../../core/number-input.js";

export const envIdOf = (e) => e.presetId || e.id;
export function envName(ctx, e) {
  if (!e) return ctx.i18n.t("env.uncategorized");
  if (e.presetId && !e.name) { const p = PRESET_ENVELOPES.find((x) => x.id === e.presetId); return p ? ctx.i18n.t(p.key) : e.presetId; }
  return e.name;
}
export const findEnv = (state, id) => state.envelopes.find((e) => envIdOf(e) === id);
export const envIcon = (state, id) => findEnv(state, id)?.icon || "tag";

export const md = (ctx, iso) => ctx.i18n.formatDate(iso, { month: "short", day: "numeric" });
export const wmd = (ctx, iso) => ctx.i18n.formatDate(iso, { weekday: "short", month: "short", day: "numeric" });
export const money = (ctx, minor) => ctx.i18n.formatCurrency(minor);

export function dateChip(ctx, iso) {
  return h("span", { class: "date", "aria-hidden": "true" }, h("small", { text: ctx.i18n.formatDate(iso, { month: "short" }) }), h("b", { class: "num", text: String(Number(iso.slice(8, 10))) }));
}

/** Ekran basligi: baslik, (istege bagli) tarih/donem satiri ve ekranin ne ise yaradigini anlatan TEK satirlik sade aciklama. */
export function hello(title, sub, desc) {
  return h("div", { class: "hello" }, h("h1", { text: title }), sub ? h("p", { text: sub }) : null, desc ? h("p", { class: "desc", text: desc }) : null);
}

/** Bir aylik "YYYY-MM" -> "September 2027" (yerel). */
export const monthName = (ctx, ym) => ctx.i18n.formatDate(`${ym}-01`, { month: "long", year: "numeric" });

export const disclaimerNote = (ctx) => h("p", { class: "note", id: "disclaimer" }, icon("shield", { size: 14 }), " ", ctx.i18n.t("disclaimer"));

/** Para alani okuma: yalniz core/money.js. Bos/0 -> NaN ya da 0. */
export const readMoney = (value, opts) => parseMoneyLoose(value, opts);
// Form alani degeri: arayuz yerel ayarinin ondalik ayraciyla ("12.50" en, "12,50" de/fr/es/tr). parseMoneyLoose ikisini de okur.
let fieldDecimal = ".";
export const setFieldDecimal = (locale) => { fieldDecimal = decimalFor(locale); };
export const plainMoney = (minor) => (moneyDigits() === 2 ? localizeNumber(formatMinorPlain(minor), fieldDecimal) : formatMinorPlain(minor));

export function emptyState(iconName, title, text, action) {
  return h("div", { class: "empty" }, h("span", { class: "chipico" }, icon(iconName)), h("span", {}, h("b", { text: title }), text), action ?? null);
}

/** Halka bar genisligi: CSP'ye uygun (CSSOM). */
export function bar(pct, cls = "", barCls = "bar") {
  const i = h("i", { class: cls });
  i.style.width = `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
  return h("div", { class: barCls }, i);
}
