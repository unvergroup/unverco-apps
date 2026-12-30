import config from "./config.js";
import { MAX_BACKUP_BYTES } from "./core/backup.js";
import { downloadText, pickTextFile } from "./core/files.js";
import { LANGS, createI18n, getMessages, loadMessages, matchLang } from "./core/i18n.js";
import { inFrame } from "./core/frame.js";
import { initPwa } from "./core/pwa.js";
import { keyOf, parseRoute } from "./core/route.js";
import { errorKey } from "./core/safe.js";
import { createSync } from "./core/sync.js";
import { createDefaultAdapter, createStore, newRecordId } from "./core/store.js";
import { checkForUpdate } from "./core/update.js";
import { updateNotice } from "./core/update-notice.js";
import { clearToasts, closeAllDialogs, confirmDialog, h, toast } from "./core/ui.js";
import { createModel } from "./modules/challenges/model.js";
import { localizeChallenge } from "./modules/challenges/logic/library.js";
import { renderToday } from "./modules/challenges/today.js";
import { renderLibrary } from "./modules/challenges/library-screen.js";
import { renderChallenge, renderTemplate } from "./modules/challenges/detail.js";
import { renderPhotos } from "./modules/challenges/photos.js";
import { renderShare } from "./modules/challenges/share-screen.js";
import { openDaySheet, openEditor, openSettings } from "./modules/challenges/dialogs.js";
import { openCertificate, openPoster } from "./modules/challenges/print/dialogs.js";
import { restoreToasts, runBackupOver } from "./modules/challenges/backup-flow.js";
import { onDayComplete, onSheetCelebrate, showCelebration } from "./modules/challenges/celebrate.js";
import { defaultEffects, markSvg, setEffects, watchMotion } from "./modules/challenges/fx.js";
import { ic } from "./modules/challenges/ui.js";
import { fileToJpeg, pickImageFile } from "./modules/challenges/photo-codec.js";

const NAV = [["today", "#/today", "house"], ["library", "#/library", "grid"], ["photos", "#/photos", "image"], ["share", "#/share", "share-2"]];

