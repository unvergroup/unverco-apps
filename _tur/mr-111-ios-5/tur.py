import os
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]
JS="""async()=>{const P=await import('./modules/report/views/placeholders.js');const S=await import('./modules/report/logic/sample.js');
const out=[];let tot=0;for(const s of S.SAMPLE_PHOTOS.slice(0,4)){const t=performance.now();const c=document.createElement('canvas');P.drawScene(c,s);const a=performance.now()-t;const t2=performance.now();await P.renderSamplePhoto(s);const b=performance.now()-t2;out.push([s.key,Math.round(a),Math.round(b)]);}
return out}"""
with sync_playwright() as pw:
    for i in range(2):
        b=pw.webkit.launch(); c=b.new_context(service_workers="block",**pw.devices["iPhone 15"]); pg=c.new_page()
        pg.goto(B); pg.wait_for_selector("#load-sample",timeout=60000)
        print("cold" if i==0 else "second",pg.evaluate(JS),flush=True); b.close()
