import os
from playwright.sync_api import sync_playwright
BASE=os.environ["BASE"]; OUT=os.environ["CIKTI"]; os.makedirs(OUT,exist_ok=True)
log=open(OUT+"/gunluk.txt","w")
def L(*a): print(*a,file=log,flush=True)
with sync_playwright() as pw:
    br=pw.chromium.launch()
    for lang in ("en","de"):
        ctx=br.new_context(viewport={"width":360,"height":780},service_workers="block",locale="en-US"); pg=ctx.new_page()
        errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.goto(BASE); pg.wait_for_selector("#panel > *")
        pg.locator("#lang-select").select_option("en"); pg.wait_for_timeout(300)
        go=lambda h:(pg.evaluate("h=>{location.hash=h}","#/"+h),pg.wait_for_timeout(500))
        go("checkin")
        f=pg.locator("#checkin-form")
        for lab,v in (("Phone","5551234567"),("Name","Ayse Demir"),("Make and model","iPhone 13"),("IMEI / serial number","356938035643809"),("What's wrong (customer's words)","Cracked screen"),("Estimate","150.00")):
            f.get_by_label(lab,exact=True).fill(v)
        pg.wait_for_timeout(1000); pg.click("#ci-save"); pg.wait_for_selector("#ci-saved",timeout=8000)
        pg.locator("#lang-select").select_option(lang); pg.wait_for_timeout(600)
        pg.screenshot(path=f"{OUT}/{lang}-1-kaydedildi.png",full_page=True)
        go("board"); pg.screenshot(path=f"{OUT}/{lang}-2-pano.png")
        pg.click("#top-blank-form"); pg.wait_for_selector("dialog[open]"); pg.screenshot(path=f"{OUT}/{lang}-3-pencere.png")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300); L(lang,"dialog sayisi Esc sonrasi",pg.locator("dialog").count())
        go("settings"); pg.screenshot(path=f"{OUT}/{lang}-4-ayarlar.png",full_page=True)
        go("find"); pg.screenshot(path=f"{OUT}/{lang}-5-bul.png")
        pg.evaluate("document.querySelector('#panel a[href^=\"#/pickup/\"], #panel a[href^=\"#/job/\"]')?.click()"); pg.wait_for_timeout(700)
        pg.screenshot(path=f"{OUT}/{lang}-6-teslim.png",full_page=True)
        L(lang,"hatalar",errs); ctx.close()
    br.close()
