// Settings: dil, yardim + telefonda ac (QR), gorunum, para birimi ve bicim, tarih sirasi, gizlilik, yedek (al / geri yukle), ornek veri, hepsini sil, surum, guncelle, hakkinda.
import { h, btn, field } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { CURRENCIES, DATE_ORDERS, LANGS, LANG_NAMES, LOCALES, PAPERS_LIST, dateOrderFor, paperFor } from "../../../core/i18n.js";
import { MAX_BACKUP_BYTES, backupFileName, backupSizeBytes, exportBackup, parseBackup } from "../../../core/backup.js";
import { downloadText, pickTextFile } from "../../../core/files.js";
import { ensureSeed, restoreBackupText, savePrefs } from "../data.js";
import { disclaimerNote, hello, isDemo } from "./common.js";
import { phoneCard, showsPhone } from "./help.js";
import { ios7Band } from "../../refund/views/band.js";
import { loadRr, saveRrPrefs } from "../../refund/data.js";
import { formatSize } from "../../refund/dispute-paint.js";

export async function backupNow(ctx) {
  const { t, tn } = ctx.i18n;
  try {
    // Boyut siniri (karar 14h): uygulamanin geri yukleyemeyecegi yedek verilmez (MAX_BACKUP_BYTES, core/backup.js tek kaynak).
    const r = await exportBackup(ctx.store, { appId: ctx.config.appId, proofStore: ctx.proofStore ?? undefined, maxBytes: MAX_BACKUP_BYTES });
    if (!downloadText(backupFileName(ctx.config.fileSlug, new Date()), r.text)) return false;
    await savePrefs(ctx.store, { lastBackupAt: new Date().toISOString() });
    ctx.notify(t("backup.done"));
    // Atifli ama cihazda olmayan dosya sessizce atlanmaz: yedekte missingFiles + uyari (karar 14f).
    if (r.missingFiles.length) ctx.notify(tn("rr.backup.missingWarn", r.missingFiles.length), "error");
    return true;
  } catch (e) { ctx.fail(e); return false; }
}

async function restore(ctx) {
  const { t, tn } = ctx.i18n;
  const file = await pickTextFile(".json,application/json", MAX_BACKUP_BYTES);
  if (!file) return;
  if (file.tooLarge) { ctx.notify(t("err.too_large"), "error"); return; }
  try { parseBackup(file.text, { appId: ctx.config.appId, schemaVersion: ctx.store.schemaVersion }); } catch (e) { ctx.fail(e); return; }
  if (!(await ctx.confirm({ title: t("set.restoreTitle"), message: t("set.restoreMsg"), confirmLabel: t("set.restore") }))) return;
  try {
    const rep = await ctx.change(() => restoreBackupText(ctx.store, file.text, ctx.config.appId, new Date(), { proofStore: ctx.proofStore ?? undefined }), t("set.restored"), { sweep: true });
    // Dosya deposu olmayan tarayici / yedekte eksik listelenmis dosya: kayitlar alindi, dosyalar "File missing" gorunur (karar 14f).
    if (rep.filesDropped) ctx.notify(tn("rr.backup.filesDropped", rep.filesDropped), "error");
    else if (rep.missingFiles.length) ctx.notify(tn("rr.backup.restoredMissing", rep.missingFiles.length), "error");
    ctx.navigate("found");
  } catch (e) {
    if (e && (e.code === "files" || e.code === "chain")) ctx.notify(t("rr.backup.badFile"), "error");
    else ctx.fail(e);
  }
}

export function backupButtons(ctx) {
  const { t } = ctx.i18n;
  return h("div", { class: "btnrow" },
    btn({ label: t("set.backup"), cls: "primary", icon: "download", id: "set-backup", onClick: async () => { if (await backupNow(ctx)) ctx.refresh(); } }),
    btn({ label: t("set.restore"), icon: "upload", id: "set-restore", onClick: () => restore(ctx) }));
}

export function keyNotes(ctx, id) {
  const { t } = ctx.i18n;
  return h("ul", { class: "keynotes", id }, [["check", "note.oneTime"], ["lock", "note.noAccount"], ["wifi", "note.offline"], ["ban", "note.noBank"]].map(([ic, k]) => h("li", {}, h("span", { class: "kn-ico" }, icon(ic)), h("span", { text: t(k) }))));
}

