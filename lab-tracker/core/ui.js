// Kucuk arayuz yardimcilari. Kullanici verisi YALNIZ textContent / metin dugumu ile yazilir.
// Bu dosyada HTML metni olarak yorumlanan hicbir yol yoktur; h() bu tur ozellikleri reddeder.

const FORBIDDEN_PROP = /^(style|innerhtml|outerhtml|on[a-z]+)$/i; // "on" (olay tablosu) serbest; onclick="..." metni yasak
const URL_PROP = /^(href|src|formaction|action|poster|xlink:href)$/i;
const SAFE_SCHEMES = new Set(["http", "https", "mailto", "tel", "blob"]);

// Goreli adresler ve guvenli semalar (http, https, mailto, tel, blob) serbest; javascript:, data: vb. degil.
// Tarayicilarin semada yok saydigi bosluk / kontrol karakterleri once atilir ("java\tscript:").
export function isSafeUrl(value) {
  const s = String(value).replace(/[\u0000-\u0020\u007f-\u009f\u00ad\u200b-\u200d\u2028\u2029\ufeff]/g, "");
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(s);
  return m ? SAFE_SCHEMES.has(m[1].toLowerCase()) : true;
}

// h("button", { class: "btn", on: { click: fn }, "aria-label": "x" }, "Metin", altDugum)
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

export function button({ label, variant = "secondary", type = "button", onClick, ariaLabel, disabled } = {}) {
  return h("button", {
    type,
    class: `btn btn-${variant}`,
    "aria-label": ariaLabel,
    disabled,
    on: onClick ? { click: onClick } : undefined,
    text: label,
  });
}

// Sekmeli gezinme (ARIA tablist; ok tuslari, Home/End).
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
  mark(selected ?? ids[0]); // ilk isaretleme onSelect cagirmaz
  return { element: list, select };
}

// Form alani: etiket + girdi (+ ipucu / hata). { element, input, setError }
export function field({ label, type = "text", value = "", required = false, hint, multiline = false, id: fixedId, ...attrs }) {
  const id = fixedId ?? nextId("f");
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

// id verilirse yeniden cizimden sonra odak ayni denetime geri verilebilir.
export function select({ label, value, options, onChange, id: fixedId }) {
  const id = fixedId ?? nextId("s");
  const el = h(
    "select",
    { id, on: onChange ? { change: () => onChange(el.value) } : undefined },
    options.map((o) => h("option", { value: o.value, text: o.label, selected: o.value === value }))
  );
  return { element: h("div", { class: "field" }, h("label", { for: id, text: label }), el), input: el };
}

// columns: [{ key, label, align?: "num", narrowHide?, render?(row) -> Node|string }]
// Dar ekranda (CSS) satirlar karta donusur; her hucrede data-label bulunur.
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

export function emptyState({ title, text, action }) {
  return h("div", { class: "empty" }, h("h3", { text: title }), text ? h("p", { text }) : null, action ?? null);
}

// Acik pencereler: rota degisince hepsi kapanir ve DOM'dan kalkar (kural 33); bekleyen onay "iptal" olarak doner.
const openDialogs = new Set();
export function closeAllDialogs() {
  for (const dlg of [...openDialogs]) {
    if (dlg.open) dlg.close("cancel");
    else { dlg.remove(); openDialogs.delete(dlg); }
  }
  return openDialogs.size;
}
export const openDialogCount = () => openDialogs.size;

// Onay penceresi (yerel <dialog>; odak kapana, Esc iptal). Doner: { confirmed, checked }.
export function confirmDialog({ title, message, confirmLabel, cancelLabel, danger = false, checkbox, infoOnly = false }) {
  return new Promise((resolve) => {
    const titleId = nextId("dt");
    const box = checkbox
      ? h("input", { type: "checkbox", id: nextId("cb"), checked: checkbox.checked !== false })
      : null;
    const dlg = h(
      "dialog",
      { class: "dialog", "aria-labelledby": titleId },
      h(
        "form",
        { method: "dialog" },
        h("h2", { id: titleId, text: title }),
        // infoOnly: tek dugmeli aciklama penceresi; mesajin her satiri ayri paragraf.
        ...(infoOnly ? String(message).split("\n").map((line) => h("p", { text: line })) : [h("p", { text: message })]),
        box ? h("label", { class: "check", for: box.id }, box, " ", checkbox.label) : null,
        h(
          "div",
          { class: "dialog-actions" },
          infoOnly ? null : h("button", { type: "submit", value: "cancel", class: "btn btn-secondary", text: cancelLabel }),
          h("button", { type: "submit", value: "ok", class: `btn ${danger ? "btn-danger" : "btn-primary"}`, text: confirmLabel })
        )
      )
    );
    dlg.addEventListener("close", () => {
      const confirmed = dlg.returnValue === "ok";
      const checked = box ? box.checked : false;
      dlg.remove();
      openDialogs.delete(dlg);
      resolve({ confirmed, checked });
    });
    document.body.append(dlg);
    openDialogs.add(dlg);
    dlg.showModal();
    (dlg.querySelector("button[value=cancel]") || dlg.querySelector("button[value=ok]")).focus(); // guvenli varsayilan: Iptal
  });
}

// Bildirim. #toast-region (aria-live) index.html'de bulunur.
// Basari / bilgi kisa surer; uyari uzun surer; hata kendiliginden KAYBOLMAZ (kapat dugmesi).
// Ayni metin zaten gorunuyorsa tekrar eklenmez.
const TOAST_MS = { success: 3500, info: 3500, warn: 10000 };
export function toast(message, { kind = "info", ms, closeLabel = "Close" } = {}) {
  const region = document.getElementById("toast-region");
  if (!region) return null;
  for (const old of [...region.children]) if (old.dataset.msg === message) old.remove();
  const timeout = kind === "error" ? null : ms ?? TOAST_MS[kind] ?? 3500;
  const el = h("div", { class: `toast toast-${kind}`, role: kind === "error" ? "alert" : null, dataset: { msg: message } }, h("span", { class: "toast-text", text: message }));
  if (timeout === null || timeout > 5000) {
    el.append(h("button", { type: "button", class: "toast-close", "aria-label": closeLabel, text: "×", on: { click: () => el.remove() } }));
  }
  region.append(el);
  if (timeout !== null) setTimeout(() => el.remove(), timeout);
  return el;
}
