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
import { ensureSeed, loadState, loadSample, removeSampleData, savePrefs, markNotSubscription, unhide } from "./modules/finder/data.js";
import { mountFound } from "./modules/finder/views/found.js";
import { mountImport } from "./modules/finder/views/import.js";
import { mountUpcoming } from "./modules/finder/views/upcoming.js";
import { mountReport } from "./modules/finder/views/report.js";
import { mountSettings } from "./modules/finder/views/settings.js";
import { openManual } from "./modules/finder/views/dialogs.js";
import { openHelp } from "./modules/finder/views/help.js";
import { isDemo } from "./modules/finder/views/common.js";
import { mountProof } from "./modules/refund/views/proof.js";
import { mountCase } from "./modules/refund/views/case.js";
import { mountRecord } from "./modules/refund/views/record.js";
import { mountDispute } from "./modules/refund/views/dispute.js";
import { migrateToV2 } from "./modules/refund/migrate.js";
import { createProofStore, createIdbBackend, filesSupported, referencedShas } from "./modules/refund/proof-store.js";
import { imageTools } from "./modules/refund/image-tools.js";
import { loadRrSample, removeRrSample, markRrSampleWanted, rrSamplePending } from "./modules/refund/sample.js";

// Suren cok adimli yazma sayaci (yalniz okunur isaret; davranisi degistirmez). Kasif ve e2e olcumu islem bitince alir.
const busy = async (fn) => {
  globalThis.__kasifBekleyen = (globalThis.__kasifBekleyen || 0) + 1;
  try { return await fn(); } finally { globalThis.__kasifBekleyen = Math.max(0, (globalThis.__kasifBekleyen || 1) - 1); }
};

// Masaustu yan menu: Found, Upcoming, Add statement, Report, Settings (+ Add subscription). Telefon alt menu: Found · Upcoming · (+) · Import · Report.
const NAV = [
  { id: "found", icon: "search", key: "nav.found" },
  { id: "upcoming", icon: "calendar", key: "nav.upcoming" },
  { id: "import", icon: "upload", key: "nav.import" },
  { id: "proof", icon: "shield", key: "nav.proof" },
  { id: "report", icon: "printer", key: "nav.report" },
  { id: "settings", icon: "settings", key: "nav.settings" },
];
const SCREENS = { found: mountFound, upcoming: mountUpcoming, import: mountImport, proof: mountProof, case: mountCase, record: mountRecord, dispute: mountDispute, report: mountReport, settings: mountSettings };
const RR_ROUTES = ["proof", "case", "record", "dispute"];
// Demo derlemesinde Refund Ready rotalari yoktur: Found'a duser (isDemo tek kaynak: views/common.js).
const navFor = (ctx) => (isDemo(ctx) ? NAV.filter((n) => n.id !== "proof") : NAV);

