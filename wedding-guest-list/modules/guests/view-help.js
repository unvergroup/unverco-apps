// Help (rule 32: the buyer knows exactly what the product is and does). Short questions and answers, six languages, no result promises.
// "Open on your phone" card: a QR code made at build time (qr-web.js, scripts/qr-uret.py) plus the short address (config.shortUrl).
// The demo build shows no QR code and no phone question (the full edition's address is not given out in the demo).
import { button, h } from "../../core/ui.js";
import { QR_WEB_MODULES, QR_WEB_PATH } from "./qr-web.js";

const NS = "http://www.w3.org/2000/svg";
const STEPS = 5;
const QUESTIONS = ["how", "get", "need", "data", "phone", "updates", "limits"];

/** Does the build show the "open on your phone" QR card (full edition with a short address)? */
export const showsPhone = (ctx) => ctx.config.mode !== "demo" && Boolean(ctx.config.shortUrl);

/** White square with black modules (readable in the dark theme too). */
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

/** QR + "point your camera" sentence + short address + note. idp keeps ids apart when two cards are on one screen (Settings and Help). */
export function phoneCard(ctx, idp = "qr") {
  const { t } = ctx.i18n;
  return h("div", { class: "qrcard", id: `${idp}-card` },
    h("div", { class: "qrbox" }, qrSvg(t("phone.alt"))),
    h("div", { class: "qrtext" },
      h("p", { class: "qrscan", text: t("phone.scan") }),
      h("p", { class: "muted" }, `${t("phone.type")} `, h("span", { class: "qraddr", id: `${idp}-addr`, translate: "no", text: ctx.config.shortUrl })),
      h("p", { class: "muted", text: t("phone.note") })));
}

/** Help body: every question is a <details> (keyboard and screen reader open it). The first one starts open. */
export function helpBody(ctx) {
  const { t } = ctx.i18n;
  const qa = (k, open, ...answer) => h("details", { class: "qa", id: `help-${k}`, open },
    h("summary", { text: t(`help.${k}.q`, { check: t("upd.check") }) }),
    h("div", { class: "qa-a" }, ...answer));
  const steps = h("ol", { class: "steps" }, Array.from({ length: STEPS }, (_, i) => h("li", { text: t(`help.how.s${i + 1}`) })));
  const text = (k) => h("p", { text: t(`help.${k}.a`, { backup: t("settings.backup"), restore: t("settings.restore") }) });
  return [
    h("p", { class: "muted", id: "help-intro", text: t("help.intro") }),
    ...QUESTIONS.filter((k) => k !== "phone" || showsPhone(ctx)).map((k) => {
      if (k === "how") return qa(k, true, steps);
      if (k === "phone") return qa(k, false, text(k), phoneCard(ctx, "help-qr"));
      return qa(k, false, text(k));
    }),
  ];
}

/** The same Help as a stand-alone screen (opened from Settings and from the start card). back() returns to where it came from. */
export function renderHelp(container, ctx, back) {
  const { t } = ctx.i18n;
  const title = h("h2", { tabindex: "-1", text: t("help.title") });
  container.replaceChildren(
    h("div", { class: "row" }, button({ label: t("guests.fixed.back"), variant: "ghost", onClick: back })),
    title,
    h("div", { class: "card stack help-screen" }, ...helpBody(ctx)));
  title.focus();
}

/** Help in a window (from the start card of the Guests view, where there is no "back" screen). */
export function openHelpDialog(ctx) {
  const { t } = ctx.i18n;
  document.getElementById("help-dlg")?.remove();
  const titleId = "help-dlg-title";
  const close = button({ label: t("common.close"), variant: "primary", onClick: () => dlg.close() });
  close.id = "help-done";
  const dlg = h("dialog", { class: "dialog dialog-help", id: "help-dlg", "aria-labelledby": titleId },
    h("h2", { id: titleId, text: t("help.title") }),
    h("div", { class: "stack help-screen" }, ...helpBody(ctx)),
    h("div", { class: "dialog-actions" }, close));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}
