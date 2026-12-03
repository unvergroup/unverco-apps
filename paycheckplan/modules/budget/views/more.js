// More (telefon alt menusu): Budget (zarflar), Activity, Print, Settings. Masaustunde ayni ekran yan menudeki baglantilarin kisa yoludur.
import { h } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { disclaimerNote, hello } from "./common.js";
import { openHelp } from "./help.js";

const ITEMS = [
  { id: "budget", href: "#/budget", icon: "wallet", key: "nav.budget", sub: "more.budgetSub" },
  { id: "activity", href: "#/activity", icon: "activity", key: "nav.activity", sub: "more.activitySub" },
  { id: "print", href: "#/print/plan", icon: "printer", key: "nav.print", sub: "more.printSub" },
  { id: "settings", href: "#/settings", icon: "settings", key: "nav.settings", sub: "more.settingsSub" },
];

export async function mountMore(ctx, root) {
  const { t } = ctx.i18n;
  ctx.setActions();
  root.append(hello(t("nav.more"), null, t("more.desc")),
    h("ul", { class: "morelist", id: "more-list" }, ITEMS.map((it) => h("li", {},
      h("a", { class: "moreitem glass", href: it.href, id: `more-${it.id}` },
        h("span", { class: `chipico m-${it.id}` }, icon(it.icon)),
        h("span", { class: "tx" }, h("b", { text: t(it.key) }), h("small", { text: t(it.sub) })),
        icon("down", { cls: "i chev" })))),
      // Yardim pencere acar (rota degil): dugme olarak
      h("li", {}, h("button", { type: "button", class: "moreitem glass", id: "more-help", on: { click: () => openHelp(ctx) } },
        h("span", { class: "chipico m-help" }, icon("info")),
        h("span", { class: "tx" }, h("b", { text: t("help.title") }), h("small", { text: t("more.helpSub") })),
        icon("down", { cls: "i chev" })))),
    disclaimerNote(ctx));
}
