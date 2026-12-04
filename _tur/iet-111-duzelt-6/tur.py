#!/usr/bin/env python3
"""1.1.1 DUZELT turu 2 (360 px gorsel maddeler). Tek basina calisir: adres BASE ortam degiskeninden (bulut tur betigi), yoksa dist-web yerel sunucudan.
Goruntuler CIKTI klasorune (yoksa e2e/_cikti/duzelt2). Son satir: SONUC: GECTI | SONUC: KALDI n
Maddeler: m2 toplam kutusu ust uste binmez (360 x 6 dil, buyuk tutar), m3 CSV tutar kipi alt alta, m4 suzgec etiketleri tek satir ve hizali,
m5 yardim okunda isaret var, m6 kategori/aciklama kesilmez, m7 de dugmeleri tek satir, m1 lisans telifi tr/zh Turkce/Cince, m8 ondalik ornekleri."""
import json, os, pathlib, re, sys
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
BASE = os.environ.get("BASE")
CIKTI = pathlib.Path(os.environ.get("CIKTI") or HERE / "_cikti" / "duzelt2"); CIKTI.mkdir(parents=True, exist_ok=True)
PREFIX = "unvercoiet"  # config.js storagePrefix (betik bulutta ayri klasore kopyalandigi icin sabit)
LANGS = {"en": "en-US", "de": "de-DE", "fr": "fr-FR", "es": "es-ES", "zh": "zh-CN", "tr": "tr-TR"}
fails = []


def chk(c, m, d=""):
    print(("  ok    " if c else "  KALDI ") + m + ("" if c else f"  [{str(d)[:300]}]"), flush=True)
    if not c: fails.append(m)
    return c


def loc(lang):
    d = {}
    import urllib.request
    src = urllib.request.urlopen(f"{BASE.rstrip('/')}/locales/{lang}.js").read().decode("utf-8") if BASE else (ROOT / "locales" / f"{lang}.js").read_text(encoding="utf-8")
    for m in re.finditer(r'^\s*"([A-Za-z0-9_.\-]+)":\s*"((?:[^"\\]|\\.)*)"', src, re.M):
        d[m.group(1)] = json.loads('"' + m.group(2) + '"')
    return d


def new_page(b, lang, w=360, h=800):
    ctx = b.new_context(viewport={"width": w, "height": h}, locale=LANGS[lang], service_workers="block", accept_downloads=True)
    s = json.dumps({"lang": lang, "currency": "USD", "locale": LANGS[lang], "theme": "light"})
    ctx.add_init_script(f"try {{ if (!localStorage.getItem('{PREFIX}:settings')) localStorage.setItem('{PREFIX}:settings', {json.dumps(s)}); }} catch (e) {{}}")
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_selector("#nav-dashboard"); pg.wait_for_selector("#panel .screen-head")
    return ctx, pg, errs


def go(pg, s):
    pg.keyboard.press("Escape"); pg.wait_for_timeout(200); pg.click(f"#nav-{s}"); pg.wait_for_timeout(500)


def add(pg, kind, amount, cat=None):
    go(pg, "entries"); pg.wait_for_timeout(900)
    pg.click(f"#add-{kind}"); pg.wait_for_selector("dialog[open] #entry-amount")
    pg.fill("#entry-amount", amount)
    pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_selector("dialog[open]", state="detached"); pg.wait_for_timeout(300)


def overlap(a, b):
    return not (a["x"] + a["w"] <= b["x"] + .5 or b["x"] + b["w"] <= a["x"] + .5 or a["y"] + a["h"] <= b["y"] + .5 or b["y"] + b["h"] <= a["y"] + .5)


RECTS = """() => [...document.querySelectorAll('#entries-sum dt, #entries-sum dd')].map(e => { const r = e.getBoundingClientRect(); return { id: e.id || e.textContent.slice(0, 12), x: r.x, y: r.y, w: r.width, h: r.height }; })"""


