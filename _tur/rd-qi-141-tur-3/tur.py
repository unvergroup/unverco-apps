import os, re
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
def errs(pg): return pg.evaluate("[...document.querySelectorAll('.field-error,[role=alert],.toast')].map(e=>(e.className||'')+':'+e.textContent).filter(x=>x.length>6)")
with sync_playwright() as p:
    b=p.chromium.launch()
    for lang in ["en","tr","zh","fr"]:
        c=b.new_context(viewport={"width":360,"height":900},service_workers="block"); pg=c.new_page()
        pg.goto(B); pg.wait_for_timeout(1200)
        pg.locator("#lang-select").select_option(lang); pg.wait_for_timeout(500)
        pg.locator("#btn-sample-load").click(); pg.wait_for_timeout(1500)
        if pg.locator("dialog[open]").count(): pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(800)
        pg.evaluate("location.hash='#/quotes'"); pg.wait_for_timeout(900)
        pg.locator("#panel tbody tr").nth(1).locator("button").first.click(); pg.wait_for_timeout(800)
        bt=pg.locator("#panel button:visible"); n=bt.count()
        bt.nth(n-2).click(); pg.wait_for_timeout(1000)  # Duzenle
        ins=pg.locator(".li-row").first.locator("input")
        ins.nth(1).fill("999999"); ins.nth(2).fill("99999999.99"); pg.wait_for_timeout(500)
        sv=pg.locator("form button[type=submit]").first
        sv.click(); pg.wait_for_timeout(1500)
        print(lang,"G1 hata:",errs(pg),"hash",pg.evaluate("location.hash"),"h2",pg.evaluate("document.querySelector('#panel h1,#panel h2')?.textContent"))
        pg.screenshot(path=f"{C}/G1-{lang}.png",full_page=True)
        ins.nth(2).fill("1"); pg.wait_for_timeout(500); print(lang,"G1 duzeltince:",errs(pg))
        # iptal -> detay; sil vazgec
        pg.get_by_role("button").filter(has_text=re.compile("^(Cancel|İptal|取消|Annuler)$")).last.click(); pg.wait_for_timeout(800)
        bt=pg.locator("#panel button:visible"); n=bt.count()
        bt.nth(n-1).click(); pg.wait_for_timeout(700)
        print(lang,"sil onay dialog",pg.locator("dialog[open]").count(), [x.strip() for x in pg.locator("dialog[open] button").all_inner_texts()])
        pg.screenshot(path=f"{C}/sil-{lang}.png")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500); print(lang,"esc sonra",pg.locator("dialog[open]").count())
        c.close()
    b.close()
print("SONUC bitti")
