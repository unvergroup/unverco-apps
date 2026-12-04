import os, json, re
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
LANGS=["en","de","fr","es","zh","tr"]; SHOT=["en","de","fr","tr"]
TOOLS=["quotes","ratecard","pricing","shifts"]
MEASURE="""()=>{
 const out={};const de=document.documentElement;
 out.docOverflow=de.scrollWidth-de.clientWidth;
 out.wraps=[...document.querySelectorAll('.table-wrap')].map(w=>({cls:w.className,sw:w.scrollWidth,cw:w.clientWidth,stacked:w.classList.contains('is-stacked')}));
 out.wrapOverflow=out.wraps.filter(w=>w.sw>w.cw+1).length;
 // split words
 let split=[];const root=document.querySelector('#panel');
 const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;
 while(n=tw.nextNode()){const el=n.parentElement;if(!el||!el.offsetParent&&getComputedStyle(el).position!=='fixed')continue;if(el.closest('thead')&&el.closest('.is-stacked'))continue;
  const txt=n.textContent;const re=/[^\\s]{4,}/g;let m;while(m=re.exec(txt)){const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);const rs=[...r.getClientRects()].filter(x=>x.width>0);const ys=new Set(rs.map(x=>Math.round(x.top)));if(ys.size>1&&!/[-\\u00ad\\/,.]/.test(m[0])&&!/[\\u4e00-\\u9fff]/.test(m[0]))split.push(m[0]);}}
 out.split=[...new Set(split)].slice(0,8);
 // multiline buttons
 out.multiBtn=[...document.querySelectorAll('#panel button, #panel .btn')].filter(b=>b.offsetParent&&b.textContent.trim()&&b.getClientRects().length&&b.getBoundingClientRect().height>0&&(()=>{const r=document.createRange();r.selectNodeContents(b);return new Set([...r.getClientRects()].map(x=>Math.round(x.top))).size>1})()).map(b=>b.textContent.trim()).slice(0,8);
 // action buttons reachability
 const bad=[];for(const b of document.querySelectorAll('.data-table td.actions-col button, .data-table .deal-actions button, .data-table td button')){if(!b.offsetParent)continue;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();if(r.width<2){bad.push('zero:'+b.textContent.trim());continue}
  const cx=r.left+r.width/2,cy=r.top+r.height/2;if(cx<0||cx>innerWidth){bad.push('offscreen:'+b.textContent.trim());continue}
  const e=document.elementFromPoint(cx,cy);if(!(e===b||b.contains(e)))bad.push('covered:'+b.textContent.trim());}
 out.badActions=bad.slice(0,8);
 // data-label languages
 out.labels=[...new Set([...document.querySelectorAll('.data-table td[data-label]')].map(t=>t.dataset.label))].slice(0,12);
 out.tableRoles=[...document.querySelectorAll('.data-table')].map(t=>({role:t.getAttribute('role'),disp:getComputedStyle(t).display,trRole:(t.querySelector('tr')||{getAttribute(){return null}}).getAttribute('role')}));
 out.bad=(root.innerText.match(/\\b(null|undefined|NaN|\\[object Object\\])\\b|-\\$0\\.00/g)||[]);
 return out;}"""
log=open(f"{C}/olcum.jsonl","w")
def rec(o):
    log.write(json.dumps(o,ensure_ascii=False)+"\n"); log.flush()
    flag=o.get("docOverflow",0)>0 or o.get("wrapOverflow",0) or o.get("split") or o.get("multiBtn") or o.get("badActions") or o.get("bad")
    print(("BULGU " if flag else "ok    ")+json.dumps({k:v for k,v in o.items() if k not in("wraps","tableRoles","labels") },ensure_ascii=False)[:420],flush=True)
