// "Telefonda ac" karti: derleme aninda uretilen QR (modules/bakery/qr-web.js, scripts/qr-uret.py) + kisa adres (config.shortUrl).
// Calisma zamaninda QR kutuphanesi yok; adres TEK kaynaktan gelir (config.js). Kullanici verisi yok, ag istegi yok.
import { h } from "./ui.js";
import { QR_WEB_MODULES, QR_WEB_PATH } from "../modules/bakery/qr-web.js";

const NS = "http://www.w3.org/2000/svg";

/** Telefonda acma karti gosterilir mi (tam surumde ve kisa adres tanimliysa). */
export const showsPhone = (ctx) => ctx.config.mode !== "demo" && Boolean(ctx.config.shortUrl);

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
      h("p", { class: "muted small" }, `${t("phone.type")} `, h("span", { class: "qraddr", id: `${idp}-addr`, translate: "no", text: ctx.config.shortUrl })),
      h("p", { class: "muted small", text: t("phone.note") })));
}
