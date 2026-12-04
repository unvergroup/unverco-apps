
import { installClickGuard } from "./click-guard.js";
import { notePointer, pointerQuiet } from "./safe.js";
import { icon as iconSvg } from "./icons.js";

installClickGuard();

const FORBIDDEN_PROP = /^(style|innerhtml|outerhtml|on[a-z]+)$/i;
const URL_PROP = /^(href|src|formaction|action|poster|xlink:href)$/i;
const SAFE_SCHEMES = new Set(["http", "https", "mailto", "tel", "sms", "blob"]);

export function isSafeUrl(value) {
  const s = String(value).replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200d\u2028\u2029\ufeff]/g, "");
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  return m ? SAFE_SCHEMES.has(m[1].toLowerCase()) : true;
}

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (FORBIDDEN_PROP.test(k) && k !== "on") throw new Error(`h(): "${k}" is not allowed`);
    if (URL_PROP.test(k) && !isSafeUrl(v)) throw new Error(`h(): unsafe URL in "${k}" is not allowed`);
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k === "on") for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "value" || k === "checked" || k === "disabled" || k === "selected") el[k] = v;
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

let uid = 0;
export const nextId = (p = "id") => `${p}-${++uid}`;

export function button({ label, variant = "secondary", type = "button", onClick, ariaLabel, disabled, id, exportAction = false, icon, glyph } = {}) {
  const before = glyph ? iconSvg(glyph, { size: 18, sw: 2 }) : icon === "prev" || icon === "back" ? iconSvg("left", { size: 18, sw: 2, cls: "ico-dir" }) : null;
  const after = icon === "next" ? iconSvg("right", { size: 18, sw: 2, cls: "ico-dir" }) : null;
  return h("button", {
    id,
    "data-export": exportAction ? "1" : undefined,
    "data-icon": icon,
    type,
    class: `btn btn-${variant}${label ? "" : " btn-icon"}`,
    "aria-label": ariaLabel,
    disabled,
    on: onClick ? { click: onClick } : undefined,
  }, before, label ? h("span", { text: label }) : null, after);
}

export function createTabs({ items, selected, label, onSelect }) {
  const list = h("div", { role: "tablist", class: "tabs", "aria-label": label });
  const btns = new Map();
  const mark = (id) => {
    for (const [bid, b] of btns) {
      const on = bid === id;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
  };
  const select = (id, focus = false) => {
    mark(id);
    if (focus) btns.get(id).focus();
    onSelect(id);
  };
  const ids = items.map((i) => i.id);
  for (const it of items) {
    const b = h("button", {
      type: "button",
      role: "tab",
      class: "tab",
      id: `tab-${it.id}`,
      "aria-controls": "panel",
      "aria-selected": "false",
      tabindex: "-1",
      text: it.label,
      on: {
        click: () => select(it.id),
        keydown: (e) => {
          const i = ids.indexOf(it.id);
          let n = null;
          if (e.key === "ArrowRight") n = ids[(i + 1) % ids.length];
          else if (e.key === "ArrowLeft") n = ids[(i - 1 + ids.length) % ids.length];
          else if (e.key === "Home") n = ids[0];
          else if (e.key === "End") n = ids[ids.length - 1];
          if (n) {
            e.preventDefault();
            select(n, true);
          }
        },
      },
    });
    btns.set(it.id, b);
    list.append(b);
  }
  mark(selected ?? ids[0]);
  return { element: list, select };
}

export function focusFirstInvalid(root) {
  const el = root && root.querySelector ? root.querySelector('[aria-invalid="true"]') : null;
  if (!el) return false;
  if (typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "center" });
  el.focus({ preventScroll: true });
  return true;
}

export function revealFirstError(root) {
  const el = root && root.querySelectorAll ? [...root.querySelectorAll(".field-error")].find((e) => e.textContent.trim() !== "") : null;
  if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest" });
  return Boolean(el);
}

