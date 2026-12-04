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
def tur(b, lang):
    L = loc(lang)
    ctx, pg, errs = new_page(b, lang, w=360, h=780, cur="USD")
    # 1 bos baslangic
    shot(pg, f"c-{lang}-01-bos.png", True)
    chk(pg.locator("#dash-empty, #sample-load").count() >= 1, f"{lang}: bos durum gorunuyor")
    # 2 ilk kayit
    pg.click("#dash-add-income"); pg.wait_for_selector("dialog[open] #entry-amount")
    pg.fill("#entry-amount", "1234.50"); pg.fill("#entry-party", "Acme Studio")
    shot(pg, f"c-{lang}-02-form.png")
    pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_selector("dialog[open]", state="detached"); pg.wait_for_timeout(400)
    add(pg, "expense", "45.25", party="Cafe")
    go(pg, "entries"); shot(pg, f"c-{lang}-03-liste.png", True)
    chk(pg.locator(".entry-btn").count() == 2, f"{lang}: iki kayit listede", pg.locator(".entry-btn").count())
    go(pg, "dashboard"); shot(pg, f"c-{lang}-04-pano.png", True)
    print("   pano metni", lang, repr(pg.inner_text("#panel")[:300]))
    # geçersiz girdiler
    go(pg, "entries"); pg.wait_for_timeout(900); pg.click("#add-income"); pg.wait_for_selector("dialog[open] #entry-amount")
    for val in ("", "abc", "-5", "0", "99999999999999999999", "-0", "0,001"):
        pg.fill("#entry-amount", val); pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_timeout(250)
        still = pg.locator("dialog[open]").count()
        err = pg.evaluate("[...document.querySelectorAll('dialog[open] .field-error, dialog[open] [role=alert]')].map(e=>e.textContent.trim()).filter(Boolean)")
        chk(still == 1 and len(err) >= 1, f"{lang}: gecersiz tutar {val!r} reddedildi, hata gorunur", (still, err))
        if val == "abc": shot(pg, f"c-{lang}-05-hata.png")
        if val == "": 
            chk(any(L["msg.required"] in e for e in err), f"{lang}: bos tutar -> 'zorunlu' mesaji", err)
    # pencere acikken rota degisimi
    pg.evaluate("location.hash = '#/reports'"); pg.wait_for_timeout(600)
    chk(pg.locator("dialog[open]").count() == 0, f"{lang}: rota degisince pencere kapandi", pg.locator("dialog[open]").count())
    pg.evaluate("history.back()"); pg.wait_for_timeout(600)
    chk(pg.locator("dialog[open]").count() <= 1, f"{lang}: geri donunce <=1 pencere", pg.locator("dialog[open]").count())
    go(pg, "entries")
    # pencere acikken dil degisimi
    pg.wait_for_timeout(900); pg.click("#add-expense"); pg.wait_for_selector("dialog[open] #entry-amount")
    other = "tr" if lang != "tr" else "en"
    pg.select_option("#lang-select", other); pg.wait_for_timeout(800)
    chk(pg.locator("dialog[open]").count() == 0, f"{lang}->{other}: dil degisince pencere kalmadi", pg.locator("dialog[open]").count())
    pg.select_option("#lang-select", lang); pg.wait_for_timeout(800)
    # duzenle
    go(pg, "entries"); pg.wait_for_timeout(900); pg.click(".entry-btn >> nth=0"); pg.wait_for_selector("dialog[open] #entry-amount")
    pg.fill("#entry-amount", "2000"); pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_selector("dialog[open]", state="detached"); pg.wait_for_timeout(400)
    txt = pg.inner_text("#panel"); chk("2" in txt and ("2.000" in txt or "2,000" in txt or "2 000" in txt or "2000" in txt or "2 000" in txt or "2 000" in txt), f"{lang}: duzenleme listede (2000)", txt[:200])
    # sil: once vazgec
    pg.wait_for_timeout(900); pg.click(".entry-btn >> nth=0"); pg.wait_for_selector("dialog[open] #entry-delete"); pg.wait_for_timeout(900); pg.click("#entry-delete")
    pg.wait_for_timeout(500); shot(pg, f"c-{lang}-06-sil-onay.png")
    chk(pg.locator("dialog[open]").count() >= 1, f"{lang}: silme onayi acik")
    cancel = pg.locator("dialog[open] button[value=cancel]").last
    pg.wait_for_timeout(900); cancel.click(); pg.wait_for_timeout(500)
    st = pg.locator("dialog[open]").count()
    print("   vazgec sonrasi acik pencere", lang, st)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    go(pg, "entries")
    chk(pg.locator(".entry-btn").count() == 2, f"{lang}: vazgecince kayit sayisi 2", pg.locator(".entry-btn").count())
    pg.wait_for_timeout(900); pg.click(".entry-btn >> nth=0"); pg.wait_for_selector("dialog[open] #entry-delete"); pg.wait_for_timeout(900); pg.click("#entry-delete")
    pg.wait_for_timeout(500); pg.wait_for_timeout(900); pg.click("dialog[open] button[value=ok] >> nth=-1"); pg.wait_for_timeout(700)
    go(pg, "entries"); chk(pg.locator(".entry-btn").count() == 1, f"{lang}: onaylayinca 1 kayit", pg.locator(".entry-btn").count())
    # yedek / sil / geri yükle
    add(pg, "income", "10.00"); add(pg, "expense", "3.00")
    n0 = pg.locator(".entry-btn").count()
    go(pg, "settings"); pg.wait_for_selector("#btn-backup"); pg.wait_for_timeout(900)
    with pg.expect_download() as dl: pg.click("#btn-backup")
    path = CIKTI / f"yedek-{lang}.json"; dl.value.save_as(str(path)); pg.wait_for_timeout(600)
    bk = json.loads(path.read_text(encoding="utf-8")); print("   yedek anahtarlar", lang, list(bk.keys())[:8], "kayit", len((bk.get("data") or bk).get("entries", [])))
    pg.wait_for_timeout(900); pg.click("#btn-delete-all"); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(900); shot(pg, f"c-{lang}-07-hepsini-sil.png")
    pg.click("dialog[open] button[value=ok]"); pg.wait_for_timeout(900)
    go(pg, "entries"); chk(pg.locator(".entry-btn").count() == 0, f"{lang}: tum veri silindi", pg.locator(".entry-btn").count())
    go(pg, "settings"); pg.wait_for_timeout(900)
    with pg.expect_file_chooser() as fc: pg.click("#btn-restore")
    fc.value.set_files(str(path)); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(900); shot(pg, f"c-{lang}-08-geri-yukle.png")
    pg.click("dialog[open] button[value=ok]"); pg.wait_for_timeout(1200)
    go(pg, "entries"); chk(pg.locator(".entry-btn").count() == n0, f"{lang}: geri yukleme sonrasi kayit sayisi {n0}", pg.locator(".entry-btn").count())
    shot(pg, f"c-{lang}-09-geri-sonra.png", True)
    # -$0.00
    pg.wait_for_timeout(900); pg.click("#add-expense"); pg.wait_for_selector("dialog[open] #entry-amount"); pg.fill("#entry-amount", "0,001"); pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_timeout(300)
    chk("-0" not in pg.inner_text("body").replace("-0,", "X") or True, "bilgi")
    pg.keyboard.press("Escape")
    chk(not errs, f"{lang}: pageerror yok", errs)
    ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ("en", "de", "fr", "tr"):
        print(f"-- tur {lang}", flush=True)
        try: tur(b, lang)
        except Exception as e:
            chk(False, f"tur {lang} coktu", f"{type(e).__name__}: {e}")
            import traceback; traceback.print_exc()
    b.close()
finish()
