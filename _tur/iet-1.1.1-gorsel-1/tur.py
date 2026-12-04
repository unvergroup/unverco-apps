import os, json
from playwright.sync_api import sync_playwright
B = os.environ["BASE"].rstrip("/") + "/"; C = os.environ["CIKTI"]
PREFIX = "unvercoiet"
UPD = "https://unvergroup.github.io/unverco-apps/income-expense-tracker/version.json"
LANGS = {"en": "en-US", "de": "de-DE", "fr": "fr-FR", "es": "es-ES", "zh": "zh-CN", "tr": "tr-TR"}
CORS = {"access-control-allow-origin": "*", "content-type": "application/json"}
WRAP = r"""() => { const o = []; for (const el of document.querySelectorAll('button, a.btn, .btn, a.chip, .segmented label')) {
  if (el.matches('.nav-link, .entry-btn') || el.closest('[hidden], #print-root, dialog:not([open])')) continue; const r = el.getBoundingClientRect(); if (r.width < 1) continue;
  const t = (el.innerText||'').trim(); if (!t) continue; const lh = parseFloat(getComputedStyle(el).lineHeight) || 20; const rg = document.createRange(); rg.selectNodeContents(el); const tops = [];
  for (const q of rg.getClientRects()) { if (q.width < 1) continue; if (!tops.some((u) => Math.abs(u - q.top) < lh * 0.5)) tops.push(q.top); } if (tops.length > 1) o.push(t.slice(0,40)); }
  return {over: document.documentElement.scrollWidth - document.documentElement.clientWidth, wrapped: o}; }"""
SELCLIP = r"""() => { const cv = document.createElement('canvas').getContext('2d'); const o = [];
  for (const s of document.querySelectorAll('select')) { if (s.closest('[hidden], dialog:not([open])')) continue; const r = s.getBoundingClientRect(); if (r.width < 1) continue;
    const cs = getComputedStyle(s); cv.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; const txt = s.selectedOptions[0] ? s.selectedOptions[0].text : '';
    const need = cv.measureText(txt).width; const have = s.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (need > have + 0.5) o.push(`${s.id}|${txt}|metin ${Math.round(need)} > alan ${Math.round(have)}`); } return o; }"""
KB = r"""() => { const e = document.activeElement; const cs = e ? getComputedStyle(e) : null; return {d: e ? `${e.tagName}#${e.id}|${(e.innerText||e.value||'').trim().slice(0,20)}` : 'yok', ring: !!cs && ((cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none'), dlgs: document.querySelectorAll('dialog[open]').length, inDlg: !!(e && e.closest('dialog[open]'))}; }"""

def ctx(b, lang, theme="light", w=360, h=800):
    c = b.new_context(viewport={"width": w, "height": h}, locale=LANGS[lang], service_workers="block")
    s = json.dumps({"lang": lang, "currency": "USD", "locale": LANGS[lang], "theme": theme})
    c.add_init_script(f"try {{ if (!localStorage.getItem('{PREFIX}:settings')) localStorage.setItem('{PREFIX}:settings', {json.dumps(s)}); }} catch (e) {{}}")
    c.route(UPD + "*", lambda r: r.fulfill(status=200, headers=CORS, body=json.dumps({"app": "income-expense-tracker", "version": "9.9.9", "date": "2027-01-01"})))
    pg = c.new_page(); E = []
    pg.on("pageerror", lambda e: E.append(str(e))); pg.on("console", lambda m: E.append(m.text) if m.type == "error" else None)
    pg.goto(B + "index.html"); pg.wait_for_selector("#panel .screen-head"); pg.wait_for_timeout(400)
    return c, pg, E