export function field({ label, type = "text", value = "", required = false, hint, multiline = false, ...attrs }) {
  const id = nextId("f");
  const input = multiline
    ? h("textarea", { id, rows: 3, ...attrs })
    : h("input", { id, type, ...attrs });
  input.value = value ?? "";
  if (required) input.required = true;
  const err = h("p", { class: "field-error", id: `${id}-err`, role: "alert" });
  const hintEl = hint ? h("p", { class: "field-hint", id: `${id}-hint`, text: hint }) : null;
  const describedBy = [hintEl ? hintEl.id : null, err.id].filter(Boolean).join(" ");
  input.setAttribute("aria-describedby", describedBy);
  const element = h("div", { class: "field" }, h("label", { for: id, text: label }), input, hintEl, err);
  return {
    element,
    input,
    setError(msg) {
      err.textContent = msg || "";
      input.setAttribute("aria-invalid", msg ? "true" : "false");
    },
  };
}

export function select({ label, value, options, onChange, id: fixedId }) {
  const id = fixedId ?? nextId("s");
  const el = h(
    "select",
    { id, on: onChange ? { change: () => onChange(el.value) } : undefined },
    options.map((o) => h("option", { value: o.value, text: o.label, selected: o.value === value }))
  );
  return { element: h("div", { class: "field" }, h("label", { for: id, text: label }), el), input: el };
}

export function table({ caption, columns, rows, footer }) {
  const head = h(
    "tr",
    {},
    columns.map((c) => h("th", { scope: "col", class: cellClass(c), text: c.label }))
  );
  const body = rows.map((row) =>
    h(
      "tr",
      {},
      columns.map((c) => {
        const content = c.render ? c.render(row) : row[c.key];
        const empty = content === undefined || content === null || content === "";
        return h("td", { class: `${cellClass(c)} ${empty ? "cell-empty" : ""}`.trim(), "data-label": c.label }, content ?? "");
      })
    )
  );
  return h(
    "div",
    { class: "table-wrap" },
    h(
      "table",
      { class: "data-table" },
      h("caption", { text: caption }),
      h("thead", {}, head),
      h("tbody", {}, body),
      footer ? h("tfoot", {}, footer) : null
    )
  );
}
const cellClass = (c) => [c.align === "num" ? "num" : "", c.narrowHide ? "narrow-hide" : "", c.actions ? "actions-col" : "", c.nowrap ? "nowrap" : ""].filter(Boolean).join(" ");

export function emptyState({ title, text }) {
  return h("div", { class: "empty" }, h("h3", { text: title }), text ? h("p", { text }) : null);
}

export function closeAllDialogs(doc = document) {
  const open = [...doc.querySelectorAll("dialog[open]")];
  for (const dlg of open) { try { dlg.close("cancel"); } catch { } }
  return open.length;
}

export function confirmDialog({ title, message, confirmLabel, cancelLabel, danger = false, checkbox, checkbox2, notes = [] }) {
  return new Promise((resolve) => {
    const titleId = nextId("dt");
    const onPointer = (e) => { if (pointerQuiet(e)) e.preventDefault(); else notePointer(e); };
    const box = checkbox
      ? h("input", { type: "checkbox", id: nextId("cb"), checked: checkbox.checked !== false })
      : null;
    const box2 = checkbox2
      ? h("input", { type: "checkbox", id: nextId("cb"), checked: checkbox2.checked !== false })
      : null;
    const dlg = h(
      "dialog",
      { class: "dialog", "aria-labelledby": titleId },
      h(
        "form",
        { method: "dialog" },
        h("h2", { id: titleId, text: title }),
        h("p", { text: message }),
        ...notes.map((n) => h("p", { class: "muted", text: n })),
        box2 ? h("label", { class: "check", for: box2.id }, box2, " ", checkbox2.label) : null,
        box ? h("label", { class: "check", for: box.id }, box, " ", checkbox.label) : null,
        h(
          "div",
          { class: "dialog-actions" },
          h("button", { type: "submit", value: "cancel", class: "btn btn-secondary", text: cancelLabel, on: { click: onPointer } }),
          h("button", { type: "submit", value: "ok", class: `btn ${danger ? "btn-danger" : "btn-primary"}`, text: confirmLabel, on: { click: onPointer } })
        )
      )
    );
    dlg.addEventListener("close", () => {
      const confirmed = dlg.returnValue === "ok";
      const checked = box ? box.checked : false;
      const checked2 = box2 ? box2.checked : false;
      dlg.remove();
      resolve({ confirmed, checked, checked2 });
    });
    document.body.append(dlg);
    dlg.showModal();
    dlg.querySelector("button[value=cancel]").focus();
  });
}

