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

def make_job_unused(pg, name, model, problem, est, fee, dep, phone, serial):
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


def make_job(pg, name, model, problem, est, fee, dep, phone, serial):
    go(pg, "board"); go(pg, "checkin"); pg.wait_for_selector("#checkin-form", timeout=8000)
    lab(pg, "Phone", phone); lab(pg, "Name", name); lab(pg, "Make and model", model)
    lab(pg, "IMEI / serial number", serial); lab(pg, "What's wrong (customer's words)", problem)
    if est: lab(pg, "Estimate", est)
    if fee: lab(pg, "Diagnosis fee", fee)
    if dep: lab(pg, "Deposit received", dep)
    pg.wait_for_timeout(950); pg.click("#ci-save")
    try:
        pg.wait_for_selector("#ci-saved", timeout=6000)
    except Exception:
        log("KAYIT OLMADI:", pg.evaluate("[...document.querySelectorAll('.field-error, [role=alert]')].map(e => e.innerText).filter(Boolean).join(' | ')"))
        shot(pg, "kayit-hatasi", full=False); raise
    pg.wait_for_timeout(950)

TABLE = r"""() => { const t = document.querySelector('#pk-work table, #pk-work .data-table'); if (!t) return null; const w = t.parentElement; const r = t.getBoundingClientRect();
 const cells = [...t.querySelectorAll('tbody tr td:first-child')].map(td => { const lh = parseFloat(getComputedStyle(td).lineHeight) || 20; return [td.innerText.trim(), Math.round(td.getBoundingClientRect().width), Math.round(td.getBoundingClientRect().height)]; });
 const btns = [...t.querySelectorAll('tbody .btn')].map(b => { const br = b.getBoundingClientRect(); const wr = w.getBoundingClientRect(); return [b.innerText.trim(), Math.round(br.right), Math.round(wr.right), br.right > wr.right + 1]; });
 return { tableW: Math.round(r.width), wrapSW: w.scrollWidth, wrapCW: w.clientWidth, display: getComputedStyle(t).display, cells, btns }; }"""

with sync_playwright() as p:
    br = p.chromium.launch()
    def sweep(w):
        c, pg, errs = newctx(br, w, 900)
        pkh = seed(pg)
        try:
            make_job(pg, "Maximilian-Alexander Wolfeschlegelsteinhausen-Bergerdorff", "Samsung Galaxy Z Fold6 Ultra Limited Edition 1TB Phantom Black",
                     "Screen flickers after a drop, hinge squeaks, back glass cracked, battery drains in two hours, speaker crackles", "99999.99", "", "", "5559876543", "359876543210987")
        except Exception as e: log("UZUN-IS-ERR", w, str(e)[:120])
        for l in LANGS:
            setlang(pg, l)
            for scr in ("checkin", "board", "find", "settings", pkh):
                go(pg, scr); key = "pkd" if scr == pkh else scr
                meas(pg, f"{w} {l} {key}")
                if key == "pkd":
                    log(f"   TABLO {w} {l}", json.dumps(pg.evaluate(TABLE), ensure_ascii=False))
                    if (w == 768 and l in ("en", "de", "fr")) or (w == 1024 and l == "fr") or (w == 390 and l == "es"):
                        el = "#pk-work"; shot(pg, f"{w}-{l}-is-ve-fiyat", el=el)
                if key == "board" and l in ("de", "fr") and w in (390, 1024): shot(pg, f"{w}-{l}-ust-serit", full=False)
        # uzun metin / buyuk rakam
        setlang(pg, "de"); go(pg, "find"); pg.wait_for_timeout(300); meas(pg, f"{w} de find-uzun")
        if w in (390, 1440): shot(pg, f"{w}-de-arama-uzun", full=False)
        try:
            go(pg, "board"); k = card(pg, "Maximilian").first; meas(pg, f"{w} de board-uzun")
            if w == 390: shot(pg, f"{w}-de-uzun-kart", el="article.job-card:has-text('Maximilian')")
            k.locator("a.job-ticket").click(); pg.wait_for_timeout(900)
            pg.locator("#ln-kind").select_option(index=1); pg.locator("#ln-name").fill("Ersatzdisplay Originalqualität mit Rahmen und Klebeset")
            pg.locator("#ln-form input").nth(1).fill("12"); pg.locator("#ln-form input").nth(2).fill("99999.99")
            pg.wait_for_timeout(950); pg.locator("#ln-add").click(); pg.wait_for_timeout(800)
            meas(pg, f"{w} de pkd-uzun"); log(f"   TABLO-UZUN {w}", json.dumps(pg.evaluate(TABLE), ensure_ascii=False))
            log("   TOPLAM", pg.evaluate("document.getElementById('pk-totals')?.innerText"), pg.evaluate("document.getElementById('pk-balance')?.innerText"))
            if w in (390, 1440): shot(pg, f"{w}-de-uzun-is-ve-fiyat", el="#pk-work")
        except Exception as e: log("UZUN-ERR", w, str(e)[:200])
        if w == 390:
            setlang(pg, "es"); go(pg, pkh)
            pg.locator("input[name=pk-tried][value=yes]").check(); pg.wait_for_timeout(950); pg.click("#pk-handover")
            pg.wait_for_selector("dialog[open]", timeout=5000); pg.wait_for_timeout(900); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(900)
            for l in ("es", "de", "fr"):
                setlang(pg, l); go(pg, pkh); meas(pg, f"390 {l} teslim-sonuc"); shot(pg, f"390-{l}-teslim-sonuc", el="#pk-result")
            pg.evaluate("window.dispatchEvent(new Event('beforeinstallprompt', {cancelable: true}))"); pg.wait_for_timeout(500)
            for l in ("fr", "es", "de"):
                setlang(pg, l); meas(pg, f"390 {l} kurulum-seridi")
            shot(pg, "390-de-kurulum-seridi", el="#pwa-bar")
        log(f"{w} sayfa hatalari:", errs[:5]); c.close()
    def w360es():
        c, pg, errs = newctx(br, 360, 800)
        pkh = seed(pg)
        setlang(pg, "es"); go(pg, pkh)
        pg.locator("input[name=pk-tried][value=yes]").check(); pg.wait_for_timeout(950); pg.click("#pk-handover")
        pg.wait_for_selector("dialog[open]", timeout=5000); pg.wait_for_timeout(900); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(900)
        go(pg, pkh); meas(pg, "360 es teslim-sonuc"); shot(pg, "360-es-teslim-sonuc", el="#pk-result")
        for l in LANGS:
            setlang(pg, l); go(pg, "board"); shot(pg, f"360-{l}-gezinme-seridi", el="header.app-header")
        c.close()
    run("w360es", w360es)
    for w in (390, 768, 1024, 1440):
        run(f"w{w}", lambda w=w: sweep(w))
    br.close()
print("GORUNTU SAYISI:", n_shot[0])
print("SONUC: BITTI")
