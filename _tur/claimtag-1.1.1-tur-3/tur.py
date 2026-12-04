import os, re, json, traceback
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
STUB="window.__prints=0; window.print=()=>{window.__prints+=1;};"
LOG=open(f"{C}/tur-log.txt","w")
def L(*a):
    s=" ".join(str(x) for x in a); print(s,flush=True); LOG.write(s+"\n"); LOG.flush()
def shot(pg,n): pg.screenshot(path=f"{C}/{n}.png")
def go(pg,h): pg.evaluate("h=>{location.hash=h}","#/"+h); pg.wait_for_timeout(500)
def lbl(pg,lab,val): pg.locator("#checkin-form").get_by_label(lab,exact=True).fill(val)
def tab_report(pg,tag):
    L("SEKME",tag,pg.evaluate("[...document.querySelectorAll('[role=tab],.tab')].map(e=>[e.textContent.trim(),Math.round(e.getBoundingClientRect().height),Math.round(e.getBoundingClientRect().width)])"))
def usage(pg):
    go(pg,"settings"); pg.wait_for_timeout(600)
    t=pg.locator("#set-usage").inner_text(); go(pg,"find"); return t
def step(n):
    def d(f):
        try: f(); L("ADIM-TAMAM",n)
        except Exception as e: L("ADIM-HATA",n,repr(e)[:400]); traceback.print_exc()
    return d
