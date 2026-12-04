#!/usr/bin/env python3
"""Claimtag 1.1.1 denetim sonrasi DUZELT turu (G1-G3, K4-K7 ve Y maddeleri) uctan uca.
Iki kipte kosar:
  * bulut tur betigi: BASE (uygulama adresi) ve CIKTI (goruntu klasoru) ortam degiskenlerini okur (bash araclar/bulut-tur.sh ... bu dosya);
  * yerel: ortam degiskeni yoksa urun klasorunu kendi sunar (service_workers kapali).
Olcum: dugme / sekme / gezinme satir sayisi Range.getClientRects ile (48 px esigi degil); kelime ortasindan bolunme ve satir basinda virgul yine Range ile;
345 px'te DejaVu Sans zorlanir (bulut yazi tipi yerelden genis). Son satir: SONUC: N gecti / M kaldi"""
import functools, http.server, json, os, pathlib, re, socketserver, sys, threading, traceback
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
LANGS = ["en", "de", "fr", "es", "zh", "tr"]
STUB = "window.__prints = 0; window.print = () => { window.__prints += 1; };"
DEJAVU = "*, *::before, *::after { font-family: 'DejaVu Sans', sans-serif !important; }"
IOS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
ok, bad = [], []
SHOTS = [0]
CIKTI = os.environ.get("CIKTI")
if CIKTI: pathlib.Path(CIKTI).mkdir(parents=True, exist_ok=True)


def chk(cond, name, detail=""):
    (ok if cond else bad).append(name)
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else f"  [{str(detail)[:400]}]"), flush=True)


def shot(pg, name, el=None, full=False):
    if not CIKTI: return
    SHOTS[0] += 1
    try:
        path = f"{CIKTI}/{SHOTS[0]:02d}-{name}.png"
        (pg.locator(el).first.screenshot(path=path) if el else pg.screenshot(path=path, full_page=full))
    except Exception as e:
        print("SHOT-ERR", name, str(e)[:100], flush=True)


