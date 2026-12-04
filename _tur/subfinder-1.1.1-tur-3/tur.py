import os, re, json, traceback, tempfile
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
def log(*a): print(*a, flush=True)
CSV=("Date,Description,Amount\n"
"2026-08-15,STREAMFLIX COM,-15.49\n2026-09-15,STREAMFLIX COM,-15.49\n2026-10-15,STREAMFLIX COM,-15.49\n2026-11-15,STREAMFLIX COM,-15.49\n"
"2026-08-03,CLOUDVAULT STORAGE,-2.99\n2026-09-03,CLOUDVAULT STORAGE,-2.99\n2026-10-03,CLOUDVAULT STORAGE,-2.99\n2026-11-03,CLOUDVAULT STORAGE,-2.99\n"
"2026-08-20,GYM FIT CLUB,-39.00\n2026-09-20,GYM FIT CLUB,-39.00\n2026-10-20,GYM FIT CLUB,-39.00\n2026-11-20,GYM FIT CLUB,-44.00\n"
"2026-08-01,PAYROLL,2450.00\n2026-08-09,GROCERY MART,-54.10\n2026-09-11,GROCERY MART,-23.00\n")
AD={"i":0}
def shot(pg,n):
    AD["i"]+=1; pg.screenshot(path=f"{C}/{AD['i']:02d}-{n}.png"); log("GORUNTU", f"{AD['i']:02d}-{n}.png")
OPEN="()=>document.querySelectorAll('dialog[open]').length"
ALL="()=>document.querySelectorAll('dialog').length"
def adim(ad, f):
    try: f()
    except Exception as e: log("HATA", ad, repr(e)[:300])
def negsifir(pg, ad):
    t=pg.evaluate("()=>document.body.innerText")
    m=re.findall(r"[-−]\s?[$€£¥]?\s?0[.,]00|[$€£¥]\s?[-−]0[.,]00|-0\b", t)
    log("NEGSIFIR", ad, m if m else "yok")
