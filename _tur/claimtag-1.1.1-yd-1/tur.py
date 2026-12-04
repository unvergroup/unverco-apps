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


BAD_TXT = re.compile(r"-\$0\.00|\bnull\b|\bNaN\b|undefined|\[object|\{[a-zA-Z]+\}")
DUMPS = {}
def dump(l, w, scr, pg):
    t = pg.evaluate("() => document.body.innerText")
    DUMPS[f"{l}-{w}-{scr}"] = t
    m = BAD_TXT.findall(t)
    if m: chk(False, f"METIN {l} {w} {scr}: kotu belirteç", m[:3])

def sweep(br, base, w, dejavu=False):
    tag = f"{w}{'d' if dejavu else ''}"
    c, pg, errs = newctx(br, base, w, 900, dejavu); helpers(pg)
    pkh = seed(pg)
    nav_bad, lines_bad, tbl_bad, word_bad, ovf_bad, head_bad = [], [], [], [], [], []
    for l in LANGS:
        setlang(pg, l)
        for scr in ("checkin", "board", "find", "pickup", "settings", "help", pkh):
            go(pg, scr); key = "pkd" if scr == pkh else scr
            dump(l, tag, key, pg)
            ol = pg.evaluate(ONE_LINE)
            if ol: lines_bad.append((l, key, ol[:4]))
            nv = pg.evaluate(NAV)
            if nv["sw"] > nv["cw"] + 1 or any(x[3] for x in nv["links"]): nav_bad.append((l, key, nv))
            hd = pg.evaluate(HEAD)
            if hd["clip"] or hd["over"] > 0: head_bad.append((l, key, hd))
            ov = pg.evaluate("() => [...document.querySelectorAll('#panel *')].filter(e => __vis(e) && !e.closest('.table-wrap,#print-root,select') && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').map(e => (e.id||e.className).toString().slice(0,30))")
            if ov: ovf_bad.append((l, key, ov[:3]))
            tb = pg.evaluate(TABLES) if key in ("find", "pkd", "board", "settings") else []
            for t in tb:
                if not t["fit"] or t["hiddenBtns"] or t["broken"] or t["commas"]: tbl_bad.append((l, key, t))
            wb = pg.evaluate("() => __broken('#panel h2, #panel h3, #panel h4, .app-header h1, .tab, .nav-link, .stat-value, .totals dd, .totals dt, #panel .badge, #panel button, #panel .btn, #panel label')")
            if wb: word_bad.append((l, key, wb))
            if w in (360, 768, 1280) and not dejavu and l in ("de", "fr", "es", "zh", "tr", "en"):
                if key in ("board", "pkd", "find", "checkin", "settings") and (l in ("de","es","fr") or w == 360 or key=="pkd"):
                    shot(pg, f"{tag}-{l}-{key}")
    chk(not nav_bad, f"{tag} nav serit icinde", nav_bad[:1])
    chk(not lines_bad, f"{tag} dugme tek satir", lines_bad[:3])
    chk(not tbl_bad, f"{tag} tablolar sigar/dugme gorunur/kelime bolunmez", tbl_bad[:2])
    chk(not word_bad, f"{tag} kelime ortasi bolunme (baslik/dugme/etiket)", word_bad[:4])
    chk(not ovf_bad, f"{tag} kirpilan kap (overflow)", ovf_bad[:3])
    chk(not head_bad, f"{tag} baslik/sayfa tasma", head_bad[:2])
    chk(not errs, f"{tag} sayfa hatasi yok", errs[:2])
    c.close()

