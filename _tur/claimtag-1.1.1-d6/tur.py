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


# ---------- denetimler ----------
def sweep(br, base, w, dejavu=False):
    tag = f"{w}{'d' if dejavu else ''}"
    c, pg, errs = newctx(br, base, w, 900, dejavu); helpers(pg)
    pkh = seed(pg)
    lines_bad, nav_bad, head_bad, tab_bad, tbl_bad, word_bad, comma_bad = [], [], [], [], [], [], []
    for l in LANGS:
        setlang(pg, l)
        for scr in ("checkin", "board", "find", "pickup", "settings", pkh):
            go(pg, scr)
            key = "pkd" if scr == pkh else scr
            ol = pg.evaluate(ONE_LINE)
            if ol: lines_bad.append((l, key, ol[:4]))
            if key == "board":
                nv = pg.evaluate(NAV)
                if nv["sw"] > nv["cw"] + 1 or any(x[3] for x in nv["links"]): nav_bad.append((l, nv))
                tabs = pg.evaluate("() => [...document.querySelectorAll('#panel [role=tab]')].filter(__vis).filter(t => __lines(t) > 1).map(t => t.textContent.trim())")
                if tabs: tab_bad.append((l, tabs))
                if w in (360, 768) and l in ("de", "fr", "tr") and not dejavu: shot(pg, f"{w}-{l}-ust-ve-pano", el="header.app-header")
            hd = pg.evaluate(HEAD)
            if hd["clip"] or hd["over"] > 0: head_bad.append((l, key, hd))
            tb = pg.evaluate(TABLES) if key in ("find", "pkd") else []
            for t in tb:
                if not t["fit"] or t["hiddenBtns"] or t["broken"] or t["commas"]: tbl_bad.append((l, key, t))
            wb = pg.evaluate("() => __broken('#panel h2, #panel h3, .app-header h1, .tab, .nav-link, .stat-value, .totals dd, #panel .badge')")
            if wb: word_bad.append((l, key, wb))
            if key == "pkd" and w in (768, 1280) and l in ("de", "es") and not dejavu: shot(pg, f"{w}-{l}-is-ve-fiyat", el="#pk-work")
            if key == "find" and w == 768 and l in ("es", "de") and not dejavu: shot(pg, f"{w}-{l}-arama")
    chk(not nav_bad, f"G1 {tag} px: ana gezinme serit icinde, hicbir baglanti kesik degil (6 dil)", nav_bad[:1])
    chk(not tbl_bad, f"G2 {tag} px: tablolar kabina sigar, dugmeler gorunur, kelime ortasindan bolunme ve satir basinda virgul yok (6 dil)", tbl_bad[:2])
    chk(not head_bad, f"K6 {tag} px: uygulama adi kesilmez, sayfa tasmaz (6 dil)", head_bad[:2])
    chk(not tab_bad, f"K7 {tag} px: pano sekmeleri tek satir (getClientRects) (6 dil)", tab_bad[:2])
    chk(not lines_bad, f"K5 {tag} px: dugme / sekme / baglanti metinleri tek satir (getClientRects) (6 dil, tum ekranlar)", lines_bad[:3])
    chk(not word_bad, f"{tag} px: baslik, sekme, baglanti, tutar ve rozet kelimeleri ortadan bolunmez (6 dil)", word_bad[:3])
    chk(not errs, f"{tag} px: sayfa hatasi yok", errs[:2])
    return c, pg, pkh


def bos_veri(br, base):
    """Bos depo: bos durum dugmeleri (pano 'Cihaz kabul et', arama, teslim) her genislikte ve dilde tek satir (Kasif 1.2 bulgusu)."""
    bad = []
    for w in (360, 768, 1024, 1280):
        c, pg, errs = newctx(br, base, w, 900); helpers(pg)
        for l in LANGS:
            setlang(pg, l)
            for scr in ("checkin", "board", "find", "pickup", "settings", "help"):
                go(pg, scr); ol = pg.evaluate(ONE_LINE)
                if ol: bad.append((w, l, scr, ol[:2]))
        c.close()
    chk(not bad, "K5 bos depo: dugmeler 360/768/1024/1280 px'te 6 dilde tek satir (pano, arama, teslim, ayarlar, yardim)", bad[:3])