const TOAST_MS = { success: 3500, info: 3500, warn: 10000 };

function syncToastSpace(region) {
  document.documentElement.style.setProperty("--toast-space", region.children.length ? `${Math.ceil(region.getBoundingClientRect().height) + 8}px` : "0px");
}

let lastPressed = null;
if (typeof document !== "undefined") {
  document.addEventListener("click", (e) => { lastPressed = e.target && e.target.closest ? e.target.closest("button, a, summary, [role=button]") : null; }, true);
}
const GROUP = "form, .row, .field";
let clearQueued = false;
function keepClear() {
  const region = document.getElementById("toast-region");
  if (!region || !region.children.length) return;
  const g = region.getBoundingClientRect();
  if (g.top < window.innerHeight / 2) return;
  let need = 0;
  for (const el of [document.activeElement, lastPressed]) {
    if (!el || el === document.body || !el.isConnected || region.contains(el)) continue;
    if (el.closest && el.closest("[data-keep-pos]")) continue;
    const box = el.closest ? el.closest(GROUP) : null;
    for (const node of box && box.getBoundingClientRect().height <= 200 ? [el, box] : [el]) {
      const r = node.getBoundingClientRect();
      if (r.right > g.left && r.left < g.right && r.bottom > g.top && r.top < g.bottom) need = Math.max(need, r.bottom - g.top + 8);
    }
  }
  if (need > 0) window.scrollBy(0, need);
}
function queueKeepClear() {
  if (clearQueued) return;
  clearQueued = true;
  requestAnimationFrame(() => { clearQueued = false; keepClear(); });
}
if (typeof document !== "undefined") document.addEventListener("focusin", queueKeepClear);

export function clearToasts() {
  const region = document.getElementById("toast-region");
  if (!region) return;
  region.replaceChildren();
  syncToastSpace(region);
}

export function toast(message, { kind = "info", ms, closeLabel = "Close", action = null } = {}) {
  const region = document.getElementById("toast-region");
  if (!region) return null;
  const drop = (el) => { el.remove(); syncToastSpace(region); };
  for (const old of [...region.children]) if (old.dataset.msg === message) old.remove();
  const timeout = ms ?? (kind === "error" ? null : TOAST_MS[kind] ?? 3500);
  const glyph = kind === "error" ? "circle-alert" : kind === "warn" ? "triangle-alert" : "circle-check";
  const el = h("div", { class: `toast toast-${kind}${action ? " has-action" : ""}`, role: kind === "error" ? "alert" : null, dataset: { msg: message } }, iconSvg(glyph, { size: 20, cls: "toast-ico" }), h("span", { class: "toast-text", text: message }));
  if (action) el.append(h("button", { type: "button", class: "toast-action", id: action.id, on: { click: () => { drop(el); action.onClick(); } } }, action.label));
  if (timeout === null || timeout > 5000) {
    el.append(h("button", { type: "button", class: "toast-close", "aria-label": closeLabel, on: { click: () => drop(el) } }, iconSvg("x", { size: 18, sw: 2 })));
  }
  region.append(el);
  syncToastSpace(region);
  queueKeepClear();
  if (timeout !== null) setTimeout(() => drop(el), timeout);
  return el;
}

export function showNotice(message, { kind = "info", id } = {}) {
  return h("p", { id, class: `banner banner-${kind === "info" ? "info" : kind}`, role: kind === "error" ? "alert" : "status", text: message });
}
