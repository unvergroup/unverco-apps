// Yardim ekrani (#/help; kural 32: alici ne aldigini ve uygulamanin nasil calistigini tam bilir; sonuc vaadi yok). Soru-cevap, 6 dilde.
// Telefonda ac karti: derleme aninda uretilen QR (qr-web.js, scripts/qr-uret.py) + kisa adres (config.shortUrl). Calisma zamaninda kutuphane yok.
import { button, h } from "../../../core/ui.js";
import { QR_WEB_MODULES, QR_WEB_PATH } from "../qr-web.js";

const NS = "http://www.w3.org/2000/svg";
const STEPS = 6;

/** Telefonda acma QR'i gosterilir mi (kisa adres tanimliysa). */
export const showsPhone = (ctx) => Boolean(ctx.config.shortUrl);

/** Beyaz zeminli, siyah modullu QR (koyu temada da okunur). */
export function qrSvg(label) {
  const n = QR_WEB_MODULES;
  const svg = document.createElementNS(NS, "svg");
  for (const [k, v] of [["viewBox", `0 0 ${n} ${n}`], ["shape-rendering", "crispEdges"], ["role", "img"], ["aria-label", label], ["class", "qr"]]) svg.setAttribute(k, v);
  const bg = document.createElementNS(NS, "rect");
  bg.setAttribute("width", String(n));
  bg.setAttribute("height", String(n));
  bg.setAttribute("fill", "#ffffff");
  const dots = document.createElementNS(NS, "path");
  dots.setAttribute("fill", "#000000");
  dots.setAttribute("d", QR_WEB_PATH);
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
      h("p", { class: "muted small" }, `${t("phone.type")} `, h("span", { class: "qraddr", id: `${idp}-addr`, translate: "no", text: ctx.config.shortUrl })),
      h("p", { class: "muted small", text: t("phone.note") })));
}

/** Yardim ekranini cizer. Ilk soru acik gelir; her soru <details> (klavye ve ekran okuyucu ile acilir). */
export function renderHelp(container, ctx) {
  const { t } = ctx.i18n;
  const params = { check: t("upd.check"), backup: t("repairs.backup.download"), restore: t("settings.restore") };
  const qa = (k, open, ...answer) => h("details", { class: "qa", id: `help-${k}`, open },
    h("summary", { text: t(`help.${k}.q`, params) }),
    h("div", { class: "qa-a" }, ...answer));
  const steps = h("ol", { class: "steps" }, Array.from({ length: STEPS }, (_, i) => h("li", { text: t(`help.how.s${i + 1}`) })));
  container.replaceChildren(
    h("h2", { id: "help-title", text: t("help.title") }),
    h("p", { class: "muted", id: "help-intro", text: t("help.intro") }),
    qa("how", true, steps),
    qa("get", false, h("p", { text: t("help.get.a") })),
    qa("needs", false, h("p", { text: t("help.needs.a") })),
    qa("data", false, h("p", { text: t("help.data.a", params) })),
    showsPhone(ctx) ? qa("phone", false, h("p", { text: t("help.phone.a") }), phoneCard(ctx, "help-qr")) : null,
    qa("print", false, h("p", { text: t("help.print.a") })),
    qa("updates", false, h("p", { text: t("help.updates.a") })),
    qa("limits", false, h("p", { text: t("help.limits.a") })),
    h("div", { class: "row" }, button({ id: "help-done", label: t("help.close"), onClick: () => ctx.navigate("") })));
}
