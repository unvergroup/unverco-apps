// Yardim ekrani (kural 32: alici ne aldigini, uygulamanin nasil calistigini, neyi yapmadigini, neye ihtiyaci oldugunu ve verisinin nerede durdugunu tam bilir; sonuc vaadi yok).
// Bes bolum, her biri bir kart: nasil calisir / ne alirsin / ne yapmaz / neye ihtiyacin var / veri nerede. Metinler locales/<dil>.js (help.*), 7 dilde.
// Start here PDF (scripts/start-here.html) ve Etsy ilani ayni cumleleri soyler. Kullanici verisi yok; yalniz metin dugumu.
import { h, put } from "./ui.js";
import { phoneCard, showsPhone } from "./phone-card.js";

// [bolum, adim sayisi, sirali liste mi]
export const HELP_SECTIONS = Object.freeze([["how", 5, true], ["get", 4, false], ["not", 5, false], ["need", 3, false], ["data", 4, false]]);

export function renderHelp(container, ctx) {
  const { t } = ctx.i18n;
  // Dugme adlari metne gomulmez: uygulamadaki dugmelerle birebir ayni sozcukler (nav.settings, bk.backup.download, upd.check)
  const params = { settings: t("nav.settings"), backup: t("bk.backup.download"), check: t("upd.check") };
  const cards = HELP_SECTIONS.map(([key, n, ordered]) =>
    h("section", { class: "card stack help-card", id: `help-${key}`, "aria-labelledby": `help-${key}-t` },
      h("h3", { id: `help-${key}-t`, text: t(`help.${key}.title`) }),
      h(ordered ? "ol" : "ul", { class: "help-list" }, Array.from({ length: n }, (_, i) => h("li", { text: t(`help.${key}.s${i + 1}`, params) })))));
  put(container,
    h("h2", { text: t("help.title") }),
    h("p", { class: "muted", id: "help-intro", text: t("help.intro") }),
    ...cards,
    showsPhone(ctx) ? h("section", { class: "card stack", id: "help-phone", "aria-labelledby": "help-phone-t" }, h("h3", { id: "help-phone-t", text: t("phone.title") }), phoneCard(ctx, "help-qr")) : null);
}
