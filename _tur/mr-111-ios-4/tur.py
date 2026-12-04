import os,time
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
JS="""()=>{window.__t={};const t0=performance.now();window.__t0=t0;
addEventListener('hashchange',()=>{window.__t.hash=Math.round(performance.now()-t0)});
const iv=setInterval(()=>{const n=Math.round(performance.now()-t0);
 if(!window.__t.rh&&document.querySelector('#report-head'))window.__t.rh=n;
 if(window.__t.rh)clearInterval(iv)},20);}"""
def run(pw,name,url):
    b=pw.webkit.launch(); c=b.new_context(service_workers="block",**pw.devices["iPhone 15"]); pg=c.new_page()
    pg.on("pageerror",lambda e:print(name,"PAGEERROR",e,flush=True))
    pg.goto(url); pg.wait_for_selector("#load-sample",timeout=60000); pg.wait_for_timeout(500)
    pg.evaluate(JS); pg.click("#load-sample")
    try:
        pg.wait_for_selector("#report-head",timeout=120000); pg.wait_for_timeout(200); print(name,pg.evaluate("window.__t"),flush=True)
    except Exception: print(name,"FAIL",flush=True)
    b.close()
with sync_playwright() as pw:
    for i in range(4):
        for nm,u in (("old",B.rstrip("/")+"/old/"),("new",B)):
            run(pw,f"{nm}-{i}",u)
