// Genel motor: eo/defs.js tanimindan liste, form, silme, CSV ve ayrinti sayfasi uretir.
// Kullanici verisi DOM'a yalniz h() / textContent ile yazilir ve translate="no" tasir (tarayici cevirisi veriyi bozmasin).
import { toCsv } from "../core/backup.js";
import { downloadText, pickTextFile } from "../core/files.js";
import { singleFlight } from "../core/safe.js";
import { button, confirmDialog, h, nextId } from "../core/ui.js";
import { DEF, DEFS, fieldOf, hasMoney } from "./defs.js";
import { CURRENCIES } from "../core/i18n.js";
import { ERROR_TEXT, csvValue, inputValue, labelOf, parseField, show } from "./fmt.js";
import { expiryState, parseCsv, todayIso } from "./logic.js";
import { icon } from "./icons.js";
import { HOOKS } from "./hooks.js";

const PAGE = 100;
const IMPORT_MAX = 2000;
const openDialogs = new Set();

/** Rota degisince acik pencereler kapanir, bekleyen islem iptal olur (kural 33). */
let formBusy = false; // ayni anda tek form: "Ekle"ye cift tik iki pencere acmasin
let formGen = 0; // rota degisince artar: yuklenmekte olan form acilmadan vazgecer
export function closeAllDialogs() {
  formGen += 1;
  formBusy = false; // pencere DOM'dan kaldirilinca "close" olayi gelmeyebilir: bayrak burada da sifirlanir
  for (const d of [...openDialogs]) {
    try { d.close("route"); } catch { /* zaten kapali */ }
    d.remove();
  }
  openDialogs.clear();
  for (const d of document.querySelectorAll("dialog[open]")) { d.close("route"); d.remove(); }
}

/** Butun koleksiyonlar + gosterim ortami (birimler, bicim, basvuru adlari). */
export async function loadAll(ctx) {
  const data = await ctx.store.exportAll();
  for (const d of DEFS) if (!Array.isArray(data[d.id])) data[d.id] = [];
  return { data, env: makeEnv(ctx, data) };
}
export function makeEnv(ctx, data) {
  const refs = {};
  const names = {};
  for (const d of DEFS) {
    refs[d.id] = new Map((data[d.id] ?? []).map((r) => [r.id, r]));
    names[d.id] = d.name;
  }
  return { units: { dist: ctx.prefs.dist, vol: ctx.prefs.vol }, i18n: ctx.i18n, refs, names, today: todayIso(), data };
}

export const STATE_TEXT = { overdue: "Overdue", soon: "Due soon", ok: "Up to date", none: "", unset: "Not set" };
export function chip(state, text) {
  return h("span", { class: `chip chip-${state}`, text: text ?? STATE_TEXT[state] ?? "" });
}
export function dueText(daysLeft) {
  if (daysLeft === null || daysLeft === undefined) return "";
  if (daysLeft < 0) return daysLeft === -1 ? "1 day overdue" : `${-daysLeft} days overdue`;
  if (daysLeft === 0) return "Due today";
  return daysLeft === 1 ? "Due in 1 day" : `Due in ${daysLeft} days`;
}

const CHIP_FIELDS = { status: { Open: "soon", "In progress": "info", Done: "ok", Planned: "info", Confirmed: "ok", "In residence": "ok", Completed: "ok", Canceled: "none", "On hold": "none" }, priority: { High: "overdue", Medium: "soon", Low: "none" } };

/** Bir hucrenin icerigi (Node ya da metin). Kullanici verisi translate="no". */
function cell(def, field, rec, env) {
  const text = show(field, rec, env);
  if (!text) return "";
  const map = CHIP_FIELDS[field.k];
  if (map && map[rec[field.k]]) return chip(map[rec[field.k]], text);
  if (def.due === field.k && !(def.doneWhen && def.doneWhen(rec))) {
    const st = expiryState(rec[field.k], env.today);
    if (st.state === "overdue" || st.state === "soon") return h("span", { class: "cell-due" }, h("span", { translate: "no", text }), " ", chip(st.state, dueText(st.daysLeft)));
  }
  const fixed = field.type === "select" || field.type === "bool";
  return h("span", fixed ? {} : { translate: "no", class: "notranslate" }, text);
}

const sortValue = (field, rec, env) => {
  const v = rec[field.k];
  if (v === undefined || v === null || v === "") return null;
  if (field.type === "ref") return show(field, rec, env).toLowerCase();
  return typeof v === "string" ? v.toLowerCase() : typeof v === "boolean" ? Number(v) : v;
};
export function sortRows(rows, field, dir, env) {
  return [...rows].sort((a, b) => {
    const x = sortValue(field, a, env);
    const y = sortValue(field, b, env);
    if (x === null && y === null) return 0;
    if (x === null) return 1; // bos degerler hep sonda
    if (y === null) return -1;
    return (x < y ? -1 : x > y ? 1 : 0) * dir;
  });
}

/** Etkin tekneye ve ust kayda gore suzer. */
export function scopeRows(def, rows, ctx, parent) {
  let out = rows;
  if (parent) out = out.filter((r) => r[def.parent.k] === parent.rec.id);
  else if (def.property && ctx.prefs.propertyId) out = out.filter((r) => r.propertyId === ctx.prefs.propertyId);
  return out;
}

// ---------------------------------------------------------------- Form