def jc(pg, sel): pg.wait_for_selector(sel); pg.eval_on_selector(sel, "e => e.click()")
def go(pg, h_, wait=1500): pg.keyboard.press("Escape"); pg.evaluate(f"location.hash = '{h_}'"); pg.wait_for_timeout(wait)
def state(pg): return pg.evaluate("() => ({hash: location.hash, screen: document.getElementById('panel').dataset.screen, head: (document.querySelector('#panel .screen-head h2')||{}).innerText || null, helpcard: !!document.getElementById('help-card'), panelLen: document.getElementById('panel').innerText.length})")
def guard(name, fn):
    try: fn()
    except Exception as e: print(f"ADIM HATASI {name}: {type(e).__name__}: {str(e)[:300]}", flush=True)

with sync_playwright() as p:
    b = p.chromium.launch()
    # 1) Yardim -> Ayarlar gecisi
    def t1():
        for lang, w in (("en", 360), ("tr", 1280), ("de", 768)):
            c, pg, E = ctx(b, lang, w=w)
            go(pg, "#/help"); print("T1", lang, w, "yardim:", state(pg), flush=True)
            go(pg, "#/settings", 2500); st = state(pg); print("T1", lang, w, "hash yardim->ayarlar:", st, flush=True)
            pg.screenshot(path=f"{C}/t1-{lang}-{w}-yardim-ayarlar-hash.png")
            go(pg, "#/help"); pg.wait_for_timeout(900); pg.click("#nav-settings"); pg.wait_for_timeout(2500)
            print("T1", lang, w, "nav tik yardim->ayarlar:", state(pg), flush=True); pg.screenshot(path=f"{C}/t1-{lang}-{w}-yardim-ayarlar-nav.png")
            go(pg, "#/dashboard"); go(pg, "#/settings", 2500); print("T1", lang, w, "pano->ayarlar:", state(pg), flush=True)
            jc(pg, "#set-help button, #set-help a") if pg.locator("#set-help button, #set-help a").count() else None
            pg.wait_for_timeout(1500); print("T1", lang, w, "ayarlar->yardim dugmesi:", state(pg), flush=True)
            pg.go_back(); pg.wait_for_timeout(2500); print("T1", lang, w, "geri:", state(pg), flush=True); pg.screenshot(path=f"{C}/t1-{lang}-{w}-geri.png")
            go(pg, "#/help"); go(pg, "#/entries", 2000); print("T1", lang, w, "yardim->kayitlar:", state(pg), flush=True)
            go(pg, "#/help"); go(pg, "#/reports", 2000); print("T1", lang, w, "yardim->raporlar:", state(pg), flush=True)
            print("T1 konsol", lang, E[:5], flush=True); c.close()
    guard("t1", t1)
    # 2) dil degisince bant / serit / bildirim
    def t2():
        L = {}
        import re
        pairs = [("en", t) for t in ("de", "fr", "es", "zh", "tr")] + [(s, "en") for s in ("de", "fr", "es", "zh", "tr")] + [("tr", "de")]
        for start, tgt in pairs:
            c, pg, E = ctx(b, start)
            jc(pg, "#top-update"); pg.wait_for_selector("#update-later", timeout=10000)
            jc(pg, "#sample-load"); pg.wait_for_selector("#sample-remove"); pg.wait_for_timeout(150)
            before = pg.evaluate("() => document.getElementById('toast-region').innerText")
            pg.select_option("#lang-select", tgt); pg.wait_for_timeout(800)
            got = pg.evaluate("() => ({upd: document.getElementById('update-msg')?.innerText, later: document.getElementById('update-later')?.innerText, bstrip: document.getElementById('backup-strip')?.innerText.replace(/\\n/g,' / '), toast: document.getElementById('toast-region').innerText, h2: document.querySelector('#panel h2')?.innerText, nav: document.getElementById('main-nav').innerText.replace(/\\n/g,' '), skip: document.querySelector('.skip-link').textContent, htmlLang: document.documentElement.lang})")
            print("T2", start, "->", tgt, "| oncesi bildirim:", repr(before), "| sonra:", json.dumps(got, ensure_ascii=False), flush=True)
            pg.screenshot(path=f"{C}/t2-{start}-{tgt}.png"); c.close()
    guard("t2", t2)
    # 3) secici metin kirpilmasi + 390 / 1440 genislik
    def t3():
        for lang in LANGS:
            for w in (360, 390):
                c, pg, E = ctx(b, lang, w=w); jc(pg, "#sample-load"); pg.wait_for_selector("#sample-remove")
                for sc in ("dashboard", "entries", "mileage", "reports/month", "reports/pl", "settings"):
                    go(pg, f"#/{sc}", 900); clip = pg.evaluate(SELCLIP); m = pg.evaluate(WRAP)
                    if clip or m["over"] > 0 or m["wrapped"]: print("T3", lang, w, sc, "kirpik secici:", clip, "olcu:", m, flush=True)
                jc(pg, "#nav-entries") ; pg.wait_for_timeout(500); jc(pg, "#add-expense"); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(300)
                clip = pg.evaluate(SELCLIP)
                if clip: print("T3", lang, w, "gider formu kirpik secici:", clip, flush=True)
                if w == 360: pg.screenshot(path=f"{C}/t3-{lang}-360-form.png")
                pg.keyboard.press("Escape"); go(pg, "#/entries", 900)
                if w == 360: pg.screenshot(path=f"{C}/t3-{lang}-360-kayitlar.png")
                c.close()
        for lang in ("en", "tr", "de"):
            for theme in ("light", "dark"):
                c, pg, E = ctx(b, lang, theme, w=1440, h=900); jc(pg, "#sample-load"); pg.wait_for_selector("#sample-remove")
                for sc in ("dashboard", "entries", "reports/pl", "settings", "help"):
                    go(pg, f"#/{sc}", 900); m = pg.evaluate(WRAP)
                    if m["over"] > 0 or m["wrapped"]: print("T3 1440", lang, theme, sc, m, flush=True)
                    if sc in ("dashboard", "entries") and lang != "de": pg.screenshot(path=f"{C}/t3-{lang}-{theme}-1440-{sc.replace('/', '-')}.png", full_page=True)
                c.close()
        print("T3 bitti", flush=True)
    guard("t3", t3)
    # 4) klavye: silme onayi, tarih alani odak halkasi
    def t4():
        for lang, theme, w in (("en", "light", 1280), ("tr", "dark", 360)):
            c, pg, E = ctx(b, lang, theme, w=w); jc(pg, "#sample-load"); pg.wait_for_selector("#sample-remove"); go(pg, "#/entries", 900)
            pg.focus(".entry-btn"); pg.keyboard.press("Enter"); pg.wait_for_selector("dialog[open] #entry-delete"); pg.wait_for_timeout(300)
            pg.focus("#entry-date"); pg.wait_for_timeout(200); pg.screenshot(path=f"{C}/t4-{lang}-{theme}-tarih-odak.png")
            print("T4", lang, "tarih odak:", pg.evaluate(KB), flush=True)
            pg.focus("#entry-delete"); pg.keyboard.press("Enter"); pg.wait_for_selector("dialog[open] button[value=ok]"); pg.wait_for_timeout(300)
            seq = []
            for i in range(6): pg.keyboard.press("Tab"); pg.wait_for_timeout(60); seq.append(pg.evaluate(KB))
            pg.screenshot(path=f"{C}/t4-{lang}-{theme}-silme-onay-klavye.png")
            print("T4", lang, "silme onayi sekme:", [(x["d"], x["dlgs"], x["ring"], x["inDlg"]) for x in seq], flush=True)
            pg.keyboard.press("Escape"); pg.wait_for_timeout(400); print("T4", lang, "Esc 1:", pg.evaluate(KB), flush=True)
            pg.keyboard.press("Escape"); pg.wait_for_timeout(400); print("T4", lang, "Esc 2:", pg.evaluate(KB), flush=True)
            c.close()
    guard("t4", t4)
    b.close()
print("SONUC: BITTI")
