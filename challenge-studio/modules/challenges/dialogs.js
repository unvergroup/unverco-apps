import { LANG_NAMES, LANGS } from "../../core/i18n.js";
import { keyOf, parseRoute } from "../../core/route.js";
import { addDays } from "./logic/dates.js";
import { COLORS, ICONS, LIMITS, validateChallenge } from "./logic/validate.js";
import { templateToChallenge } from "./logic/library.js";
import { EngineError } from "./logic/engine.js";
import { reducedMotion } from "./fx.js";
import { btn, h, ic, segment } from "./ui.js";
import { dayEndLabel } from "./detail.js";
import { CONFIG_DEFAULTS } from "./defaults.js";
import { QR_WEB_SVG } from "./qr-web.js";

export function openSheet(ctx, { title, id, build, opener = null, sheet = true, onClose = null }) {
  const titleId = `${id}-title`;
  const dlg = h("dialog", { class: `dialog${sheet ? " sheet" : ""}`, id, "aria-labelledby": titleId });
  const closeB = h("button", { type: "button", class: "ibtn", id: `${id}-close`, "aria-label": ctx.t("common.close") }, ic("x"));
  closeB.addEventListener("click", () => dlg.close());
  dlg.append(h("div", { class: "sheet-h" }, h("h2", { id: titleId, text: title }), closeB));
  const body = h("div", { class: "sheet-body" });
  dlg.append(body);
  build(body, dlg);
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => { dlg.remove(); if (opener && opener.isConnected) opener.focus({ preventScroll: true }); if (onClose) onClose(); });
  document.body.append(dlg);
  dlg.showModal();
  return dlg;
}

