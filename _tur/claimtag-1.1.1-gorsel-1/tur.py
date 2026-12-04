import os, json, re, traceback
from playwright.sync_api import sync_playwright
B = os.environ["BASE"]; C = os.environ["CIKTI"]
LANGS = ["en", "de", "fr", "es", "zh", "tr"]
STUB = "window.__prints = 0; window.print = () => { window.__prints += 1; };"
UPD = "https://unvergroup.github.io/unverco-apps/claimtag/version.json"
BAD = re.compile(r"\bnull\b|\bundefined\b|\bNaN\b|\[object Object\]|-\s?\$0\.00|\$-0\.00")
TRCH = re.compile(r"[ğşıİĞŞ]")
DATA = ("Ayse", "Demir", "iPhone", "Maximilian", "Wolfeschlegel", "Galaxy", "Cracked", "Screen replacement", "OLED", "Claimtag", "R-20")
n_shot = [0]
def log(*a): print(*a, flush=True)
def shot(pg, name, full=True, el=None):
    n_shot[0] += 1
    path = f"{C}/{n_shot[0]:02d}-{name}.png"
    try:
        (pg.locator(el).first.screenshot(path=path) if el else pg.screenshot(path=path, full_page=full))
    except Exception as e:
        log("SHOT-ERR", name, str(e)[:120])

MEASURE = r"""() => {
 const vw = innerWidth; const out = {over: document.documentElement.scrollWidth - vw, tall: [], clip: [], off: [], nav: null, tabs: null, dlg: document.querySelectorAll('dialog').length, dlgOpen: document.querySelectorAll('dialog[open]').length};
 const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
 for (const e of document.querySelectorAll('button, a.btn, .tab, .nav-link, select')) {
   if (!vis(e) || e.closest('#print-root')) continue;
   const r = e.getBoundingClientRect(); const txt = (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\n/g, ' / ').slice(0, 50);
   const id = e.id || e.className.toString().slice(0, 30);
   if (r.height > 48.5 && e.tagName !== 'SELECT') out.tall.push([id, txt, Math.round(r.height), !!e.closest('table')]);
   if (e.tagName !== 'SELECT' && e.scrollWidth > e.clientWidth + 1) out.clip.push([id, txt, e.scrollWidth, e.clientWidth]);
   if (!e.closest('.main-nav') && (r.right > vw + 0.5 || r.left < -0.5)) out.off.push([id, txt, Math.round(r.left), Math.round(r.right)]);
 }
 for (const e of document.querySelectorAll('#panel *, .app-header *, #pwa-bar *, dialog *')) {
   if (!vis(e) || e.children.length) continue; const cs = getComputedStyle(e);
   if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && cs.overflowX !== 'visible' && cs.overflowX !== 'auto') out.clip.push(['leaf:' + (e.id || e.tagName), e.innerText.trim().slice(0, 40), e.scrollWidth, e.clientWidth]);
 }
 const nav = document.getElementById('main-nav');
 if (nav) { const nr = nav.getBoundingClientRect(); out.nav = {sw: nav.scrollWidth, cw: nav.clientWidth, links: [...nav.querySelectorAll('.nav-link')].map(a => { const r = a.getBoundingClientRect(); return [a.textContent.trim(), Math.round(r.left), Math.round(r.right), a.scrollWidth > a.clientWidth + 1, r.right > nr.right + 0.5]; })}; }
 const tl = document.querySelector('#panel [role=tablist]');
 if (tl) out.tabs = [...tl.querySelectorAll('[role=tab]')].map(t => { const r = t.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(t).lineHeight) || 17; return [t.innerText.trim().replace(/\n/g, ' / '), Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height), t.scrollWidth > t.clientWidth + 1]; });
 return out; }"""