/** Bir basvuru alaninin secenekleri. Basvurulan tanim tekneye bagliysa (sayac, rezervasyon) yalniz secili teknenin kayitlari gelir. */
function refOptions(field, data, propertyId, current) {
  const rdef = DEF[field.ref];
  const all = data[field.ref] ?? [];
  const list = rdef.property && propertyId ? all.filter((r) => r.propertyId === propertyId) : all;
  const opts = list.map((r) => ({ value: r.id, label: rdef.name(r) || "(no name)", user: true })).sort((x, y) => x.label.localeCompare(y.label));
  if (current && !opts.some((o) => o.value === current)) {
    const other = all.find((r) => r.id === current);
    opts.push(other ? { value: current, label: `${rdef.name(other)} (${DEF.properties.name(data.properties.find((v) => v.id === other.propertyId) ?? {}) || "another property"})`, user: true } : { value: current, label: "(removed)" });
  }
  return opts;
}
const fillSelect = (el, field, opts, value) => {
  el.replaceChildren(h("option", { value: "", text: field.req ? "Choose" : "None" }), ...opts.map((o) => h("option", o.user ? { value: o.value, text: o.label, translate: "no" } : { value: o.value, text: o.label })));
  el.value = opts.some((o) => o.value === value) ? value : "";
};

const inputFor = (field, value, env, data, propertyId = "") => {
  const id = nextId("f");
  const common = { id, name: field.k, autocomplete: "off" };
  let el;
  if (field.type === "long") el = h("textarea", { ...common, rows: 3, maxlength: 4000 });
  else if (field.type === "select" || field.type === "ref") {
    el = h("select", common);
    fillSelect(el, field, field.type === "select" ? field.opts.map((o) => ({ value: o, label: o })) : refOptions(field, data, propertyId, value), value);
  } else if (field.type === "bool") el = h("input", { ...common, type: "checkbox" });
  else {
    const type = { date: "date", time: "time", datetime: "datetime-local" }[field.type] ?? "text";
    const mode = ["num", "money", "pct"].includes(field.type) ? "decimal" : field.type === "int" ? "numeric" : null;
    el = h("input", { ...common, type, inputmode: mode, maxlength: type === "text" ? 200 : null });
  }
  if (field.type === "bool") el.checked = value === true;
  else if (field.type !== "select" && field.type !== "ref") el.value = value ?? "";
  if (field.req) el.setAttribute("aria-required", "true");
  const err = h("p", { class: "field-error", id: `${id}-err`, role: "alert" });
  const hint = field.hint ? h("p", { class: "field-hint", id: `${id}-hint`, text: field.hint }) : null;
  el.setAttribute("aria-describedby", [hint?.id, err.id].filter(Boolean).join(" "));
  const label = h("label", { for: id }, labelOf(field, env.units), field.req ? h("span", { class: "req", "aria-hidden": "true", text: " *" }) : null);
  const element = field.type === "bool"
    ? h("div", { class: `field field-check${field.wide ? " wide" : ""}` }, h("div", { class: "check" }, el, label), hint, err)
    : h("div", { class: `field${field.wide ? " wide" : ""}` }, label, el, hint, err);
  const read = () => (field.type === "bool" ? el.checked : el.value);
  return {
    field, el, element, read,
    initial: read(), // degismeyen alan yeniden cevrilmez: birim cevrimi kaydet-ac-kaydet dongusunde deger kaydirmasin
    setError: (msg) => { err.textContent = msg || ""; el.setAttribute("aria-invalid", msg ? "true" : "false"); },
  };
};


/**
 * Ekle / duzenle penceresi. -> Promise<kayit | null>
 * opts: { preset (yeni kayit icin on degerler), override (duzenlemede formda gosterilecek baslangic degerleri), parent: { def, rec }, title }
 */