function parseRoute(hash, ctx) {
  const [name, ...rest] = String(hash || "").replace(/^#\/?/, "").split("/");
  if (isDemo(ctx) && RR_ROUTES.includes(name)) return { name: "found", param: "" };
  return SCREENS[name] ? { name, param: rest.join("/") } : { name: "found", param: "" };
}

async function main() {
  const adapter = await createDefaultAdapter(globalThis, config.storagePrefix);
  const gate = { config };
  const sync = createSync({ name: config.storagePrefix });
  const locks = globalThis.navigator && globalThis.navigator.locks ? globalThis.navigator.locks : null;
  const store = createStore({ adapter, prefix: config.storagePrefix, schemaVersion: config.schemaVersion, migrations: { 2: migrateToV2 }, locks, sync });
  await store.init();
  // Ilk acilis: cihaz dili (navigator.languages sirasiyla) ve onun bicim / para birimi DISKE yazilir (hata 49: yenilemede dil kaybolmasin).
  // Kayitli tercih varsa ensureSeed hicbir seye dokunmaz.
  const lang0 = deviceLang(globalThis.navigator);
  document.documentElement.lang = lang0; // ilk boyamada dogru dil (kayitli tercih yuklenince show() gunceller)
  await ensureSeed(store, { lang: lang0, locale: LANG_DEFAULTS[lang0].locale, currency: LANG_DEFAULTS[lang0].currency });

  // Kanit dosyalari ayri IndexedDB'de (<onek>-files); depo kalici degilse ya da IndexedDB yoksa dosya kanit kapali, metin kaniti calisir.
  const proofStore = !isDemo(gate) && filesSupported(adapter) ? createProofStore({ backend: createIdbBackend(globalThis.indexedDB, `${config.storagePrefix}-files`), imageTools }) : null;
  const screen = document.getElementById("screen");
  const topbar = document.getElementById("topbar");
  const sidebar = document.getElementById("sidebar");
  const bottomnav = document.getElementById("bottomnav");
  const banners = document.getElementById("banners");
  let route = parseRoute(location.hash, gate);
  let keepUndo = false; // islemin kendi yonlendirmesi (Delete all -> found, geri yukle -> found) Undo bildirimini korur
  const UNDO_MS = 6000;
  const undoSnaps = new Set(); // acik Geri al anlik goruntuleri { snap, at, timer }
  // Geri al suresi bitti: goruntu birakilir, onun atif yaptigi ama artik hicbir kaydin atif yapmadigi dosyalar silinir.
  const expireUndo = (u) => { clearTimeout(u.timer); if (!undoSnaps.delete(u)) return; ctx.sweep({ released: referencedShas(u.snap.rrChain), since: u.at }); };
  let shown = 0;

  const ctx = {
    config, store, sync, adapter, proofStore,
    // Orijinal UNVERCO logosu (ABD'ye donuk urun: ® isaretsiz takim). Koyu tema: altin; acik tema ve beyaz kagit: mavi.
    logoSrc: (on = document.documentElement.dataset.theme) => document.getElementById(on === "paper" ? "logo-blue" : "logo-gold").src,
    appIconSrc: () => document.getElementById("appicon-src").src,
    today: () => todayIso(new Date()),
    navigate: (to) => { if (location.hash === `#/${to}`) show(parseRoute(location.hash, gate)); else { keepUndo = true; location.hash = `#/${to}`; } },
    refresh: () => show(route, { keepFocus: true }),
    notify: (msg, kind = "info", opts = {}) => toast(msg, { kind, closeLabel: ctx.i18n.t("common.close"), ...opts }),
    fail: (e) => {
      const k = `err.${e && e.code}`;
      if (ctx.i18n.t(k) === k) console.error(e); // beklenmeyen hata: yalniz yerel konsol; hicbir yere gonderilmez
      ctx.notify(ctx.i18n.t(k) !== k ? ctx.i18n.t(k) : ctx.i18n.t("err.generic"), "error");
    },
    confirm: ({ title, message, confirmLabel, danger = true, id, extra }) => confirmDialog({ id, extra, title, message, confirmLabel: confirmLabel ?? ctx.i18n.t("common.delete"), cancelLabel: ctx.i18n.t("common.cancel"), danger, closeLabel: ctx.i18n.t("common.close") }),
    setPrefs: async (patch) => {
      await savePrefs(store, patch);
      await show(route, { keepFocus: true });
    },
    // Dil degisimi: bicim yeni dile uyar; para birimi, kagit, tarih sirasi secimi korunur (core/i18n.js langPatch).
    setLang: (lang) => ctx.setPrefs(langPatch(ctx.prefs, lang)),
    quickAdd: () => openManual(ctx),
    // Ornek veri: SF ornegi + (tam surumde) Refund Ready ornek dosyalari birlikte; kaldirinca ikisi birlikte gider.
    // Isaret SF orneginden ONCE yazilir: arada yenileme olursa acilis RR ornegini tamamlar (Kasif 47471951040).
    // __kasifBekleyen: suren cok adimli yazma (Kasif "sakin" bekler; olcumu islem bitince alir, Kasif 47475784504).
    loadSample: () => busy(async () => { if (ctx.proofStore) await markRrSampleWanted(store, new Date().toISOString()); await loadSample(store, ctx.today()); if (ctx.proofStore) await loadRrSample(store, ctx.today(), { proofStore: ctx.proofStore }); }),
    removeSample: async () => { await removeSampleData(store); if (ctx.proofStore) await removeRrSample(store, { proofStore: ctx.proofStore }); },
    // Yardim (kural 32): baslangic, sonuc ve Ayarlar ekranlarindan acilir.
    openHelp: () => openHelp(ctx),
    openHelpAt: (section) => openHelp(ctx, section),
    // "Not a subscription": kalici kural (ayni satici bir daha onerilmez). Geri alinabilir.
    markNot: async (key, name) => { try { await ctx.change(() => markNotSubscription(store, key, name), ctx.i18n.t("detail.hiddenDone", { name })); ctx.refresh(); } catch (e) { ctx.fail(e); } },
    unhide: async (key, name) => { try { await ctx.change(() => unhide(store, key), ctx.i18n.t("hidden.restored", { name })); ctx.refresh(); } catch (e) { ctx.fail(e); } },
    // Veri degistiren her islem: once tum verinin anlik goruntusu, sonra islem, sonra "Geri al"li bildirim (tek atomik geri yukleme).
    // Dosya baytlari anlik goruntude degildir: acik Geri al goruntusunun atif yaptigi dosyalar supurulmez; Geri al suresi bitince
    // birakilan dosyalar silinir (karar 14f/g). sweep: true -> islemden sonra yetim supurme (deleteCase, geri yukleme, Remove sample).
    change: async (fn, message, { sweep = false } = {}) => {
      const snap = await store.exportAll();
      const mine = { snap, at: new Date().toISOString(), timer: 0 };
      undoSnaps.add(mine);
      let out;
      try { out = await fn(); } catch (e) { undoSnaps.delete(mine); throw e; }
      const msg = typeof message === "function" ? message(out) : message;
      document.getElementById("undo-last")?.closest(".toast")?.remove(); // yalniz SON degisiklik geri alinir (eski anlik goruntu yeni isi silmesin)
      for (const u of [...undoSnaps]) if (u !== mine) expireUndo(u);
      mine.timer = setTimeout(() => expireUndo(mine), UNDO_MS + 500); // bildirim kapandiktan SONRA (Geri al artik tiklanamaz)
      ctx.notify(msg || ctx.i18n.t("done.saved"), "info", { timeout: UNDO_MS, action: { label: ctx.i18n.t("common.undo"), id: "undo-last", run: async () => {
        clearTimeout(mine.timer);
        try { await store.importAll(snap); ctx.notify(ctx.i18n.t("common.undone")); await show(route, { keepFocus: true }); } catch (e) { ctx.fail(e); } finally { undoSnaps.delete(mine); }
      } } });
      if (sweep) await ctx.sweep();
      return out;
    },
    // Yetim supurme (spec §7.3, karar 14g): atif = kayitlar + acik Geri al goruntuleri; kayitlar okunamazsa null (hicbir sey silinmez).
    sweep: async ({ released = null, since = null } = {}) => {
      if (!proofStore) return { removed: 0 };
      let referenced = null;
      try { referenced = referencedShas(await store.list("rrChain"), [...undoSnaps].map((u) => u.snap.rrChain)); } catch { referenced = null; }
      try { return await proofStore.sweepOrphans({ referenced, released, since }); } catch (e) { console.error(e); return { removed: 0 }; }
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
    document.title = `${t("app.name")}`;
    document.querySelector(".skip-link").textContent = t("nav.skip");
    // Alt gezinme KISA etiket kullanir; erisilebilir ad her zaman tam addir.
    const link = (n, extra = {}) => h("a", { href: `#/${n.id}`, id: `${extra.prefix || "nav"}-${n.id}`, "aria-current": (RR_ROUTES.includes(route.name) ? "proof" : route.name) === n.id ? "page" : undefined, "aria-label": extra.prefix ? t(n.key) : undefined }, icon(n.icon), h("span", { text: extra.prefix ? t(`nav.short.${n.id}`) : t(n.key) }));
    const foot = st.hasData ? h("div", { class: "foot" }, h("b", { text: ctx.i18n.tn("side.count", st.summary.count) }), t("side.year", { amount: ctx.i18n.formatCurrency(st.summary.yearlyMinor) })) : null;
    sidebar.setAttribute("aria-label", t("nav.main"));
    sidebar.replaceChildren(brand("side"), h("nav", { "aria-label": t("nav.main") }, navFor(ctx).map((n) => link(n))),
      btn({ label: t("manual.title"), ariaLabel: t("manual.title"), cls: "primary add", icon: "plus", id: "side-add", onClick: () => ctx.quickAdd() }), ...(foot ? [foot] : []));
    bottomnav.setAttribute("aria-label", t("nav.main"));
    const byId = (id) => NAV.find((n) => n.id === id);
    const bn = [byId("found"), byId("upcoming"), null, byId(isDemo(ctx) ? "import" : "proof"), byId("report")];
    bottomnav.replaceChildren(...bn.map((n) => (n ? link(n, { prefix: "bn" }) : h("button", { type: "button", class: "fab", id: "fab-add", "aria-label": t("manual.title"), on: { click: () => ctx.quickAdd() } }, icon("plus")))));
  };

  /** Ekranin sag ust eylemleri (telefonda marka yaninda). */
  // Kalici standart (28 Kasim 2026): HER ekranda, kurulum dahil, her genislikte iki dugme: guncelleme denetimi ve Ayarlar disligi
  // (kural 19: telefonda Ayarlar ve dil tek dokunusta). Ekranin kendi dugmeleri bunlarin soluna gelir.
  // Ekran cizilirken (show) ust cubuk BEKLETILIR ve ekranla AYNI anda degisir: dil degisiminde eski dil ile yeni dil karismaz (Kasif #5).
  let pendingTop = null;
  ctx.setActions = (...nodes) => {
    const upd = h("button", { type: "button", class: "iconbtn", id: "top-update", "aria-label": ctx.i18n.t("upd.check"), title: ctx.i18n.t("upd.check"), on: { click: () => ctx.checkUpdate() } }, icon("refresh"));
    const gear = h("a", { class: "iconbtn", href: "#/settings", id: "top-settings", "aria-label": ctx.i18n.t("nav.settings"), title: ctx.i18n.t("nav.settings"), "aria-current": route.name === "settings" ? "page" : undefined }, icon("settings"));
    const kids = [brand("top"), h("div", { class: "actions" }, ...nodes.filter((n) => n && n.id !== "top-settings"), upd, gear)];
    if (pendingTop) pendingTop.kids = kids; else topbar.replaceChildren(...kids);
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

  const show = (to, opts) => busy(() => showNow(to, opts)); // cizim suruyorken __kasifBekleyen > 0 (Kasif/e2e olcumu cizim bitince)
  const showNow = async (to, { keepFocus = false } = {}) => {
    const mine = ++shown;
    if (to.name !== route.name || to.param !== route.param) { closeAllDialogs(); screen.replaceChildren(); } // baska ekrana gecerken acik pencereler kapanir (kural 33); eski ekran yeni ekrana karisip kalmaz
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
    // Dil (html lang), kenar/alt gezinme, ust cubuk ve ekran TEK adimda degisir: yeni ekran hazir olana kadar eski dil ve eski ekran
    // birlikte kalir (Kasif #5: lang "en" iken ekranda Turkce alt yazi gorunuyordu).
    const top = { kids: null };
    pendingTop = top;
    ctx.setActions();
    const bannersNext = h("div");
    const stage = h("div", { class: "stage" });
    try {
      await SCREENS[route.name](ctx, stage, { state: st, today, param: route.param, banners: bannersNext });
    } catch (e) {
      console.error(e);
      stage.replaceChildren(h("p", { class: "banner-card glass", role: "alert", text: ctx.i18n.t("err.load") }));
    }
    if (pendingTop === top) pendingTop = null;
    if (mine !== shown) return;
    document.documentElement.lang = ctx.i18n.lang;
    paintChrome(st);
    topbar.replaceChildren(...top.kids);
    banners.replaceChildren(...bannersNext.childNodes);
    screen.replaceChildren(stage);
    if (focusId && document.getElementById(focusId)) document.getElementById(focusId).focus({ preventScroll: true });
  };
  ctx.show = show;

  window.addEventListener("hashchange", async () => {
    const next = parseRoute(location.hash, gate);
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

  // Kontrol gunu: uygulama acikken gun degisirse (ya da sekme yeniden gorunurse) ekran yenilenir; pencere aciksa dokunulmaz.
  let lastDay = ctx.today();
  const dayCheck = () => { const d = ctx.today(); if (d !== lastDay) { lastDay = d; if (!document.querySelector("dialog[open]")) show(route, { keepFocus: true }); } };
  document.addEventListener("visibilitychange", dayCheck);
  globalThis.addEventListener("focus", dayCheck);
  await show(route);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.ready();
  // Yarida kalmis ornek yukleme once tamamlanir, SONRA yetim supurme (dosyalari atifli hale gelir; Kasif 47471951040).
  if (proofStore && await rrSamplePending(store)) {
    try { const r = await busy(() => loadRrSample(store, ctx.today(), { proofStore })); if (r.added && !document.querySelector("dialog[open]")) await show(route, { keepFocus: true }); } catch (e) { console.error(e); }
  }
  ctx.sweep(); // acilis supurmesi (yarim kalmis yazma, onceki oturumun silinen dosyalari; karar 14g)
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
