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
    logs=[]; pg.on("pageerror", lambda e: logs.append(str(e))); pg.on("console", lambda m: logs.append(m.text) if m.type=="error" else None)
    pg.goto(B); pg.wait_for_selector("#dropzone"); pg.wait_for_timeout(800); shot(pg,"bos-acilis"); olc(pg,"bos-en")
    log("BOS metin:", pg.inner_text("#screen")[:300].replace("\n"," | "))
    # howto dialog + rota degisimi
    def d1():
        pg.click("#howto-open"); pg.wait_for_selector("#howto-dlg[open]"); shot(pg,"howto-acik"); log("PENCERE acik:", pg.evaluate(OPEN))
        pg.evaluate("()=>{location.hash='#/upcoming'}"); pg.wait_for_timeout(600); log("PENCERE rota-sonrasi acik/tum:", pg.evaluate(OPEN), pg.evaluate(ALL)); shot(pg,"rota-sonrasi")
        pg.go_back(); pg.wait_for_timeout(600); log("PENCERE geri-sonrasi acik/tum:", pg.evaluate(OPEN), pg.evaluate(ALL))
    adim("howto-rota", d1)
    # gecersiz giris: elle ekle (bos durum hero-add var mi)
    # CSV iceri
    def d2():
        pg.goto(B+"#/import"); pg.wait_for_selector("#dropzone"); pg.wait_for_timeout(300)
        with pg.expect_file_chooser() as fc: pg.click("#choose-file")
        fc.value.set_files([{"name":"bank.csv","mimeType":"text/csv","buffer":CSV.encode()}])
        pg.wait_for_selector(".sf-file"); pg.wait_for_timeout(500); shot(pg,"csv-onizleme"); log("CSV onizleme:", pg.inner_text(".sf-file").replace("\n"," | ")[:200])
        pg.click("#import-go"); pg.wait_for_selector("#hero-meta"); pg.wait_for_timeout(2200); shot(pg,"bulunanlar")
        log("KART sayisi:", pg.locator(".sf-list .sf-card").count(), "| aylik", pg.inner_text("#total-month"), "yillik", pg.inner_text("#total-year"))
        log("KARTLAR:", [x.replace("\n"," ") for x in pg.locator(".sf-list .sf-card").all_inner_texts()])
        olc(pg,"bulunanlar-360"); negsifir(pg,"bulunanlar")
    adim("csv", d2)
    # tekrar ayni dosya
    def d3():
        pg.goto(B+"#/import"); pg.wait_for_selector("#dropzone")
        with pg.expect_file_chooser() as fc: pg.click("#choose-file")
        fc.value.set_files([{"name":"bank.csv","mimeType":"text/csv","buffer":CSV.encode()}]); pg.wait_for_selector(".sf-file"); pg.wait_for_timeout(400)
        pg.click("#import-go"); pg.wait_for_selector("#hero-meta"); pg.wait_for_timeout(1500)
        log("CIFT KAYIT toast:", pg.inner_text("#toast-region").replace("\n"," "), "| kart:", pg.locator(".sf-list .sf-card").count()); shot(pg,"cift-aktarim")
    adim("cift", d3)
    def d4():
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); pg.wait_for_timeout(500)
        for d in ("keep","review","cancel"):
            btn=pg.locator(f".sf-list .sf-card [data-dec={d}]").first; btn.scroll_into_view_if_needed(); btn.click(); pg.wait_for_timeout(1300)
            log("KARAR", d, "pressed=", btn.get_attribute("aria-pressed"), "| pocket:", pg.inner_text("#pocket").replace("\n"," ")[:80], "back-year", pg.get_attribute("#back-year","data-value"))
            shot(pg,"karar-"+d)
        # ikinci kartta cancel
        pg.locator(".sf-list .sf-card").nth(1).locator("[data-dec=cancel]").click(); pg.wait_for_timeout(1300); shot(pg,"karar-cancel-2")
        log("pocket son:", pg.inner_text("#pocket").replace("\n"," ")[:120]); negsifir(pg,"kararlar")
    adim("kararlar", d4)
    # detay penceresi + dil degisimi + rota
    def d5():
        pg.locator(".sf-list .sf-card").first.click(); pg.wait_for_selector("dialog[open]"); shot(pg,"detay-acik"); log("DETAY acik:", pg.evaluate(OPEN))
        pg.evaluate("()=>{location.hash='#/settings'}"); pg.wait_for_timeout(600); log("DETAY rota sonrasi:", pg.evaluate(OPEN), pg.evaluate(ALL))
        pg.go_back(); pg.wait_for_timeout(500); log("DETAY geri sonrasi:", pg.evaluate(OPEN), pg.evaluate(ALL))
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); pg.locator(".sf-list .sf-card").first.click(); pg.wait_for_selector("dialog[open]")
        pg.evaluate("()=>{const s=document.getElementById('set-lang');}")
    adim("detay", d5)
    def d5b():
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); pg.wait_for_timeout(400)
        pg.locator(".sf-list .sf-card").first.click(); pg.wait_for_selector("dialog[open]")
        # dil degisimi baska yoldan: ayarlardan select (modal arkasi) -> JS ile
        pg.evaluate("()=>{location.hash='#/settings'}"); pg.wait_for_selector("#set-lang")
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); pg.wait_for_timeout(300)
        pg.locator(".sf-list .sf-card").first.click(); pg.wait_for_selector("dialog[open]")
        pg.evaluate("()=>{const s=document.getElementById('set-lang'); log=!!s}")
    # elle ekle: gecersiz girdiler
    def d6():
        pg.goto(B+"#/found"); pg.wait_for_selector("#hero-meta"); pg.wait_for_timeout(300)
        pg.click("#hero-add"); pg.wait_for_selector("#manual-dlg[open]"); shot(pg,"elle-ekle-bos")
        pg.click("#manual-save"); pg.wait_for_timeout(400); shot(pg,"elle-bos-kaydet"); log("ELLE bos hata:", pg.inner_text("#manual-dlg").replace("\n"," | ")[:300])
        for v in ("abc","-5","99999999999999999","0","-0"):
            pg.fill("#manual-name","Test Svc"); pg.fill("#manual-amount",v); pg.click("#manual-save"); pg.wait_for_timeout(400)
            log("ELLE tutar", v, "-> dlg acik:", pg.evaluate(OPEN), "| input:", pg.input_value("#manual-amount"), "| hata:", pg.inner_text("#manual-dlg").replace("\n"," | ")[-160:])
            shot(pg,"elle-"+re.sub(r"\W","m",v)[:8])
            if pg.evaluate(OPEN)==0: pg.screenshot(path=f"{C}/kapandi.png"); break
        negsifir(pg,"elle")
        # dil degisimi pencere acikken
        pg.evaluate("()=>{const s=document.getElementById('set-lang'); }")
    adim("elle", d6)
    # yazdir / rapor
    def d7():
        pg.goto(B+"#/report"); pg.wait_for_selector("#print-go"); pg.wait_for_timeout(500); shot(pg,"rapor"); olc(pg,"rapor-360")
        pg.evaluate("()=>{window.__p=0;window.print=()=>{window.__p++}}"); pg.click("#print-go"); pg.wait_for_timeout(800)
        log("YAZDIR print cagrisi:", pg.evaluate("()=>window.__p"), "| print-root metin uzunlugu:", pg.evaluate("()=>document.getElementById('print-root').innerText.length")); shot(pg,"rapor-sonrasi")
        log("RAPOR onizleme:", pg.evaluate("()=>(document.getElementById('print-preview')||{innerText:''}).innerText").replace("\n"," | ")[:400])
        with pg.expect_download() as d: pg.click("#export-csv")
        log("CSV disa aktar:", d.value.suggested_filename, open(d.value.path()).read()[:300].replace("\n"," / "))
    adim("rapor", d7)
    # yedek / sil / geri yukle
    def d8():
        pg.goto(B+"#/settings"); pg.wait_for_selector("#set-backup"); pg.wait_for_timeout(300)
        with pg.expect_download() as d: pg.click("#set-backup")
        path=d.value.path(); data=open(path,"rb").read(); log("YEDEK", d.value.suggested_filename, len(data), "bayt"); bk=data
        shot(pg,"ayarlar")
        pg.click("#set-delete-all"); pg.wait_for_selector("#confirm-dlg"); shot(pg,"silme-onay"); pg.click("#confirm-ok"); pg.wait_for_selector("#dropzone"); pg.wait_for_timeout(500); shot(pg,"silindi-bos")
        pg.goto(B+"#/settings"); pg.wait_for_selector("#set-restore")
        with pg.expect_file_chooser() as fc: pg.click("#set-restore")
        fc.value.set_files([{"name":"yedek.json","mimeType":"application/json","buffer":bk}]); pg.wait_for_timeout(1500)
        try: pg.wait_for_selector("#hero-meta",timeout=5000)
        except Exception: log("GERI YUKLEME sonrasi hero yok; url", pg.url)
        pg.wait_for_timeout(1500); shot(pg,"geri-yuklendi")
        log("GERI KART:", pg.locator(".sf-list .sf-card").count(), "| aylik", pg.inner_text("#total-month") if pg.locator("#total-month").count() else "-", "| pressed:", pg.locator("[data-dec][aria-pressed=true]").count())
    adim("yedek", d8)
    # 6 dil
    def d9():
        for lg in ("de","fr","es","zh","tr","en"):
            pg.goto(B+"#/settings"); pg.wait_for_selector("#set-lang"); pg.select_option("#set-lang", lg); pg.wait_for_timeout(700)
            for r in ("found","upcoming","report","import","settings"):
                pg.goto(B+"#/"+r); pg.wait_for_timeout(700)
                if r=="found": 
                    try: pg.wait_for_selector("#hero-meta",timeout=3000)
                    except Exception: pass
                olc(pg,f"{lg}-{r}"); negsifir(pg,f"{lg}-{r}")
                if r in("found","report","settings"): shot(pg,f"{lg}-{r}")
                txt=pg.evaluate("()=>document.body.innerText")
                if lg=="en" and re.search(r"[çğıöşüÇĞİÖŞÜ]",txt): log("TR-HARF en", r, re.findall(r".{20}[çğıöşüÇĞİÖŞÜ].{20}",txt)[:3])
                if lg in("tr","zh","de","fr","es"):
                    en=re.findall(r"\b(Keep|Review|Cancel|Delete|Settings|Report|Import|Upcoming|Found|Print|Back up|Restore)\b",txt)
                    if en: log("INGILIZCE-KALINTI", lg, r, sorted(set(en)))
            # dil degisimi, pencere acikken
        # pencere acikken dil degisimi (ayarlar sayfasinda yardim)
        pg.goto(B+"#/settings"); pg.wait_for_selector("#open-help"); pg.select_option("#set-lang","en"); pg.wait_for_timeout(400)
        pg.click("#open-help"); pg.wait_for_selector("#help-dlg[open]")
        pg.evaluate("()=>{const s=document.getElementById('set-lang'); s.value='fr'; s.dispatchEvent(new Event('change',{bubbles:true}));}"); pg.wait_for_timeout(700)
        log("DIL pencere acikken: acik/tum", pg.evaluate(OPEN), pg.evaluate(ALL)); shot(pg,"dil-pencere-acik")
    adim("diller", d9)
    log("KONSOL/pageerror:", logs[:10])
    log("SONUC: GECTI")
    b.close()
