// Yardim (kural 32: alici ne aldigini ve uygulamanin nasil calistigini tam bilir; sonuc vaadi yok). Soru-cevap; Ayarlar'dan ve ana ekrandan acilir.
// Telefonda ac karti: derleme aninda uretilen QR (qr-web.js, scripts/qr-uret.py) + kisa adres (config.shortUrl). Calisma zamaninda kutuphane yok.
// Demo derlemesinde QR ve telefon sorusu gosterilmez (tam surumun adresi demoda verilmez).
import { h, btn, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { STATUSES } from "../logic/constants.js";
import { QR_WEB_MODULES, QR_WEB_PATH } from "../qr-web.js";

const NS = "http://www.w3.org/2000/svg";
const STEPS = 6;

/** Telefonda acma QR'i gosterilir mi (tam surumde ve kisa adres tanimliysa). */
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

/** Durum adlari dilin "ya da" listesiyle: "Good, Fair, Damaged, Missing or N/A". */
function statusList(i18n) {
  const names = STATUSES.map((s) => i18n.t(`status.${s}`));
  try { return new Intl.ListFormat(i18n.lang, { type: "disjunction" }).format(names); } catch { return names.join(i18n.t("list.sep")); }
}

/** Yardim penceresi. Ilk soru acik gelir; her soru <details> (klavye ve ekran okuyucu ile acilir). */
export function openHelp(ctx) {
  const { t } = ctx.i18n;
  document.getElementById("help-dlg")?.remove();
  const d = openDialog({ title: t("help.title"), id: "help-dlg", sheet: true, closeLabel: t("common.close") });
  const qa = (k, open, ...answer) => h("details", { class: "qa", id: `help-${k}`, open },
    h("summary", {}, h("span", { text: t(`help.${k}.q`, { check: t("upd.check") }) }), icon("down", { size: 18, cls: "i qa-chev" })),
    h("div", { class: "qa-a" }, ...answer));
  const steps = h("ol", { class: "steps" }, Array.from({ length: STEPS }, (_, i) => h("li", { text: t(`help.how.s${i + 1}`, { statuses: statusList(ctx.i18n) }) })));
  d.body.append(
    h("p", { class: "muted", id: "help-intro", text: t("help.intro") }),
    qa("how", true, steps),
    qa("compare", false, h("p", { text: t("help.compare.a") })),
    qa("data", false, h("p", { text: t("help.data.a", { backup: t("set.backup"), restore: t("set.restore") }) })),
    showsPhone(ctx) ? qa("phone", false, h("p", { text: t("help.phone.a") }), phoneCard(ctx, "help-qr")) : null,
    qa("updates", false, h("p", { text: t("help.updates.a") })),
    qa("limits", false, h("p", { text: t("help.limits.a") })));
  d.foot.append(btn({ label: t("common.close"), id: "help-done", onClick: () => d.close() }));
  return d;
}
