// Uygulama baslangici: depo, ayarlar, dil, rota (hash), PWA.
import config from "./config.js";
import { createDefaultAdapter, createStore } from "./core/store.js";
import { createEdition, storagePrefixFor } from "./core/edition.js";
import { createI18n, loadDict } from "./core/i18n.js";
import { loadSettings, saveSettings } from "./core/settings.js";
import { initPwa } from "./core/pwa.js";
import { errorKey } from "./core/safe.js";
import { createSync } from "./core/sync.js";
import { readBackupMark, requestPersistOnce, writeBackupMark } from "./core/backup-reminder.js";
import { buildModel, todayIso } from "./core/model.js";
import { C, ensureMarkers, ensureProfile, listProfiles, loadAll, loadSample, profileName } from "./core/repo.js";
import { DEFAULT_PROFILE } from "./core/markers-data.js";
import { checkForUpdate } from "./core/update.js";
import { button, closeAllDialogs, confirmDialog, h, toast } from "./core/ui.js";
import { renderOverview } from "./modules/lab/overview.js";
import { renderMarkerDetail, renderMarkers } from "./modules/lab/markers.js";
import { renderTestForm, renderTests } from "./modules/lab/tests.js";
import { renderSummary } from "./modules/lab/summary.js";
import { renderReminders } from "./modules/lab/reminders.js";
import { renderSettings } from "./modules/lab/settings.js";
import { renderWelcome } from "./modules/lab/welcome.js";
import { renderImport } from "./modules/lab/import.js";
import { renderNotes } from "./modules/lab/notes.js";
import { renderRatioDetail, renderRatios } from "./modules/lab/ratios.js";

const safeLocalStorage = () => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};
const uuid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

const NAV = [
  { id: "overview", key: "nav.overview", href: "#/overview" },
  { id: "markers", key: "nav.markers", href: "#/markers" },
  { id: "tests", key: "nav.tests", href: "#/tests" },
  { id: "summary", key: "nav.summary", href: "#/summary" },
  { id: "ratios", key: "ratios.title", href: "#/ratios" },
  { id: "notes", key: "notes.title", href: "#/notes" },
  { id: "reminders", key: "nav.reminders", href: "#/reminders" },
  { id: "settings", key: "nav.settings", href: "#/settings" },
];
const TABS = ["overview", "markers", "tests", "summary", "more"];
const SIDE_OF = { overview: "overview", markers: "markers", marker: "markers", tests: "tests", test: "tests", import: "tests", ratios: "ratios", ratio: "ratios", notes: "notes", summary: "summary", reminders: "reminders", settings: "settings" };
const TAB_OF = { ...SIDE_OF, import: "tests", ratios: "more", ratio: "more", notes: "more", reminders: "more", settings: "more", more: "more" };

