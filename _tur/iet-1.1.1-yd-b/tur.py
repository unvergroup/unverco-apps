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
SCREENS = ["dashboard", "entries", "reports", "mileage", "settings"]
EN = loc("en")
LOCS = {l: loc(l) for l in LANGS}
VAL2KEYS = {}
for k, v in EN.items():
    if len(v) >= 4 and re.search(r"[A-Za-z]{3}", v): VAL2KEYS.setdefault(v, []).append(k)
MEAS = """() => {
 const out = {};
 out.hscroll = document.documentElement.scrollWidth - document.documentElement.clientWidth;
 out.dialogs = document.querySelectorAll('dialog[open]').length;
 const vis = e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed';
 out.btnTall = [...document.querySelectorAll('button, .btn, a.btn, .nav-link')].filter(e => vis(e) && e.getBoundingClientRect().height > 52 && !e.classList.contains('nav-link')).map(e => e.textContent.trim().slice(0,30) + ' h=' + Math.round(e.getBoundingClientRect().height));
 out.clipped = [...document.querySelectorAll('body *')].filter(e => e.children.length === 0 && vis(e) && e.textContent.trim() && e.tagName !== 'OPTION' && e.tagName!=='SCRIPT' && e.tagName!=='STYLE' && (e.scrollWidth > e.clientWidth + 1) && ['hidden','clip'].includes(getComputedStyle(e).overflowX) ).map(e => e.textContent.trim().slice(0,30));
 out.ell = [...document.querySelectorAll('body *')].filter(e => e.children.length === 0 && vis(e) && e.textContent.trim() && getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0,30));
 const txt = document.body.innerText;
 out.bad = ['-$0.00','null','NaN','undefined','[object','{{'].filter(s => txt.includes(s));
 out.nodes = [...document.querySelectorAll('#panel *, #main-nav *, header *')].filter(e => e.children.length === 0 && vis(e)).map(e => e.textContent.trim()).filter(s => s.length >= 4);
 return out; }"""
def sweep(b):
    n = 0
    for theme in ("light", "dark"):
        for w in (360, 345, 768, 1280):
            for lang in LANGS:
                ctx, pg, errs = new_page(b, lang, w=w, h=900 if w > 700 else 780, theme=theme)
                pg.click("#sample-load"); pg.wait_for_selector("#sample-remove")
                for s in SCREENS:
                    go(pg, s); pg.wait_for_timeout(250)
                    m = pg.evaluate(MEAS); n += 1
                    tag = f"{theme}/{w}/{lang}/{s}"
                    chk(m["hscroll"] <= 0, f"tasma {tag}", m["hscroll"])
                    chk(not m["btnTall"], f"2 satir dugme {tag}", m["btnTall"])
                    chk(not m["clipped"] and not m["ell"], f"kesik metin {tag}", (m["clipped"], m["ell"]))
                    chk(not m["bad"], f"null/NaN/-$0.00 {tag}", m["bad"])
                    chk(m["dialogs"] == 0, f"acik pencere {tag}", m["dialogs"])
                    if lang != "en":
                        miss = [t for t in set(m["nodes"]) if t in VAL2KEYS and any(LOCS[lang].get(k) != EN[k] for k in VAL2KEYS[t])]
                        chk(not miss, f"cevrilmemis metin {tag}", miss)
                    else:
                        tr = [t for t in set(m["nodes"]) if re.search("[çğıöşüÇĞİÖŞÜ]", t)]
                        chk(not tr, f"en'de Turkce harf {tag}", tr)
                    if lang == "zh" or lang == "tr":
                        lat = [t for t in set(m["nodes"]) if re.fullmatch(r"[A-Za-z][A-Za-z ,.'/&-]{3,}", t)]
                        if lat: print("   (bilgi) tr/zh latin etiketler", tag, lat[:8])
                    if lang in ("de", "fr") and theme == "light" and w in (360, 345) and s in ("dashboard", "reports", "settings"):
                        shot(pg, f"s-{w}-{lang}-{s}.png", True)
                    if lang == "es" and theme == "dark" and w == 360 and s in ("entries", "dashboard"): shot(pg, f"s-dark-{lang}-{s}.png", True)
                    if w >= 768 and lang in ("fr", "zh") and theme == "dark" and s in ("entries", "reports"): shot(pg, f"s-{w}-{theme}-{lang}-{s}.png")
                chk(not errs, f"pageerror {theme}/{w}/{lang}", errs)
                ctx.close()
    print("durum sayisi", n)

with sync_playwright() as p:
    b = p.chromium.launch()
    try: sweep(b)
    except Exception as e: chk(False, "sweep coktu", f"{type(e).__name__}: {e}")
    b.close()
finish()