export function openForm(ctx, def, rec, opts = {}) {
  if (formBusy) return Promise.resolve(null);
  formBusy = true;
  const gen = formGen;
  return new Promise((resolve) => {
    (async () => {
      const { data, env } = await loadAll(ctx);
      if (gen !== formGen) { formBusy = false; return resolve(null); } // bu arada baska ekrana gecildi
      const editing = Boolean(rec);
      const base = rec ? { ...rec, ...(opts.override ?? {}) } : { ...Object.fromEntries(def.fields.filter((x) => x.def !== undefined).map((x) => [x.k, x.def])), ...(opts.preset ?? {}) };
      const hook = HOOKS[def.id] ?? {};
      const rows = [];
      // Kapali bolume ait basvuru alani formda gosterilmez (kayittaki degeri korunur).
      const fields = def.fields.filter((x) => !(x.type === "ref" && !x.req && !ctx.isOn(DEF[x.ref].mod)));

      let propertySel = null;
      const propertyNow = () => (propertySel ? propertySel.read() : opts.parent?.rec.propertyId ?? base.propertyId ?? "");
      if (def.property && !opts.parent) {
        const current = base.propertyId || ctx.prefs.propertyId || (data.properties.length === 1 ? data.properties[0].id : "");
        propertySel = inputFor({ k: "propertyId", label: "Property", type: "ref", ref: "properties", req: true }, current, env, data);
        rows.push(propertySel);
      }
      rows.push(...fields.map((x) => inputFor(x, inputValue(x, base, env), env, data, propertyNow())));
      if (hasMoney(def)) {
        // Alt kayit (odeme, APA harcamasi) varsayilan olarak ust kaydin para birimini alir.
        const curSel = inputFor({ k: "cur", label: "Currency", type: "select", opts: CURRENCIES, req: true }, base.cur || opts.parent?.rec.cur || ctx.i18n.currency, env, data);
        rows.splice(rows.findIndex((r) => r.field.type === "money") + 1, 0, curSel);
      }
      // Zorunlu bir basvurunun listesi bossa kayit eklenemez: nedenini ve nereye gidilecegini soyle.
      const explainEmpty = () => {
        for (const r of rows) if (r.field.type === "ref" && r.field.req && r.field.k !== "propertyId" && r.el.options.length <= 1) {
          const rd = DEF[r.field.ref];
          r.setError(`Nothing to choose from yet. Add an entry under ${rd.nav} first${ctx.isOn(rd.mod) ? "" : " (that section is switched off in Settings)"}.`);
        }
      };
      explainEmpty();
      // Tekne degisince tekneye bagli basvuru listeleri (sayac, rezervasyon) o tekneye gore yenilenir.
      if (propertySel) propertySel.el.addEventListener("change", () => {
        for (const r of rows) if (r.field.type === "ref" && r.field.k !== "propertyId" && DEF[r.field.ref].property) fillSelect(r.el, r.field, refOptions(r.field, data, propertyNow(), ""), r.read());
        for (const r of rows) if (r.field.type === "ref" && r.field.k !== "propertyId") r.setError("");
        explainEmpty();
      });

      const titleId = nextId("dt");
      const warnBox = h("div", { class: "banner banner-warn", role: "alert", hidden: true });
      const saveBtn = h("button", { type: "submit", class: "btn btn-primary", text: "Save" });
      const form = h("form", { class: "form-grid", novalidate: true }, rows.map((r) => r.element));
      const dlg = h("dialog", { class: "dialog sheet", "aria-labelledby": titleId },
        h("div", { class: "sheet-head" }, h("h2", { id: titleId, text: opts.title ?? `${editing ? "Edit" : "Add"} ${def.one}` }), h("button", { type: "button", class: "icon-btn", "aria-label": "Close", on: { click: () => dlg.close("cancel") } }, "\u00D7")),
        warnBox, form,
        h("div", { class: "dialog-actions" }, h("button", { type: "button", class: "btn btn-secondary", text: "Cancel", on: { click: () => dlg.close("cancel") } }), saveBtn));
      saveBtn.setAttribute("form", (form.id = nextId("form")));

      let saved = null;
      let warned = "";
      const submit = singleFlight(async () => {
        const values = {};
        let firstBad = null;
        for (const r of rows) {
          const k = r.field.k;
          if (editing && r.read() === r.initial && !(opts.override && k in opts.override) && rec[k] !== undefined && rec[k] !== null) { values[k] = rec[k]; r.setError(""); continue; }
          const refIds = r.field.type === "ref" ? new Set((data[r.field.ref] ?? []).map((x) => x.id)) : null;
          const out = parseField(r.field, r.read(), { units: env.units, refIds });
          r.setError(out.ok ? "" : ERROR_TEXT[out.error]);
          if (!out.ok) firstBad ??= r;
          else values[k] = out.value;
        }
        if (firstBad) return firstBad.el.focus();
        const check = hook.validate ? hook.validate(values, { data, env, rec, parent: opts.parent }) : null;
        if (check?.errors) {
          for (const [k, msg] of Object.entries(check.errors)) {
            const r = rows.find((x) => x.field.k === k);
            if (r) { r.setError(msg); firstBad ??= r; }
          }
          if (firstBad) return firstBad.el.focus();
        }
        if (check?.warn && warned !== check.warn) {
          warned = check.warn;
          warnBox.textContent = check.warn;
          warnBox.hidden = false;
          saveBtn.textContent = "Save anyway";
          return saveBtn.focus();
        }
        // Bos birakilan alan kayittan silinir (undefined JSON'a yazilmaz): duzenlemede null ile temizle.
        const out = {};
        for (const [k, v] of Object.entries(values)) out[k] = v === undefined ? null : v;
        if (opts.parent) out[def.parent.k] = opts.parent.rec.id;
        if (opts.parent && opts.parent.rec.propertyId) out.propertyId = opts.parent.rec.propertyId;
        try {
          // Baska sekmede silinmis tekneye ya da ust kayda yazilmaz (sahipsiz kayit olusmaz).
          const fresh = await ctx.store.exportAll();
          if (out.propertyId && !(fresh.properties ?? []).some((v) => v.id === out.propertyId)) { const r = rows.find((x) => x.field.k === "propertyId"); const msg = "This property no longer exists. It was deleted in another tab or window."; if (r) { r.setError(msg); r.el.focus(); } else ctx.notify(msg, "warn"); return; }
          if (opts.parent && !(fresh[opts.parent.def.id] ?? []).some((p) => p.id === opts.parent.rec.id)) { ctx.notify(`This ${opts.parent.def.one} no longer exists. It was deleted in another tab or window.`, "warn"); return; }
          saved = editing ? await ctx.store.update(def.id, rec.id, out) : await ctx.store.add(def.id, out);
          // Kayit baska tekneye tasindiysa alt kayitlari da (odeme, APA, log girdisi) ayni tekneye gecer.
          if (editing && def.children && rec.propertyId !== saved.propertyId) {
            await ctx.store.transform((all) => { let hit = false; const next = { ...all }; const walk = (d, id) => { for (const cid of d.children ?? []) { const c = DEF[cid]; next[cid] = (next[cid] ?? []).map((x) => { if (x[c.parent.k] !== id) return x; walk(c, x.id); if (x.propertyId === saved.propertyId) return x; hit = true; return { ...x, propertyId: saved.propertyId }; }); } }; walk(def, saved.id); return hit ? next : null; });
          }
          if (hook.afterSave) await hook.afterSave(saved, { ctx, editing, data });
          ctx.notify(`${cap(def.one)} ${editing ? "saved" : "added"}.`, "success");
          // Kayit surerken ekran degistiyse pencere kapatilmistir ve yeni ekran eski veriyle cizilmistir: yenile.
          if (!dlg.open) ctx.refresh();
          else dlg.close("ok");
        } catch (e) {
          ctx.fail(e);
        }
      });
      form.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
      dlg.addEventListener("close", () => { formBusy = false; openDialogs.delete(dlg); dlg.remove(); resolve(dlg.returnValue === "ok" ? saved : null); });
      document.body.append(dlg);
      openDialogs.add(dlg);
      dlg.showModal();
      (rows.find((r) => r.field.type !== "ref" || !r.read())?.el ?? saveBtn).focus();
    })().catch((e) => { formBusy = false; ctx.fail(e); resolve(null); });
  });
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- Silme (alt kayitlarla birlikte, tek yazmada)

/** Bu kayda bagli silinecek kayitlar: alt listeler ve (tekne ise) o tekneye ait her sey. */
export function dependents(def, rec, data) {
  const out = [];
  const walk = (d, r) => {
    for (const cid of d.children ?? []) {
      const c = DEF[cid];
      for (const x of data[cid] ?? []) if (x[c.parent.k] === r.id) { out.push({ def: c, rec: x }); walk(c, x); }
    }
  };
  walk(def, rec);
  if (def.id === "properties") {
    for (const d of DEFS) if (d.property) for (const x of data[d.id] ?? []) if (x.propertyId === rec.id) { out.push({ def: d, rec: x }); walk(d, x); }
  }
  const seen = new Set();
  return out.filter((o) => (seen.has(`${o.def.id}:${o.rec.id}`) ? false : seen.add(`${o.def.id}:${o.rec.id}`)));
}

/**
 * Silme plani (saf): hangi kayitlar gider, hangi kayitlarda bu kayda basvuru temizlenir, sonuc veri ne olur.
 * Basvuran kayitlar SILINMEZ; basvuru alani bosaltilir (ornek: silinen sayaca bagli bakim gorevi kalir, saat vadesi "ayarlanmadi" olur).
 */
export function deletionPlan(def, rec, data) {
  const deps = dependents(def, rec, data);
  const gone = new Set([`${def.id}:${rec.id}`, ...deps.map((d) => `${d.def.id}:${d.rec.id}`)]);
  const goneIds = (col) => new Set([...gone].filter((k) => k.startsWith(`${col}:`)).map((k) => k.slice(col.length + 1)));
  const next = {};
  let cleared = 0;
  for (const d of DEFS) {
    const refs = d.fields.filter((x) => x.type === "ref").map((x) => ({ k: x.k, ids: goneIds(x.ref) })).filter((x) => x.ids.size);
    next[d.id] = (data[d.id] ?? []).filter((r) => !gone.has(`${d.id}:${r.id}`)).map((r) => {
      const hit = refs.filter((x) => r[x.k] && x.ids.has(r[x.k]));
      if (!hit.length) return r;
      cleared += 1;
      return { ...r, ...Object.fromEntries(hit.map((x) => [x.k, null])) };
    });
  }
  for (const [col, list] of Object.entries(data)) if (!(col in next)) next[col] = list;
  return { deps, cleared, next };
}

let removing = false; // "Sil"e cift tik iki onay penceresi acmasin
export async function removeRecord(ctx, def, rec) {
  if (removing) return false;
  removing = true;
  try { return await removeRecordOnce(ctx, def, rec); } finally { removing = false; }
}
async function removeRecordOnce(ctx, def, rec) {
  const at = globalThis.location?.hash; // onaydan ONCE: onay kapanir kapanmaz ekran degisebilir
  const { data } = await loadAll(ctx);
  const plan = deletionPlan(def, rec, data);
  const name = def.name(rec) || def.one;
  const n = plan.deps.length;
  const parts = [n ? `"${name}" and ${n} ${n === 1 ? "record that belongs" : "records that belong"} to it will be deleted.` : `"${name}" will be deleted.`];
  if (plan.cleared) parts.push(`${plan.cleared} other ${plan.cleared === 1 ? "record refers" : "records refer"} to it: ${plan.cleared === 1 ? "it is" : "they are"} kept, with that link cleared.`);
  if (def.id === "meters" && plan.cleared) parts.push("Maintenance tasks that count on this meter lose their run-hours due date until you pick another meter.");
  parts.push("This cannot be undone.");
  const { confirmed } = await confirmDialog({ title: `Delete this ${def.one}?`, message: parts.join(" "), confirmLabel: "Delete", cancelLabel: "Cancel", danger: true });
  if (!confirmed) return false;
  try {
    // Taze veriyle yeniden planla ve TEK yazmada uygula: yarida kalan kismi silme olmaz.
    await ctx.store.transform((fresh) => {
      for (const d of DEFS) if (!Array.isArray(fresh[d.id])) fresh[d.id] = [];
      const now = fresh[def.id].find((r) => r.id === rec.id);
      return now ? deletionPlan(def, now, fresh).next : null;
    });
    if (def.id === "properties" && ctx.prefs.propertyId === rec.id) ctx.setPrefs({ propertyId: "" });
    ctx.notify(`${cap(def.one)} deleted.`, "success");
    // Silme surerken baska ekrana gecildiyse o ekran eski veriyle cizilmis olabilir: yenile.
    if (globalThis.location?.hash !== at) ctx.refresh();
    return true;
  } catch (e) {
    ctx.fail(e);
    return false;
  }
}

// ---------------------------------------------------------------- CSV

const csvColumns = (def, env) => [
  ...(def.property ? [{ key: "propertyId", label: "Property" }] : []),
  ...def.fields.map((x) => ({ key: x.k, label: labelOf(x, env.units) })),
  ...(hasMoney(def) ? [{ key: "cur", label: "Currency" }] : []),
];
export function exportCsvText(def, rows, env) {
  const flat = rows.map((r) => {
    const o = { cur: r.cur ?? "", propertyId: r.propertyId ? DEF.properties.name(env.refs.properties.get(r.propertyId) ?? {}) : "" };
    for (const x of def.fields) o[x.k] = csvValue(x, r, env);
    return o;
  });
  return toCsv(flat, csvColumns(def, env));
}

const UNIT_IN_HEADER = { nm: ["dist", "nm"], km: ["dist", "km"], mi: ["dist", "mi"], l: ["vol", "L"], gal: ["vol", "gal"] };

/**
 * CSV metnini kayitlara cevirir. Basliklar alan etiketiyle ya da anahtariyla eslesir (buyuk/kucuk harf fark etmez).
 * Sessiz tahmin YOK: bulunamayan tekne, bulunamayan basvuru, taninmayan para birimi ve gecersiz deger satiri gerekcesiyle atlatir.
 * Basliktaki birim ("Distance (km)") dosyanin birimidir; ayardaki birimden farkliysa ona gore cevrilir.
 * -> { records, skipped: [{ line, reason }], unknown: [baslik] }
 */
export function importCsvRecords(def, text, { env, data, propertyId = "", parent = null }) {
  const grid = parseCsv(text);
  if (grid.length < 2) return { records: [], skipped: [], unknown: [], empty: true };
  // Yalniz SONDAKI birim parantezi atilir ("Distance (km)" -> distance). Etiketin kendi parantezi kalir:
  // "Every (engine hours)" ile "Every (days)" ayri sutunlardir, birbirine karismamalidir.
  const norm = (s) => String(s).toLowerCase().replace(/\(\s*(nm|km|mi|l|gal)\s*\)\s*$/, "").replace(/[^\p{L}\p{N}]/gu, ""); // her alfabe: "Άρτεμις" ile "Ποσειδών" ayni sayilmaz
  const hook = HOOKS[def.id] ?? {};
  const head = grid[0].map((t) => norm(t));
  const headUnit = grid[0].map((t) => UNIT_IN_HEADER[(/\(\s*([a-z]+)\s*\)\s*$/i.exec(String(t).trim())?.[1] ?? "").toLowerCase()] ?? null);
  const known = new Set(def.fields.flatMap((x) => [norm(x.label), norm(x.k)]));
  const unknown = grid[0].filter((_, i) => !known.has(head[i]) && !["property", "currency"].includes(head[i]));
  // Ayni ada (ya da yalniz noktalama farkiyla ayni ada) sahip iki tekne varsa satir TAHMINLE baglanmaz, atlanir.
  const propertyByName = new Map();
  const propertyExact = new Map();
  for (const v of data.properties ?? []) {
    const name = String(DEF.properties.name(v)).trim(); const key = norm(name);
    propertyByName.set(key, propertyByName.has(key) ? "" : v.id);
    propertyExact.set(name, propertyExact.has(name) ? "" : v.id);
  }
  const propertyOf = (name) => propertyExact.get(name.trim()) || (propertyExact.get(name.trim()) === "" ? "" : propertyByName.get(norm(name)) ?? "");
  const propertyTwice = (name) => propertyExact.get(name.trim()) === "" || propertyByName.get(norm(name)) === "";
  // Disa aktarmada formul korumasi icin eklenen bastaki tek tirnak geri alinir ("'+34 600" -> "+34 600").
  const clean = (v) => String(v ?? "").replace(/^'(?='*[=+\-@\t\r])/, "").replace(/([;\t])'(?='*[=+\-@])/g, "$1");
  const records = [];
  const skipped = [];
  grid.slice(1, IMPORT_MAX + 1).forEach((row, n) => {
    const rec = {};
    let bad = "";
    if (parent) { rec[def.parent.k] = parent.rec.id; if (parent.rec.propertyId) rec.propertyId = parent.rec.propertyId; }
    else if (def.property) {
      const i = head.indexOf("property");
      const named = i >= 0 ? clean(row[i]).trim() : "";
      if (named) { rec.propertyId = propertyOf(named); if (!rec.propertyId) bad ||= propertyTwice(named) ? `Property: "${named}" matches more than one of your properties. Rename one of them first.` : `Property: "${named}" is not one of your properties.`; }
      else { rec.propertyId = propertyId; if (!rec.propertyId) bad ||= "Property: choose the active property first, or add a Property column."; }
    }
    def.fields.forEach((x) => {
      const i = head.findIndex((hd) => hd === norm(x.label) || hd === norm(x.k));
      let raw = i >= 0 ? clean(row[i]) : "";
      if (x.type === "ref" && raw.trim()) {
        const rdef = DEF[x.ref];
        const pool = (data[x.ref] ?? []).filter((r) => !rdef.property || !rec.propertyId || r.propertyId === rec.propertyId);
        const exact = pool.filter((r) => String(rdef.name(r)).trim() === raw.trim());
      const hits = exact.length === 1 ? exact : pool.filter((r) => norm(rdef.name(r)) === norm(raw));
        if (hits.length !== 1) { bad ||= `${x.label}: "${raw.trim()}" ${hits.length ? "matches more than one entry" : "was not found"} in ${rdef.nav}.`; return; }
        raw = hits[0].id;
      }
      const units = x.unit && i >= 0 && headUnit[i] && headUnit[i][0] === x.unit ? { ...env.units, [x.unit]: headUnit[i][1] } : env.units;
      // Varsayilan yalniz sutun dosyada YOKSA (ya da alan zorunluysa) uygulanir. Sutun var ve hucre bossa deger bos kalir:
      // aksi halde bos birakilmis secim alani geri alinirken varsayilanla dolar ve ayni dosya kayit cogaltir (30.12.2026).
      const out = parseField(x, raw.trim() === "" && x.def !== undefined && (i < 0 || x.req) ? x.def : raw, { units });
      if (!out.ok) bad ||= `${x.label}: ${ERROR_TEXT[out.error]}`;
      else if (out.value !== undefined) rec[x.k] = out.value;
    });
    if (hasMoney(def)) {
      const i = head.indexOf("currency");
      const c = (i >= 0 ? clean(row[i]) : "").trim().toUpperCase();
      if (c && !CURRENCIES.includes(c)) bad ||= `Currency: "${c}" is not in the currency list.`;
      rec.cur = c || parent?.rec.cur || env.i18n.currency;
    }
    if (!bad && hook.validate) {
      const check = hook.validate(rec, { data, env, rec: null, parent });
      if (check?.errors) bad = Object.entries(check.errors).map(([k, m]) => `${fieldOf(def, k)?.label ?? k}: ${m}`)[0];
    }
    if (bad) skipped.push({ line: n + 2, reason: bad });
    else records.push(rec);
  });
  return { records, skipped, unknown, truncated: grid.length - 1 > IMPORT_MAX };
}

