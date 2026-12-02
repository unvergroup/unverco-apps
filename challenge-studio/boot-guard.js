(function (w, d) {
  "use strict";

  function def(obj, name, fn) {
    try { if (obj && typeof obj[name] !== "function") Object.defineProperty(obj, name, { value: fn, writable: true, configurable: true }); } catch (e) { }
  }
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
  } catch (e) { }

  var TEXT = {
    en: ["The app could not start", "This browser may be too old. Please update Chrome or Safari, then reload this page."],
    es: ["La aplicación no pudo iniciarse", "Es posible que este navegador sea demasiado antiguo. Actualiza Chrome o Safari y vuelve a cargar esta página."],
    fr: ["L’application n’a pas pu démarrer", "Ce navigateur est peut-être trop ancien. Mettez à jour Chrome ou Safari, puis rechargez cette page."],
    de: ["Die App konnte nicht gestartet werden", "Dieser Browser ist möglicherweise zu alt. Bitte aktualisieren Sie Chrome oder Safari und laden Sie die Seite neu."],
    zh: ["应用无法启动", "此浏览器可能版本过旧。请更新 Chrome 或 Safari，然后重新加载本页面。"],
    tr: ["Uygulama başlatılamadı", "Bu tarayıcı çok eski olabilir. Lütfen Chrome veya Safari'yi güncelleyip sayfayı yeniden yükleyin."]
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
    s.padding = "24px"; s.textAlign = "center"; s.background = "#120A10"; s.color = "#FFF3EC";
    s.fontFamily = "system-ui, -apple-system, Roboto, Arial, sans-serif"; s.lineHeight = "1.45";
    var h = d.createElement("h1"); h.textContent = t[0];
    h.style.fontSize = "22px"; h.style.margin = "0 0 12px";
    var p = d.createElement("p"); p.textContent = t[1];
    p.style.fontSize = "17px"; p.style.margin = "0"; p.style.maxWidth = "34em";
    box.appendChild(h); box.appendChild(p);
    d.body.appendChild(box);
  }

  function ready() {
    done = true;
    var sk = d.getElementById("boot-sk"); if (sk && sk.parentNode) sk.parentNode.removeChild(sk);
    if (box && box.parentNode) box.parentNode.removeChild(box);
    box = null;
  }

  w.__unvercoBoot = { ready: ready, fail: show };

  w.addEventListener("error", function (e) {
    var tg = e && e.target;
    if (tg && tg !== w && tg.tagName !== "SCRIPT") return;
    show();
  }, true);
  w.addEventListener("unhandledrejection", function () { show(); });

  function onReadyDom() {
    var mods = d.querySelectorAll('script[type="module"]');
    if (mods.length && !("noModule" in d.createElement("script"))) show();
  }
  if (d.readyState === "loading") d.addEventListener("DOMContentLoaded", onReadyDom); else onReadyDom();
  w.setTimeout(function () { if (!done) show(); }, 4000);
})(window, document);
