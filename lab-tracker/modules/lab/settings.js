// Backup and settings: dil, birim tercihi, yedek / geri yukleme / CSV / hepsini sil, nasil calisir, surum.
import { toCsv } from "../../core/backup.js";
import { backupNow, deleteAllNow, restoreNow } from "../../core/data-actions.js";
import { downloadText } from "../../core/files.js";
import { LANGS, LANG_NAMES } from "../../core/i18n.js";
import { UNIT_PREFS } from "../../core/units.js";
import { markerView, markersWithResults } from "../../core/model.js";
import { C, addProfile, deleteProfile, ensureMarkers, profileName, renameProfile } from "../../core/repo.js";
import { button, confirmDialog, field, h, select } from "../../core/ui.js";
import { markerName, pageHeader } from "./common.js";

export async function renderSettings(container, ctx) {
  const { t } = ctx.i18n;
  const s = ctx.settings;
  const change = (patch) => ctx.updateSettings({ ...s, ...patch });

  const exportCsv = async () => {
    try {
      const model = await ctx.load();
      const rows = [];
      for (const m of markersWithResults(model)) {
        for (const p of markerView(model, m, "own").points) {
          rows.push({ date: p.test.date, lab: p.test.lab ?? "", marker: markerName(ctx, m), value: p.result.value, unit: p.result.unit, low: p.result.rangeLow, high: p.result.rangeHigh, note: p.result.note ?? "" });
        }
      }
      rows.sort((a, b) => a.date.localeCompare(b.date) || a.marker.localeCompare(b.marker));
      const csv = toCsv(rows, [
        { key: "date", label: t("col.date") }, { key: "lab", label: t("col.lab") }, { key: "marker", label: t("col.marker") }, { key: "value", label: t("col.result") },
        { key: "unit", label: t("form.unit") }, { key: "low", label: t("csv.low") }, { key: "high", label: t("csv.high") }, { key: "note", label: t("col.note") },
      ]);
      downloadText(`${ctx.config.appId}-results.csv`, "﻿" + csv, "text/csv");
    } catch (e) { ctx.fail(e); }
  };

  // ---- Profiller (her kisinin tahlilleri, belirtecleri, notlari ayri)
  const profiles = ctx.profiles;
  const pname = field({ label: t("profile.name"), value: "", maxlength: 60, autocomplete: "off", id: "profile-name" });
  const rn = { id: null };
  const addP = async () => {
    const nm = pname.input.value.trim();
    pname.setError(nm ? "" : t("error.nameRequired"));
    if (!nm) return pname.input.focus();
    try {
      if (rn.id) await renameProfile(ctx.store, rn.id, nm);
      else { const p = await addProfile(ctx.store, nm); await ensureMarkers(ctx.store, ctx.englishName, p.id); }
      ctx.notify(t(rn.id ? "profile.renamed" : "profile.added"), "success");
      rn.id = null;
      await ctx.reloadProfiles();
    } catch (e) { ctx.fail(e); }
  };
  const delP = async (p) => {
    if (profiles.length <= 1) return ctx.notify(t("profile.lastOne"), "info");
    const { confirmed } = await confirmDialog({ title: t("profile.deleteTitle"), message: t("profile.deleteText", { name: profileName(p, t) }), confirmLabel: t("common.delete"), cancelLabel: t("common.cancel"), danger: true });
    if (!confirmed) return;
    try {
      await deleteProfile(ctx.store, p.id);
      if (ctx.profileId === p.id) ctx.setProfileId(profiles.find((x) => x.id !== p.id).id);
      ctx.notify(t("profile.deleted"), "success");
      await ctx.reloadProfiles();
    } catch (e) { ctx.fail(e); }
  };
  const profilePanel = h(
    "div",
    { class: "panel stack", id: "profiles-panel" },
    h("h2", { text: t("profile.manage") }),
    h("p", { class: "note", text: t("profile.sub") }),
    profiles.map((p) =>
      h(
        "div",
        { class: "rem" },
        h("div", {}, h("b", { text: profileName(p, t) }), p.id === ctx.profileId ? h("div", { class: "unit", text: t("profile.label") }) : null),
        h("div", { class: "row" }, button({ label: t("profile.rename"), ariaLabel: t("profile.renameAria", { name: profileName(p, t) }), onClick: () => { rn.id = p.id; pname.input.value = profileName(p, t); pname.input.focus(); } }), button({ label: t("common.delete"), variant: "danger", ariaLabel: t("profile.deleteAria", { name: profileName(p, t) }), disabled: profiles.length <= 1, onClick: () => delP(p) }))
      )
    ),
    profiles.length <= 1 ? h("p", { class: "note", id: "profile-last-note", text: t("profile.lastOne") }) : null,
    h("form", { class: "stack", novalidate: true, "aria-label": t("profile.add"), on: { submit: (e) => { e.preventDefault(); addP(); } } }, pname.element, h("div", { class: "row" }, button({ label: t("profile.add"), variant: "primary", type: "submit" }))),
    h("p", { class: "note", text: t("profile.backupNote") })
  );

  container.replaceChildren(
    pageHeader({ title: t("settings.title"), sub: t("settings.sub") }),
    h(
      "div",
      { class: "two" },
      h(
        "div",
        { class: "col" },
        h(
          "div",
          { class: "panel stack" },
          h("h2", { text: t("settings.display") }),
          select({ id: "setting-lang", label: t("settings.language"), value: s.lang, options: LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] })), onChange: (v) => change({ lang: v }) }).element,
          h("p", { class: "field-hint", text: t("settings.langNote") }),
          select({ id: "setting-units", label: t("settings.units"), value: s.units, options: UNIT_PREFS.map((x) => ({ value: x, label: t(`settings.units.${x}`) })), onChange: (v) => change({ units: v }) }).element,
          h("p", { class: "field-hint", text: t("settings.unitsNote") })
        ),
        profilePanel,
        h(
          "div",
          { class: "panel stack" },
          h("h2", { text: t("settings.data") }),
          h("div", { class: "row" }, button({ label: t("settings.backup"), onClick: () => backupNow(ctx) }), button({ label: t("settings.restore"), onClick: () => restoreNow(ctx) }), button({ label: t("settings.exportCsv"), onClick: exportCsv })),
          h("div", { class: "row" }, button({ label: t("settings.deleteAll"), variant: "danger", onClick: () => deleteAllNow(ctx) })),
          h("p", { class: "note", text: t("settings.privacy") })
        )
      ),
      h(
        "div",
        { class: "col" },
        h("div", { class: "panel stack" }, h("h2", { text: t("help.title") }), ["1", "2", "3", "4", "5"].map((n) => h("p", { text: t(`help.${n}`) })), h("p", { id: "storage-honest", text: t("storage.honest") })),
        h(
          "div",
          { class: "panel stack" },
          h("p", { class: "muted", text: `${ctx.config.appName} · ${t("settings.version", { version: ctx.config.version })} · ${t(ctx.edition.isDemo ? "settings.edition.demo" : "settings.edition.full")}` }),
          h("p", { class: "muted", text: t("settings.copyright") })
        )
      )
    )
  );
}
