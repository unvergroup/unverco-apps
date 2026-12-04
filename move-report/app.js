// Uygulama kabugu: depo, fotograf deposu, tema, yonlendirici (#/home, #/report/<id>, #/room/<rapor>/<oda>, #/compare[/<giris>/<cikis>], #/settings),
// kenar cubugu (masaustu) ve alt gezinme (telefon: Home · + · Compare). Sag ustte HER ekranda iki dugme: guncelleme denetimi (core/update.js) ve Ayarlar.
// Hicbir kullanici verisi cihaz disina gitmez.
import { tn } from "./modules/report/logic/plural.js";
import config from "./config.js";
import { createDefaultAdapter, createStore } from "./core/store.js";
import { createI18n, defaultUnitsFor, getAllMessages, getMessages, loadAllMessages, matchLang, LANGS, LANG_DEFAULTS } from "./core/i18n.js";
import en from "./locales/en.js";
import { createSync } from "./core/sync.js";
import { initPwa } from "./core/pwa.js";
import { checkForUpdate } from "./core/update.js";
import { todayIso } from "./core/dates.js";
import { downloadText, pickTextFile } from "./core/files.js";
import { h, toast, confirmDialog, btn, openDialog, closeAllDialogs, clearToasts, clearStaleToasts } from "./core/ui.js";
import { icon } from "./core/icons.js";
import { requestPrint } from "./core/print.js";
import { clearAll, sweepOrphanPhotos, initialLang, loadSample, loadState, paperFor, removeSample, savePrefs } from "./modules/report/logic/actions.js";
import { pdfFileName } from "./modules/report/logic/filename.js";
import { photoIdsOf } from "./modules/report/logic/model.js";
import { UNIT_SYSTEMS } from "./modules/report/logic/constants.js";
import { migrateToV2 } from "./modules/report/logic/migrate.js";
import { createNamer } from "./modules/report/logic/templates.js";
import { compareReports } from "./modules/report/logic/compare.js";
import { compareFingerprint, reportFingerprint } from "./modules/report/logic/fingerprint.js";
import { openPhotoStore } from "./modules/report/logic/photos.js";
import { BackupError, LARGE_BACKUP_BYTES, MAX_BACKUP_BYTES, backupFileName, createBackup, estimateBackupBytes, restoreBackup } from "./modules/report/logic/backup.js";
import { approxBytes } from "./modules/report/logic/image.js";
import { processPhoto } from "./modules/report/photo-process.js";
import { buildReportModel, layoutReport } from "./modules/report/print/report.js";
import { buildCompareModel, layoutCompare } from "./modules/report/print/compare.js";
import { drawSignature, renderSamplePhoto } from "./modules/report/views/placeholders.js";
import { mountHome } from "./modules/report/views/home.js";
import { mountReport } from "./modules/report/views/report.js";
import { mountRoom } from "./modules/report/views/room.js";
import { mountCompare } from "./modules/report/views/compare.js";
import { mountSettings } from "./modules/report/views/settings.js";
import { openPropertyDialog, openReportDialog, openUpsell } from "./modules/report/views/dialogs.js";

const NAV = [
  { id: "home", icon: "house", key: "nav.home" },
  { id: "compare", icon: "compare", key: "nav.compare" },
  { id: "settings", icon: "settings", key: "nav.settings" },
];
const SCREENS = { home: mountHome, report: mountReport, room: mountRoom, compare: mountCompare, settings: mountSettings };
const GROUP = { home: "home", report: "home", room: "home", compare: "compare", settings: "settings" };