with sync_playwright() as p:
    b=p.chromium.launch()
    for W in (768,360):
        c=b.new_context(viewport={"width":W,"height":900},service_workers="block"); pg=c.new_page()
        errs=[];pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.goto(B); pg.wait_for_timeout(1500)
        if pg.locator("#btn-sample-load").count():
            pg.locator("#btn-sample-load").click(); pg.wait_for_timeout(1500)
            if pg.locator("dialog[open]").count(): pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(800)
        for lang in LANGS:
            pg.locator("#lang-select").select_option(lang); pg.wait_for_timeout(600)
            for t in TOOLS:
                pg.evaluate(f"location.hash='#/{t}'"); pg.wait_for_timeout(900)
                if pg.evaluate("location.hash")!=f"#/{t}" or pg.locator("#panel .table-wrap, #panel [role=tab]").count()==0 and t!="shifts":
                    print("SKIP",W,lang,t); 
                tabs=pg.locator("[role=tab]")
                n=tabs.count() if t=="ratecard" else 1
                for i in range(max(n,1)):
                    if t=="ratecard" and n: tabs.nth(i).click(); pg.wait_for_timeout(500)
                    o=pg.evaluate(MEASURE); o.update(w=W,lang=lang,tool=t,tab=i)
                    rec(o)
                    if lang in SHOT and (t!="ratecard" or i<3) :
                        pg.screenshot(path=f"{C}/{W}-{lang}-{t}-{i}.png",full_page=True)
                if pg.locator("dialog[open]").count(): print("BULGU acik pencere",W,lang,t)
        print("pageerrors",W,errs[:3])
        # edit/delete/duplicate erisilebilirlik: quotes ilk satir
        pg.locator("#lang-select").select_option("en"); pg.evaluate("location.hash='#/quotes'"); pg.wait_for_timeout(900)
        names=pg.evaluate("[...document.querySelectorAll('#panel tbody tr')].slice(0,3).map(r=>[...r.querySelectorAll('button')].map(b=>b.textContent.trim()+'|'+b.getAttribute('aria-label')))")
        print("satir dugmeleri",W,names)
        pg.screenshot(path=f"{C}/{W}-en-quotes-eylem.png",full_page=True)
        if W==360:
            # K-A, G1: formu ac (Edit)
            try:
                pg.locator("#panel tbody tr").first.get_by_role("button",name=re.compile("Edit")).click(); pg.wait_for_timeout(1000)
                pg.locator("#quotes-disc-kind").select_option("amount")
                dv=pg.get_by_label("Discount",exact=True)
                dv.fill("99999999999"); pg.get_by_role("button",name="Save").click(); pg.wait_for_timeout(600)
                m1=pg.evaluate("[...document.querySelectorAll('.field-error')].map(e=>e.textContent).filter(Boolean)")
                dv.fill("1"); pg.wait_for_timeout(400)
                m2=pg.evaluate("[...document.querySelectorAll('.field-error')].map(e=>e.textContent).filter(Boolean)")
                print("K-A once",m1,"sonra",m2); pg.screenshot(path=f"{C}/KA.png",full_page=True)
                dv.fill("")
                rows=pg.locator(".li-row").first; ins=rows.locator("input")
                ins.nth(1).fill("0"); pg.get_by_role("button",name="Save").click(); pg.wait_for_timeout(500)
                e0=pg.evaluate("[...document.querySelectorAll('.field-error')].map(e=>e.textContent).filter(Boolean)")
                ins.nth(1).fill("999999"); ins.nth(2).fill("99999999.99"); pg.get_by_role("button",name="Save").click(); pg.wait_for_timeout(600)
                m3=pg.evaluate("[...document.querySelectorAll('.field-error')].map(e=>e.textContent).filter(Boolean)")
                url=pg.evaluate("location.hash")
                print("G1 sifir qty",e0,"buyuk",m3,url); pg.screenshot(path=f"{C}/G1.png",full_page=True)
                ins.nth(1).fill("2"); pg.wait_for_timeout(400)
                m4=pg.evaluate("[...document.querySelectorAll('.field-error')].map(e=>e.textContent).filter(Boolean)")
                print("G1 qty gecerli sonra",m4)
            except Exception as e: print("KA/G1 HATA",repr(e)[:300])
        c.close()
    # K5/K7/K8 : tr proforma + fr vardiya + tr lisans, 360
    c=b.new_context(viewport={"width":360,"height":900},service_workers="block"); pg=c.new_page(); pg.goto(B); pg.wait_for_timeout(1200)
    pg.locator("#lang-select").select_option("tr"); pg.wait_for_timeout(500)
    pg.evaluate("location.hash='#/settings'"); pg.wait_for_timeout(800)
    tx=pg.locator("#panel").inner_text(); i=tx.find("as is"); print("K8 tr 'as is' var mi:", i>=0, [l for l in tx.splitlines() if "unur" in l or "olduğu gibi" in l.lower()][:3])
    pg.screenshot(path=f"{C}/K8-tr-ayar.png",full_page=True)
    if pg.locator("a,button",has_text=re.compile("Lisans")).count(): pass
    pg.locator("#lang-select").select_option("fr"); pg.evaluate("location.hash='#/shifts'"); pg.wait_for_timeout(900)
    r=pg.evaluate("[...document.querySelectorAll('#panel button, #panel .btn')].filter(b=>/Synth/.test(b.textContent)).map(b=>[b.textContent.trim(),b.getBoundingClientRect().height])"); print("K7 fr",r)
    pg.screenshot(path=f"{C}/K7-fr-shifts.png",full_page=True)
    c.close(); b.close()
print("SONUC: bitti")