def m2(b):
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        add(pg, "income", "999999999.99"); add(pg, "income", "1449.99"); add(pg, "expense", "888889163.88")
        go(pg, "entries"); pg.wait_for_selector("#entries-sum")
        rects = pg.evaluate(RECTS)
        bad = [(x["id"], y["id"]) for i, x in enumerate(rects) for y in rects[i + 1:] if overlap(x, y)]
        out = [x["id"] for x in rects if x["x"] < -.5 or x["x"] + x["w"] > 360.5]
        chk(not bad and not out, f"m2 360/{lang}: toplam kutusu ust uste binmiyor, tasmiyor", (bad, out))
        pg.locator("#entries-sum").scroll_into_view_if_needed(); pg.screenshot(path=str(CIKTI / f"m2-{lang}.png"))
        ctx.close()


def m3(b):
    csv = "Date,Description,Amount\n2026-01-05,Coffee,-4.50\n2026-01-06,Client,120.00\n"
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        go(pg, "entries"); pg.wait_for_timeout(900); pg.click("#import-csv"); pg.wait_for_selector("#import-pick"); pg.wait_for_timeout(1000)
        with pg.expect_file_chooser() as fc: pg.click("#import-pick")
        fc.value.set_files([{"name": "t.csv", "mimeType": "text/csv", "buffer": csv.encode()}])
        pg.wait_for_selector(".segmented[data-name=import-mode]"); pg.wait_for_timeout(300)
        r = pg.evaluate("""() => [...document.querySelectorAll('.segmented[data-name=import-mode] .seg')].map(e => { const r = e.getBoundingClientRect(); const s = e.querySelector('span'); const q = document.createRange(); q.selectNodeContents(s); return { x: r.x, y: r.y, w: r.width, h: r.height, lines: new Set([...q.getClientRects()].map(z => Math.round(z.top))).size }; })""")
        row = pg.evaluate("document.querySelector('.segmented[data-name=import-mode] .seg-row').getBoundingClientRect().width")
        chk(len(r) == 2 and r[1]["y"] > r[0]["y"] + r[0]["h"] - 1 and all(abs(x["w"] - row) < 4 for x in r), f"m3 360/{lang}: tutar kipi secenekleri alt alta tam genislik", r)
        chk(all(x["lines"] == 1 for x in r), f"m3 360/{lang}: her secenek tek satir", r)
        pg.locator(".segmented[data-name=import-mode]").scroll_into_view_if_needed(); pg.screenshot(path=str(CIKTI / f"m3-{lang}.png"))
        ctx.close()


def m4(b):
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        go(pg, "entries"); pg.wait_for_selector("#entries-filters")
        d = pg.evaluate("""() => [...document.querySelectorAll('#entries-filters .field')].map(f => { const l = f.querySelector('label'); const s = f.querySelector('select,input'); const lr = l.getBoundingClientRect(); const sr = s.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(l).lineHeight) || 20; return { lab: l.textContent, lines: Math.round(lr.height / lh), selW: sr.width, labW: lr.width, sw: l.scrollWidth, cw: l.clientWidth }; })""")
        chk(all(x["lines"] <= 1 and x["sw"] <= x["cw"] for x in d) and all(x["selW"] > 250 for x in d), f"m4 360/{lang}: suzgec etiketleri tek satir, secim kutulari tam genislik", d)
        # secili deger kesilmiyor: yazi genisligi (canvas) kutu ic genisligine sigar
        t = pg.evaluate("""() => [...document.querySelectorAll('#entries-filters select')].map(s => { const c = document.createElement('canvas').getContext('2d'); const cs = getComputedStyle(s); c.font = cs.font; const w = c.measureText(s.options[s.selectedIndex].text).width; return { w: Math.round(w), inner: Math.round(s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 24) }; })""")
        chk(all(x["w"] <= x["inner"] for x in t), f"m4 360/{lang}: secili deger kesilmiyor", t)
        pg.screenshot(path=str(CIKTI / f"m4-{lang}.png"))
        ctx.close()


