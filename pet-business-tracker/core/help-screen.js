// Yardim ekrani (kural 32: alici ne aldigini ve uygulamanin nasil calistigini tam bilir; sonuc vaadi yok). Soru-cevap; #/help.
// Konular: nasil calisir, ne alirsin, ne yapmaz, neye ihtiyacin var, veri nerede, telefonda ac (QR), guncelleme.
// ctx: { i18n, config }. Kullanici verisi yok; metinler yalniz locales/<dil>.js'ten gelir.
import { h } from "./ui.js";
import { phoneCard, showsPhone } from "./phone-card.js";

const STEPS = 6;

export function renderHelp(container, ctx) {
  const { t } = ctx.i18n;
  const qa = (k, open, ...answer) => h("details", { class: "qa", id: `help-${k}`, open },
    h("summary", {}, h("span", { text: t(`help.${k}.q`) })),
    h("div", { class: "qa-a" }, ...answer));
  const steps = h("ol", { class: "steps" }, Array.from({ length: STEPS }, (_, i) => h("li", { text: t(`help.how.s${i + 1}`) })));
  const params = { backup: t("unvercopbt.backup.download"), restore: t("settings.restore"), check: t("upd.check") };
  container.replaceChildren(
    h("h2", { text: t("help.title") }),
    h("p", { class: "muted", id: "help-intro", text: t("help.intro") }),
    qa("how", true, steps),
    qa("get", false, h("p", { text: t("help.get.a") })),
    qa("not", false, h("p", { text: t("help.not.a") })),
    qa("need", false, h("p", { text: t("help.need.a") })),
    qa("data", false, h("p", { text: t("help.data.a", params) })),
    showsPhone(ctx) ? qa("phone", false, h("p", { text: t("help.phone.a") }), phoneCard(ctx, "help-qr")) : null,
    qa("updates", false, h("p", { text: t("help.updates.a", params) })),
  );
}