// ---------------------------------------------------------------- Liste

/**
 * Liste ekrani. opts: { parent: { def, rec } } alt liste olarak ust kaydin sayfasinda.
 */
export async function listScreen(container, ctx, def, opts = {}) {
  const hook = HOOKS[def.id] ?? {};
  const parent = opts.parent ?? null;
  const state = { q: "", sortK: def.sort?.k ?? def.cols[0], dir: def.sort?.dir ?? 1, shown: PAGE };
  const searchId = nextId("q");
  const root = h("section", { class: parent ? "sub-list" : "screen" });
  container.append(root);

  const draw = async ({ keepFocus = false } = {}) => {
    const { data, env } = await loadAll(ctx);
    const all = scopeRows(def, data[def.id], ctx, parent);
    const cols = def.cols.map((k) => fieldOf(def, k));
    const extra = hook.cols ? hook.cols({ data, env, ctx }) : [];
    const needle = state.q.trim().toLowerCase();
    const matches = needle ? all.filter((r) => def.fields.some((x) => show(x, r, env).toLowerCase().includes(needle))) : all;
    const rows = sortRows(matches, fieldOf(def, state.sortK) ?? cols[0], state.dir, env);
    const noProperty = def.property && !parent && data.properties.length === 0;

    // Cards have no column headings, so sorting is offered as a choice instead.
    const sortPicker = (cols, env) => {
      const id = nextId("so");
      const words = (x) => (x.type === "date" || x.type === "datetime" ? ["oldest first", "newest first"] : numeric(x) || x.type === "time" ? ["low to high", "high to low"] : ["A to Z", "Z to A"]);
      const sel = h("select", { id, on: { change: () => { const [k, dir] = sel.value.split(":"); state.sortK = k; state.dir = Number(dir); Promise.resolve(draw()).then(() => document.querySelector(".sort-pick select")?.focus()); } } },
        cols.flatMap((x) => words(x).map((w, i) => h("option", { value: `${x.k}:${i ? -1 : 1}`, text: `${labelOf(x, env.units)}, ${w}` }))));
      sel.value = `${state.sortK}:${state.dir}`;
      return h("div", { class: "sort-pick" }, h("label", { for: id, text: "Sort by" }), sel);
    };

    // Tekne listesi degisince ust cubuktaki tekne secici de yenilenir (tam cizim).
    const reload = () => (opts.onChange ? opts.onChange() : def.id === "properties" ? ctx.refresh() : draw());
    const add = async () => { if (await openForm(ctx, def, null, { parent })) reload(); };
    const edit = async (r) => { if (await openForm(ctx, def, r, { parent })) reload(); };
    const del = async (r) => { if (await removeRecord(ctx, def, r)) reload(); };
    const open = (r) => (def.children ? ctx.go(`#/r/${def.id}/${r.id}`) : edit(r));

    const head = h("div", { class: "screen-head" },
      parent ? h("h3", { text: def.nav }) : h("div", {}, h("h1", { text: def.nav }), def.intro ? h("p", { class: "sub", text: def.intro }) : null),
      h("div", { class: "head-actions" }, noProperty ? null : h("button", { type: "button", class: "btn btn-primary", on: { click: add } }, icon("plus", { size: 18 }), ` Add ${def.one}`)));

    const body = [];
    if (hook.header && !parent) {
      const extraHead = await hook.header({ data, env, ctx, reload });
      if (extraHead) body.push(extraHead);
    }
    if (noProperty) {
      body.push(h("div", { class: "empty" }, h("h3", { text: "Add your property first" }), h("p", { text: "These records belong to a property. Add the property, then come back here." }), button({ label: "Add a property", variant: "primary", onClick: () => ctx.go("#/l/properties") })));
    } else if (!all.length && parent) {
      body.push(h("p", { class: "sub-empty", text: `Nothing recorded here yet for this ${parent.def.one}.` }));
    } else if (!all.length) {
      body.push(h("div", { class: "empty" }, h("h3", { text: hook.emptyTitle ?? "Nothing here yet" }), h("p", { text: hook.emptyText ?? `Add the first ${def.one}, or import a list from a spreadsheet.` }),
        h("div", { class: "row center" }, button({ label: `Add ${def.one}`, variant: "primary", onClick: add }), button({ label: "Import CSV", onClick: () => importCsv() }))));
    } else {
      const tools = h("div", { class: "toolbar" },
        h("div", { class: "search" }, icon("search", { size: 18 }), h("label", { class: "sr-only", for: searchId, text: `Search ${def.nav}` }),
          h("input", { id: searchId, type: "search", placeholder: "Search", value: state.q, autocomplete: "off", on: { input: (e) => { state.q = e.target.value; state.shown = PAGE; draw({ keepFocus: true }); } } })),
        h("span", { class: "count", text: needle ? `${rows.length} of ${all.length}` : `${all.length} ${all.length === 1 ? "record" : "records"}` }),
        rows.length ? sortPicker(cols, env) : null,
        h("div", { class: "tool-btns" },
          h("button", { type: "button", class: "btn", on: { click: () => ctx.go(parent ? `#/print/list/${def.id}/${parent.rec.id}` : `#/print/list/${def.id}`) } }, icon("print", { size: 18 }), " Print"),
          h("button", { type: "button", class: "btn", on: { click: () => exportCsv(all, env) } }, icon("down", { size: 18 }), " Export CSV"),
          h("button", { type: "button", class: "btn", on: { click: () => importCsv() } }, icon("up", { size: 18 }), " Import CSV")));
      body.push(tools);

      if (!rows.length) body.push(h("div", { class: "empty" }, h("h3", { text: "Nothing matches your search" }), button({ label: "Clear search", onClick: () => { state.q = ""; draw(); } })));
      else {
        const sortBtn = (x) => h("button", { type: "button", class: "th-sort", on: { click: () => { if (state.sortK === x.k) state.dir = -state.dir; else { state.sortK = x.k; state.dir = 1; } draw(); } } }, labelOf(x, env.units), state.sortK === x.k ? h("span", { "aria-hidden": "true", text: state.dir === 1 ? " \u25B2" : " \u25BC" }) : null);
        const thead = h("tr", {}, cols.map((x) => h("th", { scope: "col", class: numeric(x) ? "num" : "", "data-keep": x.type === "money" || x.k === def.due || CHIP_FIELDS[x.k] || KEEP_KEYS.has(x.k) ? "1" : null, "data-first": x.k === "kind" ? "2" : x.k === "category" ? "1" : null, "aria-sort": state.sortK === x.k ? (state.dir === 1 ? "ascending" : "descending") : null }, sortBtn(x))), extra.map((c) => h("th", { scope: "col", "data-keep": "1", text: c.label })), h("th", { scope: "col", class: "actions-col" }, h("span", { class: "sr-only", text: "Actions" })));
        const tbody = rows.slice(0, state.shown).map((r) => h("tr", {},
          cols.map((x, i) => {
            const content = cell(def, x, r, env);
            const inner = i === 0 ? h("button", { type: "button", class: "row-open", on: { click: () => open(r) } }, content || h("span", { class: "muted", text: "(no name)" })) : content;
            return h("td", { class: `${numeric(x) ? "num" : ""}${FIXED.has(x.type) || PHONE_KEYS.has(x.k) ? " fixed" : ""}${content === "" && i !== 0 ? " cell-empty" : ""}`.trim(), "data-label": labelOf(x, env.units) }, inner);
          }),
          extra.map((c) => { const v = c.render(r); return h("td", { "data-label": c.label, class: v === "" || v == null ? "cell-empty" : "" }, v ?? ""); }),
          h("td", { class: "actions-col" }, h("div", { class: "row-actions" },
            (hook.actions ? hook.actions(r, { data, env, ctx, reload }) : []).map((a) => h("button", { type: "button", class: "btn btn-small", text: a.label, on: { click: a.run } })),
            def.children ? h("button", { type: "button", class: "btn btn-small", text: "Open", on: { click: () => open(r) } }) : null,
            h("button", { type: "button", class: "btn btn-small", text: "Edit", "aria-label": `Edit ${def.name(r)}`, on: { click: () => edit(r) } }),
            h("button", { type: "button", class: "btn btn-small btn-quiet-danger", text: "Delete", "aria-label": `Delete ${def.name(r)}`, on: { click: () => del(r) } })))));
        body.push(h("div", { class: "table-wrap" }, h("table", { class: "data-table" }, h("caption", { text: def.nav }), h("thead", {}, thead), h("tbody", {}, tbody))));
        if (rows.length > state.shown) body.push(h("div", { class: "row center" }, button({ label: `Show ${Math.min(PAGE, rows.length - state.shown)} more`, onClick: () => { state.shown += PAGE; draw(); } })));
      }
    }

    async function exportCsv(list, e) {
      try {
        const how = await downloadText(`${def.nav.replace(/[^A-Za-z0-9]+/g, "-")}.csv`, exportCsvText(def, list, e), "text/csv");
        if (how !== "cancelled") ctx.notify("CSV file ready.", "success");
      } catch (err) { ctx.fail(err); }
    }
    async function importCsv() {
      try {
        const file = await pickTextFile(".csv,text/csv,text/plain");
        if (!file) return;
        // UTF-8 olmayan dosya (eski Excel "CSV", UTF-16) sessizce bozuk harfle kaydedilmez.
        if (/[\uFFFD\u0000]/.test(file.text)) return ctx.notify("This file is not saved as UTF-8, so some letters would be damaged. In Excel choose Save As, CSV UTF-8, then import it again.", "warn");
        const res = importCsvRecords(def, file.text, { env, data, propertyId: ctx.prefs.propertyId || (data.properties.length === 1 ? data.properties[0].id : ""), parent });
        if (res.empty || (!res.records.length && !res.skipped.length)) return ctx.notify("That file has no rows to import. The first row must hold the column names.", "warn");
        // Var olan bir kayitla birebir ayni satir yeniden eklenmez (ayni dosyayi iki kez ice aktarmak kayitlari cogaltmaz).
        // Para birimi yazilmamis eski kayit, ice aktarimin yazacagi varsayilanla ayni sayilir (yoksa ayni dosya kayit cogaltir).
        const curOf = (r) => (hasMoney(def) ? r.cur || parent?.rec.cur || env.i18n.currency : "");
        const keyOf = (r) => JSON.stringify([r.propertyId ?? "", def.parent ? r[def.parent.k] ?? "" : "", curOf(r), ...def.fields.map((x) => (r[x.k] === undefined || r[x.k] === null || r[x.k] === "" || r[x.k] === false ? null : r[x.k]))]);
        const have = new Set((data[def.id] ?? []).map(keyOf));
        const before = res.records.length;
        res.records = res.records.filter((r) => { const k = keyOf(r); if (have.has(k)) return false; have.add(k); return true; });
        const same = before - res.records.length;
        const lines = [`${res.records.length} ${res.records.length === 1 ? "row" : "rows"} will be added.`];
        if (same) lines.push(`${same} ${same === 1 ? "row is" : "rows are"} already in the list and will not be added again.`);
        if (res.skipped.length) lines.push(`${res.skipped.length} skipped. First problem, line ${res.skipped[0].line}: ${res.skipped[0].reason}`);
        if (res.unknown.length) lines.push(`Columns not used: ${res.unknown.slice(0, 6).join(", ")}.`);
        if (res.truncated) lines.push(`Only the first ${IMPORT_MAX} rows are read.`);
        if (!res.records.length) return ctx.notify(lines.slice(1).join(" "), "warn");
        const { confirmed } = await confirmDialog({ title: `Import into ${def.nav}?`, message: lines.join(" "), confirmLabel: "Import", cancelLabel: "Cancel" });
        if (!confirmed) return;
        // Tek yazma: binlerce satir tek tek eklenmez (her ekleme tum listeyi yeniden yazar).
        const stamp = new Date().toISOString();
        await ctx.store.transform((whole) => ({ ...whole, [def.id]: [...(whole[def.id] ?? []), ...res.records.map((r) => ({ ...r, id: newId(), createdAt: stamp, updatedAt: stamp }))] }));
        ctx.notify(`${res.records.length} ${res.records.length === 1 ? "row" : "rows"} imported.`, "success");
        reload();
      } catch (err) { ctx.fail(err); }
    }

    root.replaceChildren(head, ...body);
    if (keepFocus) { const s = document.getElementById(searchId); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }
  };
  ctx.onExternalChange(() => draw());
  await draw();
}
const numeric = (x) => ["num", "int", "money", "pct"].includes(x.type);
// Columns that are never hidden to make a list fit: times that come in pairs, telephone numbers and stock counts.
const KEEP_KEYS = new Set(["from", "to", "planFrom", "planTo", "actFrom", "actTo", "phone", "qty", "warrantyEnd"]);
const PHONE_KEYS = new Set(["phone", "afterHours"]); // a telephone number never wraps
const FIXED = new Set(["num", "int", "money", "pct", "date", "time", "datetime", "select", "bool"]);
let idCounter = 0;
const newId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `id-${Date.now().toString(36)}-${++idCounter}-${Math.random().toString(36).slice(2, 8)}`);