def m5(b):
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        pg.click("#top-help"); pg.wait_for_selector("#help-card")
        r = pg.evaluate("""() => { const s = document.querySelector('.qa > summary'); const a = getComputedStyle(s, '::after'); return { c: a.content, w: parseFloat(a.width), bw: a.borderRightWidth, tr: a.transform }; }""")
        chk(r["c"] not in ("none", "normal") and r["w"] >= 6 and r["bw"] == "2px", f"m5 {lang}: yardim sorusunda ok isareti var", r)
        pg.evaluate("document.querySelectorAll('.qa').forEach(q => { q.open = false; })"); pg.wait_for_timeout(300)
        t0 = pg.evaluate("getComputedStyle(document.querySelector('.qa > summary'), '::after').transform")
        pg.evaluate("document.querySelector('.qa').open = true"); pg.wait_for_timeout(300)
        t1 = pg.evaluate("getComputedStyle(document.querySelector('.qa > summary'), '::after').transform")
        chk(t0 != t1, f"m5 {lang}: acilinca ok doner", (t0, t1))
        if lang in ("en", "de"):
            pg.locator("#help-card").scroll_into_view_if_needed(); pg.screenshot(path=str(CIKTI / f"m5-{lang}.png"))
        ctx.close()


def m6(b):
    for lang in LANGS:
        ctx, pg, errs = new_page(b, lang)
        pg.click("#sample-load"); pg.wait_for_selector("#sample-remove"); go(pg, "entries"); pg.wait_for_timeout(500)
        d = pg.evaluate("""() => [...document.querySelectorAll('.entry-cat, .entry-sub')].filter(e => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).whiteSpace === 'nowrap').map(e => e.textContent.slice(0, 40))""")
        chk(not d, f"m6 360/{lang}: kategori adi ve aciklama kesilmiyor (sarar)", d)
        go(pg, "dashboard"); d2 = pg.evaluate("""() => [...document.querySelectorAll('.bar-label')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.slice(0, 40))""")
        chk(not d2, f"m6 360/{lang}: pano kategori etiketleri kesilmiyor", d2)
        go(pg, "entries"); pg.screenshot(path=str(CIKTI / f"m6-{lang}.png"))
        ctx.close()


def m7(b):
    ctx, pg, errs = new_page(b, "de")
    go(pg, "reports"); pg.wait_for_selector("#report-print")
    chk(pg.inner_text("#report-print").strip() == "Drucken / PDF", "m7 de: Berichte-Druckknopf kurz", pg.inner_text("#report-print"))
    h1 = pg.evaluate("document.querySelector('#report-print').getBoundingClientRect().height")
    go(pg, "settings"); pg.wait_for_timeout(300)
    btn = pg.locator("button", has_text="Sicherung laden"); chk(btn.count() == 1, "m7 de: Wiederherstellen-Knopf kurz", btn.count())
    hh = pg.evaluate("[...document.querySelectorAll('button')].filter(b => b.textContent.trim() === 'Sicherung laden').map(b => b.getBoundingClientRect().height)")
    chk(h1 < 50 and all(x < 50 for x in hh), "m7 de: beide Knoepfe einzeilig (< 50 px)", (h1, hh))
    ctx.close()


def m1(b):
    for lang, want in (("tr", "Telif hakkı (c) 2026 UNVERCO. Tüm hakları saklıdır."), ("zh", "版权所有 (c) 2026 UNVERCO。保留所有权利。")):
        ctx, pg, errs = new_page(b, lang)
        go(pg, "settings"); pg.wait_for_selector("#license-copyright")
        chk(pg.inner_text("#license-copyright").strip() == want, f"m1 {lang}: telif satiri yerel dilde", pg.inner_text("#license-copyright"))
        chk("All rights" not in pg.inner_text("#settings-licenses").split("\n")[1], f"m1 {lang}: Ingilizce telif yok")
        ctx.close()


def m8(b):
    dec = {"fr": "49,99", "de": "49,99", "es": "49,99", "tr": "49,99", "en": "49.99", "zh": "49.99"}
    for lang, ex in dec.items():
        d = loc(lang)
        chk(ex in d["msg.invalidAmount"] and (ex.replace(",", ".") not in d["msg.invalidAmount"] or "," not in ex), f"m8 {lang}: tutar ornegi {ex}", d["msg.invalidAmount"])
        if "," in ex:
            chk("12,5" in d["trip.milesInvalid"], f"m8 {lang}: mesafe ornegi 12,5", d["trip.milesInvalid"])
    ctx, pg, errs = new_page(b, "fr")
    go(pg, "entries"); pg.wait_for_timeout(900); pg.click("#add-income"); pg.wait_for_selector("dialog[open] #entry-amount"); pg.fill("#entry-amount", "0")
    pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_timeout(300)
    chk("49,99" in pg.inner_text("dialog[open]"), "m8 fr: ekrandaki hata mesaji 49,99", pg.inner_text("dialog[open]"))
    ctx.close()