async function main() {
  const panel = document.getElementById("panel");
  const root = document.documentElement;
  const ids = [];
  const adapter = await createDefaultAdapter(globalThis, config.storagePrefix);
  const sync = createSync({ name: config.storagePrefix });
  const store = createStore({ adapter, prefix: config.storagePrefix, schemaVersion: config.schemaVersion, idGen: () => (ids.length ? ids.shift() : newRecordId()), locks: globalThis.navigator?.locks ?? null, sync });
  let i18n = createI18n({ lang: "en" });
  try { await store.init(); } catch (e) {
    panel.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: i18n.t(e && e.code === "newer_schema" ? "backup.err.newer_schema" : "error.storage") }));
    if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.ready();
    return;
  }
  const model = createModel({ store, config, ids, adapterKind: adapter.kind });
  await model.load();
  const stored = model.state.prefs;
  const firstRun = !stored.id;
  const lang0 = firstRun ? (matchLang(globalThis.navigator?.language) ?? "en") : stored.locale;
  await loadMessages(LANGS.includes(lang0) ? lang0 : "en");
  i18n = createI18n({ lang: lang0 });
  if (firstRun) { stored.locale = lang0; stored.effects = defaultEffects(); await model.savePrefs({ locale: lang0, effects: stored.effects }); }

  const placeToasts = () => {
    const region = document.getElementById("toast-region");
    if (!region) return;
    const dlgs = document.querySelectorAll("dialog[open]");
    const dlg = dlgs.length ? dlgs[dlgs.length - 1] : null;
    if (dlg && region.parentElement !== dlg) {
      dlg.append(region);
      dlg.addEventListener("close", () => { if (region.parentElement === dlg || !region.isConnected) document.body.append(region); }, { once: true });
    } else if (!dlg && region.parentElement !== document.body) document.body.append(region);
  };

  model.setLocalizer((c) => localizeChallenge(c, getMessages(i18n.lang)));
  let after = [], timers = [], route = parseRoute(location.hash), todayKey0 = model.today(), settingsFromRoute = false;
  const media = globalThis.matchMedia ? globalThis.matchMedia("(prefers-color-scheme: dark)") : null;

  const applyLook = () => {
    const p = model.state.prefs;
    const th = p.theme === "system" ? (media && !media.matches ? "light" : "dark") : p.theme;
    root.dataset.theme = th;
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", th === "dark" ? "#120A10" : "#FFF8F3");
    root.lang = i18n.lang;
    setEffects(p.effects);
  };
  try { media?.addEventListener("change", applyLook); } catch { }
  watchMotion(() => setEffects(model.state.prefs.effects));

  const ctx = {
    config, model, store,
    get i18n() { return i18n; },
    get t() { return i18n.t; },
    get tn() { return i18n.tn; },
    get dict() { return getMessages(i18n.lang); },
    get dictEn() { return getMessages("en"); },
    sel: null, from: null, photoBefore: null, libState: { q: "", cat: "all" }, cardStyle: "ember", photoAfter: null, lastCel: null,
    after: (fn) => { after.push(fn); },
    interval: (fn, ms) => { timers.push(setInterval(fn, ms)); },
    go: (hash) => { if (location.hash === hash) render(true); else location.hash = hash; },
    refresh: () => render(true),
    toast: (msg, opts = {}) => { placeToasts(); return toast(msg, { kind: "info", ...opts, closeLabel: i18n.t("common.close") }); },
    fail(e) {
      if (e && (e.name === "EngineError" || e.name === "BackupError" || e.code === "invalid")) console.info(e.message); else console.error(e);
      let key = e && e.code === "total_limit" ? "msg.totalLimit" : errorKey(e);
      const n = /You set (\d+)/.exec(e && e.message ? e.message : "");
      ctx.toast(i18n.t(key, { n: n ? n[1] : "" }), { kind: "error" });
    },
    confirm: async ({ title, message, confirmLabel, danger = true, notes = [] }) => (await confirmDialog({ title, message, confirmLabel, cancelLabel: i18n.t("common.cancel"), danger, notes })).confirmed,
    announce: (m) => { const a = document.getElementById("announce"); if (a) { a.textContent = ""; setTimeout(() => { a.textContent = m; }, 60); } },
    async checkUpdate() {
      const r = await checkForUpdate({ currentVersion: config.version, versionUrl: config.updateUrl, app: config.updateApp });
      const n = updateNotice(r, i18n.t, config.version);
      ctx.toast(n.message, n.action ? { kind: n.kind, ms: 30000, action: n.action } : { kind: n.kind });
    },
    async setPref(patch) { await model.savePrefs(patch); applyLook(); if ("dayEndHour" in patch) { todayKey0 = model.today(); ctx.refresh(); } },
    async setLang(l) {
      await loadMessages(l);
      i18n = createI18n({ lang: l });
      await model.savePrefs({ locale: l });
      closeAllDialogs();
      applyLook(); renderNav(); render(true);
    },
    openSettings: (opener) => openSettings(ctx, opener),
    openPoster: (c, opener) => openPoster(ctx, c, opener ?? document.activeElement),
    openCertificate: (c, opener) => openCertificate(ctx, c, opener ?? document.activeElement),
    openEditor: (opts) => openEditor(ctx, opts, document.activeElement),
    openDaySheet: (c, date, opener) => openDaySheet(ctx, c, date, opener ?? document.activeElement),
    onDayComplete: (c, res, ring) => onDayComplete(ctx, c, res, ring),
    onSheetCelebrate: (c, res) => onSheetCelebrate(ctx, c, res),

    backupNow: (opts, opener) => {
      const key = keyOf(parseRoute(location.hash));
      return runBackupOver({ model, t: (k, p) => i18n.t(k, p), confirm: (o) => ctx.confirm(o), download: downloadText, toast: (m, o) => ctx.toast(m, o), fail: (e) => ctx.fail(e), refresh: () => ctx.refresh() }, opts,
        { closeAll: () => closeAllDialogs(), reopen: () => { if (keyOf(parseRoute(location.hash)) === key) ctx.openSettings(opener ?? null); } });
    },
    async restoreFlow() {
      try {
        const f = await pickTextFile(".json,application/json", MAX_BACKUP_BYTES);
        if (!f) return;
        if (f.tooLarge) { ctx.toast(i18n.t("backup.err.too_large"), { kind: "error" }); return; }
        const info = model.inspectBackup(f.text);
        const notes = !info.hasPhotos && model.state.photos.length ? [i18n.t("backup.noPhotosWarn")] : [];
        if (!(await ctx.confirm({ title: i18n.t("settings.restore"), message: i18n.t("backup.restoreBody"), confirmLabel: i18n.t("settings.restore"), danger: true, notes }))) return;
        const r = await model.restore(f.text);
        const pr = model.state.prefs;
        if (pr.locale !== i18n.lang) await ctx.setLang(pr.locale); else applyLook();
        for (const [msg, kind] of restoreToasts((k, p) => i18n.t(k, p), r)) ctx.toast(msg, { kind });
        ctx.go("#/today"); ctx.refresh();
      } catch (e) { ctx.fail(e); }
    },
    async addPhotoFor(c, date, ask = ctx.confirm) {
      if (!model.photoStorage) { ctx.toast(i18n.t("photos.noStorage"), { kind: "warn" }); return; }
      const file = await pickImageFile();
      if (!file) return;
      try {
        let photo;
        try { photo = await fileToJpeg(file); } catch (e) { if (e && e.name === "PhotoError") { ctx.toast(i18n.t(e.code === "too_large" ? "msg.photoTooLarge" : "msg.photoUnreadable"), { kind: "error" }); return; } throw e; }
        if (model.photosOf(c).some((p) => p.date === date) && !(await ask({ title: i18n.t("photos.replaceTitle"), message: i18n.t("photos.replaceBody"), confirmLabel: i18n.t("photos.replace"), danger: false }))) return;
        await model.addPhoto(c, date, photo);
        await model.persistOnce();
        ctx.toast(i18n.t("photos.saved"), { kind: "success" });
        ctx.refresh();
      } catch (e) { ctx.fail(e); }
    },
    async removePhotoFor(c, p, ask = ctx.confirm) {
      if (!(await ask({ title: i18n.t("photos.removeTitle"), message: i18n.t("photos.removeBody"), confirmLabel: i18n.t("common.delete"), danger: true }))) return;
      try { await model.removePhoto(p.id); ctx.toast(i18n.t("photos.removed"), { kind: "success" }); ctx.refresh(); } catch (e) { ctx.fail(e); }
    },
  };

  function renderNav() {
    const t = i18n.t;
    const label = { today: t("nav.today"), library: t("nav.explore"), photos: t("nav.photos"), share: t("nav.share") };
    const cur = route.name === "c" || route.name === "t" ? (["today", "photos", "share"].includes(ctx.from) ? ctx.from : "library") : route.name === "settings" ? "today" : route.name;
    const mk = (cls) => NAV.map(([k, href, g]) => h("a", { href, class: cls, "data-nav": k, "aria-current": k === cur ? "page" : undefined }, ic(g, "", 22), h("span", { text: label[k] })));
    document.getElementById("tabbar").replaceChildren(...mk("tab"));
    document.getElementById("side-nav").replaceChildren(h("div", { class: "side-brand" }, markSvg(), h("span", { class: "wordmark", text: "UNVERCO" })), ...mk("nav"));
    document.getElementById("tabbar").setAttribute("aria-label", t("nav.main"));
    document.getElementById("side-nav").setAttribute("aria-label", t("nav.main"));
    const skip = document.querySelector(".skip-link"); if (skip) skip.textContent = t("nav.skip");
    const vol = document.getElementById("volatile-note"); vol.hidden = adapter.volatile !== true; vol.textContent = t("storage.volatile");
    const fr = document.getElementById("frame-note"); fr.hidden = !inFrame(window); fr.textContent = t("frame.notice");
  }

  function render(keepScroll = false) {
    const y = window.scrollY;
    for (const id of timers) clearInterval(id);
    timers = []; after = [];
    const r = (route = parseRoute(location.hash));
    const screens = { today: renderToday, settings: renderToday, library: renderLibrary, photos: renderPhotos, share: renderShare };
    let node;
    try {
      node = r.name === "c" ? renderChallenge(ctx, r.param) : r.name === "t" ? renderTemplate(ctx, r.param) : screens[r.name](ctx);
    } catch (e) { console.error(e); node = h("p", { class: "banner banner-error", role: "alert", text: i18n.t("error.load") }); }
    panel.replaceChildren(node);
    renderNav();
    for (const fn of after) fn();
    after = [];
    if (keepScroll) window.scrollTo(0, y);
    else { window.scrollTo(0, 0); const f = panel.querySelector(".h1focus"); if (f) f.focus({ preventScroll: true }); }
    syncScrolled();
    if (r.name === "settings" && !settingsFromRoute) { settingsFromRoute = true; ctx.openSettings(null); }
  }

  function syncScrolled() { document.documentElement.classList.toggle("is-scrolled", (window.scrollY || document.documentElement.scrollTop || 0) > 4); }
  window.addEventListener("scroll", syncScrolled, { passive: true });
  window.addEventListener("hashchange", () => { clearToasts(); if (keyOf(parseRoute(location.hash)) !== keyOf(route)) closeAllDialogs();
    if (route.name !== "c" && route.name !== "t") ctx.from = route.name === "settings" ? "today" : route.name; render(false); syncScrolled(); });
  sync.subscribe(async () => { await model.load(); render(true); });

  const finishCeremony = async () => {
    if (document.getElementById("celebration") || document.querySelector("dialog[open]")) return;
    for (const c of model.finished()) {
      const pend = await model.celebrate(c, ["finish"]);
      if (pend.length) { showCelebration(ctx, c, "finish"); break; }
    }
  };
  const rollover = async () => {
    const k = model.today();
    if (k !== todayKey0) { todayKey0 = k; await model.load(); await model.syncStatus(); await model.load(); render(true); await finishCeremony(); }
  };
  setInterval(rollover, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) rollover(); });

  applyLook();
  initPwa();
  if (adapter.takeCorrupted && adapter.takeCorrupted().length) ctx.toast(i18n.t("storage.corrupt"), { kind: "warn", ms: 10000 });
  await model.syncStatus(); await model.load();
  renderNav();
  render(false);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.ready();
  await finishCeremony();
}

main().catch((e) => {
  console.error(e);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.fail();
});