def dialogs(br, base):
    for w, lng in ((360, "en"), (360, "de")):
        c, pg, errs = newctx(br, base, w, 900); helpers(pg)
        pkh = seed(pg); setlang(pg, lng)
        # onay penceresi: ayarlar > tum veriyi sil
        go(pg, "settings"); pg.click("#btn-delete-all"); pg.wait_for_timeout(600)
        n1 = pg.locator("dialog[open]").count(); shot(pg, f"dlg-{lng}-acik")
        go(pg, "board"); n2 = pg.locator("dialog[open]").count()
        go(pg, "settings"); n3 = pg.locator("dialog[open]").count()
        pg.click("#btn-delete-all"); pg.wait_for_timeout(500)
        n4 = pg.locator("dialog[open]").count()
        chk(n1 == 1 and n2 == 0 and n4 <= 1, f"PENCERE {lng}: rota degisince 0, tekrar acinca en cok 1 ({n1},{n2},{n3},{n4})")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
        chk(pg.locator("dialog[open]").count() == 0, f"PENCERE {lng}: Escape kapatir")
        # dil degisimi pencere acikken
        pg.click("#btn-delete-all"); pg.wait_for_timeout(500)
        other = "fr" if lng == "de" else "es"
        setlang(pg, other); pg.wait_for_timeout(500)
        nd = pg.locator("dialog[open]").count()
        txt = pg.locator("dialog[open]").inner_text() if nd else ""
        shot(pg, f"dlg-{lng}-dilden-sonra")
        chk(nd == 0 or ("supprim" in txt.lower() or "eliminar" in txt.lower() or "borrar" in txt.lower()), f"PENCERE dil degisimi {lng}->{other}: pencere kalmadi ya da yeni dilde ({nd}, {txt[:60]!r})")
        pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())")
        chk(not errs, f"PENCERE sayfa hatasi {lng}", errs[:2]); c.close()

def invalid(br, base):
    c, pg, errs = newctx(br, base, 360, 900); helpers(pg)
    go(pg, "checkin"); pg.wait_for_selector("#checkin-form")
    pg.click("#ci-save"); pg.wait_for_timeout(500); shot(pg, "gecersiz-bos")
    errtxt = pg.evaluate("[...document.querySelectorAll('#checkin-form .field-error, #checkin-form [role=alert], #checkin-form .error')].map(e=>e.innerText.trim()).filter(Boolean)")
    chk(len(errtxt) >= 1, "GECERSIZ bos form hata verir", errtxt)
    lab(pg, "Phone", "abc"); lab(pg, "Name", "Test"); lab(pg, "Make and model", "iPhone"); lab(pg, "What's wrong (customer's words)", "x")
    lab(pg, "Estimate", "-5"); lab(pg, "Diagnosis fee", "99999999999999999999"); lab(pg, "Deposit received", "abc")
    pg.wait_for_timeout(950); pg.click("#ci-save"); pg.wait_for_timeout(600); shot(pg, "gecersiz-degerler", full=True)
    errs2 = pg.evaluate("[...document.querySelectorAll('#checkin-form .field')].map(f=>[ (f.querySelector('label')||{}).innerText, (f.querySelector('.field-error')||{}).innerText||'' ]).filter(x=>x[1])")
    print("HATALAR", json.dumps(errs2, ensure_ascii=False), flush=True)
    chk(len(errs2) >= 3 and not pg.locator("#ci-saved").count(), "GECERSIZ eksi/harf/cok buyuk reddedilir, kayit olusmaz", errs2)
    chk(not any(BAD_TXT.search(x[1]) for x in errs2), "GECERSIZ hata metinlerinde null/NaN yok")
    lab(pg, "Estimate", "10.00"); lab(pg, "Diagnosis fee", "5.00"); lab(pg, "Deposit received", "0"); lab(pg, "Phone", "5551230000")
    pg.wait_for_timeout(950); pg.click("#ci-save"); pg.wait_for_timeout(700)
    left = pg.evaluate("[...document.querySelectorAll('#checkin-form .field-error')].map(e=>e.innerText.trim()).filter(Boolean)")
    chk(pg.locator("#ci-saved").count() == 1 and not left, "GECERSIZ->gecerli: hata temizlenir ve ilk tikla kaydeder", left)
    c.close()

