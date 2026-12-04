import os, re, json, traceback
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
LANGS=["en","de","fr","es","zh","tr"]
STUB="window.__prints=0; window.print=()=>{window.__prints+=1;};"
BAD=re.compile(r"-\$0\.00|\bnull\b|\bundefined\b|\bNaN\b|\[object Object\]")
MEAS="""()=>{const o={};o.sw=document.documentElement.scrollWidth;o.cw=document.documentElement.clientWidth;
o.dlg=document.querySelectorAll('dialog').length;o.dlgOpen=document.querySelectorAll('dialog[open]').length;
o.tall=[...document.querySelectorAll('button,a.btn,.tab,[role=tab]')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>48.5}).map(e=>[(e.id||e.className||'').toString().slice(0,20),e.textContent.trim().slice(0,40),Math.round(e.getBoundingClientRect().height)]);
o.clip=[...document.querySelectorAll('button,a.btn')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>document.documentElement.clientWidth+1||e.scrollWidth>e.clientWidth+1)}).map(e=>[e.id,e.textContent.trim().slice(0,40)]);
const t=document.body.innerText;o.bad=(t.match(/-\\$0\\.00|\\bnull\\b|\\bundefined\\b|\\bNaN\\b|\\[object Object\\]/g)||[]);o.toast=document.querySelectorAll('#toast-region .toast').length;return o}"""
log=open(f"{C}/tur-log.txt","w")
def L(*a):
    s=" ".join(str(x) for x in a); print(s,flush=True); log.write(s+"\n"); log.flush()
def step(name):
    def d(f):
        try: f(); L("ADIM-TAMAM",name)
        except Exception as e: L("ADIM-HATA",name,repr(e)[:300]); traceback.print_exc()
    return d
def meas(pg,tag):
    m=pg.evaluate(MEAS); flag=[]
    if m["sw"]>m["cw"]: flag.append("YATAY-TASMA")
    if m["tall"]: flag.append("UZUN-DUGME")
    if m["clip"]: flag.append("KESIK")
    if m["bad"]: flag.append("KOTU-METIN")
    L("OLC",tag,json.dumps(m,ensure_ascii=False),"BULGU:"+",".join(flag) if flag else "temiz")
    return m
def shot(pg,name): pg.screenshot(path=f"{C}/{name}.png",full_page=False)
def lbl(pg,lab,val):
    pg.locator("#checkin-form").get_by_label(lab,exact=True).fill(val)
def go(pg,h): pg.evaluate("h=>{location.hash=h}","#/"+h); pg.wait_for_timeout(500)
def lang(pg,l):
    pg.locator("#lang-select").select_option(l); pg.wait_for_timeout(600)
