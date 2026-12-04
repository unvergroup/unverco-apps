import os
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
def run(pw,name,ctxargs):
    b=pw.webkit.launch(); c=b.new_context(service_workers="block",**ctxargs); pg=c.new_page()
    errs=[]
    pg.on("pageerror",lambda e:print(name,"PAGEERROR",e,getattr(e,"stack",""),flush=True))
    pg.on("console",lambda m:print(name,"CONSOLE",m.type,m.text,flush=True) if m.type in("error","warning") else None)
    pg.goto(B); pg.wait_for_selector("#load-sample",timeout=15000); pg.wait_for_timeout(500)
    pg.click("#load-sample")
    try:
        pg.wait_for_selector("#report-head",timeout=10000); print(name,"REPORT OK",flush=True)
    except Exception as e:
        print(name,"REPORT FAIL",pg.url,flush=True)
        print(pg.evaluate("document.querySelector('#screen')?.innerText?.slice(0,400)"),flush=True)
    pg.screenshot(path=f"{C}/{name}.png")
    b.close()
with sync_playwright() as pw:
    run(pw,"iphone15",pw.devices["iPhone 15"])
    run(pw,"wk360",{"viewport":{"width":360,"height":780}})
    run(pw,"wk1280",{"viewport":{"width":1280,"height":800}})