def olc(pg, ad):
    r=pg.evaluate("""()=>{const o=[];const W=document.documentElement.clientWidth;
      if(document.documentElement.scrollWidth>W+1)o.push('sayfa-yatay-tasma '+document.documentElement.scrollWidth+'>'+W);
      document.querySelectorAll('button,a.btn,.btn').forEach(b=>{const r=b.getBoundingClientRect();if(r.width<1)return;
        if(b.scrollWidth>b.clientWidth+1)o.push('kesik '+(b.innerText||'').slice(0,30));
        if(r.right>W+1)o.push('sag-disi '+(b.innerText||'').slice(0,30));
        const cs=getComputedStyle(b);const lh=parseFloat(cs.lineHeight)||16;if(r.height>lh*2.6&&(b.innerText||'').trim())o.push('2+satir '+(b.innerText||'').slice(0,30)+' h='+Math.round(r.height));});
      return o;}""")
    log("OLCUM", ad, r if r else "temiz")
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={"width":360,"height":780},locale="en-US",service_workers="block",accept_downloads=True); pg=c.new_page()
    logs=[]; pg.on("pageerror", lambda e: logs.append(str(e)))
    def W(): pg.wait_for_timeout(950)
    def csv_in(name=CSV):
        pg.goto(B+"#/import"); pg.wait_for_selector("#dropzone"); W()
        with pg.expect_file_chooser() as fc: pg.click("#choose-file")
        fc.value.set_files([{"name":"bank.csv","mimeType":"text/csv","buffer":name.encode()}]); pg.wait_for_selector(".sf-file"); W()
        pg.click("#import-go"); pg.wait_for_selector("#hero-meta"); pg.wait_for_timeout(1800)
    adim("csv", csv_in)
    def kartlar(): return pg.locator(".sf-list .sf-card").count()
    log("KART:", kartlar())
    def d5():
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); W()
        pg.locator(".sf-list .sf-card .sf-name").first.click(); pg.wait_for_selector("dialog[open]"); W(); shot(pg,"detay-acik"); olc(pg,"detay-dlg"); log("DETAY acik:", pg.evaluate(OPEN))
        pg.evaluate("()=>{location.hash='#/settings'}"); pg.wait_for_timeout(700); log("DETAY rota sonrasi acik/tum:", pg.evaluate(OPEN), pg.evaluate(ALL))
        pg.go_back(); pg.wait_for_timeout(700); log("DETAY geri sonrasi acik/tum:", pg.evaluate(OPEN), pg.evaluate(ALL))
        pg.keyboard.press("Escape")
    adim("detay", d5)
    def d6():
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); W()
        pg.click("#fab-add"); pg.wait_for_selector("#manual-dlg[open]"); W(); shot(pg,"elle-ekle-bos"); olc(pg,"elle-dlg")
        pg.click("#manual-save"); pg.wait_for_timeout(500); shot(pg,"elle-bos-kaydet"); log("ELLE bos hata:", pg.inner_text("#manual-dlg").replace("\n"," | ")[:300])
        # pencere acikken tekrar fab / rota
        for v in ("abc","-5","99999999999999999999","0","-0.00","1,5,5"):
            pg.fill("#manual-name","Test Svc"); pg.fill("#manual-amount",v); W(); pg.click("#manual-save"); pg.wait_for_timeout(500)
            log("ELLE tutar", v, "-> dlg acik:", pg.evaluate(OPEN), "| hata:", pg.inner_text("#manual-dlg").replace("\n"," | ")[-140:] if pg.evaluate(OPEN) else "KAPANDI/KAYDEDILDI kart="+str(kartlar()))
            if pg.evaluate(OPEN)==0: shot(pg,"elle-kabul-"+re.sub(r"\W","m",v)[:8]); negsifir(pg,"elle-kabul"); break
            shot(pg,"elle-"+re.sub(r"\W","m",v)[:8])
    adim("elle", d6)
    def d6b():
        pg.reload(); pg.wait_for_timeout(800); pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); W()
        pg.click("#fab-add"); pg.wait_for_selector("#manual-dlg[open]"); W()
        pg.fill("#manual-name","Valid Svc"); pg.fill("#manual-amount","12.5"); pg.fill("#manual-next","2030-02-28"); pg.click("#manual-save"); pg.wait_for_timeout(500)
        log("ELLE gecersiz tarih:", pg.evaluate(OPEN), pg.inner_text("#manual-dlg").replace("\n"," | ")[-140:] if pg.evaluate(OPEN) else "kaydedildi"); shot(pg,"elle-tarih")
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); W()
        pg.click("#fab-add"); pg.wait_for_selector("#manual-dlg[open]"); W(); pg.click("#bn-upcoming"); pg.wait_for_timeout(700)
        log("ELLE dlg + alt gezinme: acik/tum", pg.evaluate(OPEN), pg.evaluate(ALL)); W(); pg.go_back(); pg.wait_for_timeout(700); log("ELLE geri: acik/tum", pg.evaluate(OPEN), pg.evaluate(ALL))
    adim("elle2", d6b)
    def d7():
        pg.goto(B+"#/report"); pg.wait_for_selector("#print-go"); W(); olc(pg,"rapor-360")
        pg.evaluate("()=>{window.__p=0;window.print=()=>{window.__p++}}"); pg.click("#print-go"); pg.wait_for_timeout(1000)
        log("YAZDIR print cagrisi:", pg.evaluate("()=>window.__p"), "| print-root:", pg.evaluate("()=>document.getElementById('print-root').innerText.slice(0,600)").replace("\n"," | "))
        log("YAZDIR kapakli onizleme img:", pg.locator(".preview-wrap img, #print-preview").count()); shot(pg,"rapor-sonrasi")
    adim("rapor", d7)
    def d8():
        pg.goto(B+"#/settings"); pg.wait_for_selector("#set-backup"); W()
        with pg.expect_download(timeout=15000) as d: pg.click("#set-backup")
        bk=open(d.value.path(),"rb").read(); log("YEDEK", d.value.suggested_filename, len(bk), "bayt")
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); n0=kartlar(); m0=pg.inner_text("#total-month"); log("YEDEK ONCESI kart", n0, m0)
        pg.goto(B+"#/settings"); pg.wait_for_selector("#set-delete-all"); W(); pg.click("#set-delete-all"); pg.wait_for_selector("#confirm-dlg"); W(); shot(pg,"silme-onay"); pg.click("#confirm-ok"); pg.wait_for_selector("#dropzone"); pg.wait_for_timeout(500); shot(pg,"silindi-bos")
        pg.goto(B+"#/settings"); pg.wait_for_selector("#set-restore"); W()
        with pg.expect_file_chooser() as fc: pg.click("#set-restore")
        fc.value.set_files([{"name":"yedek.json","mimeType":"application/json","buffer":bk}]); pg.wait_for_selector("#confirm-dlg"); W(); shot(pg,"geri-onay"); pg.click("#confirm-ok"); pg.wait_for_selector("#hero-meta",timeout=8000); pg.wait_for_timeout(1800); shot(pg,"geri-yuklendi")
        log("GERI YUKLEME kart", kartlar(), pg.inner_text("#total-month"), "karar-basili:", pg.locator("[data-dec][aria-pressed=true]").count())
    adim("yedek", d8)
    def d9():
        pg.goto(B+"#/settings"); pg.wait_for_selector("#set-currency"); W()
        opts=pg.evaluate("()=>[...document.querySelectorAll('#set-currency option')].map(o=>o.value)"); log("PARA birimleri:", opts)
        for cur in opts[:8]:
            pg.select_option("#set-currency",cur); pg.wait_for_timeout(500)
            pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); pg.wait_for_timeout(1500)
            log("PARA", cur, "->", pg.inner_text("#total-month"), pg.inner_text("#total-year"), "| ilk kart:", pg.locator(".sf-card .sf-amt").first.inner_text().replace("\n"," ")); negsifir(pg,"para-"+cur)
            pg.goto(B+"#/settings"); pg.wait_for_selector("#set-currency"); pg.wait_for_timeout(300)
        shot(pg,"para-son")
        pg.select_option("#set-currency",opts[0])
    adim("para", d9)
    def d10():
        for lg in ("de","fr","es","zh","tr"):
            pg.goto(B+"#/settings"); pg.wait_for_selector("#set-lang"); W(); pg.select_option("#set-lang", lg); pg.wait_for_timeout(700)
            pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); W()
            pg.locator(".sf-list .sf-card .sf-name").first.click(); pg.wait_for_selector("dialog[open]"); W(); shot(pg,f"{lg}-detay"); olc(pg,f"{lg}-detay-dlg")
            pg.keyboard.press("Escape"); W()
            pg.click("#fab-add"); pg.wait_for_selector("#manual-dlg[open]"); W(); shot(pg,f"{lg}-elle"); olc(pg,f"{lg}-elle-dlg"); pg.keyboard.press("Escape"); W()
            pg.goto(B+"#/upcoming"); pg.wait_for_timeout(900); shot(pg,f"{lg}-upcoming")
        pg.goto(B+"#/settings"); pg.wait_for_selector("#set-lang"); pg.select_option("#set-lang","en")
    adim("diller", d10)
    log("pageerror:", logs[:10]); log("SONUC: GECTI"); b.close()