with sync_playwright() as p:
    b=p.chromium.launch()
    def ctx(w,h=800):
        c=b.new_context(viewport={"width":w,"height":h},service_workers="block",locale="en-US",accept_downloads=True)
        c.add_init_script(STUB); pg=c.new_page(); errs=[]
        pg.on("pageerror",lambda e:errs.append(str(e))); pg.goto(B); pg.wait_for_selector("#panel > *",timeout=20000); return c,pg,errs
    c,pg,errs=ctx(360)
    @step("1-bos-baslangic")
    def _():
        pg.wait_for_timeout(800); shot(pg,"01-bos-en"); meas(pg,"bos-board")
        go(pg,"find"); meas(pg,"bos-find"); go(pg,"pickup"); shot(pg,"02-bos-pickup"); meas(pg,"bos-pickup")
        L("bantlar", pg.evaluate("[...document.querySelectorAll('.banner,#backup-strip,[role=status]')].map(e=>e.textContent.trim().slice(0,80))"))
    @step("2-gecersiz-girdi")
    def _():
        go(pg,"checkin")
        lbl(pg,"Phone","abc"); lbl(pg,"Name",""); lbl(pg,"Estimate","abc"); lbl(pg,"Deposit received","-5"); lbl(pg,"Diagnosis fee","99999999999999")
        pg.click("#ci-save"); pg.wait_for_timeout(700); shot(pg,"03-gecersiz-checkin"); meas(pg,"gecersiz")
        L("hatalar",pg.evaluate("[...document.querySelectorAll('.field-error')].map(e=>e.textContent.trim()).filter(x=>x)"))
        lbl(pg,"Deposit received","-0"); lbl(pg,"Estimate","-0.00"); pg.click("#ci-save"); pg.wait_for_timeout(500); meas(pg,"eksi-sifir")
    @step("3-teslim-al")
    def _():
        go(pg,"checkin"); pg.reload(); pg.wait_for_selector("#checkin-form")
        for k,v in [("Phone","5551234567"),("Name","Ayse Demir"),("Make and model","iPhone 13"),("IMEI / serial number","356938035643809"),("What's wrong (customer's words)","Cracked screen"),("Estimate","150.00"),("Diagnosis fee","10.00"),("Deposit received","20.25")]: lbl(pg,k,v)
        shot(pg,"04-checkin-dolu"); pg.click("#ci-save"); pg.wait_for_selector("#ci-saved",timeout=8000); pg.wait_for_timeout(500); shot(pg,"05-kaydedildi"); meas(pg,"kaydedildi")
        pg.click("#ci-print"); pg.wait_for_timeout(600); L("yazdir-sayisi",pg.evaluate("window.__prints"),"print-root:",pg.evaluate("document.getElementById('print-root').innerText.slice(0,400)"))
        L("FIS-NULL-KONTROL",bool(BAD.search(pg.evaluate("document.getElementById('print-root').innerText"))))
    @step("4-pano-kalem-durum-teslim")
    def _():
        go(pg,"board"); pg.wait_for_timeout(500); shot(pg,"06-pano"); meas(pg,"pano")
        pg.evaluate("document.querySelector('#panel a[href^=\"#/pickup/\"], #panel a[href^=\"#/job/\"]')?.click()"); pg.wait_for_timeout(700)
        L("hash",pg.evaluate("location.hash")); shot(pg,"07-pickup-detay"); meas(pg,"pickup-detay")
        pg.locator("#ln-kind").select_option(index=1) if pg.locator("#ln-kind option").count()>1 else None
        pg.locator("#ln-name").fill("Screen part"); pg.locator("#ln-form").get_by_label("Qty",exact=True).fill("1"); pg.locator("#ln-form").get_by_label("Price",exact=True).fill("120.50")
        pg.click("#ln-add"); pg.wait_for_timeout(800); shot(pg,"08-kalem-eklendi"); meas(pg,"kalem")
        # gecersiz kalem
        pg.locator("#ln-name").fill("X"); pg.locator("#ln-form").get_by_label("Price",exact=True).fill("-3"); pg.click("#ln-add"); pg.wait_for_timeout(500); meas(pg,"kalem-eksi")
        pg.locator("#ln-form").get_by_label("Price",exact=True).fill("abc"); pg.click("#ln-add"); pg.wait_for_timeout(500); shot(pg,"09-kalem-gecersiz")
        # durum degistir
        go(pg,"board"); sel=pg.locator("article.job-card select").first
        L("durum-secenekleri",sel.evaluate("s=>[...s.options].map(o=>o.textContent)"))
        sel.select_option(index=sel.evaluate("s=>Math.min(s.options.length-1,s.selectedIndex+1)")); pg.wait_for_timeout(800); shot(pg,"10-durum-degisti"); meas(pg,"durum")
        # tum durumlar -> hazir
        pg.evaluate("document.querySelector('#panel a[href^=\"#/pickup/\"], #panel a[href^=\"#/job/\"]')?.click()"); pg.wait_for_timeout(600)
        if pg.locator("#pk-mark-ready").count(): pg.click("#pk-mark-ready"); pg.wait_for_timeout(800)
        L("pk-butonlari",pg.evaluate("[...document.querySelectorAll('#pk-actions button')].map(e=>e.id)"))
        shot(pg,"11-hazir"); meas(pg,"hazir")
        if pg.locator("#pk-handover").count():
            pg.click("#pk-handover"); pg.wait_for_timeout(800); shot(pg,"12-onay-ya-da-sonuc"); meas(pg,"handover-sonrasi")
            L("acik-pencere",pg.locator("dialog[open]").count())
    @step("5-pencere-onay")
    def _():
        d=pg.locator("dialog[open]")
        if d.count():
            L("onay-pencere-metni",d.first.inner_text()[:200]); shot(pg,"13-onay-acik")
            pg.evaluate("document.getElementById('top-blank-form')?.click()"); pg.wait_for_timeout(500)
            L("onay-acikken-bos-form: dialog",pg.locator("dialog").count(),"open",pg.locator("dialog[open]").count()); shot(pg,"14-onay-uzeri-bosform")
            go(pg,"board"); L("rota-sonrasi dialog",pg.locator("dialog").count()); go(pg,"pickup"); L("geri-donunce",pg.locator("dialog[open]").count())
        # bos form + Esc
        pg.click("#top-blank-form"); pg.wait_for_selector("dialog[open]"); shot(pg,"15-bos-form-pencere"); meas(pg,"bosform-acik")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500); L("esc-sonrasi dialog",pg.locator("dialog").count())
        # bos form + rota
        pg.click("#top-blank-form"); pg.wait_for_selector("dialog[open]"); go(pg,"settings"); L("bosform-rota dialog",pg.locator("dialog").count(), "yazdirma",pg.evaluate("window.__prints"))
        # bos form + dil degisimi
        pg.click("#top-blank-form"); pg.wait_for_selector("dialog[open]"); lang(pg,"de"); L("dil-degisimi dialog",pg.locator("dialog").count()); shot(pg,"16-dil-degisimi-pencere"); lang(pg,"en")
        # ayarlar onay + dil
        go(pg,"settings"); pg.click("#btn-reset-defaults"); pg.wait_for_selector("dialog[open]"); shot(pg,"17-ayar-onay"); lang(pg,"fr"); L("onay-dil dialog",pg.locator("dialog").count(), pg.locator("dialog[open]").count()); shot(pg,"18-onay-dil-fr")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300); lang(pg,"en")
    @step("6-yedek-sil-geri")
    def _():
        go(pg,"settings"); pg.wait_for_timeout(500)
        def cnt(): 
            go(pg,"board"); n=pg.locator("article.job-card").count(); return n
        before=cnt(); go(pg,"settings")
        with pg.expect_download(timeout=15000) as dl: pg.click("#btn-backup")
        path=f"{C}/yedek.json"; dl.value.save_as(path); L("yedek-boyut",os.path.getsize(path),"kartlar-once",before)
        pg.click("#btn-delete-all"); pg.wait_for_selector("dialog[open]"); shot(pg,"19-hepsini-sil-onay"); L("sil-pencere",pg.locator("dialog[open]").inner_text()[:300])
        btns=pg.locator("dialog[open] button"); L("sil-dugmeleri",btns.evaluate_all("e=>e.map(x=>x.textContent.trim())"))
        inp=pg.locator("dialog[open] input")
        if inp.count(): inp.first.fill("DELETE" if False else inp.first.get_attribute("placeholder") or "")
        btns.last.click(); pg.wait_for_timeout(1200); shot(pg,"20-silindi"); L("silindikten-sonra",cnt())
        go(pg,"settings")
        with pg.expect_file_chooser(timeout=8000) as fc: pg.click("#btn-restore")
        fc.value.set_files(path); pg.wait_for_timeout(1500); shot(pg,"21-geri-yukleme")
        L("restore-dialog",pg.locator("dialog[open]").count())
        if pg.locator("dialog[open]").count(): pg.locator("dialog[open] button").last.click(); pg.wait_for_timeout(1200)
        L("geri-yuklendikten-sonra",cnt(),"onceki",before); shot(pg,"22-geri-yuklendi")
    L("sayfa-hatalari",errs[:3]); c.close()
    # 6 dil x genislik
    for w in (360,768,1280):
        c,pg,errs=ctx(w,900)
        try:
            go(pg,"checkin")
            for k,v in [("Phone","5551234567"),("Name","Ayse Demir"),("Make and model","iPhone 13"),("IMEI / serial number","356938035643809"),("What's wrong (customer's words)","Cracked screen"),("Estimate","150.00"),("Deposit received","20.25")]: lbl(pg,k,v)
            pg.click("#ci-save"); pg.wait_for_selector("#ci-saved",timeout=8000)
            go(pg,"board"); pg.evaluate("document.querySelector('#panel a[href^=\"#/pickup/\"], #panel a[href^=\"#/job/\"]')?.click()"); pg.wait_for_timeout(500)
            jh=pg.evaluate("location.hash")
        except Exception as e: L("HAZIRLIK-HATA",w,repr(e)[:200]); jh="#/pickup"
        for l in LANGS:
            lang(pg,l)
            for s in ("board","find","checkin",jh[2:],"settings"):
                go(pg,s); m=meas(pg,f"{l}-{w}-{s[:14]}")
                if w==360 and s in ("board","checkin","settings") or (w==360 and s.startswith("pickup/")) : shot(pg,f"L-{l}-{w}-{s.split('/')[0]}")
            pg.click("#top-blank-form"); pg.wait_for_selector("dialog[open]"); meas(pg,f"{l}-{w}-bosform")
            if w==360: shot(pg,f"L-{l}-{w}-bosform")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
            go(pg,"settings"); pg.click("#btn-delete-all"); pg.wait_for_selector("dialog[open]"); meas(pg,f"{l}-{w}-silonay")
            if w==360: shot(pg,f"L-{l}-{w}-silonay")
            pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        L("sayfa-hatalari",w,errs[:3]); c.close()
    b.close()
L("SONUC: BITTI")
