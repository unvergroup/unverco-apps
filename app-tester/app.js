// UNVERCO App Tester kabugu: dil, tema, hash yonlendirme, kenar cubugu / alt sekme cubugu, ice aktarma, PWA bildirimleri.
// Kabuk ile ekranlar arasindaki sozlesme ctx nesnesidir. Dil degisince TUM kabuk ve acik ekran yeniden cizilir. Ag istegi yok.
import config from "./config.js";
import { LANGS, LANG_NAMES, createI18n, getMessages, loadMessages, matchLang } from "./core/i18n.js";
import { initPwa } from "./core/pwa.js";
import { checkForUpdate } from "./core/update.js";
import { errorKey } from "./core/safe.js";
import { parseRoute, keyOf } from "./core/route.js";
import { clearToasts, confirmDialog, h, setChildren, toast } from "./core/ui.js";
import { icon } from "./core/icons.js";
import { createHistory, pickStorage } from "./modules/tester/logic/history.js";
import { validateResults } from "./modules/tester/logic/validate.js";
import { SAMPLES } from "./modules/tester/logic/sample.js";
import { mountHome } from "./modules/tester/views/home.js";
import { mountSetup } from "./modules/tester/views/setup.js";
import { mountResults } from "./modules/tester/views/results.js";
import { mountHistory } from "./modules/tester/views/history.js";
import { mountSettings } from "./modules/tester/views/settings.js";
import { mountHelp } from "./modules/tester/views/help.js";

const NAV = [
  { id: "home", icon: "today", key: "nav.home", mount: mountHome },
  { id: "setup", icon: "sparkle", key: "nav.setup", mount: mountSetup },
  { id: "results", icon: "list", key: "nav.results", mount: mountResults },
  { id: "history", icon: "history", key: "nav.history", mount: mountHistory },
  { id: "settings", icon: "palette", key: "nav.settings", mount: mountSettings },
];
// Yardim sekme cubugunda yer almaz (5 sekme 390 px'te sigar); sag ustteki dugmeden ve Ayarlar'dan acilir.
const MOUNTS = { ...Object.fromEntries(NAV.map((s) => [s.id, s.mount])), help: mountHelp };
const SETTINGS_KEY = `${config.storagePrefix}:settings`;

function loadSettings(storage) {
  let s = {};
  try { s = JSON.parse(storage.getItem(SETTINGS_KEY) ?? "{}") || {}; } catch { s = {}; }
  return {
    lang: LANGS.includes(s.lang) ? s.lang : matchLang(globalThis.navigator?.language) ?? "en",
    theme: ["system", "light", "dark"].includes(s.theme) ? s.theme : "dark", // koyu varsayilan
  };
}