TEXTS = r"""() => { const s = new Set();
 for (const e of document.querySelectorAll('#panel *, .app-header *, #pwa-bar *, #backup-bar *, dialog *, #toast-region *')) {
   if (e.children.length && !['BUTTON','OPTION','A','LABEL'].includes(e.tagName)) continue;
   const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0) && e.tagName !== 'OPTION') continue;
   const t = (e.innerText || e.textContent || '').trim(); if (t) s.add(t.slice(0, 120));
   for (const a of ['placeholder', 'aria-label', 'title']) if (e.getAttribute && e.getAttribute(a)) s.add('@' + e.getAttribute(a).slice(0, 80));
 }
 return [...s]; }"""

CONTRAST = r"""() => {
 const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return {r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1}; };
 const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
 const bgOf = e => { while (e) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0.9) return c; e = e.parentElement; } return parse(getComputedStyle(document.body).backgroundColor) || {r:255,g:255,b:255,a:1}; };
 const out = [];
 for (const e of document.querySelectorAll('#panel *, .app-header *')) {
   if ([...e.childNodes].every(n => n.nodeType !== 3 || !n.textContent.trim())) continue;
   const r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) continue;
   const cs = getComputedStyle(e); if (e.disabled || e.closest('[disabled]') || e.closest('[aria-disabled=true]')) continue;
   const fg = parse(cs.color); const bg = bgOf(e); if (!fg) continue;
   const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
   const fs = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700; const large = fs >= 24 || (bold && fs >= 18.66);
   if (ratio < (large ? 3 : 4.5)) out.push([e.tagName + (e.id ? '#' + e.id : '') + '.' + e.className.toString().slice(0, 20), e.textContent.trim().slice(0, 30), Math.round(ratio * 100) / 100, fs]);
 }
 return out.slice(0, 15); }"""

def setlang(pg, l):
    pg.locator("#lang-select").select_option(l); pg.wait_for_timeout(650)
def go(pg, h):
    pg.evaluate("h => { location.hash = h }", "#/" + h if not h.startswith("#") else h); pg.wait_for_timeout(600)
def meas(pg, tag):
    m = pg.evaluate(MEASURE)
    prob = m["over"] > 0 or m["tall"] or m["clip"] or m["off"]
    nav_bad = m["nav"] and (m["nav"]["sw"] > m["nav"]["cw"] + 1 or any(x[3] or x[4] for x in m["nav"]["links"]))
    log(("SORUN " if prob or nav_bad else "TAMAM ") + tag, json.dumps({k: m[k] for k in ("over", "tall", "clip", "off", "dlg", "dlgOpen")}, ensure_ascii=False))
    if nav_bad or tag.endswith("board"):
        log("   NAV", json.dumps(m["nav"], ensure_ascii=False))
    if m["tabs"]: log("   TABS", json.dumps(m["tabs"], ensure_ascii=False))
    return m

EN_TEXTS = {}
def textcheck(pg, lang, scr, w):
    try:
        tx = pg.evaluate(TEXTS)
    except Exception as e:
        log("TEXT-ERR", str(e)[:100]); return
    bad = [t for t in tx if BAD.search(t)]
    if bad: log(f"NULL/BOZUK {lang} {w} {scr}:", bad[:5])
    if lang == "en":
        EN_TEXTS[scr] = set(tx)
        tr = [t for t in tx if TRCH.search(t)]
        if tr: log(f"EN'DE TURKCE {scr}:", tr[:8])
    elif scr in EN_TEXTS:
        same = [t for t in tx if t in EN_TEXTS[scr] and re.search(r"[A-Za-z]{4,}", t) and not any(d in t for d in DATA)]
        if same: log(f"ENGLISH-AYNI {lang} {w} {scr}:", json.dumps(same[:25], ensure_ascii=False))

def lab(pg, label, val):
    pg.locator("#checkin-form").get_by_label(label, exact=True).fill(val)

