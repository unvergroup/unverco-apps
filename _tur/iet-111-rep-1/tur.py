import os, json
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
def run(start, w, hideBar):
    with sync_playwright() as p:
        b=p.chromium.launch(); ctx=b.new_context(viewport={"width":w,"height":800},service_workers="block")
        s=json.dumps({"lang":start,"currency":"USD","locale":"fr-FR","theme":"light"})
        ctx.add_init_script(f"try{{if(!localStorage.getItem('unvercoiet:settings'))localStorage.setItem('unvercoiet:settings',{json.dumps(s)})}}catch(e){{}}")
        pg=ctx.new_page(); pg.goto(B); pg.wait_for_selector("#nav-dashboard"); pg.wait_for_timeout(1200)
        pg.click("#dash-add-expense"); pg.wait_for_selector("dialog[open] #entry-amount"); pg.fill("#entry-amount","2021"); pg.wait_for_timeout(900); pg.click("#form-save"); pg.wait_for_selector("dialog[open]",state="detached")
        pg.click("#nav-settings"); pg.wait_for_selector("#open-help"); pg.wait_for_timeout(400)
        if hideBar and pg.locator("#backup-later").count(): pg.click("#backup-later"); pg.wait_for_timeout(300)
        pg.fill("#set-rate","0.5"); pg.select_option("#set-unit","mi")
        pg.select_option("#lang-select","en")
        res=[]
        for ms in (0,50,200,800,2000):
            pg.wait_for_timeout(ms); res.append((ms, pg.inner_text("#open-help")))
        pg.screenshot(path=f"{C}/rep-{start}-{w}-{int(hideBar)}.png"); print(start,w,hideBar,res, flush=True); b.close()
for st in ("fr","de"):
    for w in (360,1280):
        for hb in (True,False): run(st,w,hb)
