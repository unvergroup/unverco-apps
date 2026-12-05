// Ekranlarin ortak parcalari (yalniz gorunum; hesap engine.js / data.js altindadir).
import { h } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { formatMinorPlain, parseMoneyLoose } from "../../../core/money.js";

export const md = (ctx, iso) => (iso ? ctx.i18n.formatDate(iso, { month: "short", day: "numeric" }) : "");
// AS8 B7: yillik aboneligin "Last Oct 24 · Next Oct 24" satiri belirsizdi. Yillikta ya da baska yilda olan tarihte yil yazilir.
export const mdSmart = (ctx, iso, interval) => (!iso ? "" : interval === "yearly" || iso.slice(0, 4) !== ctx.today().slice(0, 4) ? ctx.i18n.formatDate(iso, { year: "numeric", month: "short", day: "numeric" }) : md(ctx, iso));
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
  return h("span", { class: `sf-badge h${n % 6}`, "aria-hidden": "true", text: (Array.from(String(name).trim())[0] || "?").toUpperCase() });
}

/** Etsy'ye giden tek dugme (demo): kural 18, hedef yalniz config.etsyUrl. */
export function etsyButton(ctx, cls = "btn primary", label) {
  return h("a", { class: cls, href: ctx.config.etsyUrl, target: "_blank", rel: "noopener noreferrer", "data-etsy": "1" }, icon("sparkle"), h("span", { text: label || ctx.i18n.t("demo.get") }));
}

export function emptyState(iconName, title, text, action) {
  return h("div", { class: "empty" }, h("span", { class: "chipico" }, icon(iconName)), h("span", {}, h("b", { text: title }), text), action ?? null);
}

export const freqUnit = (ctx, interval) => ctx.i18n.t(`unit.${interval}`);
// Sayi ile yanindaki sozcuk ayni satirda kalir (gorsel denetim 2 Ara 2026: "dentro de 11 / días", "NÄCHSTE 30 / TAGE",
// "· 0 incoming / skipped"): rakama bitisik duz bosluk bolunmez bosluga (U+00A0) cevrilir. Metnin kendisi degismez.
// Tutar ile hemen yanindaki sozcuk ("$59.99 a", "yılda ₺540,00") bolunmez bosluga baglanir; geri kalan bosluklar kirilabilir kalir.
export const glueAround = (s, amount) => {
  const str = String(s ?? ""), i = amount ? str.indexOf(amount) : -1;
  if (i < 0) return str;
  const j = i + amount.length;
  return str.slice(0, i).replace(/ $/, "\u00a0") + amount + str.slice(j).replace(/^ /, "\u00a0");
};
// Kart yillik satiri: tutar kendi icinde butun (para birimi bitisik), yanindaki sozcuk grubu ("par an", "a year") kendi icinde butun;
// ikisi arasindaki TEK bosluk kirilabilir: dar kartta "185,88 $US" / "par an" iki satira iner, sutun daralir (gorsel son kontrol).
export const yearLine = (s, amount) => {
  const str = String(s ?? ""), i = amount ? str.indexOf(amount) : -1;
  if (i < 0) return str;
  const glue = (x) => x.trim().replace(/ /g, "\u00a0");
  const b = str.slice(0, i), a = str.slice(i + amount.length);
  return glue(b) + (/ $/.test(b) ? " " : "") + amount + (/^ /.test(a) ? " " : "") + glue(a);
};
export const glueNum = (s) => String(s ?? "").replace(/(\d) (?=\S)/g, "$1\u00a0").replace(/(\S) (?=\d)/g, "$1\u00a0");

/** CSV hucresi guvenligi: =,+,-,@ ile baslayan metnin onune ' konur (formul enjeksiyonu). Ayrac ("," ya da ";"), tirnak ya da satir sonu iceren hucre tirnaklanir (virgullu ondalik ";" ayracta tirnaksiz kalir). */
export function csvEscape(v, delimiter = ",") {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v);
  let s = String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /["\r\n]/.test(s) || s.includes(delimiter) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