def make_job(pg, name, model, problem, est, fee, dep, phone, serial):
    go(pg, "checkin"); pg.wait_for_selector("#checkin-form")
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
    make_job(pg, "Ayse Demir", "iPhone 13", "Cracked screen", "150.00", "10.00", "20.25", "5551234567", "356938035643809")
    try:
        make_job(pg, "Maximilian-Alexander Wolfeschlegelsteinhausen-Bergerdorff", "Samsung Galaxy Z Fold6 Ultra Limited Edition 1TB Phantom Black",
                 "Screen flickers after a drop, hinge squeaks, back glass cracked, battery drains in two hours, speaker crackles", "9999999.99", "", "", "5559876543", "359876543210987")
    except Exception as e:
        log("UZUN-IS-ERR", str(e)[:150])
    go(pg, "board")
    for lbl in ("Diagnosing", "In repair", "Ready for pickup"):
        try:
            card(pg, "Ayse Demir").locator("select").select_option(label=lbl); pg.wait_for_timeout(750)
            if pg.locator("dialog[open]").count(): pg.wait_for_timeout(900); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(500)
        except Exception as e:
            log("MOVE-ERR", lbl, str(e)[:120])
    go(pg, "board")
    card(pg, "Ayse Demir").locator("a.job-ticket").click(); pg.wait_for_selector("#pk-totals", timeout=8000)
    h = pg.evaluate("location.hash")
    for kind, nm, q, pr in (("Labor", "Screen replacement", "1", "100.00"), ("Part", "OLED panel", "2", "24.99")):
        pg.locator("#ln-kind").select_option(label=kind); pg.locator("#ln-name").fill(nm)
        pg.locator("#ln-form").get_by_label("Qty", exact=True).fill(q); pg.locator("#ln-form").get_by_label("Price", exact=True).fill(pr)
        pg.wait_for_timeout(950); pg.locator("#ln-add").click(); pg.wait_for_timeout(700)
    pg.locator("#pay-amount").fill("50.00"); pg.wait_for_timeout(950); pg.locator("#pay-add").click(); pg.wait_for_timeout(800)
    return h

def newctx(br, w, h=900):
    c = br.new_context(viewport={"width": w, "height": h}, service_workers="block", locale="en-US")
    c.add_init_script(STUB)
    pg = c.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append("console:" + m.text) if m.type == "error" else None)
    pg.goto(B); pg.wait_for_selector("#panel > *", timeout=20000)
    return c, pg, errs

def run(name, fn):
    try:
        fn()
    except Exception as e:
        log("HATA", name, str(e)[:300]); traceback.print_exc()