export function openSettings(ctx, opener) {
  const { t, model } = ctx;
  const p = model.state.prefs;
  return openSheet(ctx, { title: t("nav.settings"), id: "settings-dlg", opener, build(body, dlg) {
    const grp = (k, ...kids) => h("div", { class: "sgroup" }, h("p", { class: "k", text: k }), ...kids);
    const row = (labelEl, ctl) => h("div", { class: "srow" }, labelEl, ctl);
    const fxHint = h("p", { class: "hint", id: "fxHint" });
    const hintText = () => {
      const v = model.state.prefs.effects;
      return t(`settings.fx.${v}.hint`) + (reducedMotion() && v === "full" ? ` ${t("settings.fx.reduced")}` : "");
    };
    fxHint.textContent = hintText();
    const theme = segment({ label: t("settings.theme"), value: ["light", "system"].includes(p.theme) ? p.theme : "dark", options: [{ value: "dark", label: t("settings.dark") }, { value: "light", label: t("settings.light") }, { value: "system", label: t("settings.system") }], onChange: (v) => ctx.setPref({ theme: v }) });
    const fx = segment({ label: t("settings.effects"), value: p.effects, options: [{ value: "full", label: t("settings.full") }, { value: "calm", label: t("settings.subtle") }, { value: "off", label: t("settings.off") }], onChange: async (v) => { await ctx.setPref({ effects: v }); fxHint.textContent = hintText(); } });
    const dayEnd = h("select", { id: "dayEnd" }, [0, 1, 2, 3, 4].map((n) => h("option", { value: String(n), text: dayEndLabel(ctx, n), selected: n === p.dayEndHour })));
    dayEnd.addEventListener("change", async () => { await ctx.setPref({ dayEndHour: Number(dayEnd.value) }); ctx.toast(t("settings.dayEndSet", { time: dayEndLabel(ctx, Number(dayEnd.value)) }), { kind: "success" }); });
    const lang = h("select", { id: "lang" }, LANGS.map((l) => h("option", { value: l, text: LANG_NAMES[l], selected: l === ctx.i18n.lang })));
    lang.addEventListener("change", async () => { await ctx.setLang(lang.value); dlg.close(); ctx.openSettings(opener); });
    const remind = h("input", { type: "checkbox", id: "backupReminder", checked: p.backupReminder !== false });
    remind.addEventListener("change", async () => { await model.savePrefs({ backupReminder: remind.checked }); ctx.refresh(); });
    const help = h("div", { class: "help", id: "help" }, ["notify", "phone", "streak", "routine"].map((k) => h("details", { class: "qa", id: `help-${k}` }, h("summary", {}, h("span", { text: t(`help.${k}.q`) }), ic("down", "qa-chev", 18)), h("p", { text: t(`help.${k}.a`) }))));
    const inc = h("input", { type: "checkbox", id: "incPhotos", checked: true });
    const lastText = () => { const at = model.state.prefs.lastBackupAt; return at ? t("settings.lastBackup", { date: ctx.i18n.formatDate(new Date(at)) }) : t("settings.noBackup"); };
    const last = lastText();
    const est = h("p", { class: "hint", id: "storageEst", hidden: true });
    if (globalThis.navigator?.storage?.estimate) globalThis.navigator.storage.estimate().then((e) => { if (e && e.usage != null) { est.textContent = t("settings.storage", { mb: ctx.i18n.formatNumber(Math.max(0.1, Math.round((e.usage / 1048576) * 10) / 10), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) }); est.hidden = false; } }).catch(() => {});
    const qrSvg = new DOMParser().parseFromString(QR_WEB_SVG, "image/svg+xml").documentElement;
    qrSvg.setAttribute("role", "img");
    qrSvg.setAttribute("aria-label", t("settings.phone.alt"));
    qrSvg.setAttribute("id", "qrWeb");
    const phone = grp(t("settings.phone.title"), h("div", { class: "qrcard", id: "qrPhone" },
      h("div", { class: "qrbox" }, document.importNode(qrSvg, true)),
      h("div", { class: "qrtext" },
        h("p", { class: "qrscan", text: t("settings.phone.scan") }),
        h("p", { class: "hint" }, t("settings.phone.type") + " ", h("span", { class: "qraddr", id: "qrAddr", text: ctx.config.shortUrl })),
        h("p", { class: "hint", text: t("settings.phone.note") }))));
    const wide = globalThis.matchMedia ? globalThis.matchMedia("(min-width: 640px)").matches : true;
    const lookGrp = grp(t("settings.look"), row(h("span", { class: "lb", id: "sl-th", text: t("settings.theme") }), theme), row(h("span", { class: "lb", id: "sl-fx", text: t("settings.effects") }), fx), fxHint);
    const dayGrp = grp(t("settings.yourDay"), row(h("label", { for: "dayEnd", text: t("settings.dayEnds") }), dayEnd), row(h("label", { for: "lang", text: t("settings.language") }), lang));
    const dataGrp = grp(t("settings.data"), h("div", { class: "lic" }, ic("smartphone"), h("span", { text: t("settings.dataNote") })),
        h("p", { class: "hint", id: "lastBackup", text: last }), est,
        h("label", { class: "check", for: "incPhotos" }, inc, t("settings.includePhotos")),
        h("label", { class: "check", for: "backupReminder" }, remind, t("settings.backupRemind")),
        h("div", { class: "actions-row" },
          btn(t("settings.backupNow"), { glyph: "download", id: "backupNow", onClick: async () => { await ctx.backupNow({ includePhotos: inc.checked }, opener); const el = body.querySelector("#lastBackup"); if (el) el.textContent = lastText(); } }),
          btn(t("settings.restore"), { variant: "s", glyph: "upload", id: "restoreBtn", onClick: () => { dlg.close(); ctx.restoreFlow(); } }),
          btn(t("settings.deleteAll"), { variant: "g", glyph: "trash-2", id: "deleteAll", onClick: async () => {
            const key = keyOf(parseRoute(globalThis.location.hash));
            dlg.close();
            if (!(await ctx.confirm({ title: t("settings.deleteAll"), message: t("settings.deleteBody"), confirmLabel: t("settings.deleteAll"), danger: true }))) { if (keyOf(parseRoute(globalThis.location.hash)) === key) ctx.openSettings(opener); return; }
            try { await model.deleteAll(); ctx.toast(t("settings.deleted"), { kind: "success" }); ctx.go("#/today"); ctx.refresh(); } catch (e) { ctx.fail(e); }
          } })));
    const aboutGrp = grp(t("settings.about"), h("div", { class: "lic" }, ic("check"), h("span", { id: "aboutVer", text: `${t("settings.onePayment")} ${t("settings.version", { v: ctx.config.version })}` })),
        h("p", { class: "hint", text: t("about.disclaimer") }), h("p", { class: "hint", text: t("about.privacy") }), h("p", { class: "hint", text: t("settings.licenses") }));
    const helpGrp = grp(t("help.title"), help);
    body.append(...(wide ? [lookGrp, dayGrp, dataGrp, phone, helpGrp, aboutGrp] : [lookGrp, dayGrp, dataGrp, helpGrp, phone, aboutGrp]));
  } });
}

