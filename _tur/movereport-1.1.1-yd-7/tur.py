import os, time, json, base64
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
SHIFT = "(()=>{const D=Date,off=%d;class X extends D{constructor(...a){if(a.length)super(...a);else super(D.now()+off)} static now(){return D.now()+off}};globalThis.Date=X})()"
PH = """async () => { const db = await new Promise((res, rej) => { const r = indexedDB.open('unverco-move-report-photos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
 const n = (s) => new Promise((res, rej) => { const q = db.transaction([s]).objectStore(s).count(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
 const o = { meta: await n('meta'), full: await n('full') }; db.close(); return o; }"""
JPG = """(seed) => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d');
 g.fillStyle = 'hsl(' + (seed*70) + ',60%,50%)'; g.fillRect(0,0,640,480); g.fillStyle='#fff'; g.fillRect(40+seed*20,40,200,120); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; }"""
res=[]
def R(n, ok, d=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+(("  ["+str(d)+"]") if d else ""), flush=True)
def mk(b, w=360, loc="en-US"):
    c=b.new_context(viewport={"width":w,"height":780},locale=loc,service_workers="block",accept_downloads=True)
    pg=c.new_page(); logs=[]
    pg.on("pageerror", lambda e: logs.append(str(e)))
    last=[0.0]; orig=pg.click
    def click(sel, **kw):
        g=time.time()-last[0]
        if g<0.9: time.sleep(0.9-g)
        orig(sel, **kw); last[0]=time.time()
    pg.click=click; pg._logs=logs
    return c,pg
def shot(pg,n): pg.screenshot(path=f"{C}/{n}.png")
def ph(pg): return pg.evaluate(PH)
def img(pg, seed): return {"name":f"p{seed}.jpg","mimeType":"image/jpeg","buffer":base64.b64decode(pg.evaluate(JPG, seed))}
def ndlg(pg): return pg.evaluate("()=>document.querySelectorAll('dialog[open]').length")