async function main() {
  const storage = pickStorage(globalThis);
  const panel = document.getElementById("panel");
  const nav = document.getElementById("side-nav");
  const topbar = document.getElementById("topbar");
  const tabbar = document.getElementById("tabbar");
  let settings = loadSettings(storage);
  try { await loadMessages(settings.lang); } catch (e) { console.error(e); settings = { ...settings, lang: "en" }; await loadMessages("en"); }
  let i18n = createI18n({ lang: settings.lang });
  let route = parseRoute(location.hash);
  let unmount = null;
  let shown = 0;
  let pwaBanner = null;
  const history = createHistory({ storage, prefix: config.storagePrefix });
  let afterNav = null; // ekran degisiminden SONRA gosterilecek bildirim (hashchange eski bildirimleri temizler)
  const flushAfterNav = () => { const f = afterNav; afterNav = null; if (f) f(); };

  const media = globalThis.matchMedia ? globalThis.matchMedia("(prefers-color-scheme: dark)") : null;
  const effectiveTheme = () => (settings.theme === "system" ? (media && !media.matches ? "light" : "dark") : settings.theme);
  const applyTheme = () => {
    const th = effectiveTheme();
    document.documentElement.dataset.theme = th;
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute("content", th === "dark" ? "#050816" : "#EEF3FF");
  };
  try { media?.addEventListener("change", () => { if (settings.theme === "system") applyTheme(); }); } catch { /* eski tarayici */ }

  const ctx = {
    config, history,
    get i18n() { return i18n; },
    get t() { return i18n.t; },
    get settings() { return settings; },
    navigate: async (to) => { if (location.hash === `#/${to}` || (to === "home" && !location.hash)) { await show(route); flushAfterNav(); } else location.hash = `#/${to}`; },
    refresh: () => show(route),
    notify: (message, kind = "info", opts = {}) => toast(message, { kind, ...opts, closeLabel: i18n.t("common.close") }),
    fail: (err) => { console.error(err); ctx.notify(i18n.t(errorKey(err)), "error"); }, // yalniz yerel konsol; hicbir yere gonderilmez
    confirm: async ({ title, message, confirmLabel }) => (await confirmDialog({ title, message, confirmLabel, cancelLabel: i18n.t("common.cancel"), danger: true })).confirmed,
    langOptions: () => LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] })),
    /** Metin -> dogrula -> gecmise ekle -> ana sayfa. Doner { ok } | { ok: false, code, params }. Asla firlatmaz. */
    async importText(text, name, source) {
      const v = validateResults(text);
      if (!v.ok) return v;
      try {
        history.add(v.data, { name, source });
      } catch (e) { ctx.fail(e); return { ok: false, code: "storage", params: {} }; }
      afterNav = () => ctx.notify(i18n.t("import.ok", { name }), "success");
      await ctx.navigate("home");
      return { ok: true };
    },
    importSample(kind) { return ctx.importText(JSON.stringify(SAMPLES[kind]), kind === "ship" ? i18n.t("home.sample.ship") : i18n.t("home.sample.dontship"), "sample"); },
    async deleteAll() {
      history.clear();
      try { storage.removeItem(SETTINGS_KEY); } catch { /* depo kapali */ }
      settings = loadSettings(storage);
      await loadMessages(settings.lang);
      i18n = createI18n({ lang: settings.lang });
      applyTheme();
      await show(route);
    },
    async setSettings(next) {
      const focusId = document.activeElement?.id;
      const langChanged = next.lang !== undefined && next.lang !== settings.lang;
      settings = { ...settings, ...next };
      try { storage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* depo kapali: yalniz bu oturum */ }
      await loadMessages(settings.lang);
      if (langChanged) { for (const d of document.querySelectorAll("dialog[open]")) d.close(); clearToasts(); } // acik pencere ve bildirim eski dilde kalmaz (1.1.1)
      i18n = createI18n({ lang: settings.lang });
      applyTheme();
      await show(route);
      if (focusId) document.getElementById(focusId)?.focus();
    },
  };

  // ---- kabuk ----
  const logoSrc = document.getElementById("brand-logo-src");
  const logoBlueSrc = document.getElementById("brand-logo-blue-src");
  const iconSrc = document.getElementById("app-icon-src");
  const logo = (cls) => {
    const gold = h("img", { class: "logo-gold", alt: "UNVERCO" }); gold.src = logoSrc.src;
    const blue = h("img", { class: "logo-blue", alt: "UNVERCO" }); blue.src = logoBlueSrc.src;
    return h("span", { class: `brand-logo ${cls}` }, gold, blue);
  };
  const appIcon = (cls) => { const im = h("img", { class: cls, alt: "" }); im.src = iconSrc.src; return im; };
  // Alt sekme cubugu kisa etiket kullanir (tab.*); erisilebilir ad uzun etikettir.
  const navLink = (s, cls) => h("a", { class: cls, id: `${cls === "tab" ? "tab" : "nav"}-${s.id}`, href: `#/${s.id}`, "aria-current": route.name === s.id ? "page" : null, "aria-label": cls === "tab" ? i18n.t(s.key) : null }, icon(s.icon, { size: cls === "tab" ? 22 : 20 }), h("span", { text: i18n.t(cls === "tab" ? `tab.${s.id}` : s.key) }));

  function paintChrome() {
    const t = i18n.t;
    document.documentElement.lang = i18n.lang;
    document.title = `UNVERCO ${t("app.name")}`;
    document.querySelector(".skip-link").textContent = t("nav.skip");
    document.body.dataset.screen = route.name;
    const brand = h("div", { class: "brand" }, appIcon("brand-icon"), h("div", {}, h("b", { text: t("app.short") }), h("small", { text: "UNVERCO" })));
    const foot = h("div", { class: "side-foot", id: "side-foot" }, icon("shield", { size: 16, cls: "foot-ico" }), h("span", { text: t("side.stays") }));
    nav.setAttribute("aria-label", t("nav.main"));
    setChildren(nav, logo("side-logo"), brand, ...NAV.map((s) => navLink(s, "side-link")), foot);
    tabbar.setAttribute("aria-label", t("nav.main"));
    setChildren(tabbar, ...NAV.map((s) => navLink(s, "tab")));
    const vol = document.getElementById("volatile-note");
    vol.hidden = !history.volatile;
    vol.textContent = t("storage.volatile");
    paintTopbar();
    paintPwa();
  }

  // Kalici standart (kural 20): HER ekranin sag ustunde "Check for updates" ve Yardim dugmesi; Ayarlar alt cubukta / kenar cubugunda her ekrandan bir dokunus.
  function paintTopbar() {
    const t = i18n.t;
    const upd = h("button", { type: "button", class: "iconbtn", id: "top-update", "aria-label": t("upd.check"), title: t("upd.check"), on: { click: () => ctx.checkUpdate() } }, icon("refresh"));
    const help = h("a", { class: "iconbtn", href: "#/help", id: "top-help", "aria-label": t("nav.help"), title: t("nav.help"), "aria-current": route.name === "help" ? "page" : null }, icon("help"));
    setChildren(topbar, h("div", { class: "topbrand" }, appIcon("brand-icon"), h("b", { text: t("app.short") })), h("div", { class: "actions" }, help, upd));
  }

  let checking = false;
  ctx.checkUpdate = async () => {
    if (checking) return;
    checking = true;
    const b = document.getElementById("top-update");
    if (b) { b.setAttribute("aria-busy", "true"); b.classList.add("spin"); }
    const t = i18n.t;
    try {
      const r = await checkForUpdate({ currentVersion: config.version, versionUrl: config.updateUrl, app: config.updateApp });
      document.getElementById("update-dlg")?.remove();
      if (r.kind === "sw-available" || r.kind === "available") {
        const dlg = h("dialog", { class: "dialog", id: "update-dlg", "aria-labelledby": "update-title" },
          h("h2", { id: "update-title", text: t("upd.available") }),
          h("p", { id: "update-msg", text: r.kind === "available" ? t("upd.fileAvailable", { v: r.version }) : t("upd.swReady") }),
          h("div", { class: "dialog-actions" },
            h("button", { type: "button", class: "btn btn-secondary", id: "update-later", text: t("common.close"), on: { click: () => dlg.close() } }),
            r.kind === "sw-available" ? h("button", { type: "button", class: "btn btn-primary", id: "update-now", text: t("upd.now"), on: { click: () => { dlg.close(); r.apply(); } } }) : null));
        dlg.addEventListener("close", () => dlg.remove());
        document.body.append(dlg);
        dlg.showModal();
      } else {
        const key = r.kind === "latest" ? "upd.latest" : r.kind === "offline" ? "upd.offline" : "upd.error";
        ctx.notify(t(key, { v: config.version }), "info", { ms: 6000 });
      }
    } catch (e) {
      console.error(e);
      ctx.notify(t("upd.error"), "info");
    } finally {
      checking = false;
      const b2 = document.getElementById("top-update");
      if (b2) { b2.removeAttribute("aria-busy"); b2.classList.remove("spin"); }
    }
  };

  const pwaBar = document.getElementById("pwa-bar");
  let pwa = null;
  function paintPwa() {
    const t = i18n.t;
    if (!pwaBanner || !pwa) { pwaBar.replaceChildren(); return; }
    const close = h("button", { class: "btn btn-ghost", type: "button", id: "pwa-dismiss", text: t("pwa.dismiss"), on: { click: () => { pwaBanner = null; paintPwa(); } } });
    if (pwaBanner === "update") setChildren(pwaBar, h("div", { class: "banner", role: "status" }, h("span", { text: t("pwa.update") }), h("button", { class: "btn btn-primary", type: "button", id: "pwa-refresh", text: t("pwa.refresh"), on: { click: () => pwa.applyUpdate() } }), close));
    else setChildren(pwaBar, h("div", { class: "banner", role: "status" }, h("span", { text: t("pwa.installText") }), h("button", { class: "btn btn-primary", type: "button", id: "pwa-install", text: t("pwa.install"), on: { click: async () => { await pwa.promptInstall(); pwaBanner = null; paintPwa(); } } }), close));
  }

  async function show(to) {
    const mine = ++shown;
    if (keyOf(to) !== keyOf(parseRoute(location.hash))) { try { history_replace(to); } catch { /* file:// */ } }
    route = to;
    if (unmount) { try { unmount(); } catch (e) { console.error(e); } unmount = null; }
    paintChrome();
    const root = h("div", { class: `screen screen-${to.name}` });
    setChildren(panel, root);
    try {
      const mount = MOUNTS[to.name] ?? NAV[0].mount;
      const cleanup = await mount(ctx, root, to.param);
      if (mine !== shown) { if (typeof cleanup === "function") cleanup(); return; }
      if (typeof cleanup === "function") unmount = cleanup;
    } catch (e) {
      if (mine !== shown) return;
      setChildren(panel, h("p", { class: "banner banner-error", role: "alert", text: i18n.t("error.load") }));
      console.error(e);
    }
  }
  const history_replace = (to) => globalThis.history.replaceState(null, "", `#/${to.name}${to.param ? "/" + to.param : ""}`);

  window.addEventListener("hashchange", async () => {
    const next = parseRoute(location.hash);
    if (keyOf(next) === keyOf(route)) return;
    for (const d of document.querySelectorAll("dialog[open]")) d.close();
    clearToasts();
    await show(next);
    const a = document.activeElement;
    if (!a || a === document.body || panel.contains(a)) panel.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    flushAfterNav();
  });
  // Baska sekmede veri degisince (storage olayi) acik ekran yenilenir.
  window.addEventListener("storage", (e) => { if (e.key === history.key) show(route); });

  applyTheme();
  await show(route);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.ready();
  if (history.takeCorrupted()) ctx.notify(i18n.t("storage.corrupt"), "error");

  pwa = initPwa({
    onUpdate: () => { pwaBanner = "update"; paintPwa(); },
    onInstallAvailable: () => { pwaBanner = "install"; paintPwa(); },
  });
}

main().catch((e) => {
  console.error(e);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.fail();
  const text = getMessages(document.documentElement.lang)["error.start"] ?? "Something went wrong while starting the app. Reload the page and try again.";
  { const pn = document.getElementById("panel"); if (pn) setChildren(pn, h("p", { class: "banner banner-error", role: "alert", text })); }
});