def teslim_sonuc(br, base, w, dejavu):
    c, pg, errs = newctx(br, base, w, 900, dejavu); helpers(pg)
    pkh = seed(pg)
    go(pg, pkh); pg.locator("input[name=pk-tried][value=yes]").check()
    pg.wait_for_timeout(950); pg.click("#pk-handover")
    pg.wait_for_selector("dialog[open]", timeout=5000); pg.wait_for_timeout(900); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(900)
    badl = []
    for l in LANGS:
        setlang(pg, l); go(pg, pkh)
        ol = pg.evaluate(ONE_LINE)
        if ol: badl.append((l, ol[:3]))
        if l in ("es", "fr") and not dejavu: shot(pg, f"{w}-{l}-teslim-sonuc", el="#pk-result")
    chk(not badl, f"K5 {w}{'d' if dejavu else ''} px: teslim sonucu dugmeleri (fis, fatura, sonraki) tek satir (6 dil)", badl[:2])
    c.close()


SNIP_INSTALL = {"en": "Install this app", "de": "Diese App auf dem Gerät installieren", "fr": "Installer cette app", "es": "Instala esta app", "zh": "安装到你的设备", "tr": "cihazınıza kurun"}
BTN_INSTALL = {"en": "Install", "de": "Installieren", "fr": "Installer", "es": "Instalar", "zh": "安装", "tr": "Kur"}
SNIP_IOS = {"en": "To install", "de": "Zum Installieren", "fr": "Pour installer", "es": "Para instalar", "zh": "安装方法", "tr": "Kurmak için"}


def pwa_bar(br, base, w, dejavu):
    c, pg, errs = newctx(br, base, w, 900, dejavu); helpers(pg)
    pg.wait_for_timeout(1500)
    pg.evaluate("window.dispatchEvent(new Event('beforeinstallprompt', {cancelable: true}))"); pg.wait_for_timeout(500)
    stale, btn_bad, lines_bad = [], [], []
    for l in ["en", "fr", "de", "es", "zh", "tr", "fr"]:
        setlang(pg, l)
        txt = pg.evaluate("document.getElementById('pwa-bar').innerText")
        if SNIP_INSTALL[l] not in txt: stale.append((l, txt[:70]))
        btns = pg.evaluate("[...document.querySelectorAll('#pwa-bar button')].map(b => [b.innerText.trim(), __lines(b)])")
        if not btns or btns[0][0] != BTN_INSTALL[l]: btn_bad.append((l, btns))
        lines_bad += [(l, b) for b in btns if b[1] > 1]
        if l == "fr" and not dejavu and w == 360: shot(pg, f"{w}-fr-kurulum-seridi", el="#pwa-bar")
    chk(not stale, f"G3 {w}{'d' if dejavu else ''} px: kurulum seridi dil degisince yeni dilde yeniden cizilir (6 dil, fr->de dahil)", stale)
    chk(not btn_bad, f"K4 {w}{'d' if dejavu else ''} px: kurulum dugmesi ayri kisa anahtar (fr 'Installer'), iletiyle ayni degil", btn_bad)
    chk(not lines_bad, f"K4 {w}{'d' if dejavu else ''} px: kurulum seridi dugmeleri tek satir", lines_bad)
    c.close()
    if w == 360 and not dejavu:  # iOS yonergesi de dilini izler
        c, pg, errs = newctx(br, base, w, 900, False, ua=IOS_UA); pg.wait_for_timeout(1200)
        st = []
        for l in ["en", "de", "tr", "en"]:
            setlang(pg, l); txt = pg.evaluate("document.getElementById('pwa-bar').innerText")
            if SNIP_IOS[l] not in txt: st.append((l, txt[:60]))
        chk(not st, "G3 iOS kurulum yonergesi dil degisince yeni dilde", st)
        pg.locator("#pwa-bar button").first.click(); pg.wait_for_timeout(300); setlang(pg, "fr")
        chk(pg.evaluate("document.getElementById('pwa-bar').innerText.trim()") == "", "G3 'Simdi degil' ile kapatilan serit dil degisince geri gelmez")
        c.close()