def base_url():
    if os.environ.get("BASE"): return os.environ["BASE"], None
    class Q(socketserver.TCPServer): allow_reuse_address = True
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    srv = Q(("127.0.0.1", 8815), functools.partial(H, directory=str(ROOT)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return "http://127.0.0.1:8815/index.html", srv


# ---------- sayfa ici olcumler ----------
HELPERS = r"""
window.__lines = el => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].filter(x => x.width > 0 && x.height > 0).map(x => Math.round(x.top / 4))).size; };
window.__vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
window.__broken = (sel) => { const out = []; const seen = new Set();
  for (const root of document.querySelectorAll(sel)) { if (!__vis(root)) continue;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.parentElement || !__vis(n.parentElement) || n.parentElement.closest('#print-root, option, textarea, [aria-hidden=true]')) continue;
      const re = /[^\s]+/g; let m; const t = n.textContent;
      while ((m = re.exec(t))) { const word = m[0]; if (word.length < 4 || /[　-鿿＀-￯]/.test(word) || /[-–—\/·.:,;|()]/.test(word)) continue;
        const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + word.length);
        const tops = new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top / 4)));
        if (tops.size > 1 && !seen.has(word)) { seen.add(word); out.push(word); } } } }
  return out; };
window.__commaStart = (sel) => { const out = [];
  for (const root of document.querySelectorAll(sel)) { if (!__vis(root)) continue;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.textContent;
      for (let i = 1; i < t.length; i++) { if (!',;、'.includes(t[i]) || t[i - 1] === ' ') continue;
        const a = document.createRange(); a.setStart(n, i - 1); a.setEnd(n, i); const b = document.createRange(); b.setStart(n, i); b.setEnd(n, i + 1);
        const ra = a.getClientRects()[0], rb = b.getClientRects()[0]; if (ra && rb && rb.top > ra.bottom - 2) out.push(t.slice(Math.max(0, i - 12), i + 6)); } } }
  return out; };
"""

ONE_LINE = r"""() => [...document.querySelectorAll('#panel button, #panel a.btn, #panel .chip, .app-header button:not(.icon-btn), .tab, .nav-link, #pwa-bar button, #backup-bar button, #toast-region button')]
  .filter(e => __vis(e) && !e.closest('#print-root') && e.tagName !== 'SELECT' && __lines(e) > 1)
  .map(e => [(e.id || e.className).toString().slice(0, 22), (e.innerText || '').trim().replace(/\n/g, ' / ').slice(0, 40), __lines(e)])"""

NAV = r"""() => { const n = document.getElementById('main-nav'); const nr = n.getBoundingClientRect();
  return { sw: n.scrollWidth, cw: n.clientWidth, links: [...n.querySelectorAll('.nav-link')].map(a => { const r = a.getBoundingClientRect(); return [a.textContent.trim(), Math.round(r.left), Math.round(r.right), a.scrollWidth > a.clientWidth + 1 || r.right > nr.right + 0.5 || r.left < nr.left - 0.5]; }) }; }"""

HEAD = r"""() => { const t = document.getElementById('app-title-text'); const h = document.getElementById('app-title').getBoundingClientRect();
  return { clip: t.scrollWidth > t.clientWidth + 1, text: t.textContent, over: document.documentElement.scrollWidth - innerWidth, titleRight: Math.round(h.right) }; }"""

TABLES = r"""() => [...document.querySelectorAll('#panel .table-wrap')].filter(__vis).map(w => {
  const wr = w.getBoundingClientRect();
  const btns = [...w.querySelectorAll('.btn')].filter(b => { const r = b.getBoundingClientRect(); return !(r.width > 0 && r.height > 0) || r.right > wr.right + 1 || r.left < wr.left - 1; }).map(b => b.textContent.trim());
  return { fit: w.scrollWidth <= w.clientWidth + 1, stacked: w.classList.contains('is-stacked'), sw: w.scrollWidth, cw: w.clientWidth, hiddenBtns: btns, nbtn: w.querySelectorAll('.btn').length,
           broken: __broken('#panel .table-wrap td, #panel .table-wrap th'), commas: __commaStart('#panel .table-wrap td') }; })"""


def newctx(br, base, w, h=900, dejavu=False, ua=None):
    kw = dict(viewport={"width": w, "height": h}, service_workers="block", locale="en-US")
    if ua: kw.update(user_agent=ua, is_mobile=True, has_touch=True)
    c = br.new_context(**kw)
    c.add_init_script(STUB)
    if dejavu:  # CSP satir ici stile izin vermez: app.css yanitina yazi tipi zorlamasi eklenir (bulut yazi tipi yerelden genis: DejaVu Sans)
        def _css(route):
            r = route.fetch(); route.fulfill(response=r, body=r.text() + "\n" + DEJAVU, headers={k: v for k, v in r.headers.items() if k.lower() not in ("content-length", "content-encoding")})
        c.route(re.compile(r"/app\.css(\?.*)?$"), _css)
    pg = c.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(base); pg.wait_for_selector("#panel > *", timeout=20000)
    return c, pg, errs


def helpers(pg):
    pg.evaluate("() => {" + HELPERS + "}")


def setlang(pg, l):
    pg.locator("#lang-select").select_option(l); pg.wait_for_timeout(700)


def go(pg, h):
    pg.evaluate("h => { location.hash = h }", h if h.startswith("#") else "#/" + h); pg.wait_for_timeout(650)


def lab(pg, label, val):
    pg.locator("#checkin-form").get_by_label(label, exact=True).fill(val)


def make_job(pg, name, model, problem, est, fee, dep, phone, serial):
    go(pg, "board"); go(pg, "checkin"); pg.wait_for_selector("#checkin-form", timeout=8000)  # ayni rotada kalmamak icin once pano
    lab(pg, "Phone", phone); lab(pg, "Name", name); lab(pg, "Make and model", model)
    lab(pg, "IMEI / serial number", serial); lab(pg, "What's wrong (customer's words)", problem)
    if est: lab(pg, "Estimate", est)
    if fee: lab(pg, "Diagnosis fee", fee)
    if dep: lab(pg, "Deposit received", dep)
    pg.wait_for_timeout(950); pg.click("#ci-save"); pg.wait_for_selector("#ci-saved", timeout=8000); pg.wait_for_timeout(950)


def card(pg, text):
    c = pg.locator(f"article.job-card:has-text('{text}')")
    if c.count() == 0:
        for i in range(pg.locator("#panel [role=tab]").count()):
            pg.locator("#panel [role=tab]").nth(i).click(); pg.wait_for_timeout(400)
            if c.count(): break
    return c


def seed(pg):
    """Iki is: Ayse (hazir, 3 kalem, odeme) ve uzun metinli bir is. Doner: Ayse'nin teslim rotasi."""
    make_job(pg, "Ayse Demir", "iPhone 13", "Cracked screen", "150.00", "10.00", "20.25", "5551234567", "356938035643809")
    make_job(pg, "Maximilian-Alexander Wolfeschlegelsteinhausen", "Samsung Galaxy Z Fold6 Ultra Limited Edition 1TB Phantom Black",
             "Screen flickers after a drop, hinge squeaks, back glass cracked, battery drains in two hours, speaker crackles badly", "9999.99", "", "", "5559876543", "359876543210987")
    go(pg, "board")
    for lbl in ("Diagnosing", "In repair", "Ready for pickup"):
        card(pg, "Ayse Demir").locator("select").select_option(label=lbl); pg.wait_for_timeout(750)
        if pg.locator("dialog[open]").count():
            pg.wait_for_timeout(900); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(500)
    go(pg, "board")
    card(pg, "Ayse Demir").locator("a.job-ticket").click(); pg.wait_for_selector("#pk-totals", timeout=8000)
    h = pg.evaluate("location.hash")
    for kind, nm, q, pr in (("Labor", "Screen replacement", "1", "100.00"), ("Part", "OLED panel", "2", "24.99")):
        pg.locator("#ln-kind").select_option(label=kind); pg.locator("#ln-name").fill(nm)
        pg.locator("#ln-form").get_by_label("Qty", exact=True).fill(q); pg.locator("#ln-form").get_by_label("Price", exact=True).fill(pr)
        pg.wait_for_timeout(950); pg.locator("#ln-add").click(); pg.wait_for_timeout(700)
    pg.locator("#pay-amount").fill("50.00"); pg.wait_for_timeout(950); pg.locator("#pay-add").click(); pg.wait_for_timeout(800)
    return h


def kost(br, base):
    c, pg, errs = newctx(br, base, 360, 900); helpers(pg)
    setlang(pg, "de"); go(pg, "checkin"); pg.wait_for_selector("#checkin-form")
    el = pg.locator("#checkin-form label:has-text('Kostenvoranschlag')").first
    el.scroll_into_view_if_needed(); pg.wait_for_timeout(300)
    print("KOST", pg.evaluate("() => { const l=[...document.querySelectorAll('#checkin-form label')].find(x=>x.textContent.includes('Kostenvoranschlag')); const r=l.getBoundingClientRect(); const p=l.closest('.field').getBoundingClientRect(); const rg=document.createRange(); rg.selectNodeContents(l); return [Math.round(r.width), Math.round(p.width), rg.getClientRects().length, getComputedStyle(l).overflowWrap, getComputedStyle(l).hyphens, l.textContent] }"), flush=True)
    shot(pg, "kost-de-360", el="#checkin-form .field:has(label:has-text('Kostenvoranschlag'))")
    pg.evaluate("window.scrollBy(0,-150)"); shot(pg, "kost-de-preis")
    for l in ("es", "fr", "tr", "zh"):
        setlang(pg, l); pg.evaluate("document.querySelector('#ci-save').scrollIntoView()"); shot(pg, f"price-{l}-360", el="#checkin-form")
    c.close()
def board_tabs(br, base):
    c, pg, errs = newctx(br, base, 360, 900); helpers(pg); seed(pg); go(pg, "board")
    for l in ("en", "es", "fr", "tr"):
        setlang(pg, l); go(pg, "board"); shot(pg, f"tabs-{l}", el="#panel [role=tablist]")
    c.close()
def result(br, base):
    c, pg, errs = newctx(br, base, 360, 900); helpers(pg); pkh = seed(pg)
    go(pg, pkh); pg.locator("input[name=pk-tried][value=yes]").check(); pg.wait_for_timeout(950); pg.click("#pk-handover")
    pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(900); shot(pg, "handover-dialog"); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(900)
    for l in ("es", "fr", "de", "zh", "tr"):
        setlang(pg, l); go(pg, pkh); shot(pg, f"result-{l}", el="#pk-result")
    c.close()
def pwa(br, base):
    c, pg, errs = newctx(br, base, 360, 900); helpers(pg); pg.wait_for_timeout(1500)
    pg.evaluate("window.dispatchEvent(new Event('beforeinstallprompt', {cancelable: true}))"); pg.wait_for_timeout(500)
    for l in ("fr", "de", "es", "tr"):
        setlang(pg, l); print("PWA", l, pg.evaluate("document.getElementById('pwa-bar').innerText.replace(/\\n/g,' | ')"), flush=True); shot(pg, f"pwa-{l}", el="#pwa-bar")
    c.close()
def main():
    base, srv = base_url()
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for fn in (kost, board_tabs, result, pwa):
            try: fn(br, base)
            except Exception as e: chk(False, fn.__name__, repr(e)[:300]); traceback.print_exc()
        br.close()
    print(f"SONUC: {len(ok)} gecti / {len(bad)} kaldi", flush=True)
main()