with sync_playwright() as p:
    b=p.chromium.launch()
    c=b.new_context(viewport={"width":360,"height":800},service_workers="block",locale="en-US",accept_downloads=True)
    c.add_init_script(STUB); pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
    pg.goto(B); pg.wait_for_selector("#panel > *",timeout=20000)
    @step("A kayit2")
    def _():
        for i,(ph,nm) in enumerate([("5551234567","Ayse Demir"),("5559876543","Bob Stone")]):
            go(pg,"checkin"); pg.reload(); pg.wait_for_selector("#checkin-form")
            for k,v in [("Phone",ph),("Name",nm),("Make and model","Galaxy S22"),("IMEI / serial number","35693803564380"+str(i)),("What's wrong (customer's words)","No power"),("Estimate","100.00")]: lbl(pg,k,v)
            pg.click("#ci-save"); pg.wait_for_selector("#ci-saved",timeout=8000); pg.wait_for_timeout(400)
        shot(pg,"A1-iki-kayit"); L("kullanim",usage(pg))
    @step("B pano sekmeleri 360")
    def _():
        go(pg,"board"); tab_report(pg,"en-360"); shot(pg,"B1-pano")
    @step("C kalem durum teslim fis")
    def _():
        go(pg,"pickup"); pg.wait_for_timeout(500); L("pickup-liste",pg.evaluate("[...document.querySelectorAll('#panel a, #panel button')].map(e=>(e.getAttribute('href')||e.id)+':'+e.textContent.trim().slice(0,30)).slice(0,12)"))
        go(pg,"board"); pg.evaluate("document.querySelector('#panel a[href^=\"#/pickup/\"]')?.click()"); pg.wait_for_timeout(700)
        L("is",pg.evaluate("location.hash"))
        pg.locator("#ln-name").fill("Battery"); pg.locator("#ln-form").get_by_label("Qty",exact=True).fill("1"); pg.locator("#ln-form").get_by_label("Price",exact=True).fill("100.00")
        pg.click("#ln-add"); pg.wait_for_timeout(800); L("toplam",pg.locator("#pk-totals").inner_text().replace("\n"," | "),"bakiye",pg.locator("#pk-balance").inner_text())
        shot(pg,"C1-kalem")
        # ekstra odeme -> bakiye 0 ve fazla
        pg.locator("#pay-form").get_by_label("Amount",exact=False).first.fill("100.00"); pg.click("#pay-add"); pg.wait_for_timeout(700)
        L("odeme-sonrasi-bakiye",pg.locator("#pk-balance").inner_text()); shot(pg,"C2-odeme")
        pg.locator("#pay-form").get_by_label("Amount",exact=False).first.fill("5.00"); pg.click("#pay-add"); pg.wait_for_timeout(700)
        L("fazla-odeme-bakiye",pg.locator("#pk-balance").inner_text()); shot(pg,"C3-fazla")
        pg.click("#pk-mark-ready"); pg.wait_for_timeout(900)
        L("butonlar",pg.evaluate("[...document.querySelectorAll('#pk-actions button')].map(e=>e.id)"))
        pg.locator("input[name=pk-tried]").first.check(); 
        for g in pg.evaluate("[...new Set([...document.querySelectorAll('#pk-tests input[type=radio]')].map(i=>i.name))]"): pg.locator(f"#pk-tests input[name='{g}']").first.check()
        pg.click("#pk-handover"); pg.wait_for_timeout(1000); shot(pg,"C4-teslim"); L("hata",pg.locator("#pk-error").inner_text() if pg.locator("#pk-error").count() else "-","pencere",pg.locator("dialog[open]").count())
        if pg.locator("dialog[open]").count(): shot(pg,"C5-onay"); L("onay-metni",pg.locator("dialog[open]").inner_text()[:200])
    @step("D fis")
    def _():
        if pg.locator("dialog[open]").count():
            # onay acikken baska pencere ac
            pg.evaluate("document.getElementById('top-blank-form')?.click()"); pg.wait_for_timeout(500)
            L("onay-ustu-bosform dialog",pg.locator("dialog").count(),"open",pg.locator("dialog[open]").count()); shot(pg,"D1-onay-ve-bosform")
            go(pg,"board"); L("rota dialog",pg.locator("dialog").count()); go(pg,"pickup"); L("geri dialog open",pg.locator("dialog[open]").count())
        shot(pg,"D2-sonuc")
        L("sonuc-butonlari",pg.evaluate("[...document.querySelectorAll('#pk-result button')].map(e=>e.id+':'+e.textContent.trim()+':'+Math.round(e.getBoundingClientRect().height))"))
    @step("E teslim fisi yazdir")
    def _():
        if "pickup/" not in pg.evaluate("location.hash"):
            pg.evaluate("document.querySelector('#panel a[href^=\"#/pickup/\"]')?.click()"); pg.wait_for_timeout(600)
        for bid in ("#pk-print-slip","#pk-print-invoice"):
            if pg.locator(bid).count():
                before=pg.evaluate("window.__prints"); pg.click(bid); pg.wait_for_timeout(800)
                txt=pg.evaluate("document.getElementById('print-root').innerText")
                L("FIS",bid,"yazdirma",before,"->",pg.evaluate("window.__prints"),"null-var:",bool(re.search(r"\bnull\b|undefined|NaN|-\$0\.00",txt)),"|",txt.replace("\n"," / ")[:600])
        shot(pg,"E1-fis")
    @step("F yedek sil geri")
    def _():
        before=usage(pg); L("once",before)
        go(pg,"settings")
        with pg.expect_download(timeout=15000) as dl: pg.click("#btn-backup")
        path=f"{C}/yedek.json"; dl.value.save_as(path); L("yedek",os.path.getsize(path))
        pg.click("#btn-delete-all"); pg.wait_for_selector("dialog[open]"); pg.locator("dialog[open] button").last.click(); pg.wait_for_timeout(1500)
        shot(pg,"F1-silindi"); L("silinince",usage(pg)); go(pg,"settings")
        with pg.expect_file_chooser(timeout=8000) as fc: pg.click("#btn-restore")
        fc.value.set_files(path); pg.wait_for_selector("dialog[open]",timeout=8000)
        cb=pg.locator("dialog[open] input[type=checkbox]")
        if cb.count(): cb.first.uncheck()
        pg.locator("dialog[open] button").last.click(); pg.wait_for_timeout(2000); shot(pg,"F2-geri")
        after=usage(pg); L("sonra",after,"AYNI" if after==before else "FARKLI")
        go(pg,"find"); pg.wait_for_timeout(300); L("find-metin",pg.locator("#panel").inner_text()[:200].replace("\n"," | "))
    @step("G cift aktarma")
    def _():
        go(pg,"settings")
        with pg.expect_file_chooser(timeout=8000) as fc: pg.click("#btn-restore")
        fc.value.set_files(f"{C}/yedek.json"); pg.wait_for_selector("dialog[open]"); pg.locator("dialog[open] button").last.click(); pg.wait_for_timeout(1500)
        L("ikinci-geri-yukleme",usage(pg))
    @step("H bozuk dosya")
    def _():
        open(f"{C}/bozuk.json","w").write("{not json"); go(pg,"settings")
        with pg.expect_file_chooser(timeout=8000) as fc: pg.click("#btn-restore")
        fc.value.set_files(f"{C}/bozuk.json"); pg.wait_for_timeout(1500); shot(pg,"H1-bozuk"); L("bozuk: dialog",pg.locator("dialog[open]").count(),"toast",pg.locator("#toast-region .toast").all_inner_texts(),"usage",usage(pg))
    L("sayfa-hatalari",errs[:3])
    for l in ["en","de","fr","es","zh","tr"]:
        pg.locator("#lang-select").select_option(l); pg.wait_for_timeout(500); go(pg,"board"); tab_report(pg,"veri-"+l); shot(pg,"T-"+l+"-board")
    c.close()
    # kisa ekran 360 sekme raporu 6 dil
    c=b.new_context(viewport={"width":360,"height":800},service_workers="block",locale="en-US"); c.add_init_script(STUB); pg=c.new_page(); pg.goto(B); pg.wait_for_selector("#panel > *")
    for l in ["en","de","fr","es","zh","tr"]:
        pg.locator("#lang-select").select_option(l); pg.wait_for_timeout(500); go(pg,"board"); tab_report(pg,l)
        L("TEXT-"+l, pg.evaluate("document.body.innerText.slice(0,260)").replace("\n"," | "))
    b.close()
L("SONUC: BITTI")
