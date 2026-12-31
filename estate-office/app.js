// UNVERCO Estate Office: uygulama baslangici. Depo, tercihler, gezinme (hash rotalari), PWA.
import config from "./config.js";
import { createDefaultAdapter, createStore } from "./core/store.js";
import { createI18n } from "./core/i18n.js";
import { loadSettings, saveSettings } from "./core/settings.js";
import { initPwa } from "./core/pwa.js";
import { checkForUpdate } from "./core/update.js";
import { errorKey } from "./core/safe.js";
import { createSync } from "./core/sync.js";
import { button, h, toast } from "./core/ui.js";
import { DEF } from "./eo/defs.js";
import { watchLayout } from "./eo/fit.js";
import { chip, closeAllDialogs, detailScreen, dueText, listScreen, loadAll, openForm, removeRecord } from "./eo/engine.js";
import { bindEngine } from "./eo/hooks.js";
import { icon } from "./eo/icons.js";
import { isOn, loadPrefs, savePrefs, THEMES } from "./eo/prefs.js";
import { dueItems } from "./eo/reports.js";
import { bridgeScreen } from "./eo/screen-bridge.js";
import { listPrintScreen, recordPrintScreen, reportScreen, reportsHub, setRunningHead } from "./eo/screen-docs.js";
import { checklistRun, checklistsScreen, dueScreen, helpScreen, moreScreen, navItems, settingsScreen } from "./eo/screen-misc.js";

bindEngine({ openForm, removeRecord, chip, dueText });

const safeLocalStorage = () => {
  try { return globalThis.localStorage; } catch { return null; }
};
const THEME_COLOR = { day: "#f5f1e6", dusk: "#0a1a15", night: "#0b0b0c" };

