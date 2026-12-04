import os, re
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
n=[0]
def shot(pg,name):
    n[0]+=1; pg.screenshot(path=f"{C}/{n[0]:02d}-{name}.png"); print("GORUNTU",name,flush=True)
SPLIT="""(sel)=>{const out=[];for(const el of document.querySelectorAll(sel)){const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){const re=/\\S+/g;let m;while(m=re.exec(n.nodeValue)){const r=document.createRange();r.setStart(n,m.index);r.setEnd(n,m.index+m[0].length);const rs=[...r.getClientRects()].filter(x=>x.width>0&&x.height>0);if(rs.length&&new Set(rs.map(x=>Math.round(x.top))).size>1&&m[0].length>1)out.push(m[0])}}}return out}"""
def setlang(pg,l): pg.locator("#lang-select").select_option(l); pg.wait_for_timeout(700)
def git(pg,t):
    pg.evaluate("location.hash=''"); pg.wait_for_selector(".tool-grid"); pg.wait_for_timeout(250)
    pg.evaluate("(t)=>{location.hash='#/'+t}",t); pg.wait_for_selector("#panel .module-root h2"); pg.wait_for_timeout(500)
def tik(pg,l,w=800): l.click(); pg.wait_for_timeout(w)
def mk(p,w,h=800):
    b=p.chromium.launch(); ctx=b.new_context(viewport={"width":w,"height":h},service_workers="block"); pg=ctx.new_page()
    pg.goto(B); pg.wait_for_selector("#panel h2"); pg.wait_for_timeout(1000)
    pg.locator("#btn-sample-load").click(); pg.wait_for_timeout(1800)
    pg.evaluate("document.getElementById('toast-region').replaceChildren()")
    return b,pg
with sync_playwright() as p:
    b,pg=mk(p,360)
    wb=pg.locator(".tool-card").count()>1
    print("SITE wb=",wb)
    # G1 buyuk tutar
    git(pg,"quotes"); tik(pg,pg.get_by_role("button",name="New quote"))
    tik(pg,pg.get_by_role("button",name="Add new client"),400); pg.get_by_label("Client name").fill("Big Client"); tik(pg,pg.get_by_role("button",name="Add client",exact=True),900)
    pg.get_by_label("Description").fill("Huge job"); pg.get_by_label("Quantity").fill("999999"); pg.get_by_label("Unit price").fill("99999999.99")
    tik(pg,pg.locator("form button[type=submit]"),900); shot(pg,"G1-cok-buyuk-hata")
    print("G1 kayit olustu mu (doc-preview):",pg.locator(".doc-preview").count(),"| hata:",pg.locator(".field-error").all_inner_texts())
    pg.get_by_label("Quantity").fill("0"); pg.wait_for_timeout(200); tik(pg,pg.locator("form button[type=submit]"),600)
    pg.get_by_label("Quantity").fill("2"); pg.get_by_label("Unit price").fill("100"); pg.wait_for_timeout(300); shot(pg,"G1-hata-temizlendi")
    print("G1 eski hata kaldi mi:",[t for t in pg.locator(".field-error").all_inner_texts() if t.strip()])
    for l in ["fr","tr","de","zh","es"]:
        setlang(pg,l); git(pg,"quotes"); pg.locator("tbody tr").first.locator("button").first.click(); pg.wait_for_selector(".doc-preview"); pg.wait_for_timeout(500)
        print("K4/K5",l,"bolunen:",pg.evaluate(SPLIT,".doc-preview thead th, .doc-title, h2, .stat-value, .stat-label"))
        shot(pg,f"K4-belge-{l}-360")
        git(pg,"quotes"); shot(pg,f"K3-liste-{l}-360")
    setlang(pg,"tr")
    pg.locator("tbody tr").first.locator("button").first.click() if pg.locator("tbody tr").count() else None
    pg.wait_for_timeout(500)
    if pg.get_by_role("button",name="Faturaya çevir").count():
        tik(pg,pg.get_by_role("button",name="Faturaya çevir"),900); shot(pg,"K5-tr-fatura-360")
    b.close()
    if wb:
        for w in (768,1280):
            b,pg=mk(p,w,900)
            for l in ["de","fr","es","zh","en","tr"]:
                setlang(pg,l); git(pg,"ratecard"); pg.wait_for_timeout(300)
                over=pg.evaluate("(()=>{const t=document.querySelector('.deals-table');if(!t)return null;const wr=t.closest('.table-wrap');return [wr.scrollWidth-wr.clientWidth,[...t.querySelectorAll('.btn')].filter(b=>b.getBoundingClientRect().height>46).length]})()")
                print("G2",w,l,"tasma/uzun dugme:",over,"bolunen:",pg.evaluate(SPLIT,".deals-table td, .deals-table .btn"))
                if l in ("de","zh","fr"): shot(pg,f"G2-{w}-{l}")
            setlang(pg,"en"); git(pg,"shifts")
            tik(pg,pg.get_by_role("button",name="Add person"),500); pg.get_by_label("Name").fill("Maximiliana Konstantinopoulou-Wolfeschlegelsteinhausenbergerdorff Featherstoneha")
            pg.get_by_label("Role").fill("Senior Assistant Pastry Chef and Weekend Inventory Coordinator"); tik(pg,pg.get_by_role("dialog").get_by_role("button",name="Save"),900)
            shot(pg,f"K6-uzun-personel-{w}")
            for l in ["fr","zh"]:
                setlang(pg,l); git(pg,"shifts"); print("K3/K7",w,l,"bolunen:",pg.evaluate(SPLIT,".stat-value, .stat-label, .week-grid th, button.tab, [role=tab]")); shot(pg,f"K7-shifts-{l}-{w}")
            b.close()
        b,pg=mk(p,360)
        setlang(pg,"fr"); git(pg,"shifts"); shot(pg,"K7-fr-360-shifts"); print("K7 fr 360 bolunen:",pg.evaluate(SPLIT,".stat-value,.stat-label,button,[role=tab]"))
        tik(pg,pg.get_by_role("button",name="Modèles"),700) if pg.get_by_role("button",name="Modèles").count() else None
        shot(pg,"Y-sablon-fr-360")
        b.close()
    b,pg=mk(p,360)
    pg.evaluate("window.dispatchEvent(new Event('beforeinstallprompt',{cancelable:true}))"); pg.wait_for_timeout(500)
    print("SERIT:",pg.locator("#pwa-bar").inner_text().replace("\n"," | ")); shot(pg,"Y-kurulum-seridi")
    setlang(pg,"de"); print("SERIT de:",pg.locator("#pwa-bar").inner_text().replace("\n"," | ")); shot(pg,"Y-kurulum-seridi-de")
    b.close()
print("SONUC: TAMAM")