function parseRoute(hash) {
  const [name, ...params] = String(hash || "").replace(/^#\/?/, "").split("/");
  return SCREENS[name] ? { name, params } : { name: "home", params: [] };
}

// Cihaz dili -> 6 dilden biri (zh-TW, zh-Hans-SG ... hepsi zh); eslesmezse Ingilizce.
const deviceLang = () => { const n = globalThis.navigator; for (const l of [...(n?.languages ?? []), n?.language]) { const m = matchLang(l); if (m) return m; } return "en"; };

async function main() {
  document.documentElement.lang = deviceLang(); // ilk boyamada dogru dil (kayitli tercih yuklenince show() gunceller)
  const adapter = await createDefaultAdapter(globalThis, config.storagePrefix);
  const photos = await openPhotoStore(globalThis, `${config.storagePrefix}-photos`);
  const sync = createSync({ name: config.storagePrefix });
  const locks = globalThis.navigator && globalThis.navigator.locks ? globalThis.navigator.locks : null;
  const store = createStore({ adapter, prefix: config.storagePrefix, schemaVersion: config.schemaVersion, migrations: { 2: migrateToV2 }, locks, sync });
  await store.init(); // surum 1 kayitlari burada surum 2'ye goc eder (sablon anahtarlari, sayac birimi)
  await loadAllMessages(); // oda / kalem sablon adlari baska dilde kaydedilmis olabilir: gosterimde 6 dilin hepsi bilinir

  const screen = document.getElementById("screen");
  const topbar = document.getElementById("topbar");
  const sidebar = document.getElementById("sidebar");
  const bottomnav = document.getElementById("bottomnav");
  const banners = document.getElementById("banners");
  let route = parseRoute(location.hash);
  let shown = 0;
  let urls = [];

  const ctx = {
    config, store, photos, sync, pending: Promise.resolve(), state: null,
    logoSrc: (on = document.documentElement.dataset.theme) => document.getElementById(on === "light" || on === "paper" ? "logo-blue" : "logo-gold").src,
    appIconSrc: () => document.getElementById("appicon-src").src,
    today: () => todayIso(new Date()),
    navigate: (to) => { if (location.hash === `#/${to}`) show(parseRoute(location.hash)); else location.hash = `#/${to}`; },
    refresh: () => show(route, { keepFocus: true }),
    notify: (msg, kind = "info", opts = {}) => toast(msg, { kind, closeLabel: ctx.i18n.t("common.close"), ...opts }),
    fail: (e) => {
      const k = `err.${e && e.code}`;
      if (ctx.i18n.t(k) === k) console.error(e); // beklenmeyen hata: yalniz yerel konsol; hicbir yere gonderilmez
      ctx.notify(ctx.i18n.t(k) !== k ? ctx.i18n.t(k) : ctx.i18n.t("err.generic"), "error");
    },
    confirm: ({ title, message, confirmLabel, danger = true }) => confirmDialog({ title, message, confirmLabel: confirmLabel ?? ctx.i18n.t("common.delete"), cancelLabel: ctx.i18n.t("common.cancel"), danger, closeLabel: ctx.i18n.t("common.close") }),
    setPrefs: async (patch) => { await savePrefs(store, patch); if (patch.lang) { clearToasts(); closeAllDialogs(); } await show(route, { keepFocus: true }); },
    setLang: async (lang) => { if (LANGS.includes(lang)) await ctx.setPrefs({ lang }); },
    track: (url) => { urls.push(url); return url; },
    demoLimit: (kind) => config.mode === "demo" && (kind === "property" ? ctx.state.properties : ctx.state.reports).filter((x) => !x.sample).length >= 1,
  };

  // ---- Fotograf alma: kucult, kucuk resim, ozet, IndexedDB'ye yaz. Sirali (bellek). -> kimlikler ----
  ctx.ingest = async (files) => {
    const { t } = ctx.i18n;
    if (!photos.available) { ctx.notify(t("photo.unavailable"), "error"); return []; }
    const ids = [], problems = new Set();
    let n = 0, prog = null;
    for (const f of files) {
      n += 1;
      if (files.length > 2) { prog?.close(); prog = ctx.notify(t("photo.adding", { i: n, n: files.length }), "info", { timeout: 0 }); }
      try {
        const { meta, bytes } = await processPhoto(f, { stamp: ctx.prefs.stamp });
        await photos.put(meta, bytes);
        ids.push(meta.id);
      } catch (e) {
        problems.add(e && e.code ? e.code : "decode");
        if (e && e.code === "quota") break;
        if (!(e && e.code)) console.error(e);
      }
    }
    prog?.close();
    for (const code of problems) ctx.notify(t(`photo.err.${code}`) !== `photo.err.${code}` ? t(`photo.err.${code}`) : t("photo.err.decode"), "error", { timeout: 10000 });
    return ids;
  };

  // ---- Uzun isler icin "bekleyin" bildirimi ----
  const busy = async (label, fn) => {
    const b = ctx.notify(label, "info", { timeout: 0 });
    try { return await fn(); } finally { b?.close(); }
  };

  ctx.newReport = async (propertyId = "", type = "move-in") => {
    if (!ctx.state.properties.length) { if (!(await openPropertyDialog(ctx))) return; await refreshState(); propertyId = ctx.state.properties[0].id; }
    const rec = await openReportDialog(ctx, { propertyId, type });
    if (rec) ctx.navigate(`report/${rec.id}`);
  };

  ctx.loadSample = () => busy(ctx.i18n.t("sample.loading"), async () => {
    try {
      const did = await loadSample(store, photos, { render: (spec) => renderSamplePhoto(spec, { stamp: false, t: ctx.i18n.t }), signature: (who) => drawSignature(who), t: ctx.i18n.t, units: ctx.units, names: ctx.names });
      const st = await loadState(store);
      const rep = st.reports.find((r) => r.sample && r.type === "move-out");
      const to = rep ? `report/${rep.id}` : "home";
      // Bildirim, rota degisiminin kendi hashchange'inden SONRA konur (o, eski bildirimleri temizler); sonraki rota degisiminde yasina bakmadan kapanir.
      const moved = location.hash !== `#/${to}` ? new Promise((res) => window.addEventListener("hashchange", () => setTimeout(res, 0), { once: true })) : null;
      ctx.navigate(to);
      if (moved) await Promise.race([moved, new Promise((res) => setTimeout(res, 1000))]);
      if (did) ctx.notify(ctx.i18n.t("sample.loaded"), "info", { timeout: 3500, routeScoped: true }); // yeni ekranda kisa sure (onceki ekrandan kalan bildirim kartlari ortmesin)
    } catch (e) { ctx.fail(e); }
  });
  ctx.removeSample = async () => {
    if (!(await ctx.confirm({ title: ctx.i18n.t("set.removeSample"), message: ctx.i18n.t("set.removeSampleMsg"), confirmLabel: ctx.i18n.t("common.delete") }))) return;
    await removeSample(store, photos); ctx.notify(ctx.i18n.t("set.sampleRemoved")); ctx.navigate("home"); ctx.refresh();
  };
  ctx.deleteAll = async () => {
    const { t } = ctx.i18n;
    if (!(await ctx.confirm({ title: t("set.deleteAll"), message: t("set.deleteAllMsg"), confirmLabel: t("set.deleteAllGo") }))) return;
    await clearAll(store, photos); ctx.notify(t("set.deleted")); ctx.navigate("home"); ctx.refresh();
  };

  // ---- PDF ----
  const measurer = () => { const c = document.createElement("canvas").getContext("2d"); return (text, font) => { c.font = font; return c.measureText(text).width; }; };
  const loader = (metas) => async (id) => {
    const m = metas[id];
    if (!m) return null;
    const blob = new Blob([m.thumb], { type: "image/jpeg" });
    if (typeof createImageBitmap === "function") { try { return await createImageBitmap(blob); } catch { /* <img> */ } }
    return new Promise((res) => { const u = URL.createObjectURL(blob), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); res(null); }; i.src = u; });
  };
  const deliver = async (layout, { metas, title, filename, mode }) => {
    const out = await requestPrint({ layout, paper: ctx.paper, title, filename, loadPhoto: loader(metas), logos: { gold: document.getElementById("logo-gold").src, blue: document.getElementById("logo-blue").src }, mode });
    if (out === "downloaded") ctx.notify(ctx.i18n.t("print.downloaded"));
    return out;
  };
  ctx.exportReport = (id, mode = "print") => busy(ctx.i18n.t("print.preparing"), async () => {
    try {
      await ctx.pending;
      const st = await loadState(store);
      const report = st.reports.find((r) => r.id === id), prop = st.properties.find((p) => p.id === report?.propertyId);
      if (!report) return;
      const metas = photos.available ? await photos.getMetas(photoIdsOf(report)) : {};
      const fp = await reportFingerprint(report, prop, metas);
      const model = buildReportModel({ report, property: prop, photoMeta: metas, fingerprint: fp, i18n: ctx.i18n, names: ctx.names, demo: config.mode === "demo" });
      const layout = layoutReport(model, ctx.paper, measurer());
      await deliver(layout, { metas, title: `${model.title} - ${model.property}`, filename: pdfFileName({ t: ctx.i18n.t, lang: ctx.i18n.lang, kind: "report", type: report.type, property: prop?.name ?? "", date: report.date }), mode });
    } catch (e) { console.error(e); ctx.notify(ctx.i18n.t("print.error"), "error"); }
  });
  ctx.exportCompare = (aId, bId, mode = "print") => busy(ctx.i18n.t("print.preparing"), async () => {
    try {
      await ctx.pending;
      const st = await loadState(store);
      const before = st.reports.find((r) => r.id === aId), after = st.reports.find((r) => r.id === bId);
      if (!before || !after) return;
      const prop = st.properties.find((p) => p.id === before.propertyId);
      const cmp = compareReports(before, after);
      const ids = cmp.rooms.flatMap((r) => r.rows.flatMap((x) => [...(x.before?.photos ?? []), ...(x.after?.photos ?? [])]));
      const metas = photos.available ? await photos.getMetas(ids) : {};
      const fp = await compareFingerprint(await reportFingerprint(before, prop, metas), await reportFingerprint(after, prop, metas), cmp.counts);
      const model = buildCompareModel({ before, after, property: prop, cmp, photoMeta: metas, fingerprint: fp, i18n: ctx.i18n, names: ctx.names, demo: config.mode === "demo" });
      const layout = layoutCompare(model, ctx.paper, measurer());
      await deliver(layout, { metas, title: `${model.title} - ${model.property}`, filename: pdfFileName({ t: ctx.i18n.t, lang: ctx.i18n.lang, kind: "compare", property: prop?.name ?? "", date: after.date }), mode });
    } catch (e) { console.error(e); ctx.notify(ctx.i18n.t("print.error"), "error"); }
  });

  // ---- Yedek ----
  ctx.exportBackup = async () => {
    const { t } = ctx.i18n;
    if (config.mode === "demo") { openUpsell(ctx, t("demo.backup")); return; }
    try {
      await ctx.pending;
      const est = photos.available ? await estimateBackupBytes(photos) : 0;
      if (est > LARGE_BACKUP_BYTES && !(await ctx.confirm({ title: t("backup.largeTitle"), message: t("backup.largeMsg", { size: approxBytes(est, ctx.i18n) }), confirmLabel: t("backup.largeGo"), danger: false }))) return;
      await busy(t("backup.preparing"), async () => {
        const doc = await createBackup({ store, photos, appVersion: config.version, schemaVersion: config.schemaVersion });
        downloadText(backupFileName(ctx.i18n), JSON.stringify(doc));
        await savePrefs(store, { lastBackupAt: new Date().toISOString() });
      });
      ctx.notify(t("backup.done"));
      ctx.refresh();
    } catch (e) { console.error(e); ctx.notify(t("backup.error"), "error"); }
  };
  ctx.importBackup = async () => {
    const { t } = ctx.i18n;
    if (config.mode === "demo") { openUpsell(ctx, t("demo.backup")); return; }
    const file = await pickTextFile(".json,application/json", MAX_BACKUP_BYTES);
    if (!file) return;
    if (file.tooLarge) { ctx.notify(t("backup.tooLarge", { size: approxBytes(file.size, ctx.i18n) }), "error"); return; }
    if (!(await ctx.confirm({ title: t("set.restore"), message: t("backup.restoreMsg"), confirmLabel: t("backup.restoreGo") }))) return;
    try {
      const out = await busy(t("backup.restoring"), () => restoreBackup({ store, photos, text: file.text, schemaVersion: config.schemaVersion }));
      ctx.notify(t("backup.restored", { reports: tn(ctx.i18n, "count.report", out.reports), photos: tn(ctx.i18n, "count.photo", out.photos) }));
      ctx.navigate("home"); ctx.refresh();
    } catch (e) {
      if (e instanceof BackupError) ctx.notify(t(`backup.err.${e.code}`) !== `backup.err.${e.code}` ? t(`backup.err.${e.code}`) : e.message, "error", { timeout: 0 });
      else ctx.fail(e);
    }
  };

  // ---- Marka ve kabuk ----
  const brand = (cls = "") => h("div", { class: `brand ${cls}` },
    h("img", { class: "appicon", src: ctx.appIconSrc(), alt: "" }),
    h("div", {}, h("img", { src: ctx.logoSrc(), alt: "UNVERCO", class: "brandlogo" }),
      // wordIn + wordOut yan yana okunur ("Move-In Move-Out", "Einzug und Auszug"); Cince sozcukler arasina bosluk girmez ("入住退租验房").
      h("span", { class: "wordmark", "aria-label": ctx.i18n.t("app.wordmark") }, `${ctx.i18n.t("app.wordIn")}${/\p{Script=Han}$/u.test(ctx.i18n.t("app.wordIn")) ? "" : " "}`, h("em", { text: ctx.i18n.t("app.wordOut") })),
      cls === "side" ? h("small", { class: "tagline", text: ctx.i18n.t("app.subtitle") }) : null));

  const paintChrome = () => {
    const { t } = ctx.i18n;
    document.documentElement.lang = ctx.i18n.lang;
    document.title = t("app.name");
    document.querySelector(".skip-link").textContent = t("nav.skip");
    const group = GROUP[route.name];
    const link = (n, bottom) => h("a", { href: `#/${n.id}`, id: `${bottom ? "bn" : "nav"}-${n.id}`, "aria-current": group === n.id ? "page" : undefined, "aria-label": t(n.key) }, icon(n.icon), h("span", { text: t(n.key) }));
    sidebar.setAttribute("aria-label", t("nav.main"));
    sidebar.replaceChildren(brand("side"), h("nav", { "aria-label": t("nav.main") }, NAV.map((n) => link(n, false))),
      btn({ label: t("nav.newReport"), cls: "primary add", icon: "plus", id: "side-add", onClick: () => ctx.newReport() }));
    bottomnav.setAttribute("aria-label", t("nav.main"));
    bottomnav.replaceChildren(link(NAV[0], true), h("button", { type: "button", class: "fab", id: "fab-add", "aria-label": t("nav.newReport"), on: { click: () => ctx.newReport() } }, icon("plus")), link(NAV[1], true));
  };

  // Kalici standart: HER ekranda, her genislikte iki dugme: guncelleme denetimi ve Ayarlar (kural 19, 20).
  ctx.setActions = (...nodes) => {
    const upd = h("button", { type: "button", class: "iconbtn", id: "top-update", "aria-label": ctx.i18n.t("upd.check"), title: ctx.i18n.t("upd.check"), on: { click: () => ctx.checkUpdate() } }, icon("refresh"));
    const gear = h("a", { class: "iconbtn", href: "#/settings", id: "top-settings", "aria-label": ctx.i18n.t("nav.settings"), title: ctx.i18n.t("nav.settings"), "aria-current": route.name === "settings" ? "page" : undefined }, icon("settings"));
    topbar.replaceChildren(brand("top"), h("div", { class: "actions" }, ...nodes.filter((n) => n && n.id !== "top-settings"), upd, gear));
  };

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

  const refreshState = async () => { ctx.state = await loadState(store); ctx.prefs = ctx.state.prefs; return ctx.state; };

  const show = async (to, { keepFocus = false } = {}) => {
    const mine = ++shown;
    route = to;
    await ctx.pending;
    const st = await refreshState();
    if (mine !== shown) return;
    // Dil: kayitli tercih; yoksa diskte veri varsa (1.0.x kullanicisi) "en", yalniz yeni kullanicida cihaz dili (initialLang).
    // Ilk acilista secim DISKE yazilir (cihaz dili sonradan degisse de arayuz ayni kalir).
    let lang = LANGS.includes(st.prefs.lang) ? st.prefs.lang : "";
    if (!lang) { lang = initialLang(st, deviceLang()); await savePrefs(store, { lang }); ctx.state = await loadState(store); ctx.prefs = ctx.state.prefs; }
    ctx.i18n = createI18n({ lang, locale: LANG_DEFAULTS[lang].locale, currency: LANG_DEFAULTS[lang].currency });
    ctx.names = createNamer(getAllMessages(), lang); // kayitli oda / kalem adlari (herhangi bir dilde yazilmis sablon adi) bu dilde gosterilir
    ctx.units = UNIT_SYSTEMS.includes(st.prefs.units) ? st.prefs.units : defaultUnitsFor(lang);
    ctx.paper = paperFor(st.prefs, lang);
    const theme = st.prefs.theme === "system" ? (globalThis.matchMedia && globalThis.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark") : st.prefs.theme;
    document.documentElement.dataset.theme = theme;
    const focusId = keepFocus && document.activeElement ? document.activeElement.id : "";
    paintChrome();
    ctx.setActions();
    banners.replaceChildren();
    for (const u of urls) URL.revokeObjectURL(u); // onceki ekranin kucuk resim adresleri
    urls = [];
    const stage = h("div", { class: "stage" });
    try {
      await SCREENS[route.name](ctx, stage, { state: st, params: route.params });
    } catch (e) {
      console.error(e);
      stage.replaceChildren(h("p", { class: "banner-card warn", role: "alert", text: ctx.i18n.t("err.load") }));
    }
    if (mine !== shown) return;
    screen.replaceChildren(stage);
    if (focusId && document.getElementById(focusId)) document.getElementById(focusId).focus({ preventScroll: true });
  };
  ctx.show = show;

  window.addEventListener("hashchange", async () => {
    const next = parseRoute(location.hash);
    closeAllDialogs(); clearStaleToasts();
    await show(next);
    document.getElementById("main").focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
  // Baska sekmede veri degisince acik ekran yenilenir (pencere aciksa dokunulmaz).
  sync.subscribe(() => { if (!document.querySelector("dialog[open]")) show(route, { keepFocus: true }); });
  try { globalThis.matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => { if (ctx.prefs && ctx.prefs.theme === "system") show(route, { keepFocus: true }); }); } catch { /* eski tarayici */ }
  window.addEventListener("pagehide", () => { /* son yazmalar kuyruktadir; sayfa kapanirken tarayici islemi bitirir */ });

  // Yalniz kalici IndexedDB deposunda ve yalniz ornek veri yetimleri (kullanici fotografi asla): gecici/yedek depoda calismaz.
  if (!adapter.volatile && adapter.kind === "indexedDB") { try { await sweepOrphanPhotos(store, photos); } catch (e) { console.error(e); } }
  await show(route);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.ready();
  if (adapter.volatile) ctx.notify(ctx.i18n.t("storage.volatile"), "error", { timeout: 0 });
  if (!config.edition) {
    const pwa = initPwa({ onUpdate: () => ctx.notify(ctx.i18n.t("pwa.update"), "info", { timeout: 0, action: { label: ctx.i18n.t("upd.now"), id: "pwa-update-now", run: () => pwa.applyUpdate() } }) });
  }
}

main().catch((e) => {
  console.error(e);
  if (globalThis.__unvercoBoot) globalThis.__unvercoBoot.fail();
  const text = getMessages(document.documentElement.lang)["err.start"] ?? en["err.start"];
  document.getElementById("screen")?.replaceChildren(h("p", { class: "banner-card warn", role: "alert", text }));
});