def limits_and_labels(br, base):
    c, pg, errs = newctx(br, base, 360, 900); helpers(pg)
    go(pg, "checkin"); pg.wait_for_selector("#checkin-form")
    f = pg.locator("#checkin-form").get_by_label("Make and model", exact=True)
    cnt = pg.locator("#checkin-form .field:has(label:text-is('Make and model')) .field-count")
    f.fill("iPhone 13"); chk(not cnt.is_visible(), "Y: sinirli alan sayaci kisa metinde gizli")
    f.fill("x" * 49); chk(cnt.is_visible() and cnt.inner_text() == "49 / 60", "Y: sinira yaklasinca sayac gorunur (49 / 60)", cnt.inner_text())
    f.fill("y" * 62)
    chk(len(f.input_value()) == 60 and cnt.inner_text() == "60 / 60" and "is-full" in (cnt.get_attribute("class") or ""), "Y: sinirda sayac '60 / 60' ve dolu isareti; veri sessizce kesilmez, sinir gorunur", cnt.inner_text())
    shot(pg, "360-model-sayac", el="#checkin-form .field:has(label:text-is('Make and model'))")
    # find tablosu: 60 karakterden uzun sorun metni '...' ile
    pg.close(); c.close()
    c, pg, errs = newctx(br, base, 1280, 900); helpers(pg)
    make_job(pg, "Ayse Demir", "iPhone 13", "w" * 25 + " " + "z" * 25 + " " + "q" * 25 + " tail", "150.00", "", "", "5551234567", "356938035643809")
    go(pg, "find"); pg.wait_for_timeout(500)
    cell = pg.evaluate("[...document.querySelectorAll('#panel td')].map(t => t.innerText).find(t => t.startsWith('wwww')) || ''")
    chk(cell.endswith("…") and "tail" not in cell, "Y: aramada 60 karakteri asan sorun metni '...' ile belirtilir (sessiz kesme yok)", cell)
    # sifirla dugmesi: dil adi fr/es'te kucuk harf
    exp = {"fr": "Réglages par défaut : français", "es": "Valores por defecto: español", "de": "Standard für Deutsch laden", "tr": "Türkçe varsayılanlarına dön", "en": "English"}
    got = {}
    for l in exp:
        setlang(pg, l); go(pg, "settings"); pg.wait_for_selector("#btn-reset-defaults")
        got[l] = pg.locator("#btn-reset-defaults").inner_text().strip()
    chk(all(exp[l] in got[l] or l == "en" for l in exp) and "English" in got["en"] and "Español" not in got["es"] and "Français" not in got["fr"], "Y: sifirla dugmesinde fr/es dil adi kucuk harf, yeni yapi", got)
    c.close()


def main():
    base, srv = base_url()
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for w, dj in ((360, False), (345, True), (390, False), (768, False), (1024, False), (1280, False)):
            try:
                c, pg, pkh = sweep(br, base, w, dj); c.close()
            except Exception as e:
                chk(False, f"sweep {w}", repr(e)[:300]); traceback.print_exc()
        for w, dj in ((360, False), (345, True)):
            try: teslim_sonuc(br, base, w, dj)
            except Exception as e: chk(False, f"teslim sonuc {w}", repr(e)[:300]); traceback.print_exc()
        for w, dj in ((360, False), (345, True), (390, False)):
            try: pwa_bar(br, base, w, dj)
            except Exception as e: chk(False, f"pwa {w}", repr(e)[:300]); traceback.print_exc()
        try: bos_veri(br, base)
        except Exception as e: chk(False, "bos veri", repr(e)[:300]); traceback.print_exc()
        try: limits_and_labels(br, base)
        except Exception as e: chk(False, "limits", repr(e)[:300]); traceback.print_exc()
        br.close()
    print(f"SONUC: {len(ok)} gecti / {len(bad)} kaldi", flush=True)
    return 0 if not bad else 1


if __name__ == "__main__":
    sys.exit(main())