// ---------------------------------------------------------------- Ayrinti sayfasi (ust kayit + alt listeler)

export async function detailScreen(container, ctx, def, id) {
  const hook = HOOKS[def.id] ?? {};
  const draw = async () => {
    const { data, env } = await loadAll(ctx);
    const rec = data[def.id].find((r) => r.id === id);
    if (!rec) {
      container.replaceChildren(h("section", { class: "screen" }, h("div", { class: "empty" }, h("h1", { text: `This ${def.one} no longer exists` }), button({ label: `Back to ${def.nav}`, variant: "primary", onClick: () => ctx.go(`#/l/${def.id}`) }))));
      return;
    }
    const filled = def.fields.filter((x) => show(x, rec, env) !== "");
    const kv = h("dl", { class: "kv" }, filled.map((x) => h("div", { class: x.wide ? "wide" : "" }, h("dt", { text: labelOf(x, env.units) }), h("dd", {}, cell(def, x, rec, env)))));
    const property = def.property ? env.refs.properties.get(rec.propertyId) : null;
    const section = h("section", { class: "screen" },
      h("button", { type: "button", class: "back", on: { click: () => ctx.go(`#/l/${def.id}`) } }, icon("back", { size: 18 }), ` ${def.nav}`),
      h("div", { class: "screen-head" },
        h("div", {}, h("h1", { translate: "no", text: def.name(rec) || def.one }), property ? h("p", { class: "sub", translate: "no", text: DEF.properties.name(property) }) : null),
        h("div", { class: "head-actions" },
          h("button", { type: "button", class: "btn", on: { click: () => ctx.go(`#/print/rec/${def.id}/${rec.id}`) } }, icon("print", { size: 18 }), " Print"),
          button({ label: "Edit", onClick: async () => { if (await openForm(ctx, def, rec)) draw(); } }),
          h("button", { type: "button", class: "btn btn-quiet-danger", text: "Delete", on: { click: async () => { if (await removeRecord(ctx, def, rec)) ctx.go(`#/l/${def.id}`); } } }))),
      hook.detail ? await hook.detail(rec, { data, env, ctx, reload: draw }) : null,
      h("div", { class: "card" }, kv));
    container.replaceChildren(section);
    for (const cid of def.children ?? []) if (ctx.isOn(DEF[cid].mod)) await listScreen(section, ctx, DEF[cid], { parent: { def, rec }, onChange: draw });
    ctx.onExternalChange(() => draw());
  };
  await draw();
}
