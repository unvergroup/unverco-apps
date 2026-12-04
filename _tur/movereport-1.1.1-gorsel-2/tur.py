import os, json
from playwright.sync_api import sync_playwright
B = os.environ["BASE"].rstrip("/") + "/"; C = os.environ["CIKTI"]
LOC = {"en": "en-US", "de": "de-DE", "fr": "fr-FR", "es": "es-ES", "zh": "zh-CN", "tr": "tr-TR"}
OLC = """() => { const cw = document.documentElement.clientWidth; const out = { cw, iw: innerWidth, sw: document.documentElement.scrollWidth, sag: [] };
 const sel = ['#screen .card', '#screen .propcard', 'label.check', 'header .iconbtn, #top-settings', 'dialog[open]', 'dialog[open] .dlg-foot .btn', 'dialog[open] [id$=-close]', 'dialog[open] details, dialog[open] .acc'];
 for (const s of sel) for (const e of document.querySelectorAll(s)) { const r = e.getBoundingClientRect(); if (r.width < 1) continue; out.sag.push([s, Math.round(r.left), Math.round(cw - r.right)]); }
 return out; }"""
def wrapped(pg):
    return pg.evaluate("""() => [...document.querySelectorAll('dialog[open] button, dialog[open] .btn')].filter(b => { const t = [...b.childNodes].filter(n => n.nodeType === 3 || n.tagName === 'SPAN'); const r = document.createRange(); let tops = new Set(); for (const n of t) { r.selectNodeContents(n); for (const x of r.getClientRects()) if (x.width > 1) tops.add(Math.round(x.top / 6)); } return tops.size > 1; }).map(b => b.innerText.replace(/\\s+/g, ' '))""")
rapor = {}
with sync_playwright() as p:
    for mod in ("klasik", "katman"):
        b = p.chromium.launch(ignore_default_args=["--hide-scrollbars"] if mod == "klasik" else [])
        for lang in ("en", "de", "fr", "zh"):
            c = b.new_context(viewport={"width": 360, "height": 780}, locale=LOC[lang], service_workers="block", color_scheme="light")
            pg = c.new_page(); pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith(B) else r.abort())
            k = f"{mod}-{lang}"; rapor[k] = {}
            pg.goto(B + "#/home"); pg.wait_for_selector("#load-sample"); pg.wait_for_timeout(500)
            rapor[k]["ana-bos"] = pg.evaluate(OLC)
            pg.click("#load-sample"); pg.wait_for_selector("#report-head, #compare-head", timeout=90000); pg.wait_for_timeout(800)
            pg.evaluate("() => document.getElementById('toast-region').replaceChildren()")
            rapor[k]["rapor"] = pg.evaluate(OLC)
            # buyuk sayi: ilk sayac 14 hane, gorunur alanda
            m = pg.locator(".meter-input").first; m.fill("99999999999999"); m.press("Tab"); pg.wait_for_timeout(300)
            pg.evaluate("() => document.querySelector('.meter-input').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
            pg.evaluate("() => document.getElementById('toast-region').replaceChildren()")
            pg.screenshot(path=f"{C}/{k}-sayac-buyuk.png")
            rapor[k]["sayac"] = pg.evaluate("() => { const e = document.querySelector('.meter-input'); return [e.value, e.scrollWidth, e.clientWidth]; }")
            # karsilastirma: "yalniz degisiklikler" satiri
            pg.goto(B + "#/compare"); pg.wait_for_selector("#cmp-go"); pg.wait_for_timeout(300); pg.click("#cmp-go"); pg.wait_for_selector("#compare-summary"); pg.wait_for_timeout(600)
            pg.evaluate("() => document.querySelector('label.check').scrollIntoView({block:'center'})"); pg.wait_for_timeout(300)
            pg.evaluate("() => document.getElementById('toast-region').replaceChildren()")
            rapor[k]["karsilastirma"] = pg.evaluate(OLC); pg.screenshot(path=f"{C}/{k}-karsilastirma.png")
            # yardim penceresi (alt sayfa)
            pg.goto(B + "#/settings"); pg.wait_for_selector("#open-help"); pg.wait_for_timeout(300); pg.click("#open-help"); pg.wait_for_selector("#help-dlg[open]"); pg.wait_for_timeout(500)
            rapor[k]["yardim"] = pg.evaluate(OLC); pg.screenshot(path=f"{C}/{k}-yardim.png")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
            # geri yukleme onayi
            try:
                with pg.expect_download() as dl:
                    pg.click("#backup-export")
                f = f"/tmp/yedek-{k}.json"; dl.value.save_as(f); pg.wait_for_timeout(2500)
                pg.evaluate("() => document.getElementById('toast-region').replaceChildren()")
                with pg.expect_file_chooser(timeout=10000) as fc:
                    pg.evaluate("() => document.getElementById('backup-import').click()")
                fc.value.set_files(f); pg.wait_for_selector("#confirm-dlg[open]"); pg.wait_for_timeout(400)
                rapor[k]["geri-yukle"] = pg.evaluate(OLC); rapor[k]["geri-yukle-kirilan"] = wrapped(pg)
                pg.screenshot(path=f"{C}/{k}-geri-yukle.png")
            except Exception as e:
                rapor[k]["geri-yukle-HATA"] = str(e)[:200]; pg.screenshot(path=f"{C}/{k}-geri-yukle-HATA.png")
            c.close()
            json.dump(rapor, open(f"{C}/olcum.json", "w"), ensure_ascii=False, indent=1)
        b.close()
json.dump(rapor, open(f"{C}/olcum.json", "w"), ensure_ascii=False, indent=1)
for k, v in rapor.items():
    for ekran, o in v.items():
        if isinstance(o, dict):
            dar = [x for x in o["sag"] if x[2] < 8]
            print(k, ekran, "cw", o["cw"], "iw", o["iw"], "sw", o["sw"], "sag<8:", dar[:4])
        else:
            print(k, ekran, o)
print("SONUC: GECTI")
