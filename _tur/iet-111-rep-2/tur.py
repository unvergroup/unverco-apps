import os, json
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
with sync_playwright() as p:
    b=p.chromium.launch()
    for h in (780,800):
      for scale in (1,):
        ctx=b.new_context(viewport={"width":360,"height":h},service_workers="block")
        s=json.dumps({"lang":"tr","currency":"USD","locale":"tr-TR","theme":"light"})
        ctx.add_init_script(f"try{{if(!localStorage.getItem('unvercoiet:settings'))localStorage.setItem('unvercoiet:settings',{json.dumps(s)})}}catch(e){{}}")
        pg=ctx.new_page(); pg.goto(B+"#/reports"); pg.wait_for_selector("#report-csv"); pg.wait_for_timeout(1500)
        print(h, pg.evaluate("(()=>{const e=document.querySelector('#report-csv');const r=e.getBoundingClientRect();return [r.width,r.height,e.textContent,getComputedStyle(e).fontSize,innerWidth,document.documentElement.clientWidth]})()"), flush=True)
        pg.screenshot(path=f"{C}/r2-{h}.png")
    b.close()
