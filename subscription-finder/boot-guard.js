/* Old-browser guard. ES5 classic script (not a module): it loads BEFORE the app and parses without any modern syntax.
   1) Fills in missing browser features with small fallbacks (structuredClone, replaceChildren, <dialog>).
   2) If the app does not start (module failed to load, startup error, timeout) it shows a plain notice in 6 languages instead of a blank screen.
   When the app is up, app.js calls __unvercoBoot.ready() and the notice is removed. Works with CSP script-src 'self': no inline script, styles via CSSOM. */
(function (w, d) {
  "use strict";

  // ---- 1. Fallbacks (only when missing) ----
  function def(obj, name, fn) {
    try { if (obj && typeof obj[name] !== "function") Object.defineProperty(obj, name, { value: fn, writable: true, configurable: true }); } catch (e) { /* fallback not installed */ }
  }
  // App data is plain JSON only (text, numbers, booleans, arrays, objects), so a JSON round trip is equivalent.
  if (typeof w.structuredClone !== "function") {
    w.structuredClone = function (v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); };
  }
  function replaceChildrenShim() {
    var frag = d.createDocumentFragment(), i, a;
    for (i = 0; i < arguments.length; i++) {
      a = arguments[i];
      frag.appendChild(a && typeof a === "object" && a.nodeType ? a : d.createTextNode(String(a)));
    }
    while (this.firstChild) this.removeChild(this.firstChild);
    this.appendChild(frag);
  }
  def(w.Element && w.Element.prototype, "replaceChildren", replaceChildrenShim);
  def(w.Document && w.Document.prototype, "replaceChildren", replaceChildrenShim);
  def(w.DocumentFragment && w.DocumentFragment.prototype, "replaceChildren", replaceChildrenShim);
  // <dialog>: missing before iOS Safari 15.4 (unknown element); open and close through the open attribute.
  try {
    var probe = d.createElement("dialog");
    if (typeof probe.showModal !== "function" && w.HTMLUnknownElement) {
      var P = w.HTMLUnknownElement.prototype;
      Object.defineProperty(P, "open", {
        configurable: true,
        get: function () { return this.hasAttribute("open"); },
        set: function (v) { if (v) this.setAttribute("open", ""); else this.removeAttribute("open"); }
      });
      def(P, "showModal", function () { this.setAttribute("open", ""); });
      def(P, "show", function () { this.setAttribute("open", ""); });
      def(P, "close", function (rv) {
        if (!this.hasAttribute("open")) return;
        if (rv !== undefined) this.returnValue = rv;
        this.removeAttribute("open");
        var ev;
        try { ev = new w.Event("close"); } catch (e) { ev = d.createEvent("Event"); ev.initEvent("close", false, false); }
        this.dispatchEvent(ev);
      });
    }
  } catch (e) { /* dialog fallback not installed */ }

  // ---- 2. A notice instead of a blank screen ----
  var TEXT = {
    en: ["The app could not start", "This browser may be too old. Please update Chrome or Safari, then reload this page."],
    es: ["La aplicación no pudo iniciarse", "Es posible que este navegador sea demasiado antiguo. Actualiza Chrome o Safari y vuelve a cargar esta página."],
    fr: ["L’application n’a pas pu démarrer", "Ce navigateur est peut-être trop ancien. Mettez à jour Chrome ou Safari, puis rechargez cette page."],
    de: ["Die App konnte nicht gestartet werden", "Dieser Browser ist möglicherweise zu alt. Bitte aktualisieren Sie Chrome oder Safari und laden Sie die Seite neu."],
    zh: ["应用无法启动", "此浏览器可能版本过旧。请更新 Chrome 或 Safari，然后重新加载此页面。"],
    pt: ["O aplicativo não pôde iniciar", "Este navegador pode ser muito antigo. Atualize o Chrome ou o Safari e recarregue esta página."],
    tr: ["Uygulama açılamadı", "Bu tarayıcı çok eski olabilir. Chrome ya da Safari'yi güncelleyip bu sayfayı yeniden yükle."]
  };
  var done = false, box = null;

  function pickLang() {
    var n = w.navigator || {}, raw = (n.languages && n.languages[0]) || n.language || "en";
    var code = String(raw).slice(0, 2).toLowerCase();
    return TEXT[code] ? code : "en";
  }

  function show() {
    if (done || box || !d.body) return;
    var t = TEXT[pickLang()];
    box = d.createElement("div");
    box.id = "boot-warning";
    box.setAttribute("role", "alert");
    var s = box.style;
    s.position = "fixed"; s.top = "0"; s.left = "0"; s.right = "0"; s.bottom = "0"; s.zIndex = "2147483000";
    s.display = "flex"; s.flexDirection = "column"; s.alignItems = "center"; s.justifyContent = "center";
    s.padding = "24px"; s.textAlign = "center"; s.background = "#071a21"; s.color = "#f3f7f8";
    s.fontFamily = "system-ui, -apple-system, Roboto, Arial, 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif"; s.lineHeight = "1.45";
    var h = d.createElement("h1"); h.textContent = t[0];
    h.style.fontSize = "22px"; h.style.margin = "0 0 12px";
    var p = d.createElement("p"); p.textContent = t[1];
    p.style.fontSize = "17px"; p.style.margin = "0"; p.style.maxWidth = "34em";
    box.appendChild(h); box.appendChild(p);
    d.body.appendChild(box);
  }

  function ready() {
    done = true;
    if (box && box.parentNode) box.parentNode.removeChild(box);
    box = null;
  }

  w.__unvercoBoot = { ready: ready, fail: show };

  // Script failed to load, syntax error or startup error: anything that arrives before the app is ready shows the notice.
  w.addEventListener("error", function (e) {
    var tg = e && e.target;
    if (tg && tg !== w && tg.tagName !== "SCRIPT") return; // an image or other resource error does not stop the app
    show();
  }, true);
  w.addEventListener("unhandledrejection", function () { show(); });

  function onReadyDom() {
    // Browser without module support (before Chrome 61, before iOS 10.3): the module script never runs.
    var mods = d.querySelectorAll('script[type="module"]');
    if (mods.length && !("noModule" in d.createElement("script"))) show();
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", onReadyDom); else onReadyDom();
  // Old Chrome (for example 69) may never report a module parse error (optional chaining, nullish coalescing) to window 'error'; then the timeout is the only signal.
  // 4 s: a normal start is much shorter; if the app starts later, ready() removes the notice.
  w.setTimeout(function () { if (!done) show(); }, 4000);
})(window, document);
