// Ayarlar: tema, kagit, fotograf damgasi, yedek, ornek veri, tum veriyi sil, hakkinda.
import { tn } from "../logic/plural.js";
import { h, btn, field } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { estimateBackupBytes } from "../logic/backup.js";
import { approxBytes } from "../logic/image.js";
import { hello } from "./common.js";
import { etsyLink } from "./dialogs.js";

export async function mountSettings(ctx, root, { state }) {
  const { t } = ctx.i18n;
  ctx.setActions();
  const p = state.prefs;
  root.append(hello(t("set.title"), t("set.sub")));

  // Gorunum
  const theme = h("div", { class: "seg", role: "radiogroup", "aria-label": t("set.theme") }, ["system", "dark", "light"].map((k) => h("button", { type: "button", class: "btn ghost", role: "radio", id: `theme-${k}`, "aria-checked": String(p.theme === k), on: { click: () => ctx.setPrefs({ theme: k }) } }, t(`set.theme.${k}`))));
  const paper = field({ label: t("set.paper"), id: "set-paper", value: p.paper, options: [{ value: "letter", label: "US Letter" }, { value: "a4", label: "A4" }] });
  paper.input.addEventListener("change", () => ctx.setPrefs({ paper: paper.input.value }));
  root.append(h("section", { class: "card glass", id: "set-look" }, h("h2", { text: t("set.look") }), h("div", { class: "field" }, h("label", { text: t("set.theme") }), theme), paper.el));

  // Fotograflar
  const stamp = h("input", { type: "checkbox", id: "set-stamp", checked: Boolean(p.stamp) });
  stamp.addEventListener("change", () => ctx.setPrefs({ stamp: stamp.checked }));
  let used = t("set.storageNone");
  if (ctx.photos.available) { const ids = await ctx.photos.ids(); used = tn(t, "set.storageUsed", ids.length, { size: approxBytes(await estimateBackupBytes(ctx.photos) * 3 / 4) }); }
  root.append(h("section", { class: "card glass", id: "set-photos" }, h("h2", { text: t("set.photos") }),
    h("label", { class: "check", for: "set-stamp" }, stamp, h("span", { text: t("set.stamp") })), h("p", { class: "muted small", text: t("set.stampHint") }),
    h("p", { class: "muted", id: "storage-info", text: ctx.photos.available ? used : t("photo.unavailableBanner") })));

  // Veri
  const sample = state.properties.some((x) => x.sample);
  root.append(h("section", { class: "card glass", id: "set-data" }, h("h2", { text: t("set.data") }), h("p", { class: "muted", text: t("set.privacy") }),
    h("p", { class: "muted small", id: "last-backup", text: p.lastBackupAt ? t("set.lastBackup", { date: new Intl.DateTimeFormat(ctx.i18n.locale, { dateStyle: "medium" }).format(new Date(p.lastBackupAt)) }) : t("set.noBackup") }),
    h("div", { class: "btnrow" },
      btn({ label: t("set.backup"), cls: "primary", icon: "download", id: "backup-export", onClick: () => ctx.exportBackup() }),
      btn({ label: t("set.restore"), icon: "upload", id: "backup-import", onClick: () => ctx.importBackup() })),
    h("div", { class: "btnrow" },
      sample ? btn({ label: t("set.removeSample"), icon: "eraser", id: "remove-sample", onClick: () => ctx.removeSample() }) : btn({ label: t("home.loadSample"), icon: "sparkles", id: "load-sample", onClick: () => ctx.loadSample() }),
      btn({ label: t("set.deleteAll"), cls: "danger", icon: "trash", id: "delete-all", onClick: () => ctx.deleteAll() }))));

  // Hakkinda
  root.append(h("section", { class: "card glass", id: "set-about" }, h("h2", { text: t("set.about") }),
    h("p", { text: t("set.version", { v: ctx.config.version }) }), h("p", { class: "muted", text: t("set.updatesHint") }),
    h("div", { class: "btnrow" }, btn({ label: t("upd.check"), icon: "refresh", id: "settings-update", onClick: () => ctx.checkUpdate() })),
    ctx.config.mode === "demo" ? h("div", { class: "btnrow" }, etsyLink(ctx, "settings-etsy")) : null,
    h("p", { class: "muted small", text: t("set.copyright") }), h("p", { class: "muted small", text: t("disclaimer") })));
}