def m9(b):
    """Acik pencere varken dil degisince pencere kalmaz (6 dil, form + kategori yeniden adlandir)"""
    for start, target in (("en", "de"), ("zh", "fr"), ("es", "en"), ("de", "tr"), ("fr", "zh"), ("tr", "es")):
        ctx, pg, errs = new_page(b, start)
        pg.wait_for_timeout(900); pg.click("#dash-add-income"); pg.wait_for_selector("dialog[open] #entry-amount")
        pg.select_option("#lang-select", target); pg.wait_for_timeout(700)
        chk(pg.locator("dialog").count() == 0, f"m9 {start}->{target}: dil degisince acik pencere kalmadi", pg.locator("dialog").count())
        chk(pg.evaluate("document.documentElement.lang") == target, f"m9 {start}->{target}: sayfa dili {target}")
        ctx.close()


def m10(b):
    # 360 ve 345 px (360 - 15 px kaydirma cubugu: Kasif'in olctugu 321 px'lik dugme genisligi)
    for lang, w in [(l, w) for w in (360, 345) for l in LANGS]:
        ctx, pg, errs = new_page(b, lang, w=w)
        go(pg, "reports"); pg.wait_for_selector("#report-print")  # bos veri (Kasif'in yolu)
        h = pg.evaluate("document.querySelector('#report-print').getBoundingClientRect().height")
        chk(h <= 48, f"m10 {w}/{lang}: Yazdir/PDF dugmesi tek satir ({pg.inner_text('#report-print').strip()})", h)
        hc = pg.evaluate("document.querySelector('#report-csv').getBoundingClientRect().height")
        chk(hc <= 48, f"m10 {w}/{lang}: donem CSV dugmesi tek satir ({pg.inner_text('#report-csv').strip()})", hc)
        if lang == "fr" and w == 345: pg.screenshot(path=str(CIKTI / "m10-fr.png"))
        ctx.close()


def m11(b):
    """Dil degisirken html lang yeni oldugu kareden itibaren panelde eski dilde metin kalmaz (kare kare ornekleme), Ayarlar ekrani 3 cift"""
    for start, target in (("fr", "en"), ("de", "en"), ("tr", "en")):
        ctx, pg, errs = new_page(b, start)
        pg.click("#nav-settings"); pg.wait_for_selector("#open-help"); pg.wait_for_timeout(500)
        old = pg.inner_text("#open-help").strip()
        pg.evaluate("""(old) => { window.__bad = 0; window.__n = 0; const t0 = performance.now();
          const f = () => { window.__n++; if (document.documentElement.lang === 'en' && document.getElementById('panel').innerText.includes(old)) window.__bad++; if (performance.now() - t0 < 1500) requestAnimationFrame(f); }; requestAnimationFrame(f); }""", old)
        pg.select_option("#lang-select", target); pg.wait_for_timeout(1700)
        bad, n = pg.evaluate("[window.__bad, window.__n]")
        chk(n > 10 and bad == 0, f"m11 {start}->{target}: html lang yeni iken panelde eski dil metni gorunmedi ({n} kare)", (bad, n))
        chk(pg.inner_text("#open-help").strip() != old, f"m11 {start}->{target}: son durum yeni dilde")
        ctx.close()


with sync_playwright() as p:
    b = p.chromium.launch()
    for sc in (m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11):
        print(f"-- {sc.__name__}", flush=True)
        try: sc(b)
        except Exception as e: chk(False, f"{sc.__name__} coktu", f"{type(e).__name__}: {e}")
    b.close()
print("SONUC: GECTI" if not fails else f"SONUC: KALDI {len(fails)}")
sys.exit(1 if fails else 0)