function parseRoute() {
  const [name = "overview", a = "", b = ""] = location.hash.replace(/^#\/?/, "").split("/");
  return { name: name || "overview", a: decodeURIComponent(a), b: decodeURIComponent(b) };
}

async function main() {
  const PREFIX = storagePrefixFor(config);
  const settingsKey = `${PREFIX}:settings`;
  const profileKey = `${PREFIX}:profile`;
  const backupKey = `${PREFIX}:last-backup`;
  const persistKey = `${PREFIX}:persist`;
  const ls = safeLocalStorage();
  const navLang = globalThis.navigator ? navigator.language : "en";
  const edition = createEdition({ mode: config.mode, demoLimits: config.demoLimits });
  const panel = document.getElementById("panel");
  const nav = document.getElementById("nav");
  const tabbar = document.getElementById("tabbar");
  const enDict = await loadDict("en");
  const englishName = (k) => enDict[`marker.${k}`];

  let reload = null;
  let token = 0;
  const ctx = {
    config, edition, store: null, settings: loadSettings(ls, settingsKey, navLang), i18n: null,
    profileId: DEFAULT_PROFILE, profiles: [], profile: null, englishName,
    load: async () => buildModel(await loadAll(ctx.store, ctx.profileId)),
    setProfileId: (id) => {
      ctx.profileId = id;
      ctx.profile = ctx.profiles.find((p) => p.id === id) ?? ctx.profiles[0] ?? null;
      try { ls && ls.setItem(profileKey, id); } catch { /* yalniz yerel tercih */ }
    },
    reloadProfiles: async () => {
      ctx.profiles = await listProfiles(ctx.store);
      ctx.setProfileId(ctx.profiles.some((p) => p.id === ctx.profileId) ? ctx.profileId : ctx.profiles[0].id);
      chrome();
      await show();
    },
    refresh: () => show(),
    // Son yedek: tarih + o andaki tahlil sayisi; "Back up your data" seridi buna bakar.
    lastBackup: () => (ls ? readBackupMark(ls, backupKey) : null),
    markBackup: async () => { if (ls) writeBackupMark(ls, backupKey, (await ctx.store.list(C.tests)).filter((x) => !x.sample).length); },
    requestPersist: () => requestPersistOnce(globalThis.navigator, ls, persistKey),
    ui: { backupDismissed: false },
    notify: (message, kind = "info") => toast(message, { kind, closeLabel: ctx.i18n.t("common.close") }),
    fail: (err) => {
      console.error(err); // yalniz yerel konsol; hicbir yere gonderilmez
      ctx.notify(ctx.i18n.t(errorKey(err)), "error");
    },
    onExternalChange: (fn) => { reload = fn; },
    updateSettings: async (next) => {
      const focusId = document.activeElement && document.activeElement.id;
      const langChanged = next.lang !== ctx.settings.lang;
      ctx.settings = saveSettings(ls, settingsKey, next, navLang);
      await setLang(ctx.settings.lang);
      // B-6: eski dilde yazilmis bildirim yeni dilde kalmasin.
      if (langChanged) document.getElementById("toast-region")?.replaceChildren();
      chrome();
      await show();
      if (focusId) document.getElementById(focusId)?.focus();
    },
  };
  async function setLang(lang) {
    ctx.i18n = createI18n({ lang, dict: await loadDict(lang), fallback: enDict });
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
  }
  await setLang(ctx.settings.lang);

  // ---- Sabit kabuk: gezinme, sag ustte guncelle dugmesi, alt satir
  const chrome = () => {
    const { t } = ctx.i18n;
    document.getElementById("skip-link").textContent = t("nav.skip");
    document.getElementById("brand-name").textContent = config.appName;
    document.getElementById("mbrand-name").textContent = config.appName;
    document.getElementById("side-privacy").textContent = t("side.privacy");
    document.getElementById("side-corp").textContent = `UNVERCO · ${t("settings.version", { version: config.version })}`;
    document.getElementById("disclaimer").textContent = t("disclaimer");
    const ub = document.getElementById("update-btn");
    ub.replaceChildren(h("span", { class: "upd-long", text: t("update.check") }), h("span", { class: "upd-short", text: t("update.short"), "aria-hidden": "true" }));
    ub.setAttribute("aria-label", t("update.check"));
    nav.setAttribute("aria-label", t("nav.label"));
    tabbar.setAttribute("aria-label", t("nav.label"));
    const route = parseRoute().name;
    const side = SIDE_OF[route] ?? "overview";
    const tab = TAB_OF[route] ?? "overview";
    nav.replaceChildren(...NAV.map((n) => h("a", { href: n.href, text: t(n.key), "aria-current": n.id === side ? "page" : null })));
    tabbar.replaceChildren(...TABS.map((id) => h("a", { href: `#/${id}`, text: t(`nav.short.${id}`), "aria-current": id === tab ? "page" : null })));
    document.title = config.appName;
    const ps = document.getElementById("profile-select");
    const many = ctx.profiles.length > 1;
    ps.hidden = !many;
    ps.setAttribute("aria-label", t("profile.label"));
    if (many) ps.replaceChildren(...ctx.profiles.map((p) => h("option", { value: p.id, text: profileName(p, ctx.i18n.t), selected: p.id === ctx.profileId })));
  };

  // ---- Depo
  let adapter;
  try {
    adapter = await createDefaultAdapter(globalThis, PREFIX);
    const sync = createSync({ name: PREFIX });
    const locks = globalThis.navigator && globalThis.navigator.locks ? globalThis.navigator.locks : null;
    ctx.store = createStore({ adapter, prefix: PREFIX, schemaVersion: config.schemaVersion, locks, sync });
    await ctx.store.init();
    await ensureProfile(ctx.store, ctx.i18n.t("profile.default"));
    ctx.profiles = await listProfiles(ctx.store);
    ctx.setProfileId((ls && ls.getItem(profileKey)) || ctx.profiles[0].id);
    let busy = false, again = false;
    const onExternal = async () => {
      if (busy) { again = true; return; }
      busy = true;
      try { if (reload) await reload(); } catch (e) { ctx.fail(e); }
      busy = false;
      if (again) { again = false; onExternal(); }
    };
    sync.subscribe(onExternal);
  } catch (e) {
    chrome();
    panel.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: ctx.i18n.t(e && e.code === "newer_schema" ? "backup.error.newer_schema" : "storage.error") }));
    return;
  }

  // ---- Rota
  const startWith = (sample) => async () => {
    try {
      if (sample) await loadSample(ctx.store, { t: ctx.i18n.t, today: todayIso(), idGen: uuid, englishName, profileId: ctx.profileId });
      else await ensureMarkers(ctx.store, englishName, ctx.profileId);
      ctx.settings = saveSettings(ls, settingsKey, { ...ctx.settings, welcomed: true }, navLang);
      location.hash = "#/overview";
    } catch (e) { ctx.fail(e); }
  };

  async function show() {
    closeAllDialogs(); // kural 33: rota degisince acik pencere kapanir, bekleyen onay iptal olur
    const my = ++token;
    reload = null;
    const r = parseRoute();
    if (!ctx.settings.welcomed && r.name !== "welcome") { location.replace("#/welcome"); return; }
    if (ctx.settings.welcomed && r.name === "welcome") { location.replace("#/overview"); return; }
    document.body.classList.toggle("is-welcome", r.name === "welcome");
    chrome();
    const screen = h("div", { class: "screen" });
    panel.replaceChildren(screen);
    const sctx = Object.create(ctx);
    sctx.onExternalChange = (fn) => { if (token === my) reload = fn; };
    try {
      if (r.name !== "welcome") {
        await ensureProfile(ctx.store, ctx.i18n.t("profile.default"));
        ctx.profiles = await listProfiles(ctx.store);
        if (!ctx.profiles.some((p) => p.id === ctx.profileId)) ctx.setProfileId(ctx.profiles[0].id);
        else ctx.profile = ctx.profiles.find((p) => p.id === ctx.profileId);
        if (!(await ctx.store.list(C.markers)).some((m) => (m.profileId ?? DEFAULT_PROFILE) === ctx.profileId)) await ensureMarkers(ctx.store, englishName, ctx.profileId);
      }
      if (token !== my) return;
      switch (r.name) {
        case "welcome": renderWelcome(screen, sctx, { startSample: startWith(true), startEmpty: startWith(false) }); break;
        case "markers": await renderMarkers(screen, sctx); break;
        case "marker": await renderMarkerDetail(screen, sctx, r.a); break;
        case "tests": await renderTests(screen, sctx); break;
        case "import": await renderImport(screen, sctx); break;
        case "ratios": await renderRatios(screen, sctx); break;
        case "ratio": await renderRatioDetail(screen, sctx, r.a); break;
        case "notes": await renderNotes(screen, sctx); break;
        case "test": await renderTestForm(screen, sctx, r.a === "new" ? { markerId: r.b || null } : { testId: r.a }); break;
        case "summary": await renderSummary(screen, sctx); break;
        case "reminders": await renderReminders(screen, sctx); break;
        case "settings": await renderSettings(screen, sctx); break;
        case "more": renderMore(screen); break;
        default: await renderOverview(screen, sctx);
      }
      document.getElementById("disclaimer").hidden = false;
    } catch (e) {
      if (token !== my) return;
      screen.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: ctx.i18n.t("error.load") }));
      ctx.fail(e);
    }
  }
  const renderMore = (screen) => {
    const { t } = ctx.i18n;
    screen.replaceChildren(h("h1", { text: t("nav.more") }), h("div", { class: "stack section-gap" }, h("a", { class: "btn btn-secondary", href: "#/ratios", text: t("ratios.title") }), h("a", { class: "btn btn-secondary", href: "#/notes", text: t("notes.title") }), h("a", { class: "btn btn-secondary", href: "#/reminders", text: t("nav.reminders") }), h("a", { class: "btn btn-secondary", href: "#/settings", text: t("nav.settings") })));
  };
  window.addEventListener("hashchange", () => { show().then(() => { if (!location.hash.startsWith("#/welcome")) panel.focus({ preventScroll: true }); }); });

  chrome();
  await show();
  if (adapter.takeCorrupted && adapter.takeCorrupted().length) ctx.notify(ctx.i18n.t("storage.corrupt"), "error");

  // ---- PWA: kurulum, guncelleme, sag ustte "Check for updates" (kural 20)
  const bar = document.getElementById("pwa-bar");
  const say = (text, ...actions) => bar.replaceChildren(h("div", { class: "banner row", role: "status" }, h("span", { text }), ...actions));
  const pwa = initPwa({
    onUpdate: () => {
      const { t } = ctx.i18n;
      say(t("pwa.updateAvailable"), button({ label: t("pwa.refresh"), variant: "primary", onClick: () => pwa.applyUpdate() }), button({ label: t("pwa.dismiss"), onClick: () => bar.replaceChildren() }));
    },
    onInstallAvailable: () => {
      const { t } = ctx.i18n;
      say(t("pwa.install"), button({ label: t("pwa.install"), variant: "primary", onClick: async () => { await pwa.promptInstall(); bar.replaceChildren(); } }), button({ label: t("pwa.dismiss"), onClick: () => bar.replaceChildren() }));
    },
  });
  document.getElementById("profile-select").addEventListener("change", (e) => { ctx.setProfileId(e.target.value); show(); });
  document.getElementById("update-btn").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const { t } = ctx.i18n;
    if (btn.disabled) return;
    btn.disabled = true;
    try {
      const r = await checkForUpdate({ currentVersion: config.version, versionUrl: config.updateUrl, app: config.updateApp });
      if (r.kind === "sw-available" || r.kind === "available") {
        const swReady = r.kind === "sw-available";
        const res = await confirmDialog({
          title: t("upd.available"), message: swReady ? t("upd.swReady") : t("upd.fileAvailable", { v: r.version }),
          confirmLabel: swReady ? t("upd.now") : t("common.close"), cancelLabel: t("upd.later"), infoOnly: !swReady,
        });
        if (swReady && res.confirmed) r.apply();
      } else {
        ctx.notify(t(r.kind === "latest" ? "upd.latest" : r.kind === "offline" ? "upd.offline" : "upd.error", { v: r.version ?? config.version }), "info");
      }
    } catch {
      ctx.notify(t("upd.error"), "info");
    } finally {
      btn.disabled = false;
    }
  });
  if (pwa.ios && !pwa.standalone) {
    const { t } = ctx.i18n;
    say(t("pwa.installIos"), button({ label: t("pwa.dismiss"), onClick: () => bar.replaceChildren() }));
  }
}

main().catch((e) => {
  console.error(e);
  document.getElementById("panel")?.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: "Something went wrong while starting the app. Reload the page and try again." }));
});