def buyer(br, base):
    c, pg, errs = newctx(br, base, 360, 780); helpers(pg)
    shot(pg, "alici-01-bos-board")
    for scr in ("find", "pickup", "settings", "help", "checkin"):
        go(pg, scr); shot(pg, f"alici-bos-{scr}")
    pkh = seed(pg)
    go(pg, "board"); shot(pg, "alici-board-dolu", full=True)
    # sil: vazgec, sonra onayla (kart / is detayi)
    go(pg, pkh); shot(pg, "alici-pickup-detay", full=True)
    cnt0 = pg.evaluate("document.body.innerText.length")
    # yedek
    go(pg, "settings"); pg.wait_for_selector("#btn-backup")
    with pg.expect_download() as dl: pg.click("#btn-backup")
    path = f"{CIKTI or '/tmp'}/yedek.json"; dl.value.save_as(path); pg.wait_for_timeout(500)
    data = json.load(open(path)); print("YEDEK anahtarlar", list(data.keys())[:8], flush=True)
    def njobs():
        s = json.dumps(data); return s.count('"IMEI"') + 0
    go(pg, "find"); pg.wait_for_timeout(500)
    rows_before = pg.locator("#panel tbody tr").count(); print("find satir once", rows_before, flush=True)
    go(pg, "settings"); pg.click("#btn-delete-all"); pg.wait_for_timeout(700); shot(pg, "alici-sil-onay")
    # vazgec
    pg.locator("dialog[open] button[value=cancel], dialog[open] button:not([value=ok])").first.click(); pg.wait_for_timeout(500)
    go(pg, "find"); r_cancel = pg.locator("#panel tbody tr").count()
    chk(r_cancel == rows_before, "ALICI: vazgecince veri durur", (r_cancel, rows_before))
    go(pg, "settings"); pg.click("#btn-delete-all"); pg.wait_for_timeout(700)
    inp = pg.locator("dialog[open] input")
    if inp.count(): inp.first.fill("DELETE"); 
    pg.wait_for_timeout(900); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(1200); shot(pg, "alici-silindi")
    go(pg, "find"); r_del = pg.locator("#panel tbody tr").count()
    chk(r_del == 0, "ALICI: tum veri silindi", r_del)
    go(pg, "settings")
    with pg.expect_file_chooser() as fc: pg.click("#btn-restore")
    fc.value.set_files(path); pg.wait_for_timeout(900)
    if pg.locator("dialog[open]").count():
        shot(pg, "alici-geri-yukle-onay"); pg.wait_for_timeout(900)
        pg.locator("dialog[open] button[value=ok]").click()
    pg.wait_for_timeout(1500); shot(pg, "alici-geri-yuklendi")
    go(pg, "find"); r_res = pg.locator("#panel tbody tr").count(); shot(pg, "alici-geri-find")
    chk(r_res == rows_before and r_res > 0, "ALICI: geri yukleme sayilari ayni", (r_res, rows_before))
    chk(not errs, "ALICI sayfa hatasi yok", errs[:2]); c.close()

def pdfname(base_dir):
    src = pathlib.Path(base_dir) / "core" / "pdf.js"
    t = src.read_text() if src.exists() else ""
    print("PDF producer:", re.findall(r"UNVERCO [A-Za-z ]+", t)[:3], flush=True)

def main():
    base, srv = base_url()
    with sync_playwright() as pw:
        br = pw.chromium.launch()
        for fn, args in ((buyer, ()), (dialogs, ()), (invalid, ())):
            try: fn(br, base, *args)
            except Exception as e: chk(False, f"{fn.__name__}", repr(e)[:300]); traceback.print_exc()
        for w, dj in ((360, False), (345, True), (768, False), (1024, False), (1280, False)):
            try: sweep(br, base, w, dj)
            except Exception as e: chk(False, f"sweep {w}", repr(e)[:300]); traceback.print_exc()
        br.close()
    if CIKTI:
        json.dump(DUMPS, open(f"{CIKTI}/metinler.json", "w"), ensure_ascii=False)
    print(f"SONUC: {len(ok)} gecti / {len(bad)} kaldi", flush=True)
main()
