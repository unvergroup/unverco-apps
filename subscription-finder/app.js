// Uygulama kabugu: depo, tema, yonlendirici (#/found, #/upcoming, #/import, #/report, #/settings), kenar cubugu (masaustu) ve alt gezinme (telefon:
// Found · Upcoming · (+) · Import · Report). Sag ustte HER ekranda iki dugme: guncelleme denetimi (core/update.js) ve Ayarlar. Hicbir kullanici verisi cihaz disina gitmez.
import config from "./config.js";
import { createDefaultAdapter, createStore } from "./core/store.js";
import { createI18n, getMessages, loadMessages, deviceLang, langPatch, dateOrderFor, paperFor, LANG_DEFAULTS } from "./core/i18n.js";
import { setMoneyCurrency } from "./core/money.js";
import { createSync } from "./core/sync.js";
import { initPwa } from "./core/pwa.js";
import { checkForUpdate } from "./core/update.js";
import { todayIso } from "./core/dates.js";
import { h, toast, clearToasts, closeAllDialogs, confirmDialog, btn, openDialog } from "./core/ui.js";
import { icon } from "./core/icons.js";
import { requestPrint } from "./core/print.js";
import { ensureSeed, loadState, savePrefs, markNotSubscription, unhide } from "./modules/finder/data.js";
import { mountFound } from "./modules/finder/views/found.js";
import { mountImport } from "./modules/finder/views/import.js";
import { mountUpcoming } from "./modules/finder/views/upcoming.js";
import { mountReport } from "./modules/finder/views/report.js";
import { mountSettings } from "./modules/finder/views/settings.js";
import { openManual } from "./modules/finder/views/dialogs.js";
import { openHelp } from "./modules/finder/views/help.js";

// Masaustu yan menu: Found, Upcoming, Add statement, Report, Settings (+ Add subscription). Telefon alt menu: Found · Upcoming · (+) · Import · Report.
const NAV = [
  { id: "found", icon: "search", key: "nav.found" },
  { id: "upcoming", icon: "calendar", key: "nav.upcoming" },
  { id: "import", icon: "upload", key: "nav.import" },
  { id: "report", icon: "printer", key: "nav.report" },
  { id: "settings", icon: "settings", key: "nav.settings" },
];
const SCREENS = { found: mountFound, upcoming: mountUpcoming, import: mountImport, report: mountReport, settings: mountSettings };