async function main() {
  const ls = safeLocalStorage();
  const settingsKey = `${config.storagePrefix}:settings`;
  const prefsKey = `${config.storagePrefix}:prefs`;
  const panel = document.getElementById("panel");
  const rail = document.getElementById("nav");
  const tabbar = document.getElementById("tabbar");
  const bar = document.getElementById("pwa-bar");
  document.title = config.appName;

  let reload = null; // acik ekranin, baska sekmede veri degisince cagrilacak yenileme islevi
  let seq = 0; // rota sirasi: gec biten eski cizim yenisinin ustune yazmasin

  const ctx = {
    config,
    store: null,
    settings: loadSettings(ls, settingsKey),
    prefs: loadPrefs(ls, prefsKey),
    i18n: null,
    isOn: (mod) => isOn(ctx.prefs, mod),
    notify: (message, kind = "info") => toast(message, { kind, closeLabel: "Close" }),
    fail: (err) => {
      console.error(err); // yalniz yerel konsol; hicbir yere gonderilmez
      ctx.notify(err?.userMessage ?? ctx.i18n.t(errorKey(err)), "error");
    },
    onExternalChange: (fn) => { reload = fn; },
    go: (route) => { if (location.hash === route) render(); else location.hash = route; },
    refresh: () => render(),
    setPrefs: (patch) => {
      ctx.prefs = savePrefs(ls, prefsKey, { ...ctx.prefs, ...patch });
      applyTheme();
      drawChrome();
    },
    updateSettings: async (next) => {
      ctx.settings = saveSettings(ls, settingsKey, next);
      ctx.i18n = createI18n({ locale: ctx.settings.locale, currency: ctx.settings.currency });
      await render();
    },
    checkUpdate: () => checkUpdate(),
  };
  ctx.i18n = createI18n({ locale: ctx.settings.locale, currency: ctx.settings.currency });

  const applyTheme = () => {
    document.documentElement.dataset.theme = ctx.prefs.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[ctx.prefs.theme]);
  };
  applyTheme();
  watchLayout(panel);

  // ---- Guncelleme (kural 20: her ekranda sag ustte)
  const say = (text, ...actions) => bar.replaceChildren(h("div", { class: "banner row", role: "status" }, h("span", { text }), h("span", { class: "row" }, ...actions)));
  const dismiss = () => button({ label: "Dismiss", onClick: () => bar.replaceChildren() });
  let checking = false;
  async function checkUpdate() {
    if (checking) return;
    checking = true;
    const { t } = ctx.i18n;
    try {
      const r = await checkForUpdate({ currentVersion: config.version, versionUrl: config.updateUrl, app: config.updateApp });
      if (r.kind === "sw-available") say(t("upd.swReady"), button({ label: t("upd.now"), variant: "primary", onClick: () => r.apply() }), dismiss());
      else if (r.kind === "available") say(t("upd.fileAvailable", { v: r.version }), dismiss());
      else if (r.kind === "manual") say(t("upd.fileManual"), dismiss());
      else ctx.notify(t(r.kind === "latest" ? "upd.latest" : r.kind === "offline" ? "upd.offline" : "upd.error", { v: config.version }), "info");
    } catch {
      ctx.notify(t("upd.error"), "info");
    } finally {
      checking = false;
    }
  }

  // ---- Kabuk: yan gezinme, ust cubuk, telefon sekmeleri
  const route = () => (location.hash && location.hash.startsWith("#/") ? location.hash : "#/bridge");
  const section = (r) => {
    const [, a, b] = r.split("/");
    if (a === "r") return `#/l/${b}`; // ayrinti sayfasi kendi listesinin altinda
    if (a === "print" || a === "reports") return "#/reports";
    if (a === "checklists") return "#/checklists";
    return a === "l" ? `#/l/${DEF[b]?.parent ? DEF[b].parent.def : b}` : `#/${a}`;
  };
  let overdue = 0;
  let properties = [];
  function drawChrome() {
    const here = section(route());
    const groups = navItems(ctx);
    rail.replaceChildren(...groups.map((g) => [g.group ? h("p", { class: "nav-group", text: g.group }) : null, g.items.map((it) => h("a", { href: it.route, "aria-current": it.route === here ? "page" : null }, icon(it.icon, { size: 18 }), h("span", { text: it.label }), it.route === "#/due" && overdue ? h("span", { class: "badge", "aria-label": `${overdue} overdue`, translate: "no", text: String(overdue) }) : null))]).flat(2).filter(Boolean));

    const tabs = [{ route: "#/bridge", label: "Overview", icon: "estate" }];
    if (ctx.isOn("stays")) tabs.push({ route: "#/l/stays", label: "Calendar", icon: "cal" });
    if (ctx.isOn("maintenance")) tabs.push({ route: "#/l/tasks", label: "Upkeep", icon: "wrench" });
    if (ctx.isOn("valuables")) tabs.push({ route: "#/l/valuables", label: "Collection", icon: "frame" });
    if (tabs.length < 4) tabs.push({ route: "#/due", label: "Due", icon: "bell" });
    tabs.push({ route: "#/more", label: "Menu", icon: "more" });
    const inTabs = tabs.some((t) => t.route === here);
    tabbar.replaceChildren(...tabs.map((t) => h("a", { href: t.route, "aria-current": t.route === here || (t.route === "#/more" && !inTabs) ? "page" : null }, icon(t.icon, { size: 22 }), h("span", { text: t.label }))));

    const sel = document.getElementById("property-select");
    sel.replaceChildren(h("option", { value: "", text: properties.length ? "All properties" : "No property yet" }), ...properties.map((v) => h("option", { value: v.id, text: DEF.properties.name(v) || "(no name)", translate: "no" })));
    sel.value = properties.some((v) => v.id === ctx.prefs.propertyId) ? ctx.prefs.propertyId : "";
    for (const b of document.querySelectorAll("#theme-seg button")) b.setAttribute("aria-pressed", String(b.dataset.theme === ctx.prefs.theme));
  }
  document.getElementById("property-select").addEventListener("change", (e) => { ctx.setPrefs({ propertyId: e.target.value }); render(); });
  document.getElementById("theme-seg").replaceChildren(...THEMES.map((t) => h("button", { type: "button", dataset: { theme: t }, text: { day: "Ivory", dusk: "Estate", night: "Onyx" }[t], on: { click: () => ctx.setPrefs({ theme: t }) } })));
  document.getElementById("btn-update").addEventListener("click", checkUpdate);

  async function render() {
    const mine = ++seq;
    closeAllDialogs();
    setRunningHead("");
    reload = null;
    const r = route();
    const safe = (x) => { try { return decodeURIComponent(x ?? ""); } catch { return ""; } }; // bozuk adres ("%") uygulamayi dusurmez: Overview acilir
    const [, a, b, c, d] = r.split("/").map(safe);
    // Ekran kendi kutusuna cizilir; kutu ancak bu rota hala gecerliyse yerine konur.
    const box = document.createElement("div");
    try {
      const { data, env } = await loadAll(ctx);
      properties = [...data.properties].sort((x, y) => DEF.properties.name(x).localeCompare(DEF.properties.name(y)));
      if (ctx.prefs.propertyId && !properties.some((v) => v.id === ctx.prefs.propertyId)) ctx.prefs = savePrefs(ls, prefsKey, { ...ctx.prefs, propertyId: "" });
      // Rozet sayimi hata verse bile ekran (ozellikle Ayarlar: yedek, geri yukleme, silme) acilir.
      try { overdue = dueItems(data, env, { propertyId: ctx.prefs.propertyId, isOn: ctx.isOn }).filter((i) => i.state === "overdue").length; } catch { overdue = 0; }
      const def = Object.hasOwn(DEF, b) ? DEF[b] : undefined; // "constructor" gibi miras anahtarlar tanim degildir
      if (a === "l" && def && !def.parent && !def.hidden && ctx.isOn(def.mod)) await listScreen(box, ctx, def);
      else if (a === "r" && def && def.children && ctx.isOn(def.mod)) await detailScreen(box, ctx, def, c);
      else if (a === "due") await dueScreen(box, ctx);
      else if (a === "checklists" && ctx.isOn("checklists")) {
        if (b === "start") await checklistRun(box, ctx, { templateId: c });
        else if (b === "run") await checklistRun(box, ctx, { runId: c });
        else await checklistsScreen(box, ctx);
      } else if (a === "reports") await (b ? reportScreen(box, ctx, b, c) : reportsHub(box, ctx));
      else if (a === "print" && b === "list") await listPrintScreen(box, ctx, c, d);
      else if (a === "print" && b === "rec") await recordPrintScreen(box, ctx, c, d);
      else if (a === "settings") await settingsScreen(box, ctx);
      else if (a === "help") await helpScreen(box, ctx);
      else if (a === "more") await moreScreen(box, ctx);
      else await bridgeScreen(box, ctx);
    } catch (e) {
      box.replaceChildren(h("section", { class: "screen" }, h("p", { class: "banner banner-error", role: "alert", text: ctx.i18n.t("error.load") })));
      ctx.fail(e);
    }
    if (mine !== seq) return;
    panel.replaceChildren(box);
    drawChrome();
  }

  let adapter;
  try {
    adapter = await createDefaultAdapter(globalThis, config.storagePrefix);
    const sync = createSync({ name: config.storagePrefix });
    const locks = globalThis.navigator && globalThis.navigator.locks ? globalThis.navigator.locks : null;
    ctx.store = createStore({ adapter, prefix: config.storagePrefix, schemaVersion: config.schemaVersion, locks, sync });
    await ctx.store.init();
    try { globalThis.navigator?.storage?.persist?.()?.catch?.(() => {}); } catch { /* desteklenmiyor */ }
    let busy = false;
    let again = false;
    const onExternal = async () => {
      if (busy) { again = true; return; }
      busy = true;
      try { if (reload) await reload(); } catch (e) { ctx.fail(e); }
      busy = false;
      if (again) { again = false; onExternal(); }
    };
    sync.subscribe(onExternal);
  } catch (e) {
    panel.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: ctx.i18n.t(e && e.code === "newer_schema" ? "backup.error.newer_schema" : "storage.error") }));
    if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.ready();
    return;
  }

  // "Skip to content" bir rota degildir: adres degismez, odak icerige gecer.
  document.getElementById("skip-link")?.addEventListener("click", (e) => { e.preventDefault(); panel.focus(); panel.scrollIntoView(); });
  globalThis.addEventListener("hashchange", () => { render().then(() => { panel.focus({ preventScroll: true }); globalThis.scrollTo(0, 0); }); });
  await render();
  if (adapter.takeCorrupted && adapter.takeCorrupted().length) ctx.notify(ctx.i18n.t("storage.corrupt"), "error");
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.ready();

  const pwa = initPwa({
    onUpdate: () => say(ctx.i18n.t("pwa.updateAvailable"), button({ label: ctx.i18n.t("pwa.refresh"), variant: "primary", onClick: () => pwa.applyUpdate() }), dismiss()),
    onInstallAvailable: () => say("Install Estate Office on this device to open it like an app, even without a connection.", button({ label: "Install", variant: "primary", onClick: async () => { await pwa.promptInstall(); bar.replaceChildren(); } }), dismiss()),
  });
  if (pwa.ios && !pwa.standalone) say(ctx.i18n.t("pwa.installIos"), dismiss());
}

main().catch((e) => {
  console.error(e);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.fail();
  document.getElementById("panel")?.replaceChildren(h("p", { class: "banner banner-error", role: "alert", text: "Something went wrong while starting the app. Reload the page and try again." }));
});