const RULES = [["continue", "rule.gentle"], ["extend", "rule.fair"], ["restart", "rule.strict"]];

export function openEditor(ctx, { mode, challenge = null, templateId = null }, opener = null) {
  const { t, model } = ctx;
  const today = model.today();
  let init;
  if (mode === "edit") init = { name: challenge.name, icon: challenge.icon, color: challenge.color, durationDays: challenge.durationDays, tasks: challenge.tasks.map((x) => ({ ...x })), startDate: challenge.startDate, missRule: challenge.missRule, restAllowance: challenge.restAllowance, templateId: challenge.templateId };
  else if (templateId) { const x = templateToChallenge(templateId, ctx.dict, { today }); init = { ...x, tasks: x.tasks.map((y) => ({ ...y })) }; }
  else init = { name: "", icon: CONFIG_DEFAULTS.icon, color: CONFIG_DEFAULTS.color, durationDays: 30, tasks: [{ id: "t1", text: "" }], startDate: today, missRule: "continue", restAllowance: 4, templateId: null };
  const f = { ...init, tasks: init.tasks.map((x) => ({ ...x })) };
  let restTouched = mode === "edit" || Boolean(templateId);
  return openSheet(ctx, { title: mode === "edit" ? t("editor.editTitle") : t("editor.newTitle"), id: "editor-dlg", sheet: false, opener, build(body, dlg) {
    const err = (k) => h("p", { class: "field-error", id: `err-${k}`, role: "alert" });
    const eName = err("name"), eDur = err("durationDays"), eTasks = err("tasks"), eStart = err("startDate"), eRest = err("restAllowance");
    const name = h("input", { id: "ed-name", type: "text", maxlength: "60", value: f.name, "aria-describedby": "err-name" });
    name.addEventListener("input", () => { f.name = name.value; eName.textContent = ""; });
    const dur = h("input", { id: "ed-days", type: "number", inputmode: "numeric", value: String(f.durationDays), "aria-describedby": "err-durationDays" });
    const quick = h("div", { class: "dur-row dur-days" }, [7, 14, 21, 30, 75, 100].map((n) => h("button", { type: "button", class: "fchip", "data-days": String(n), "aria-pressed": String(f.durationDays === n), text: String(n), on: { click: () => setDur(n) } })));
    const rest = h("input", { id: "ed-rest", type: "number", inputmode: "numeric", value: String(f.restAllowance), "aria-describedby": "err-restAllowance" });
    function setDur(n) { f.durationDays = n; dur.value = String(n); markQuick(); if (!restTouched) { f.restAllowance = Math.min(LIMITS.restMax, Math.floor(n / 7)); rest.value = String(f.restAllowance); } }
    const markQuick = () => { for (const b of quick.children) b.setAttribute("aria-pressed", String(Number(b.dataset.days) === Number(dur.value))); };
    dur.addEventListener("input", () => { eDur.textContent = ""; f.durationDays = dur.value === "" ? NaN : Number(dur.value); markQuick(); if (!restTouched && Number.isInteger(f.durationDays)) { f.restAllowance = Math.max(0, Math.min(LIMITS.restMax, Math.floor(f.durationDays / 7))); rest.value = String(f.restAllowance); } });
    rest.addEventListener("input", () => { restTouched = true; eRest.textContent = ""; f.restAllowance = rest.value === "" ? NaN : Number(rest.value); });
    const tasksBox = h("div", { id: "ed-tasks" });
    const addB = btn(t("editor.addTask"), { variant: "s", glyph: "plus", id: "ed-addtask", cls: "sm", onClick: () => { f.tasks.push({ id: `t${Date.now().toString(36)}${f.tasks.length}`, text: "" }); paintTasks(); tasksBox.querySelector(`[data-i="${f.tasks.length - 1}"] input`).focus(); } });
    function paintTasks() {
      tasksBox.replaceChildren();
      f.tasks.forEach((tk, i) => {
        const inp = h("input", { type: "text", value: tk.text, "aria-label": t("editor.taskN", { n: i + 1 }), maxlength: "160", "data-task-input": String(i) });
        inp.addEventListener("input", () => { tk.text = inp.value; eTasks.textContent = ""; });
        const mv = (d) => { const j = i + d; if (j < 0 || j >= f.tasks.length) return; [f.tasks[i], f.tasks[j]] = [f.tasks[j], f.tasks[i]]; paintTasks(); };
        tasksBox.append(h("div", { class: "taskrow", "data-i": String(i) }, inp,
          h("button", { type: "button", class: "mini-btn", "aria-label": t("editor.up"), "data-up": String(i), disabled: i === 0, on: { click: () => mv(-1) } }, ic("up")),
          h("button", { type: "button", class: "mini-btn", "aria-label": t("editor.down"), "data-down": String(i), disabled: i === f.tasks.length - 1, on: { click: () => mv(1) } }, ic("down")),
          h("button", { type: "button", class: "mini-btn", "aria-label": t("editor.removeTask"), "data-del": String(i), disabled: f.tasks.length <= 1, on: { click: () => { f.tasks.splice(i, 1); paintTasks(); } } }, ic("x"))));
      });
      addB.disabled = f.tasks.length >= LIMITS.tasksMax;
    }
    paintTasks();
    const iconBox = h("div", { class: "iconpick", id: "ed-icons", role: "group", "aria-label": t("editor.icon") }, ICONS.map((n) => h("button", { type: "button", "data-icon": n, "aria-label": t(`editor.icon.${n}`), "aria-pressed": String(f.icon === n), on: { click: () => { f.icon = n; for (const b of iconBox.children) b.setAttribute("aria-pressed", String(b.dataset.icon === n)); } } }, ic(n))));
    const colBox = h("div", { class: "swatches", id: "ed-colors", role: "group", "aria-label": t("editor.color") }, COLORS.map((n) => { const b = h("button", { type: "button", class: "swatch", "data-color": n, "data-c": n, "aria-label": t(`editor.color.${n}`), "aria-pressed": String(f.color === n), on: { click: () => { f.color = n; for (const x of colBox.children) x.setAttribute("aria-pressed", String(x.dataset.color === n)); } } }); return b; }));
    const start = h("input", { id: "ed-start", type: "date", value: f.startDate, min: mode === "edit" ? undefined : addDays(today, -LIMITS.startWindow), max: mode === "edit" ? undefined : addDays(today, LIMITS.startWindow), "aria-describedby": "err-startDate" });
    start.addEventListener("input", () => { f.startDate = start.value; eStart.textContent = ""; });
    const startQuick = h("div", { class: "dur-row" },
      h("button", { type: "button", class: "fchip", id: "ed-today", text: t("editor.today"), on: { click: () => { f.startDate = today; start.value = today; } } }),
      h("button", { type: "button", class: "fchip", id: "ed-tomorrow", text: t("editor.tomorrow"), on: { click: () => { f.startDate = addDays(today, 1); start.value = f.startDate; } } }));
    const ruleBox = h("div", { id: "ed-rules", role: "group", "aria-label": t("editor.missRule") }, RULES.map(([val, key]) => h("button", { type: "button", class: "ruleopt", "data-rule": val, "aria-pressed": String(f.missRule === val), on: { click: () => { f.missRule = val; for (const b of ruleBox.children) b.setAttribute("aria-pressed", String(b.dataset.rule === val)); } } }, h("b", { text: t(`editor.rule.${val}`) }), h("span", { text: t(`${key}.desc`) }))));
    const field = (label, forId, ctl, e, hint) => h("div", { class: "field" }, h("label", { for: forId, text: label }), ctl, hint ? h("p", { class: "field-hint", text: hint }) : null, e);
    const form = h("form", { novalidate: true, id: "ed-form" },
      field(t("editor.name"), "ed-name", name, eName),
      h("div", { class: "field" }, h("label", { for: "ed-days", text: t("editor.days") }), quick, dur, eDur),
      h("div", { class: "field" }, h("span", { class: "lbl2", text: t("editor.tasks") }), tasksBox, addB, eTasks),
      h("div", { class: "field" }, h("span", { class: "lbl2", text: t("editor.icon") }), iconBox),
      h("div", { class: "field" }, h("span", { class: "lbl2", text: t("editor.color") }), colBox),
      h("div", { class: "field" }, h("label", { for: "ed-start", text: t("editor.start") }), startQuick, start, eStart),
      h("div", { class: "field" }, h("span", { class: "lbl2", text: t("editor.missRule") }), ruleBox),
      field(t("editor.rest"), "ed-rest", rest, eRest, t("editor.restHint")),
      h("div", { class: "dialog-actions" }, btn(t("common.cancel"), { variant: "s", id: "ed-cancel", onClick: () => dlg.close() }),
        h("button", { type: "submit", class: "btn btn-primary", id: "ed-save" }, h("span", { text: mode === "edit" ? t("common.save") : t("editor.start2") }))));
    form.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const input = { ...f, name: name.value, tasks: f.tasks, durationDays: Number.isInteger(f.durationDays) ? f.durationDays : NaN, restAllowance: Number.isInteger(f.restAllowance) ? f.restAllowance : NaN, templateId: f.templateId };
      const errs = { name: eName, durationDays: eDur, tasks: eTasks, startDate: eStart, restAllowance: eRest };
      for (const e of Object.values(errs)) e.textContent = "";
      const submit = form.querySelector("#ed-save");
      submit.disabled = true;
      try {
        const v = validateChallenge(input, mode === "edit" ? {} : { today });
        if (!v.ok) {
          let first = null;
          for (const [k, codeName] of Object.entries(v.errors)) { const el = errs[k]; if (el) { el.textContent = t(`err.${codeName}`, { max: k === "name" ? LIMITS.nameMax : LIMITS.taskMax }); first = first ?? el; } }
          if (first) first.scrollIntoView({ block: "nearest" });
          return;
        }
        if (mode === "edit") { await model.updateChallenge(challenge.id, input); ctx.toast(t("editor.saved"), { kind: "success" }); dlg.close(); ctx.refresh(); }
        else { const r = await model.startChallenge(input); ctx.sel = r.id; ctx.toast(t("today.started", { name: r.name }), { kind: "success" }); dlg.close(); ctx.go("#/today"); ctx.refresh(); }
      } catch (e) { ctx.fail(e); } finally { submit.disabled = false; }
    });
    body.append(form);
    name.focus();
  } });
}

