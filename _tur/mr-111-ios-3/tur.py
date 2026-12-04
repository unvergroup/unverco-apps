import os,time
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
print("BASE",B,flush=True)
def run(pw,name,url,ctxargs,throttle=0,eng="webkit"):
    b=getattr(pw,eng).launch(); c=b.new_context(service_workers="block",**ctxargs); pg=c.new_page()
    pg.on("pageerror",lambda e:print(name,"PAGEERROR",e,flush=True))
    if throttle:
        s=c.new_cdp_session(pg); s.send("Emulation.setCPUThrottlingRate",{"rate":throttle})
    pg.goto(url); pg.wait_for_selector("#load-sample",timeout=60000); pg.wait_for_timeout(500)
    t=time.time(); pg.click("#load-sample")
    try:
        pg.wait_for_selector("#report-head",timeout=120000); print(name,"report_ms",int((time.time()-t)*1000),flush=True)
    except Exception as e: print(name,"FAIL",flush=True)
    b.close()
with sync_playwright() as pw:
    for i in range(2):
        for nm,u in (("new",B),("old",B.rstrip("/")+"/old/")):
            run(pw,f"wk-iphone-{nm}-{i}",u,pw.devices["iPhone 15"])
    for nm,u in (("new",B),("old",B.rstrip("/")+"/old/")):
        run(pw,f"chromium-x6-{nm}",u,{"viewport":{"width":390,"height":800}},6,"chromium")
