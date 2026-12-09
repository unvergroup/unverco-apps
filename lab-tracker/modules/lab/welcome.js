// Welcome (ilk acilis): 3 adim; "Start with sample data" ve "Start empty".
import { LANGS, LANG_NAMES } from "../../core/i18n.js";
import { button, h, select } from "../../core/ui.js";

export function renderWelcome(container, ctx, { startSample, startEmpty }) {
  const { t } = ctx.i18n;
  container.replaceChildren(
    h(
      "div",
      { class: "welcome" },
      h("img", { class: "logo", src: "brand/unverco-logo-altin.svg", alt: "UNVERCO" }),
      h("div", { class: "langrow" }, select({ id: "welcome-lang", label: t("settings.language"), value: ctx.settings.lang, options: LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] })), onChange: (v) => ctx.updateSettings({ ...ctx.settings, lang: v }) }).element),
      h("h1", { text: t("welcome.title") }),
      h("p", { class: "sub", text: t("welcome.sub") }),
      h("ol", {}, ["1", "2", "3"].map((n) => h("li", {}, h("b", { text: t(`welcome.step${n}.title`) }), h("span", { class: "muted", text: t(`welcome.step${n}.text`) })))),
      h("div", { class: "actions" }, button({ label: t("welcome.sample"), variant: "primary", onClick: startSample }), button({ label: t("welcome.empty"), onClick: startEmpty })),
      h("p", { class: "note", text: t("welcome.privacy") }),
      h("p", { class: "note", id: "storage-honest", text: t("storage.honest") })
    )
  );
}