function parseRoute(hash) {
  const [name, param] = String(hash || "").replace(/^#\/?/, "").split("/");
  return SCREENS[name] ? { name, param: param || "" } : { name: "found", param: "" };
}

async function main() {
  const adapter = await createDefaultAdapter(globalThis, config.storagePrefix);
  const sync = createSync({ name: config.storagePrefix });
  const locks = globalThis.navigator && globalThis.navigator.locks ? globalThis.navigator.locks : null;
  const store = createStore({ adapter, prefix: config.storagePrefix, schemaVersion: config.schemaVersion, locks, sync });
  await store.init();
  // Ilk acilis: cihaz dili (navigator.languages sirasiyla) ve onun bicim / para birimi DISKE yazilir (hata 49: yenilemede dil kaybolmasin).
  // Kayitli tercih varsa ensureSeed hicbir seye dokunmaz.
  const lang0 = deviceLang(globalThis.navigator);
  document.documentElement.lang = lang0; // ilk boyamada dogru dil (kayitli tercih yuklenince show() gunceller)
  await ensureSeed(store, { lang: lang0, locale: LANG_DEFAULTS[lang0].locale, currency: LANG_DEFAULTS[lang0].currency });

  const screen = document.getElementById("screen");
  const topbar = document.getElementById("topbar");
  const sidebar = document.getElementById("sidebar");
  const bottomnav = document.getElementById("bottomnav");
  const banners = document.getElementById("banners");
  let route = parseRoute(location.hash);
  let keepUndo = false; // islemin kendi yonlendirmesi (Delete all -> found, geri yukle -> found) Undo bildirimini korur
  let shown = 0;

  const ctx = {
    config, store, sync,
    // Orijinal UNVERCO logosu (ABD'ye donuk urun: ® isaretsiz takim). Koyu tema: altin; acik tema ve beyaz kagit: mavi.
    logoSrc: (on = document.documentElement.dataset.theme) => document.getElementById(on === "light" || on === "paper" ? "logo-blue" : "logo-gold").src,
    appIconSrc: () => document.getElementById("appicon-src").src,
    today: () => todayIso(new Date()),
    navigate: (to) => { if (location.hash === `#/${to}`) show(parseRoute(location.hash)); else { keepUndo = true; location.hash = `#/${to}`; } },
    refresh: () => show(route, { keepFocus: true }),
    notify: (msg, kind = "info", opts = {}) => toast(msg, { kind, closeLabel: ctx.i18n.t("common.close"), ...opts }),
    fail: (e) => {
      const k = `err.${e && e.code}`;
      if (ctx.i18n.t(k) === k) console.error(e); // beklenmeyen hata: yalniz yerel konsol; hicbir yere gonderilmez
      ctx.notify(ctx.i18n.t(k) !== k ? ctx.i18n.t(k) : ctx.i18n.t("err.generic"), "error");
    },
    confirm: ({ title, message, confirmLabel, danger = true }) => confirmDialog({ title, message, confirmLabel: confirmLabel ?? ctx.i18n.t("common.delete"), cancelLabel: ctx.i18n.t("common.cancel"), danger, closeLabel: ctx.i18n.t("common.close") }),
    setPrefs: async (patch) => {
      await savePrefs(store, patch);
      await show(route, { keepFocus: true });
    },
    // Dil degisimi: bicim yeni dile uyar; para birimi, kagit, tarih sirasi secimi korunur (core/i18n.js langPatch).
    setLang: (lang) => ctx.setPrefs(langPatch(ctx.prefs, lang)),
    quickAdd: () => openManual(ctx),
    // Yardim (kural 32): baslangic, sonuc ve Ayarlar ekranlarindan acilir.
    openHelp: () => openHelp(ctx),
    // "Not a subscription": kalici kural (ayni satici bir daha onerilmez). Geri alinabilir.
    markNot: async (key, name) => { try { await ctx.change(() => markNotSubscription(store, key, name), ctx.i18n.t("detail.hiddenDone", { name })); ctx.refresh(); } catch (e) { ctx.fail(e); } },
    unhide: async (key, name) => { try { await ctx.change(() => unhide(store, key), ctx.i18n.t("hidden.restored", { name })); ctx.refresh(); } catch (e) { ctx.fail(e); } },
    // Veri degistiren her islem: once tum verinin anlik goruntusu, sonra islem, sonra "Geri al"li bildirim (tek atomik geri yukleme).
    change: async (fn, message) => {
      const snap = await store.exportAll();
      const out = await fn();
      const msg = typeof message === "function" ? message(out) : message;
      document.getElementById("undo-last")?.closest(".toast")?.remove(); // yalniz SON degisiklik geri alinir (eski anlik goruntu yeni isi silmesin)
      ctx.notify(msg || ctx.i18n.t("done.saved"), "info", { timeout: 6000, action: { label: ctx.i18n.t("common.undo"), id: "undo-last", run: async () => {
        try { await store.importAll(snap); ctx.notify(ctx.i18n.t("common.undone")); await show(route, { keepFocus: true }); } catch (e) { ctx.fail(e); }
      } } });
      return out;
    },
    // Tek yazdirma kapisi: belge modeli (report.js) cagirandan gelir, core/print.js cizer ve teslim eder.
    print: async (model, paperOverride) => {
      try {
        const today = ctx.today();
        const paper = paperOverride || ctx.prefs.paper;
        const out = await requestPrint({ model, paper, title: model.title, filename: `${config.fileSlug}-report-${today}`, logoSrc: ctx.logoSrc("paper") });
        if (out === "downloaded") ctx.notify(ctx.i18n.t("print.downloaded"));
      } catch (e) {
        console.error(e);
        ctx.notify(ctx.i18n.t("print.error"), "error");
      }
    },
  };

  // Marka: uygulama simgesi + orijinal UNVERCO logosu (oran korunur, yeniden cizilmez, ® yok) + uygulamanin YEREL adi (app.wordmark;
  // de "Abo-Finder", zh "订阅查找器" ...). Neon vurgu app.wordAccent'tir ve adin SONUDUR (bitisik yazilir: "Abo-" + "Finder").
  const wordmark = () => {
    const full = ctx.i18n.t("app.wordmark"), acc = ctx.i18n.t("app.wordAccent");
    const pre = acc && full.endsWith(acc) ? full.slice(0, full.length - acc.length) : full;
    return h("span", { class: "wordmark", "aria-label": full }, pre, pre === full ? null : h("em", { text: acc }));
  };
  const brand = (cls = "") => h("div", { class: `brand ${cls}` },
    h("img", { class: "appicon", src: ctx.appIconSrc(), alt: "" }),
    h("div", {}, h("img", { src: ctx.logoSrc(), alt: "UNVERCO", class: "brandlogo" }),
      wordmark(),
      cls === "side" ? h("small", { class: "tagline", text: ctx.i18n.t("app.subtitle") }) : null));

  const paintChrome = (st) => {
    const { t } = ctx.i18n;
    document.documentElement.lang = ctx.i18n.lang;
    document.title = `${t("app.name")}`;
    document.querySelector(".skip-link").textContent = t("nav.skip");
    // Alt gezinme KISA etiket kullanir; erisilebilir ad her zaman tam addir.
    const link = (n, extra = {}) => h("a", { href: `#/${n.id}`, id: `${extra.prefix || "nav"}-${n.id}`, "aria-current": route.name === n.id ? "page" : undefined, "aria-label": extra.prefix ? t(n.key) : undefined }, icon(n.icon), h("span", { text: extra.prefix ? t(`nav.short.${n.id}`) : t(n.key) }));
    const foot = st.hasData ? h("div", { class: "foot" }, h("b", { text: ctx.i18n.tn("side.count", st.summary.count) }), t("side.year", { amount: ctx.i18n.formatCurrency(st.summary.yearlyMinor) })) : null;
    sidebar.setAttribute("aria-label", t("nav.main"));
    sidebar.replaceChildren(brand("side"), h("nav", { "aria-label": t("nav.main") }, NAV.map((n) => link(n))),
      btn({ label: t("manual.title"), ariaLabel: t("manual.title"), cls: "primary add", icon: "plus", id: "side-add", onClick: () => ctx.quickAdd() }), ...(foot ? [foot] : []));
    bottomnav.setAttribute("aria-label", t("nav.main"));
    const bn = [NAV[0], NAV[1], null, NAV[2], NAV[3]];
    bottomnav.replaceChildren(...bn.map((n) => (n ? link(n, { prefix: "bn" }) : h("button", { type: "button", class: "fab", id: "fab-add", "aria-label": t("manual.title"), on: { click: () => ctx.quickAdd() } }, icon("plus")))));
  };

  /** Ekranin sag ust eylemleri (telefonda marka yaninda). */
  // Kalici standart (28 Kasim 2026): HER ekranda, kurulum dahil, her genislikte iki dugme: guncelleme denetimi ve Ayarlar disligi
  // (kural 19: telefonda Ayarlar ve dil tek dokunusta). Ekranin kendi dugmeleri bunlarin soluna gelir.
  ctx.setActions = (...nodes) => {
    const upd = h("button", { type: "button", class: "iconbtn", id: "top-update", "aria-label": ctx.i18n.t("upd.check"), title: ctx.i18n.t("upd.check"), on: { click: () => ctx.checkUpdate() } }, icon("refresh"));
    const gear = h("a", { class: "iconbtn", href: "#/settings", id: "top-settings", "aria-label": ctx.i18n.t("nav.settings"), title: ctx.i18n.t("nav.settings"), "aria-current": route.name === "settings" ? "page" : undefined }, icon("settings"));
    topbar.replaceChildren(brand("top"), h("div", { class: "actions" }, ...nodes.filter((n) => n && n.id !== "top-settings"), upd, gear));
  };

  // Guncelleme denetimi: barindirilan surumde servis calisani, indirilen dosyada version.json (yalniz config.updateUrl). Veri silinmez.
  let checking = false;
  ctx.checkUpdate = async () => {
    if (checking) return;
    checking = true;
    const b = document.getElementById("top-update");
    if (b) { b.setAttribute("aria-busy", "true"); b.classList.add("spin"); }
    const { t } = ctx.i18n;
    try {
      const r = await checkForUpdate({ currentVersion: config.version, versionUrl: config.updateUrl, app: config.updateApp });
      document.getElementById("update-dlg")?.remove();
      if (r.kind === "sw-available" || r.kind === "available") {
        const d = openDialog({ title: t("upd.available"), id: "update-dlg", closeLabel: t("common.close") });
        d.body.append(h("p", { id: "update-msg", text: r.kind === "available" ? t("upd.fileAvailable", { v: r.version }) : t("upd.swReady") }));
        d.foot.append(btn({ label: t("common.close"), id: "update-later", onClick: () => d.close() }));
        if (r.kind === "sw-available") d.foot.append(btn({ label: t("upd.now"), cls: "primary", icon: "refresh", id: "update-now", onClick: () => { d.close(); r.apply(); } }));
      } else {
        const key = r.kind === "latest" ? "upd.latest" : r.kind === "offline" ? "upd.offline" : "upd.error";
        ctx.notify(t(key, { v: config.version }), "info", { timeout: 6000 });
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

  const show = async (to, { keepFocus = false } = {}) => {
    const mine = ++shown;
    if (to.name !== route.name || to.param !== route.param) closeAllDialogs(); // baska ekrana gecerken acik pencereler kapanir (kural 33)
    route = to;
    const today = ctx.today();
    const st = await loadState(store, today);
    if (mine !== shown) return;
    const p = st.prefs;
    await loadMessages(p.lang);
    if (ctx.i18n && ctx.i18n.lang !== p.lang) { clearToasts(); closeAllDialogs(); } // eski dilde yazilmis bildirim / pencere kalmaz
    ctx.prefs = { ...p, paper: paperFor(p), dateOrder: dateOrderFor(p) }; // bos ("") kagit / tarih sirasi = dilin varsayilani
    ctx.i18n = createI18n({ lang: p.lang, locale: p.locale, currency: p.currency });
    setMoneyCurrency(p.currency);
    const theme = p.theme === "system" ? (globalThis.matchMedia && globalThis.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : p.theme;
    document.documentElement.dataset.theme = theme;
    const focusId = keepFocus && document.activeElement ? document.activeElement.id : "";
    paintChrome(st);
    ctx.setActions();
    banners.replaceChildren();
    const stage = h("div", { class: "stage" });
    try {
      await SCREENS[route.name](ctx, stage, { state: st, today, param: route.param, banners });
    } catch (e) {
      console.error(e);
      stage.replaceChildren(h("p", { class: "banner-card glass", role: "alert", text: ctx.i18n.t("err.load") }));
    }
    if (mine !== shown) return;
    screen.replaceChildren(stage);
    if (focusId && document.getElementById(focusId)) document.getElementById(focusId).focus({ preventScroll: true });
  };
  ctx.show = show;

  window.addEventListener("hashchange", async () => {
    const next = parseRoute(location.hash);
    // Kullanici ekran degistirince Undo bildirimi kapanir (yeni ekranda Today sayisini ortmesin; cihaz turu C4).
    if (!keepUndo) document.querySelectorAll("#undo-last").forEach((b) => b.closest(".toast")?.remove());
    keepUndo = false;
    await show(next);
    document.getElementById("main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
  // Baska sekmede veri degisince acik ekran yenilenir (pencere aciksa dokunulmaz).
  sync.subscribe(() => { if (!document.querySelector("dialog[open]")) show(route, { keepFocus: true }); });
  try { globalThis.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => { if (ctx.prefs && ctx.prefs.theme === "system") show(route, { keepFocus: true }); }); } catch { /* eski tarayici */ }

  await show(route);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.ready();
  if (adapter.volatile) ctx.notify(ctx.i18n.t("storage.volatile"), "error");
  // Tek dosya paketi (paketleyici config'e "edition" ekler) servis calisani kaydetmez: yaninda sw.js yoktur, http'de de sessizce atlanir.
  if (!config.edition) {
    const pwa = initPwa({ onUpdate: () => ctx.notify(ctx.i18n.t("pwa.update"), "info", { timeout: 0, action: { label: ctx.i18n.t("upd.now"), id: "pwa-update-now", run: () => pwa.applyUpdate() } }) });
  }
}

main().catch((e) => {
  console.error(e);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.fail();
  const text = getMessages(document.documentElement.lang)["err.start"] ?? "Something went wrong while starting the app. Reload the page and try again.";
  document.getElementById("screen")?.replaceChildren(h("p", { class: "banner-card glass", role: "alert", text }));
});
