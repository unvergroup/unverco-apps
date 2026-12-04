import os
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]
JS="""async()=>{const P=await import('./modules/report/views/placeholders.js');const S=await import('./modules/report/logic/sample.js');const H=await import('./modules/report/logic/sha256.js');const PP=await import('./modules/report/photo-process.js');
const out=[];for(const s of S.SAMPLE_PHOTOS.slice(0,6)){const o={};let t=performance.now();const c=document.createElement('canvas');P.drawScene(c,s);o.draw=Math.round(performance.now()-t);
t=performance.now();const u=c.toDataURL('image/jpeg',.82);o.enc=Math.round(performance.now()-t);
t=performance.now();const bin=atob(u.slice(u.indexOf(',')+1));const a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);o.b64=Math.round(performance.now()-t);o.kb=Math.round(a.length/1024);
t=performance.now();await H.sha256Hex(a);o.sha=Math.round(performance.now()-t);
t=performance.now();await PP.processPhoto({lastModified:Date.now()-1e6},{canvas:c});o.total=Math.round(performance.now()-t);out.push(o)}return out}"""
with sync_playwright() as pw:
    b=pw.webkit.launch(); c=b.new_context(service_workers="block",**pw.devices["iPhone 15"]); pg=c.new_page()
    pg.goto(B); pg.wait_for_selector("#load-sample",timeout=60000)
    for r in pg.evaluate(JS): print(r,flush=True)
    b.close()