export async function mountSettings(ctx, root, { state }) {
  const { t } = ctx.i18n;
  const p = state.prefs;
  root.append(hello(t("set.title"), t("set.sub")));
  const grid = h("div", { class: "settings-grid" });
  root.append(grid);
  const card = (id, title, ...kids) => h("section", { class: "card glass", id, "aria-labelledby": `${id}-h` }, h("h2", { id: `${id}-h`, text: title }), ...kids);

  // Dil (kural 19 / 28): ilk kart; dil adlari kendi dilinde yazilir (cevrilmez). Secim diske yazilir ve yenilemede korunur.
  const lang = field({ label: t("set.language"), id: "set-lang", value: ctx.i18n.lang, hint: t("set.langHint"), options: LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] })) });
  for (const o of lang.input.options) o.lang = o.value; // her dil adi kendi yazi tipi / satir kurali ile cizilir
  lang.input.addEventListener("change", () => ctx.setLang(lang.input.value));
  grid.append(card("set-language", t("set.language"), lang.el));

  // Yardim (kural 32) ve telefonda ac (QR + kisa adres; demo derlemesinde yok).
  grid.append(card("set-help", t("set.help"), h("p", { text: t("set.helpText") }), h("div", { class: "btnrow" }, btn({ label: t("help.open"), icon: "info", id: "open-help", onClick: () => ctx.openHelp() }))));
  if (showsPhone(ctx)) grid.append(card("set-phone", t("phone.title"), phoneCard(ctx, "qr")));

  const seg = h("div", { class: "seg", role: "group", "aria-label": t("set.theme") }, ["dark", "light", "system"].map((v) =>
    h("button", { type: "button", id: `theme-${v}`, "aria-pressed": String(p.theme === v), on: { click: () => ctx.setPrefs({ theme: v }) } }, icon(v === "dark" ? "moon" : v === "light" ? "sun" : "eye"), h("span", { text: t(`set.theme.${v}`) }))));
  grid.append(card("set-look", t("set.appearance"), h("p", { text: t("set.theme") }), seg));

  const cur = field({ label: t("set.currency"), id: "set-currency", value: p.currency, options: CURRENCIES.map((c) => ({ value: c, label: c })), hint: t("set.currencyHint") });
  const loc = field({ label: t("set.locale"), id: "set-locale", value: p.locale, options: LOCALES.map((l) => ({ value: l.id, label: l.label })) });
  const ord = field({ label: t("set.dateOrder"), id: "set-dateorder", value: dateOrderFor(p), options: DATE_ORDERS.map((v) => ({ value: v, label: t(`fmt.order.${v}`) })), hint: t("set.dateOrderHint") });
  cur.input.addEventListener("change", () => ctx.setPrefs({ currency: cur.input.value }));
  loc.input.addEventListener("change", () => ctx.setPrefs({ locale: loc.input.value }));
  ord.input.addEventListener("change", () => ctx.setPrefs({ dateOrder: ord.input.value }));
  grid.append(card("set-money", t("set.money"), cur.el, loc.el, ord.el));

  const priv = h("input", { type: "checkbox", id: "set-privacy-card", checked: p.privacy });
  priv.addEventListener("change", () => ctx.setPrefs({ privacy: priv.checked }));
  const paper = field({ label: t("set.paper"), id: "set-paper", value: paperFor(p), options: PAPERS_LIST.map((v) => ({ value: v, label: t(`paper.${v}`) })) });
  paper.input.addEventListener("change", () => ctx.setPrefs({ paper: paper.input.value }));
  grid.append(card("set-share", t("set.sharing"), h("label", { class: "check" }, priv, t("share.privacy")), h("p", { class: "field-hint", text: t("share.privacyHint") }), paper.el));

  const every = field({ label: t("set.remind"), id: "set-remind", value: String(p.backupEveryDays), options: [0, 3, 7, 14, 30].map((n) => ({ value: String(n), label: n ? t("set.remindDays", { n }) : t("set.remindOff") })) });
  every.input.addEventListener("change", () => ctx.setPrefs({ backupEveryDays: Number(every.input.value) }));
  const sizeNote = h("p", { class: "field-hint", id: "set-backup-size" });
  backupSizeBytes(ctx.store, { appId: ctx.config.appId, proofStore: ctx.proofStore ?? undefined }).then((n) => { sizeNote.textContent = t("rr.dispute.size", { size: formatSize(n) }); }).catch(() => {});
  grid.append(card("set-data", t("set.data"), h("p", { text: t("set.dataHint") }), backupButtons(ctx), sizeNote, isDemo(ctx) ? null : ios7Band(ctx), every.el,
    h("div", { class: "btnrow" },
      btn({ label: t("set.loadSample"), icon: "sparkle", id: "set-sample", onClick: async () => { try { await ctx.change(() => ctx.loadSample(), t("start.sampleLoaded")); ctx.navigate("found"); } catch (e) { ctx.fail(e); } } }),
      p.sampleLoaded ? btn({ label: t("set.removeSample"), icon: "trash", id: "set-sample-remove", onClick: async () => { try { await ctx.change(() => ctx.removeSample(), t("set.sampleRemoved"), { sweep: true }); ctx.refresh(); } catch (e) { ctx.fail(e); } } }) : null,
      btn({ label: t("set.deleteAll"), cls: "danger", icon: "trash", id: "set-delete-all", onClick: async () => {
        if (!(await ctx.confirm({ title: t("set.deleteAllTitle"), message: t("set.deleteAllMsg"), confirmLabel: t("set.deleteAll") }))) return;
        // Kanit dosyasi baytlari burada SILINMEZ (Geri al geri getiremezdi; E1): Geri al suresi bitince yetim supurmesi siler (karar 14f).
        try { await ctx.change(async () => { await ctx.store.clearAll(); await ensureSeed(ctx.store, { lang: p.lang, theme: p.theme, currency: p.currency, locale: p.locale, dateOrder: p.dateOrder, privacy: p.privacy, paper: p.paper }); }, t("done.deletedAll")); ctx.navigate("found"); } catch (e) { ctx.fail(e); }
      } }))));

  if (!isDemo(ctx)) {
    const rr = await loadRr(ctx.store, ctx.today());
    const grace = field({ label: t("rr.settings.grace"), id: "rr-set-grace", value: String(rr.prefs.checkGraceDays), options: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: String(n) })), hint: t("rr.settings.graceHint") });
    grace.input.addEventListener("change", async () => { try { await saveRrPrefs(ctx.store, { checkGraceDays: Number(grace.input.value) }); ctx.refresh(); } catch (e) { ctx.fail(e); } });
    const signer = field({ label: t("rr.settings.signer"), id: "rr-set-signer", value: rr.prefs.signerName ?? "", attrs: { maxlength: 80, autocomplete: "name" } });
    signer.input.addEventListener("change", async () => { try { await saveRrPrefs(ctx.store, { signerName: signer.input.value }); } catch (e) { ctx.fail(e); } });
    const storage = h("p", { id: "rr-set-storage", class: "field-hint" });
    const persist = h("p", { id: "rr-set-persist", class: "field-hint", text: t("rr.settings.persistOff") });
    if (ctx.proofStore) ctx.proofStore.usage().then((u) => { storage.textContent = t("rr.settings.storage", { size: formatSize(u.bytes) }); }).catch(() => {});
    globalThis.navigator?.storage?.persisted?.().then((on) => { persist.textContent = t(on ? "rr.settings.persistOn" : "rr.settings.persistOff"); }).catch(() => {});
    grid.append(card("set-refund", t("rr.settings.title"), grace.el, signer.el, storage, persist));
  }
  grid.append(card("set-privacy", t("set.privacy"), h("p", { text: t("set.privacyText") }), h("p", { text: t("disclaimer") })));
  grid.append(card("set-about", t("set.about"), h("div", { class: "about" },
    h("img", { src: ctx.logoSrc(), alt: "UNVERCO", id: "about-logo", class: "logo-lg" }),
    h("p", { class: "about-name" }, h("b", { text: t("app.name") }), ` · ${t("app.subtitle")}`),
    h("p", { id: "about-version", text: t(isDemo(ctx) ? "set.versionDemo" : "set.version", { v: ctx.config.version }) }),
    keyNotes(ctx, "about-notes"), h("p", { text: t("set.updateHow") }), h("p", { text: t("set.license") }), h("p", { text: t("set.icons") }))));
  root.append(disclaimerNote(ctx));
}
