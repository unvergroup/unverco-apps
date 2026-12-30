// Yardim ekrani (kural 32: alici ne aldigini ve uygulamanin nasil calistigini tam bilir; sonuc vaadi yok). #/help; baslik dugmesinden ve Ayarlar'dan acilir.
// Telefonda ac karti (QR + kisa adres): QR derleme aninda uretilir (qr-web.js, scripts/qr-uret.py); calisma zamaninda kutuphane yok. Ayarlar'da da ayni kart var.
import { h } from "../../../core/ui.js";
import { QR_WEB_MODULES, QR_WEB_PATH } from "../qr-web.js";

const NS = "http://www.w3.org/2000/svg";
const STEPS = 5;

/** Telefonda acma QR'i gosterilir mi (kisa adres tanimliysa). */
export const showsPhone = (ctx) => Boolean(ctx.config.shortUrl);

/** Beyaz zeminli, siyah modullu QR (koyu temada da okunur). */
export function qrSvg(label) {
  const n = QR_WEB_MODULES;
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of [["viewBox", `0 0 ${n} ${n}`], ["shape-rendering", "crispEdges"], ["role", "img"], ["aria-label", label], ["class", "qr"]]) svg.setAttribute(k, v);
  const bg = document.createElementNS(NS, "rect");
  bg.setAttribute("width", String(n)); bg.setAttribute("height", String(n)); bg.setAttribute("fill", "#ffffff");
  const dots = document.createElementNS(NS, "path");
  dots.setAttribute("fill", "#000000"); dots.setAttribute("d", QR_WEB_PATH);
  svg.append(bg, dots);
  return svg;
}

/** QR + tara cumlesi + kisa adres + not. idp: ayni ekranda iki kart olabilir (Ayarlar ve Yardim), kimlikler ayri. */
export function phoneCard(ctx, idp = "qr") {
  const { t } = ctx.i18n;
  return h("div", { class: "qrcard", id: `${idp}-card` },
    h("div", { class: "qrbox" }, qrSvg(t("phone.alt"))),
    h("div", { class: "qrtext" },
      h("p", { class: "qrscan", text: t("phone.scan") }),
      h("p", { class: "muted" }, `${t("phone.type")} `, h("span", { class: "qraddr", id: `${idp}-addr`, translate: "no", text: ctx.config.shortUrl })),
      h("p", { class: "muted", text: t("phone.note") })));
}

export async function mountHelp(ctx, root) {
  const { t } = ctx.i18n;
  const qa = (k, open, ...answer) => h("details", { class: "qa", id: `help-${k}`, open },
    h("summary", {}, h("span", { text: t(`help.${k}.q`, { check: t("upd.check") }) })),
    h("div", { class: "qa-a stack" }, ...answer));
  const steps = h("ol", { class: "steps" }, Array.from({ length: STEPS }, (_, i) => h("li", { text: t(`help.how.s${i + 1}`) })));
  root.replaceChildren(
    h("h2", { text: t("help.title") }),
    h("p", { class: "muted", id: "help-intro", text: t("help.intro") }),
    h("div", { class: "card stack", id: "help-card" },
      qa("how", true, steps),
      qa("get", false, h("p", { text: t("help.get.a") })),
      qa("need", false, h("p", { text: t("help.need.a", { check: t("upd.check") }) })),
      qa("data", false, h("p", { text: t("help.data.a", { backup: t("backup.download"), restore: t("settings.restore") }) })),
      showsPhone(ctx) ? qa("phone", false, h("p", { text: t("help.phone.a") }), phoneCard(ctx, "help-qr")) : null,
      qa("consign", false, h("p", { text: t("help.consign.a") })),
      qa("bins", false, h("p", { text: t("help.bins.a") })),
      qa("compare", false, h("p", { text: t("help.compare.a") })),
      qa("years", false, h("p", { text: t("help.years.a") })),
      qa("updates", false, h("p", { text: t("help.updates.a") })),
      qa("limits", false, h("p", { text: t("help.limits.a") })),
      h("p", { class: "muted", id: "help-disclaimer", text: t("disclaimer.tax") })));
}