with sync_playwright() as p:
    br = p.chromium.launch()
    # ---------------- 360 px ----------------
    def w360():
        c, pg, errs = newctx(br, 360, 800)
        # bos durum
        go(pg, "board"); meas(pg, "360 en bos board"); shot(pg, "360-en-bos-pano")
        go(pg, "find"); setlang(pg, "tr"); go(pg, "find"); shot(pg, "360-tr-bos-arama", full=False); setlang(pg, "en")
        # kurulum seridi (sahte beforeinstallprompt) fr
        setlang(pg, "fr"); pg.evaluate("window.dispatchEvent(new Event('beforeinstallprompt', {cancelable: true}))"); pg.wait_for_timeout(500)
        meas(pg, "360 fr kurulum-seridi"); shot(pg, "360-fr-kurulum-seridi", full=False)
        pg.evaluate("document.getElementById('pwa-bar').replaceChildren()"); setlang(pg, "en")
        pkh = seed(pg)
        log("PICKUP HASH", pkh)
        for l in LANGS:
            setlang(pg, l)
            for scr in ("checkin", "board", "find", "pickup", "settings", "help", pkh):
                go(pg, scr); m = meas(pg, f"360 {l} {scr if scr != pkh else 'pickup-detay'}")
                textcheck(pg, l, "pkdetail" if scr == pkh else scr, 360)
                if scr == "board": shot(pg, f"360-{l}-pano")
                if scr == pkh: shot(pg, f"360-{l}-teslim-detay")
                if scr == "settings":
                    lic = pg.evaluate("document.getElementById('settings-licenses')?.innerText || 'YOK'")
                    ab = pg.evaluate("document.getElementById('set-about')?.innerText || 'YOK'")
                    log(f"LISANS {l}:", lic[:160].replace("\n", " | "), "|| ABOUT:", ab[-80:].replace("\n", " | "))
                    if l in ("de", "zh"): shot(pg, f"360-{l}-lisans-karti", el="#settings-licenses")
                    if l == "de": shot(pg, "360-de-ayarlar-ust", full=False)
                if scr == "checkin" and l == "fr": shot(pg, "360-fr-kabul")
                if scr == "find" and l == "de": shot(pg, "360-de-arama")
        # pencereler
        setlang(pg, "de"); go(pg, "board"); pg.click("#top-blank-form"); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(300)
        meas(pg, "360 de bos-form-penceresi"); shot(pg, "360-de-bos-form-penceresi", full=False)
        go(pg, "pickup"); log("rota sonrasi dialog:", pg.locator("dialog").count(), pg.locator("dialog[open]").count())
        setlang(pg, "fr"); go(pg, "settings"); pg.locator("#btn-reset-defaults").click(); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(300)
        meas(pg, "360 fr sifirla-onay"); shot(pg, "360-fr-sifirla-onay", full=False)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
        # dil degisimi pencere acikken
        pg.click("#top-blank-form"); pg.wait_for_selector("dialog[open]"); setlang(pg, "zh")
        log("dil degisince dialog:", pg.locator("dialog").count(), pg.locator("dialog[open]").count(), pg.evaluate("document.querySelector('dialog[open]')?.innerText?.slice(0,60) || ''"))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        # guncelleme penceresi (sahte yeni surum) de
        pg.route(UPD, lambda r: r.fulfill(status=200, content_type="application/json", body='{"app":"claimtag","version":"1.2.0","date":"2026-12-20"}'))
        setlang(pg, "de"); go(pg, "board"); pg.click("#update-btn"); pg.wait_for_timeout(1500)
        meas(pg, "360 de guncelleme-penceresi"); shot(pg, "360-de-guncelleme-penceresi", full=False)
        if pg.locator("dialog[open]").count(): pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        # koyu tema
        pg.emulate_media(color_scheme="dark")
        setlang(pg, "en"); go(pg, "board"); meas(pg, "360 en koyu board"); shot(pg, "360-en-koyu-pano")
        setlang(pg, "tr"); go(pg, pkh); meas(pg, "360 tr koyu pickup"); shot(pg, "360-tr-koyu-teslim-detay")
        log("KONTRAST koyu 360 tr pickup:", json.dumps(pg.evaluate(CONTRAST), ensure_ascii=False))
        pg.emulate_media(color_scheme="light")
        log("KONTRAST acik 360 tr pickup:", json.dumps(pg.evaluate(CONTRAST), ensure_ascii=False))
        # uzun is (buyuk rakam) teslim detayi
        setlang(pg, "en"); go(pg, "board")
        try:
            card(pg, "Maximilian").locator("a.job-ticket").click(); pg.wait_for_timeout(900); meas(pg, "360 en uzun-is detay"); shot(pg, "360-en-uzun-is-detay")
        except Exception as e: log("UZUN-DETAY-ERR", str(e)[:120])
        # teslim et (es), onay penceresi
        setlang(pg, "es"); go(pg, pkh)
        pg.locator("input[name=pk-tried][value=yes]").check(); pg.wait_for_timeout(950); pg.click("#pk-handover")
        pg.wait_for_selector("dialog[open]", timeout=5000); pg.wait_for_timeout(300)
        meas(pg, "360 es teslim-onay"); shot(pg, "360-es-teslim-onay", full=False)
        pg.wait_for_timeout(900); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(900)
        pg.wait_for_selector("#pk-result", timeout=8000)
        for l in LANGS:
            setlang(pg, l); go(pg, pkh); pg.wait_for_timeout(300)
            meas(pg, f"360 {l} teslim-sonuc")
            if l in ("de", "fr"): shot(pg, f"360-{l}-teslim-sonuc", el="#pk-result")
            if not pg.locator("#pk-print-slip").count(): log("SLIP YOK", l); continue
            pg.wait_for_timeout(950); before = pg.evaluate("window.__prints"); pg.click("#pk-print-slip"); pg.wait_for_timeout(800)
            n = pg.evaluate("window.__prints") - before; txt = pg.evaluate("document.getElementById('print-root').innerText")
            log(f"FIS {l}: print={n} bozuk={BAD.findall(txt)} ilk={txt[:200]!r}")
            if l in ("en", "de", "zh", "tr"):
                pg.emulate_media(media="print"); pg.set_viewport_size({"width": 800, "height": 1000}); pg.wait_for_timeout(300)
                shot(pg, f"fis-{l}-baski"); pg.emulate_media(media="screen"); pg.set_viewport_size({"width": 360, "height": 800}); pg.wait_for_timeout(300)
            pg.evaluate("window.dispatchEvent(new Event('afterprint'))")
        log("360 sayfa hatalari:", errs[:5]); c.close()
    run("w360", w360)

    def wide(w):
        c, pg, errs = newctx(br, w, 900)
        pkh = seed(pg)
        picks = {768: {"board": "de", "pkd": "fr", "find": "es", "settings": "de"}, 1280: {"board": "de", "pkd": "de", "find": "fr", "checkin": "es"}}[w]
        for l in LANGS:
            setlang(pg, l)
            for scr in ("checkin", "board", "find", "pickup", "settings", "help", pkh):
                go(pg, scr); key = "pkd" if scr == pkh else scr
                meas(pg, f"{w} {l} {key}"); textcheck(pg, l, key, w)
                if picks.get(key) == l: shot(pg, f"{w}-{l}-{key}", full=(key != "settings"))
        if w == 1280:
            pg.emulate_media(color_scheme="dark")
            setlang(pg, "en"); go(pg, "settings"); shot(pg, "1280-en-koyu-ayarlar", full=False)
            log("KONTRAST koyu 1280 en settings:", json.dumps(pg.evaluate(CONTRAST), ensure_ascii=False))
            setlang(pg, "zh"); go(pg, "board"); meas(pg, "1280 zh koyu board"); shot(pg, "1280-zh-koyu-pano")
            log("KONTRAST koyu 1280 zh board:", json.dumps(pg.evaluate(CONTRAST), ensure_ascii=False))
            pg.emulate_media(color_scheme="light"); setlang(pg, "en"); go(pg, "board")
            log("KONTRAST acik 1280 en board:", json.dumps(pg.evaluate(CONTRAST), ensure_ascii=False))
            # klavye
            pg.goto(B + "#/board"); pg.wait_for_selector("#panel > *"); pg.wait_for_timeout(500)
            seq = []
            for i in range(14):
                pg.keyboard.press("Tab"); pg.wait_for_timeout(120)
                seq.append(pg.evaluate("""() => { const e = document.activeElement; const cs = getComputedStyle(e); return [e.tagName, e.id || e.className.toString().slice(0,20), (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0,25), cs.outlineStyle + ' ' + cs.outlineWidth, cs.boxShadow !== 'none']; }"""))
                if i == 0: shot(pg, "1280-en-klavye-atla-baglantisi", full=False)
                if i == 6: shot(pg, "1280-en-klavye-odak", full=False)
            log("TAB SIRASI:", json.dumps(seq, ensure_ascii=False))
        log(f"{w} sayfa hatalari:", errs[:5]); c.close()
    run("w768", lambda: wide(768))
    run("w1280", lambda: wide(1280))
    br.close()
print("GORUNTU SAYISI:", n_shot[0])
print("SONUC: BITTI")
