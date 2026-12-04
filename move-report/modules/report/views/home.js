// Ana ekran: mulkler ve raporlari. Bos durumda buyuk karsilama + ornek veri dugmesi.
import { glueNum, keepTogether, tn, tpair } from "../logic/plural.js";
import { h, btn, field } from "../../../core/ui.js";
import { LANGS, LANG_NAMES } from "../../../core/i18n.js";
import { icon } from "../../../core/icons.js";
import { reportProgress } from "../logic/model.js";
import { pickPair } from "../logic/compare.js";
import { formatReportDate } from "../logic/dates.js";
import { deleteProperty } from "../logic/actions.js";
import { empty, hello, ring, typeBadge } from "./common.js";
import { openPropertyDialog } from "./dialogs.js";
import { openHelp } from "./help.js";

export async function mountHome(ctx, root, { state }) {
  const { t } = ctx.i18n;
  const helpBtn = () => btn({ label: t("help.open"), cls: "ghost", icon: "info", id: "home-help", onClick: () => openHelp(ctx) });
  ctx.setActions();
  const { properties, reports } = state;
  if (!ctx.photos.available) root.append(h("p", { class: "banner-card warn", id: "photos-off", role: "status" }, icon("cameraoff", { size: 18 }), h("span", { text: t("photo.unavailableBanner") })));
  if (ctx.config.mode === "demo") root.append(h("p", { class: "banner-card info", id: "demo-banner", role: "status" }, icon("info", { size: 18 }), h("span", { text: t("demo.banner") })));

  if (!properties.length) {
    root.append(hello(t("home.title"), t("home.sub")));
    root.append(h("section", { class: "welcome glass" },
      h("div", { class: "welcome-art", "aria-hidden": "true" }, icon("house", { size: 56 })),
      h("h2", { text: t("home.emptyTitle") }), h("p", { text: t("home.emptyText") }),
      h("div", { class: "empty-actions" },
        btn({ label: t("home.addFirst"), cls: "primary", icon: "plus", id: "add-property", onClick: async () => { if (await openPropertyDialog(ctx)) ctx.refresh(); } }),
        btn({ label: t("home.loadSample"), cls: "ghost", icon: "sparkles", id: "load-sample", onClick: () => ctx.loadSample() }),
        helpBtn()),
      h("p", { class: "muted small", text: t("home.sampleHint") }),
      langPick(ctx)));
    root.append(h("div", { class: "features" }, [["camera", "home.f1"], ["pen", "home.f2"], ["compare", "home.f3"], ["printer", "home.f4"]].map(([ic, k]) => h("div", { class: "feature glass" }, icon(ic, { size: 22 }), h("b", { text: t(`${k}.t`) }), h("span", { text: t(`${k}.d`) })))));
    return;
  }

  root.append(hello(t("home.title"), t("home.subFull"), h("div", { class: "hello-actions" }, helpBtn(),
    btn({ label: t("home.addProperty"), cls: "primary", icon: "plus", id: "add-property", onClick: async () => { if (await openPropertyDialog(ctx)) ctx.refresh(); } }))));
  const list = h("div", { class: "proplist" });
  for (const p of properties) {
    const mine = reports.filter((r) => r.propertyId === p.id);
    const pair = pickPair(mine);
    const rows = mine.length ? mine.map((r) => {
      const pr = reportProgress(r);
      return h("a", { class: "reportrow", href: `#/report/${r.id}`, id: `report-${r.id}` },
        ring(pr.pct, { i18n: ctx.i18n, size: 46, stroke: 5 }),
        h("div", { class: "rr-main" }, h("div", { class: "rr-top" }, typeBadge(t, r.type), h("b", { text: formatReportDate(r.date, ctx.i18n.locale) })), h("span", { class: "muted", text: glueNum(t("home.rowMeta", { done: pr.done, total: pr.total, rooms: tn(ctx.i18n, "count.room", pr.rooms) })).replaceAll(" · ", "\u00A0· ") + (pr.issues ? `\u00A0· ${tpair(ctx.i18n, "print.issue1", "print.issuesN", pr.issues)}` : "") })),
        icon("right", { size: 18 }));
    }) : [h("p", { class: "muted", text: t("home.noReports") })];
    list.append(h("article", { class: "propcard glass", id: `prop-${p.id}` },
      h("header", {}, h("div", { class: "pc-icon", "aria-hidden": "true" }, icon("building", { size: 22 })),
        h("div", { class: "pc-title" }, h("h2", { text: glueNum(p.name) }), h("p", { class: "muted", text: [glueNum(p.address ?? ""), p.unit ? keepTogether(t("home.unit", { unit: p.unit })) : ""].filter(Boolean).join("\u00A0· ") || t("home.noAddress") })),
        h("div", { class: "pc-tools" },
          btn({ icon: "pencil", cls: "iconbtn", ariaLabel: t("home.editProperty"), id: `edit-${p.id}`, onClick: async () => { if (await openPropertyDialog(ctx, p)) ctx.refresh(); } }),
          btn({ icon: "trash", cls: "iconbtn", ariaLabel: t("home.deleteProperty"), id: `del-${p.id}`, onClick: async () => {
            if (await ctx.confirm({ title: t("home.deleteProperty"), message: tn(ctx.i18n, "home.deletePropertyMsg", mine.length, { name: p.name }), confirmLabel: t("common.delete") })) { await deleteProperty(ctx.store, ctx.photos, p.id); ctx.notify(t("home.deleted")); ctx.refresh(); }
          } }))),
      h("div", { class: "reportrows" }, rows),
      h("footer", {}, btn({ label: t("home.newReport"), cls: "primary", icon: "plus", id: `new-report-${p.id}`, onClick: () => ctx.newReport(p.id) }),
        pair ? h("a", { class: "btn ghost", href: `#/compare/${pair.moveIn.id}/${pair.moveOut.id}`, id: `compare-${p.id}` }, icon("compare"), h("span", { text: t("home.compare") })) : null)));
  }
  root.append(list);
}

/** Ilk ekranda dil secici (kural 19): secim diske yazilir; Ayarlar'dan da degistirilir. */
function langPick(ctx) {
  const { t } = ctx.i18n;
  const f = field({ label: t("set.language"), id: "lang-pick", value: ctx.i18n.lang, hint: t("home.langHint"), options: LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] })) });
  f.input.addEventListener("change", () => ctx.setLang(f.input.value));
  return h("div", { class: "lang-pick" }, f.el);
}
