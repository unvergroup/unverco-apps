import os, re
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
def errs(pg): return pg.evaluate("[...document.querySelectorAll('.field-error')].map(e=>e.textContent).filter(Boolean)")
with sync_playwright() as p:
    b=p.chromium.launch()
    c=b.new_context(viewport={"width":360,"height":900},service_workers="block"); pg=c.new_page()
    pg.goto(B); pg.wait_for_timeout(1500)
    if pg.locator("#btn-sample-load").count():
        pg.locator("#btn-sample-load").click(); pg.wait_for_timeout(1500)
        if pg.locator("dialog[open]").count(): pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(800)
    pg.evaluate("location.hash='#/quotes'"); pg.wait_for_timeout(900)
    pg.locator("#panel tbody tr").nth(1).locator("button").first.click(); pg.wait_for_timeout(1000)
    print("detay url",pg.evaluate("location.hash"), "dialog",pg.locator("dialog[open]").count())
    print("detay dugmeler",pg.evaluate("[...document.querySelectorAll('#panel button, dialog[open] button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim()+'@'+Math.round(b.getBoundingClientRect().height))"))
    pg.screenshot(path=f"{C}/detay-en.png",full_page=True)
    ed=pg.get_by_role("button",name=re.compile(r"^Edit"))
    print("edit sayisi",ed.count())
    ed.first.click(); pg.wait_for_timeout(1000); pg.screenshot(path=f"{C}/form-en.png",full_page=True)
    pg.locator("#quotes-disc-kind").select_option("amount")
    dv=pg.get_by_label("Discount",exact=True)
    dv.fill("99999999999"); pg.get_by_role("button",name="Save").first.click(); pg.wait_for_timeout(600)
    print("K-A once",errs(pg))
    dv.fill("1"); pg.wait_for_timeout(400); print("K-A sonra",errs(pg)); pg.screenshot(path=f"{C}/KA.png",full_page=True)
    dv.fill("")
    ins=pg.locator(".li-row").first.locator("input")
    ins.nth(1).fill("0"); pg.get_by_role("button",name="Save").first.click(); pg.wait_for_timeout(500); print("G1 qty0",errs(pg))
    ins.nth(1).fill("999999"); ins.nth(2).fill("99999999.99"); pg.get_by_role("button",name="Save").first.click(); pg.wait_for_timeout(600)
    print("G1 buyuk",errs(pg),pg.evaluate("location.hash")); pg.screenshot(path=f"{C}/G1.png",full_page=True)
    ins.nth(1).fill("2"); pg.wait_for_timeout(400); print("G1 qty gecerli sonra",errs(pg))
    ins.nth(1).fill("1"); ins.nth(2).fill("10"); pg.get_by_label("Deposit (%)").fill("500"); pg.get_by_role("button",name="Save").first.click(); pg.wait_for_timeout(500); print("kapora 500",errs(pg))
    pg.get_by_label("Deposit (%)").fill("20"); pg.wait_for_timeout(400); print("kapora 20 sonra",errs(pg))
    # tr proforma
    for lang in ["tr","zh","de"]:
        pg.locator("#lang-select").select_option(lang); pg.wait_for_timeout(700)
        print("form acikken dil",lang,"dialog",pg.locator("dialog[open]").count(),"hash",pg.evaluate("location.hash"))
    pg.locator("#lang-select").select_option("tr"); pg.evaluate("location.hash='#/quotes'"); pg.wait_for_timeout(900)
    pg.locator("#panel tbody tr").nth(1).locator("button").first.click(); pg.wait_for_timeout(1000)
    pg.screenshot(path=f"{C}/detay-tr.png",full_page=True)
    print("tr dugmeler",pg.evaluate("[...document.querySelectorAll('#panel button')].filter(b=>b.offsetParent).map(b=>b.textContent.trim())"))
    for nm in [r"Önizle|Yazdır|PDF"]:
        l=pg.get_by_role("button",name=re.compile(nm))
        if l.count():
            l.first.click(); pg.wait_for_timeout(1500); pg.screenshot(path=f"{C}/onizleme-tr.png",full_page=True)
            print("proforma baslik h1:",pg.evaluate("[...document.querySelectorAll('h1,.doc-title,.preview h2')].map(e=>e.textContent.trim()+'|'+Math.round(e.getBoundingClientRect().height))"))
    # silme: vazgec / dil degisimi
    pg.evaluate("location.hash='#/quotes'"); pg.wait_for_timeout(800)
    pg.locator("#panel tbody tr").nth(1).locator("button").first.click(); pg.wait_for_timeout(800)
    d=pg.get_by_role("button",name=re.compile("Sil$"))
    if d.count():
        d.first.click(); pg.wait_for_timeout(700); print("sil onay dialog",pg.locator("dialog[open]").count()); pg.screenshot(path=f"{C}/sil-tr.png")
        pg.locator("#lang-select").select_option("fr",force=True) if False else None
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500); print("esc sonra",pg.locator("dialog[open]").count())
    c.close(); b.close()
print("SONUC bitti")
