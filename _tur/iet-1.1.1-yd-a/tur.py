import json, os, pathlib, re, sys, urllib.request
from playwright.sync_api import sync_playwright
BASE = os.environ["BASE"]; CIKTI = pathlib.Path(os.environ["CIKTI"]); CIKTI.mkdir(parents=True, exist_ok=True)
PREFIX = "unvercoiet"
LANGS = {"en": "en-US", "de": "de-DE", "fr": "fr-FR", "es": "es-ES", "zh": "zh-CN", "tr": "tr-TR"}
fails = []
def chk(c, m, d=""):
    print(("  ok    " if c else "  KALDI ") + m + ("" if c else f"  [{str(d)[:400]}]"), flush=True)
    if not c: fails.append(m)
    return c
def loc(lang):
    d = {}
    src = urllib.request.urlopen(f"{BASE.rstrip('/')}/locales/{lang}.js").read().decode("utf-8")
    for m in re.finditer(r'^\s*"([A-Za-z0-9_.\-]+)":\s*"((?:[^"\\]|\\.)*)"', src, re.M):
        d[m.group(1)] = json.loads('"' + m.group(2) + '"')
    return d
def new_page(b, lang, w=360, h=800, theme="light", cur="USD"):
    ctx = b.new_context(viewport={"width": w, "height": h}, locale=LANGS[lang], service_workers="block", accept_downloads=True)
    s = json.dumps({"lang": lang, "currency": cur, "locale": LANGS[lang], "theme": theme})
    ctx.add_init_script(f"try {{ if (!localStorage.getItem('{PREFIX}:settings')) localStorage.setItem('{PREFIX}:settings', {json.dumps(s)}); }} catch (e) {{}}")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_selector("#nav-dashboard"); pg.wait_for_selector("#panel .screen-head")
    return ctx, pg, errs
def go(pg, s):
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200); pg.click(f"#nav-{s}"); pg.wait_for_timeout(500)
def add(pg, kind, amount, cat=None, party=""):
    go(pg, "entries"); pg.wait_for_timeout(900)
    pg.click(f"#add-{kind}"); pg.wait_for_selector("dialog[open] #entry-amount")
    pg.fill("#entry-amount", amount)
    if party: pg.fill("#entry-party", party)
    pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_selector("dialog[open]", state="detached"); pg.wait_for_timeout(300)
def shot(pg, name, full=False):
    pg.screenshot(path=str(CIKTI / name), full_page=full)
def finish():
    print("SONUC: GECTI" if not fails else f"SONUC: KALDI {len(fails)}")
def overlap(a, b):
    return not (a["x"] + a["w"] <= b["x"] + .5 or b["x"] + b["w"] <= a["x"] + .5 or a["y"] + a["h"] <= b["y"] + .5 or b["y"] + b["h"] <= a["y"] + .5)
RECTS = """() => [...document.querySelectorAll('#entries-sum dt, #entries-sum dd')].map(e => { const r = e.getBoundingClientRect(); return { id: e.id || e.textContent.slice(0, 14), t: e.textContent.slice(0,30), x: r.x, y: r.y, w: r.width, h: r.height }; })"""
def m1(b):
    for lang in ("tr","zh","en","de","fr","es"):
        ctx, pg, errs = new_page(b, lang)
        go(pg, "settings"); pg.wait_for_selector("#license-copyright")
        print("  telif", lang, repr(pg.inner_text("#license-copyright")))
        if lang in ("tr","zh"):
            pg.locator("#settings-licenses").scroll_into_view_if_needed(); shot(pg, f"m1-{lang}.png")
        ctx.close()
def m2(b):
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        add(pg, "income", "999999999.99"); add(pg, "income", "1449.99"); add(pg, "expense", "888889163.88")
        go(pg, "entries"); pg.wait_for_selector("#entries-sum")
        rects = pg.evaluate(RECTS)
        bad = [(x["t"], y["t"]) for i, x in enumerate(rects) for y in rects[i + 1:] if overlap(x, y)]
        out = [x["t"] for x in rects if x["x"] < -.5 or x["x"] + x["w"] > 360.5]
        chk(not bad and not out, f"m2 360/{lang}: toplam kutusu ust uste binmiyor/tasmiyor", (bad, out))
        print("   ", [(x["t"], round(x["x"]), round(x["y"]), round(x["w"])) for x in rects])
        pg.locator("#entries-sum").scroll_into_view_if_needed(); shot(pg, f"m2-{lang}.png")
        ctx.close()
def m3(b):
    csv = "Date,Description,Amount\n2026-01-05,Coffee,-4.50\n2026-01-06,Client,120.00\n"
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        go(pg, "entries"); pg.wait_for_timeout(900); pg.click("#import-csv"); pg.wait_for_selector("#import-pick"); pg.wait_for_timeout(1000)
        with pg.expect_file_chooser() as fc: pg.click("#import-pick")
        fc.value.set_files([{"name": "t.csv", "mimeType": "text/csv", "buffer": csv.encode()}])
        pg.wait_for_selector(".segmented[data-name=import-mode]"); pg.wait_for_timeout(300)
        r = pg.evaluate("""() => [...document.querySelectorAll('.segmented[data-name=import-mode] .seg')].map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; })""")
        chk(len(r)==2 and all(x["h"] <= 48 for x in r) and r[1]["y"] > r[0]["y"], f"m3 360/{lang}: secenekler alt alta, her biri tek satir (h<=48)", r)
        pg.locator(".segmented[data-name=import-mode]").scroll_into_view_if_needed(); shot(pg, f"m3-{lang}.png")
        ctx.close()
