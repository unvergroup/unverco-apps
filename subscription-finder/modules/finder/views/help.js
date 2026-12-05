// Yardim (kural 32: alici ne aldigini ve uygulamanin nasil calistigini tam bilir; sonuc vaadi yok, "helps you find" dili).
// Soru-cevap penceresi; baslangic ekranindan, sonuc ekranindan ve Ayarlar'dan acilir (ctx.openHelp, app.js; dongusel import yok). Dugme / ekran adlari metne gomulmez:
// ekrandaki etiketler ({import} {decisions} {backup} {check} ...) dilin kendi anahtarlarindan gelir.
// Telefonda ac karti: derleme aninda uretilen QR (qr-web.js, scripts/qr-uret.py) + kisa adres (config.shortUrl). Calisma zamaninda kutuphane yok.
// Demo derlemesinde QR ve telefon sorusu gosterilmez (tam surumun adresi demoda verilmez).
import { h, btn, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { LANGS, LANG_NAMES } from "../../../core/i18n.js";
import { QR_WEB_MODULES, QR_WEB_PATH } from "../qr-web.js";
import { openHowTo } from "./import.js";
import { isDemo } from "./common.js";

const NS = "http://www.w3.org/2000/svg";
const STEPS = 7;
const DECISIONS = ["keep", "review", "cancel"];

/** Telefonda acma QR'i gosterilir mi (tam surumde ve kisa adres tanimliysa). */
export const showsPhone = (ctx) => !isDemo(ctx) && Boolean(ctx.config.shortUrl);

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
      h("p", { class: "muted small" }, `${t("phone.type")}${t("punct.colon")}`, h("span", { class: "qraddr", id: `${idp}-addr`, translate: "no", text: ctx.config.shortUrl })),
      h("p", { class: "muted small", text: t("phone.note") })));
}

/** Dilin listesi: tur "disjunction" -> "Keep, Review or Cancel"; "conjunction" -> "A, B and C". Eski tarayicida list.sep. */
function listOf(i18n, names, type) {
  try { return new Intl.ListFormat(i18n.lang, { type }).format(names); } catch { return names.join(i18n.t("list.sep")); }
}

/** Yardim penceresi. Ilk soru acik gelir; her soru <details> (klavye ve ekran okuyucu ile acilir). */
export function openHelp(ctx, section = "") {
  const { t } = ctx.i18n;
  document.getElementById("help-dlg")?.remove();
  const d = openDialog({ title: t("help.title"), id: "help-dlg", sheet: true, closeLabel: t("common.close") });
  const qa = (k, open, ...answer) => h("details", { class: "qa", id: `help-${k}`, open },
    h("summary", {}, h("span", { text: t(`help.${k}.q`) }), icon("down", { size: 18 })),
    h("div", { class: "qa-a" }, ...answer));
  const labels = {
    import: t("nav.import"), upcoming: t("nav.upcoming"), report: t("nav.report"), share: t("hero.share"), notSub: t("detail.notSub"),
    decisions: listOf(ctx.i18n, DECISIONS.map((x) => t(`dec.${x}`)), "disjunction"),
  };
  const steps = h("ol", { class: "steps", id: "help-steps" }, Array.from({ length: STEPS }, (_, i) => h("li", { text: t(`help.how.s${i + 1}`, labels) })));
  const langs = listOf(ctx.i18n, LANGS.map((l) => LANG_NAMES[l]), "conjunction");
  d.body.append(
    h("p", { class: "muted", id: "help-intro", text: t("help.intro") }),
    qa("how", true, steps),
    qa("get", false, h("p", { text: t("help.get.a") }), h("p", {}, `${t("help.get.langs")}${t("punct.colon")}`, h("span", { id: "help-langs", text: langs }))),
    qa("limits", false, h("p", { text: t("help.limits.a") })),
    qa("formats", false, h("p", { text: t("help.formats.a") }), h("p", { id: "help-excel", text: t("help.formats.excel") }),
      h("p", {}, btn({ label: t("howto.link"), icon: "info", id: "help-howto", onClick: () => openHowTo(ctx) }))),
    qa("data", false, h("p", { text: t("help.data.a", { check: t("upd.check") }) })),
    qa("backup", false, h("p", { text: t("help.backup.a", { backup: t("set.backup"), restore: t("set.restore") }) })),
    showsPhone(ctx) ? qa("phone", false, h("p", { text: t("help.phone.a") }), phoneCard(ctx, "help-qr")) : null,
    qa("updates", false, h("p", { text: t("help.updates.a", { check: t("upd.check") }) })));
  if (!isDemo(ctx)) {
    // Refund Ready bolumu: "Baslik\nGovde" metinleri; neyi YAPMADIGI listesi aynen.
    const part = (k) => { const [head, ...rest] = t(`help.rr.${k}`).split("\n"); return [h("h4", { text: head }), h("p", { text: rest.join("\n") })]; };
    const rrHead = h("h3", { text: t("help.rr.title"), tabindex: "-1" });
    const rr = h("section", { class: "rr-help", id: "help-rr", "data-rr-section": "1" }, rrHead,
      ["how", "get", "need", "data", "calendar", "codes", "legal", "unmatched"].flatMap(part),
      h("h4", { text: t("help.rr.isNot.title") }), h("ul", { id: "help-rr-isnot" }, [1, 2, 3, 4, 5, 6, 7].map((i) => h("li", { text: t(`help.rr.isNot.${i}`) }))));
    d.body.append(rr);
    // C1 / #38: pencere basa acilir (baslik + Kapat gorunur); bolume yalniz govde kayar (scrollIntoView sayfayi ve pencereyi de kaydiriyordu),
    // odak bolum basligina gider (gorunen ilk oge; gorunmeyen Kapat dugmesinde kalmaz).
    if (section === "rr") queueMicrotask(() => {
      d.body.scrollTop += rr.getBoundingClientRect().top - d.body.getBoundingClientRect().top;
      d.dialog.scrollTop = 0;
      rrHead.focus({ preventScroll: true });
    });
  }
  d.foot.append(btn({ label: t("common.close"), cls: "primary", id: "help-done", onClick: () => d.close() }));
  return d;
}
