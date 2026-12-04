// Yardim ekrani (kural 32: alici ne aldigini ve uygulamanin nasil calistigini tam bilir; sonuc vaadi yok). Soru-cevap, <details>.
// Telefonda ac karti: derleme aninda uretilen QR (modules/tester/qr-web.js, scripts/qr-uret.py) + kisa adres (config.shortUrl). Calisma zamaninda kutuphane yok.
import { h, setChildren } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { QR_WEB_MODULES, QR_WEB_PATH } from "../qr-web.js";
import { honestyNote } from "./common.js";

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
  const { t } = ctx;
  return h("div", { class: "qrcard", id: `${idp}-card` },
    h("div", { class: "qrbox" }, qrSvg(t("phone.alt"))),
    h("div", { class: "qrtext" },
      h("p", { class: "qrscan", text: t("phone.scan") }),
      h("p", { class: "muted small" }, `${t("phone.type")} `, h("span", { class: "qraddr", id: `${idp}-addr`, translate: "no", text: ctx.config.shortUrl })),
      h("p", { class: "muted small", text: t("phone.note") })));
}

export async function mountHelp(ctx, root) {
  const { t } = ctx;
  const qa = (k, open, ...answer) => h("details", { class: "qa card", id: `help-${k}`, open },
    h("summary", {}, h("span", { text: t(`help.${k}.q`, { check: t("upd.check") }) }), icon("down", { size: 18, cls: "qa-chev" })),
    h("div", { class: "qa-a" }, ...answer));
  const steps = h("ol", { class: "help-steps" }, Array.from({ length: STEPS }, (_, i) => h("li", { text: t(`help.how.s${i + 1}`) })));
  const p = (key, params) => h("p", { text: t(key, params) });
  setChildren(root,
    h("h1", { text: t("help.title") }),
    h("p", { class: "lead", id: "help-intro", text: t("help.intro") }),
    qa("how", true, steps),
    qa("gets", false, p("help.gets.a")),
    qa("needs", false, p("help.needs.a")),
    qa("verdict", false, p("help.verdict.a", { ship: t("verdict.ship"), dontship: t("verdict.dontship"), incomplete: t("verdict.incomplete") })),
    qa("limits", false, p("help.limits.a")),
    qa("cost", false, p("help.cost.a")),
    qa("data", false, p("help.data.a", { export: t("settings.export"), delete: t("settings.deleteAll"), note: t("settings.exportNote") })),
    showsPhone(ctx) ? qa("phone", false, p("help.phone.a"), phoneCard(ctx, "help-qr")) : null,
    qa("updates", false, p("help.updates.a")),
    honestyNote(t));
}