def m4(b):
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        go(pg, "entries"); pg.wait_for_selector("#entries-filters")
        d = pg.evaluate("""() => [...document.querySelectorAll('#entries-filters .field')].map(f => { const l = f.querySelector('label'); const s = f.querySelector('select,input'); const lr = l.getBoundingClientRect(); const sr = s.getBoundingClientRect(); const c = document.createElement('canvas').getContext('2d'); const cs = getComputedStyle(s); c.font = cs.font; const txt = s.tagName==='SELECT' ? s.options[s.selectedIndex].text : s.value; return { lab: l.textContent, lh: Math.round(lr.height), selX: Math.round(sr.x), selW: Math.round(sr.width), txtW: Math.round(c.measureText(txt).width), inner: Math.round(s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)), val: txt }; })""")
        chk(all(x["lh"] <= 26 for x in d) and all(x["txtW"] <= x["inner"] for x in d), f"m4 360/{lang}: etiket tek satir, deger kesilmiyor", d)
        shot(pg, f"m4-{lang}.png")
        ctx.close()
def m5(b):
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        pg.click("#top-help"); pg.wait_for_selector("#help-card")
        r = pg.evaluate("""() => { const s = document.querySelector('.qa > summary'); const a = getComputedStyle(s, '::after'); const sr = s.getBoundingClientRect(); return { c: a.content, w: a.width, bw: a.borderRightWidth, disp: a.display, sw: Math.round(sr.width) }; }""")
        chk(r["c"] not in ("none","normal"), f"m5 {lang}: ok pseudo-icerik var", r)
        if lang in ("en","tr"):
            pg.evaluate("document.querySelector('#help-card').scrollIntoView()"); shot(pg, f"m5-{lang}.png")
        ctx.close()
def m6(b):
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        pg.click("#sample-load"); pg.wait_for_selector("#sample-remove"); go(pg, "entries"); pg.wait_for_timeout(500)
        d = pg.evaluate("""() => [...document.querySelectorAll('.entry-cat, .entry-sub, .entry-item *')].filter(e => e.children.length==0 && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === 'ellipsis')).map(e => e.textContent.slice(0, 40))""")
        chk(not d, f"m6 360/{lang}: kesik (ellipsis/scroll) metin yok", d)
        shot(pg, f"m6-{lang}.png")
        go(pg, "dashboard"); d2 = pg.evaluate("""() => [...document.querySelectorAll('#panel *')].filter(e => e.children.length==0 && e.textContent.trim() && (e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === 'ellipsis')).map(e => e.textContent.slice(0, 40))""")
        chk(not d2, f"m6 360/{lang}: pano kesik metin yok", d2)
        if lang in ("de","fr"): shot(pg, f"m6-pano-{lang}.png", True)
        ctx.close()
def m7(b):
    for lang in LANGS:
        for w in (360, 345):
            ctx, pg, errs = new_page(b, lang, w=w)
            res = {}
            for s in ("reports", "settings", "entries", "mileage", "dashboard"):
                go(pg, s); pg.wait_for_timeout(200)
                res[s] = pg.evaluate("""() => [...document.querySelectorAll('#panel button, #panel .btn, #panel a.btn')].filter(e => e.offsetParent && e.getBoundingClientRect().height > 50).map(e => e.textContent.trim().slice(0,40) + ' h=' + Math.round(e.getBoundingClientRect().height) + ' w=' + Math.round(e.getBoundingClientRect().width))""")
            chk(not any(res.values()), f"m7 {w}/{lang}: 2 satirlik (h>50) dugme yok", {k: v for k, v in res.items() if v})
            go(pg, "reports"); pg.wait_for_selector("#report-print")
            print("   Print/PDF etiketi", lang, w, repr(pg.inner_text("#report-print").strip()), "| CSV:", repr(pg.inner_text("#report-csv").strip()))
            if lang in ("de","fr","es") and w==345: shot(pg, f"m7-reports-{lang}-345.png")
            ctx.close()
def m8(b):
    for lang in LANGS:
        d = loc(lang)
        print("   hata mesajlari", lang, "|", d["msg.invalidAmount"], "|", d.get("trip.milesInvalid"))
        ctx, pg, errs = new_page(b, lang)
        go(pg, "entries"); pg.wait_for_timeout(900); pg.click("#add-income"); pg.wait_for_selector("dialog[open] #entry-amount"); pg.fill("#entry-amount", "abc")
        pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_timeout(300)
        print("   ekran hata", lang, repr(pg.inner_text("dialog[open]").split("\n")[-6:]))
        if lang in ("fr","tr"): shot(pg, f"m8-{lang}.png")
        ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    for sc in (m1, m2, m3, m4, m5, m6, m7, m8):
        print(f"-- {sc.__name__}", flush=True)
        try: sc(b)
        except Exception as e: chk(False, f"{sc.__name__} coktu", f"{type(e).__name__}: {e}")
    b.close()
finish()