with sync_playwright() as p:
    b=p.chromium.launch()
    # ===== B) GERCEK kullanici raporu + kullanici fotograflari =====
    c,pg=mk(b); logs=pg._logs
    pg.goto(B); pg.wait_for_selector("#add-property"); shot(pg,"B01-bos")
    pg.click("#add-property"); pg.fill("#prop-name","Test Flat"); pg.fill("#prop-address","1 Example Road"); pg.fill("#prop-unit","3C"); pg.click("#prop-save"); pg.wait_for_selector(".propcard")
    pg.click(".propcard footer .btn.primary"); pg.wait_for_selector("#report-dlg"); pg.fill("#rep-tenant","Sam Tenant"); pg.fill("#rep-landlord","Lee Landlord"); pg.click("#rep-create"); pg.wait_for_selector("#report-head")
    pg.click(".roomcard:has-text('Kitchen')"); pg.wait_for_selector("#items .item"); pg.wait_for_timeout(200)
    items=pg.locator("#items .item")
    items.nth(0).locator(".st-good").click()
    # madde 3: damaged -> not -> 1.2sn -> yenile
    it1=items.nth(1); it1.locator(".st-damaged").click(); it1.locator("textarea").fill("burn mark near stove"); 
    pg.wait_for_timeout(1200)
    for k,i in enumerate((1,2)):
        it=items.nth(i); before=it.locator(".thumbs .thumb").count()
        it.locator("input[data-kind=library]").set_input_files(img(pg,k+1))
        for _ in range(100):
            if it.locator(".thumbs .thumb").count()>before: break
            pg.wait_for_timeout(100)
    it1.locator("textarea").blur(); pg.wait_for_timeout(600)
    shot(pg,"B02-oda-foto")
    prog=pg.inner_text("#room-progress")
    pg.reload(); pg.wait_for_selector("#items .item"); pg.wait_for_timeout(500)
    it1=pg.locator("#items .item").nth(1)
    R("madde3 durum damaged kaldi", it1.locator(".st-damaged").get_attribute("aria-pressed")=="true")
    R("madde3 not duruyor", it1.locator("textarea").input_value()=="burn mark near stove")
    R("madde3 ilerleme artti (2 kalem)", "2" in pg.inner_text("#room-progress").split("of")[0], pg.inner_text("#room-progress"))
    R("kullanici foto kaydi: 2 foto", ph(pg)["meta"]==2, str(ph(pg)))
    shot(pg,"B03-yenileme-sonrasi")
    # madde 4: goruntuleyici + sil onayi
    it1.locator(".thumb").first.click(); pg.wait_for_selector("#photo-big"); pg.wait_for_timeout(400)
    shot(pg,"B04-goruntuleyici")
    pg.click("#photo-delete"); pg.wait_for_selector("#confirm-ok"); pg.wait_for_timeout(300)
    R("madde4 foto silme onayinda tek pencere", ndlg(pg)==1, ndlg(pg)); shot(pg,"B05-silme-onay")
    pg.click("#confirm-cancel"); pg.wait_for_timeout(500)
    R("madde4 vazgecince goruntuleyici geri (#photo-big var, 1 pencere)", pg.locator("#photo-big").count()==1 and ndlg(pg)==1, f"{pg.locator('#photo-big').count()} {ndlg(pg)}")
    shot(pg,"B06-vazgec-sonrasi")
    pg.click("#photo-close"); pg.wait_for_timeout(300)
    R("kapat sonrasi 0 pencere, foto 2 hala", ndlg(pg)==0 and ph(pg)["meta"]==2)
    # YETIM SUPURME: gercek rapora bagli foto
    for label,off in (("hemen",0),("+11 dk",11*60*1000),("+2 saat",2*3600*1000),("+60 gun",60*86400*1000)):
        c.add_init_script(SHIFT % off)
        pg.goto(B+"#/home"); pg.reload(); pg.wait_for_selector("#screen h1"); pg.wait_for_timeout(1800)
        n=ph(pg); R(f"SUPURME kullanici raporuna bagli 2 foto {label} yenilemeden sonra duruyor", n["meta"]==2 and n["full"]==2, str(n))
    # rapor ekraninda foto gorunuyor mu
    pg.goto(B+"#/home"); pg.wait_for_selector(".propcard"); 
    pg.click(".propcard .rr, .propcard .reportrow, .propcard a[href*='report']") if False else None
    pg.evaluate("()=>{const a=document.querySelector('a[href*=\"#/report\"]'); if(a) location.hash=a.getAttribute('href').replace(/^.*#/,'#')}"); pg.wait_for_timeout(600)
    pg.click(".roomcard:has-text('Kitchen')"); pg.wait_for_selector("#items .item"); pg.wait_for_timeout(1200)
    cnt=pg.locator("#items .item .thumbs .thumb").count()
    R("+60 gun sonra kutuphane kucuk resimleri hala 2 kalemde gorunuyor", cnt==2, cnt)
    imgs_ok=pg.evaluate("()=>[...document.querySelectorAll('#items .thumb img')].map(i=>i.naturalWidth>0)")
    R("kucuk resimler yuklendi (naturalWidth>0)", len(imgs_ok)==2 and all(imgs_ok), str(imgs_ok)); shot(pg,"B07-60gun-sonra")
    # yedek -> sil -> geri yukle
    pg.goto(B+"#/settings"); pg.wait_for_selector("#backup-export")
    with pg.expect_download() as d: pg.click("#backup-export")
    bp="/tmp/yedek.json"; d.value.save_as(bp); doc=json.load(open(bp)); R("yedek foto sayisi 2", len(doc["photos"])==2, len(doc["photos"]))
    pg.click("#delete-all"); pg.click("#confirm-ok"); pg.wait_for_selector("#add-property"); R("silince foto 0", ph(pg)["meta"]==0, str(ph(pg)))
    pg.goto(B+"#/settings"); pg.wait_for_selector("#backup-import")
    with pg.expect_file_chooser() as fc: pg.click("#backup-import")
    fc.value.set_files(bp); pg.wait_for_timeout(1500); shot(pg,"B08-geri-yukle-onay"); print("dlg", ndlg(pg), pg.inner_text("dialog[open]")[:200] if ndlg(pg) else "")
    if ndlg(pg): pg.click("#confirm-ok"); pg.wait_for_timeout(2500)
    print("TOAST", [t.inner_text() for t in pg.locator(".toast").all()]); shot(pg,"B09-restore-sonrasi")
    pg.goto(B+"#/home"); pg.wait_for_timeout(1000)
    n=ph(pg); R("geri yukleme sonrasi 2 foto (ayni sayi)", n["meta"]==2, str(n))
    # restore sonrasi +2 saat yenile: referansli 2 foto kalir, yetim (eski) silinir
    c.add_init_script(SHIFT % (2*3600*1000)); pg.goto(B+"#/home"); pg.reload(); pg.wait_for_timeout(1800)
    n=ph(pg); R("geri yukleme +2 saat sonra hicbir kullanici fotosu silinmedi (2)", n["meta"]==2, str(n))
    R("sayfa hatasi yok", not logs, logs); c.close()

    c.close(); b.close()
print('SONUC:', sum(res), 'gecti /', len(res)-sum(res), 'kaldi'); print('SONUC: GECTI' if all(res) else 'SONUC: KALDI')