export function openDaySheet(ctx, c, date, opener = null) {
  const { t, i18n, model } = ctx;
  let cur = date;
  const startKey = keyOf(parseRoute(globalThis.location.hash));
  let away = false;
  return openSheet(ctx, { title: t("day.sheetTitle"), id: "day-dlg", opener, onClose: () => ctx.refresh(), build(body, dlg) {
    const ask = (o) => { away = true; dlg.close(); return ctx.confirm(o); };
    const back = () => { if (away && keyOf(parseRoute(globalThis.location.hash)) === startKey) ctx.openDaySheet(c, cur, opener); else if (!away) paint(); };
    const paint = () => {
      const s = model.summary(c), rec = model.recordFor(c, cur);
      const last = s.state === "finished" ? s.endDate : model.today();
      const dayN = s.grid.find((g) => g.date === cur)?.day ?? 1;
      const ids = new Set(rec?.doneTaskIds ?? []);
      body.replaceChildren();
      const prev = h("button", { type: "button", class: "mini-btn", id: "day-prev", "aria-label": t("day.prev"), disabled: cur <= c.startDate, on: { click: () => { cur = addDays(cur, -1); paint(); } } }, ic("left"));
      const next = h("button", { type: "button", class: "mini-btn", id: "day-next", "aria-label": t("day.next"), disabled: cur >= last, on: { click: () => { cur = addDays(cur, 1); paint(); } } }, ic("right"));
      body.append(h("div", { class: "sheet-h" }, prev, h("div", { class: "cardtitle", id: "day-date", "aria-live": "polite" }, h("b", { text: i18n.formatDate(cur, { weekday: "long", month: "long", day: "numeric" }) }), h("br"), t("day.of", { n: dayN, m: s.totalDays })), next));
      const busy = { v: false };
      const run = async (fn) => { if (busy.v) return; busy.v = true; try { const res = await fn(); if (res && res.celebrations && res.celebrations.length) ctx.onSheetCelebrate(c, res); } catch (e) { if (e instanceof EngineError && e.code === "has_tasks") return; ctx.fail(e); } finally { busy.v = false; back(); } };
      for (const task of c.tasks) {
        const cb = h("input", { type: "checkbox", id: `dt-${task.id}`, checked: ids.has(task.id), disabled: Boolean(rec?.rest) });
        cb.addEventListener("change", () => run(() => model.toggleTask(c, cur, task.id, cb.checked)));
        body.append(h("label", { class: "check", for: cb.id }, cb, task.text));
      }
      const restOn = Boolean(rec?.rest);
      const restLeft = s.restLeft;
      const rcb = h("input", { type: "checkbox", id: "day-rest", checked: restOn, disabled: !restOn && restLeft <= 0 });
      rcb.addEventListener("change", () => run(async () => {
        try { return await model.setRest(c, cur, rcb.checked); }
        catch (e) {
          if (e instanceof EngineError && e.code === "has_tasks") {
            if (await ask({ title: t("rest.confirmTitle"), message: ctx.tn("rest.confirmBody", rec?.doneTaskIds.length ?? 0), confirmLabel: t("rest.confirmOk"), danger: false })) return model.setRest(c, cur, true, true);
            return null;
          }
          throw e;
        }
      }));
      body.append(h("label", { class: "check", for: "day-rest" }, rcb, t("day.restToggle")), h("p", { class: "hint", id: "day-rest-hint", text: !restOn && restLeft <= 0 ? t("msg.restLimit", { n: c.restAllowance }) : t("day.restLeft", { n: restLeft }) }));
      const photo = model.photosOf(c).find((p) => p.date === cur);
      body.append(h("div", { class: "actions-row" },
        btn(photo ? t("day.replacePhoto") : t("day.addPhoto"), { variant: "s", glyph: "camera", id: "day-photo", disabled: !model.photoStorage, onClick: async () => { await ctx.addPhotoFor(c, cur, ask); back(); } }),
        photo ? btn(t("day.removePhoto"), { variant: "g", glyph: "trash-2", id: "day-photo-rm", onClick: async () => { await ctx.removePhotoFor(c, photo, ask); back(); } }) : null,
        btn(t("common.undo"), { variant: "g", glyph: "undo", id: "day-undo", onClick: async () => { await model.undo(); paint(); } })));
      body.append(h("div", { class: "dialog-actions" }, btn(t("common.close"), { variant: "p", id: "day-close", onClick: () => dlg.close() })));
    };
    paint();
  } });
}
