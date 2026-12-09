// Uygulama baslangici: depo, surum, ayarlar, gezinme, PWA.
import config from "./config.js";
import { createDefaultAdapter, createStore } from "./core/store.js";
import { createEdition } from "./core/edition.js";
import { createI18n, langOf } from "./core/i18n.js";
import { loadSettings, saveSettings } from "./core/settings.js";
import { renderSettings } from "./core/settings-screen.js";
import { initPwa } from "./core/pwa.js";
import { fileWarning, isFileProtocol, probeStorage } from "./core/boot-file.js";
import { backupNow } from "./core/data-actions.js";
import { errorKey } from "./core/safe.js";
import { installClickGuard } from "./core/click-guard.js";
import { createSync } from "./core/sync.js";
import { checkForUpdate } from "./core/update.js";
import { button, clearNotice, clearToasts, closeAllDialogs, confirmDialog, createTabs, h, showNotice, toast } from "./core/ui.js";
import guests from "./modules/guests/index.js";

// Urun modulleri buraya eklenir (README: "Yeni urun modulu").
const modules = [guests];

const safeLocalStorage = () => {
  try {
    return globalThis.localStorage;
  } catch {
    return null;
  }
};

async function main() {
  installClickGuard(document);
  const settingsKey = `${config.storagePrefix}:settings`;
  const ls = safeLocalStorage();
  const extra = { en: Object.assign({}, ...modules.map((m) => m.messages?.en ?? {})) };
  const edition = createEdition({ mode: config.mode, demoLimits: config.demoLimits });
  const panel = document.getElementById("panel");
  const nav = document.getElementById("nav");
  document.title = config.appName;

  let ctx = null;
  let currentId = modules[0].id;
  let reload = null; // acik ekranin, baska sekmede veri degisince cagrilacak yenileme islevi
  let missed = false; // ekran yuklenirken (reload bos) gelen dis degisiklik: ekran baglaninca bir kez yenilenir
  let runExternal = null;
  let barState = null; // kurulum / guncelleme seridinin durumu: null | "update" | "install" | "ios"
  let drawBar = () => {}; // PWA kurulunca atanir (dosyadan acilista serit yok)

  const applyTheme = () => {
    document.documentElement.dataset.theme = ctx.settings.theme;
  };

  const build = (settings) => {
    ctx = {
      config,
      store: ctx ? ctx.store : null,
      edition,
      settings,
      i18n: createI18n({ locale: settings.locale, currency: settings.currency, extra }),
      refresh: () => show(currentId),
      // Bildirim ve hata gosterimi (hata bildirimi kendiliginden kaybolmaz, kapat dugmesi vardir).
      // Warnings stay in the view as an in-page strip (not in the toast layer); everything else is a toast (core/ui.js).
      notify: (message, kind = "info") => (kind === "warn"
        ? showNotice(panel, message, { closeLabel: ctx.i18n.t("common.close") })
        : toast(message, { kind, closeLabel: ctx.i18n.t("common.close") })),
      clearTransient: () => { clearToasts(); clearNotice(); }, // the person changed the view: success toasts and the warning strip go
      fail: (err) => {
        console.error(err); // yalniz yerel konsol; hicbir yere gonderilmez
        ctx.notify(ctx.i18n.t(errorKey(err)), "error");
      },
      onExternalChange: (fn) => { reload = fn; if (fn && missed) { missed = false; if (runExternal) runExternal(); } },
      updateSettings: async (next) => {
        const focusId = document.activeElement && document.activeElement.id; // ayni denetime don
        const before = ctx.settings.locale;
        const saved = saveSettings(ls, settingsKey, next);
        if (langOf(before) !== langOf(saved.locale)) { closeAllDialogs(); ctx.clearTransient(); } // no window / notice stays in the old language
        build(saved);
        if (langOf(before) !== langOf(saved.locale) && ctx.store) for (const m of modules) if (m.onLocaleChange) await m.onLocaleChange(ctx);
        renderNav();
        renderHeader();
        drawBar(); // serit dil degisince yeni dilde yeniden cizilir
        await show(currentId);
        if (focusId) document.getElementById(focusId)?.focus();
      },
    };
    // Interface language and number / date format both follow settings.locale (en, de, fr, es, zh, tr).
    document.documentElement.lang = langOf(settings.locale);
    applyTheme();
  };

  const show = async (id) => {
    currentId = id;
    panel.setAttribute("aria-labelledby", `tab-${id}`);
    reload = null;
    if (id === "settings") return renderSettings(panel, ctx);
    const mod = modules.find((m) => m.id === id);
    try {
      await mod.render(panel, ctx);
    } catch (e) {
      panel.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: ctx.i18n.t("error.load") }));
      ctx.fail(e);
    }
  };

  // Top right on EVERY screen (rule 20): "Check for updates". Hosted copy: asks the service worker for a new version and switches with one tap;
  // downloaded single file: reads the small version.json (GET, nothing sent) and says when a newer file is out.
  const REFRESH_PATHS = ["M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8", "M21 3v5h-5", "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16", "M8 16H3v5"];
  const refreshIcon = () => {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    for (const [k, v] of [["viewBox", "0 0 24 24"], ["width", "22"], ["height", "22"], ["fill", "none"], ["stroke", "currentColor"], ["stroke-width", "2"], ["stroke-linecap", "round"], ["stroke-linejoin", "round"], ["aria-hidden", "true"], ["focusable", "false"]]) svg.setAttribute(k, v);
    for (const d of REFRESH_PATHS) { const p = document.createElementNS(ns, "path"); p.setAttribute("d", d); svg.append(p); }
    return svg;
  };
  const checkUpdate = async () => {
    const btn = document.getElementById("top-update");
    if (!btn || btn.disabled) return;
    const { t } = ctx.i18n;
    btn.disabled = true;
    btn.classList.add("is-busy");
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
      const b2 = document.getElementById("top-update");
      if (b2) { b2.disabled = false; b2.classList.remove("is-busy"); }
    }
  };
  const renderHeader = () => {
    const skip = document.querySelector(".skip-link");
    if (skip) skip.textContent = ctx.i18n.t("nav.skip");
    const label = ctx.i18n.t("upd.check");
    const btn = h("button", { type: "button", class: "iconbtn", id: "top-update", "aria-label": label, title: label, on: { click: checkUpdate } }, refreshIcon());
    document.getElementById("header-actions").replaceChildren(btn);
  };

  const renderNav = () => {
    const items = [
      ...modules.map((m) => ({ id: m.id, label: ctx.i18n.t(m.titleKey) })),
      { id: "settings", label: ctx.i18n.t("nav.settings") },
    ];
    nav.replaceChildren(createTabs({ items, selected: currentId, label: ctx.i18n.t("nav.label"), onSelect: (id) => { closeAllDialogs(); ctx.clearTransient(); return show(id); } }).element);
  };

  const nav0 = globalThis.navigator || {};
  build(loadSettings(ls, settingsKey, nav0.languages && nav0.languages.length ? [...nav0.languages] : [nav0.language]));
  document.getElementById("app-title").textContent = config.appName;
  renderHeader();

  let adapter;
  try {
    adapter = await createDefaultAdapter(globalThis, config.storagePrefix);
    const sync = createSync({ name: config.storagePrefix });
    const locks = globalThis.navigator && globalThis.navigator.locks ? globalThis.navigator.locks : null; // Web Locks varsa yazma kilit altinda
    ctx.store = createStore({ adapter, prefix: config.storagePrefix, schemaVersion: config.schemaVersion, locks, sync });
    await ctx.store.init();

    // Baska sekmede veri degisince acik ekran yeniden yuklenir (art arda gelenler birlestirilir).
    let busy = false;
    let again = false;
    const onExternal = async () => {
      if (busy) { again = true; return; }
      busy = true;
      try {
        if (reload) await reload();
        else missed = true; // gorunum henuz yuklenmedi: bildirim atilmaz, gorunum baglaninca yenilenir
      } catch (e) {
        ctx.fail(e);
      }
      busy = false;
      if (again) { again = false; onExternal(); }
    };
    runExternal = onExternal;
    sync.subscribe(onExternal);
  } catch (e) {
    panel.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: ctx.i18n.t(e && e.code === "newer_schema" ? "backup.error.newer_schema" : "storage.error") }));
    return;
  }

  // Hosted copy: when the browser could not keep the data on disk, a strip stays until the page is closed (the file:// strip is below).
  const warnVolatile = () => {
    if (isFileProtocol() || document.getElementById("volatile-warning")) return;
    document.getElementById("pwa-bar").before(
      h("div", { class: "banner banner-error row no-print", id: "volatile-warning", role: "alert" },
        h("span", { text: ctx.i18n.t("storage.volatile") }),
        button({ label: ctx.i18n.t("settings.backup"), variant: "primary", onClick: () => backupNow(ctx) })));
  };
  if (ctx.store.volatile) warnVolatile();
  ctx.store.onVolatile(warnVolatile);

  renderNav();
  await show(currentId);
  if (adapter.takeCorrupted && adapter.takeCorrupted().length) ctx.notify(ctx.i18n.t("storage.corrupt"), "error");

  // Opened straight from disk (single-file build): check that data persists; no service worker, no install bar.
  if (isFileProtocol()) {
    if (!(await probeStorage(adapter))) document.getElementById("pwa-bar").before(fileWarning({ onBackup: () => backupNow(ctx) }));
    return;
  }

  // PWA: kurulum ve guncelleme seridi. Serit bir DURUMdan cizilir (barState); dil degisince updateSettings ayni durumu yeni dilde yeniden cizer.
  const bar = document.getElementById("pwa-bar");
  const clearBar = () => { barState = null; bar.replaceChildren(); };
  const say = (text, ...actions) => bar.replaceChildren(h("div", { class: "banner row", role: "status" }, h("span", { text }), ...actions));
  let pwa = null;
  drawBar = () => {
    const { t } = ctx.i18n;
    const dismiss = () => button({ label: t("pwa.dismiss"), onClick: clearBar });
    if (barState === "update") say(t("pwa.updateAvailable"), button({ label: t("pwa.refresh"), variant: "primary", onClick: () => pwa.applyUpdate() }), dismiss());
    else if (barState === "install") say(t("pwa.installText"), button({ label: t("pwa.install"), variant: "primary", onClick: async () => { await pwa.promptInstall(); clearBar(); } }), dismiss());
    else if (barState === "ios") say(t("pwa.installIos"), dismiss());
    else bar.replaceChildren();
  };
  pwa = initPwa({
    onUpdate: () => { barState = "update"; drawBar(); },
    onInstallAvailable: () => { barState = "install"; drawBar(); },
  });
  if (pwa.ios && !pwa.standalone) { barState = "ios"; drawBar(); }
}

main().catch((e) => {
  console.error(e);
  document.getElementById("panel")?.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: "Something went wrong while starting the app. Reload the page and try again." }));
});
