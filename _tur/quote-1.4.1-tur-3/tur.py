import os, re, json, traceback
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
LANGS=["en","de","fr","es","zh","tr"]
n=[0]
def shot(pg,name):
    n[0]+=1; pg.screenshot(path=f"{C}/{n[0]:02d}-{name}.png")
def log(*a): print(*a, flush=True)
MEAS="""()=>{const o=[];const vw=document.documentElement.clientWidth;
 if(document.documentElement.scrollWidth>vw+1)o.push('YATAY TASMA scrollWidth='+document.documentElement.scrollWidth+' vw='+vw);
 document.querySelectorAll('button,.btn,a.btn').forEach(b=>{const r=b.getBoundingClientRect();if(!r.width||!r.height)return;
  const cs=getComputedStyle(b);const lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.3;
  if(r.height>lh*2.4+ (parseFloat(cs.paddingTop)+parseFloat(cs.paddingBottom)))o.push('YUKSEK DUGME '+Math.round(r.height)+'px: '+(b.innerText||b.getAttribute('aria-label')||'').trim().slice(0,50));
  if(b.scrollWidth>b.clientWidth+1)o.push('KESIK DUGME: '+(b.innerText||'').trim().slice(0,50));
  if(r.right>vw+1)o.push('TASAN DUGME: '+(b.innerText||'').trim().slice(0,40));});
 const t=document.body.innerText;const m=t.match(/\\b(null|undefined|NaN|\\[object Object\\])\\b|-\\$0\\.00/g);if(m)o.push('KOTU METIN '+m.join(','));
 return o}"""
def meas(pg,tag):
    r=pg.evaluate(MEAS); d=pg.locator("dialog[open]").count()
    log(f"OLCUM {tag}: dialog={d} {r if r else 'temiz'}")
    return r
def step(name):
    def deco(fn):
        try: fn(); log(f"ADIM {name}: bitti")
        except Exception as e: log(f"ADIM {name}: HATA {type(e).__name__} {str(e)[:300]}")
    return deco
def setlang(pg,l):
    pg.locator("#lang-select").select_option(l); pg.wait_for_timeout(700)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={"width":360,"height":780},service_workers="block",accept_downloads=True)
    pg=ctx.new_page()
    errs=[]; pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: errs.append(m.text) if m.type=="error" else None)
    pg.goto(B); pg.wait_for_selector("#panel h2"); pg.wait_for_timeout(1200)
    log("baslik:",pg.title(),"| araclar:",pg.locator(".tool-card").count())
    shot(pg,"bos-acilis"); meas(pg,"acilis")
    tools=[pg.locator(".tool-card").nth(i).inner_text().split("\n")[0] for i in range(pg.locator(".tool-card").count())]
    log("arac kartlari:",tools)
    has_shifts=any("hift" in t for t in tools)
    def git(t):
        pg.evaluate("location.hash=''"); pg.wait_for_selector(".tool-grid"); pg.wait_for_timeout(300)
        pg.evaluate("(t)=>{location.hash='#/'+t}",t); pg.wait_for_selector("#panel .module-root h2"); pg.wait_for_timeout(500)
    def tik(l,w=900): l.click(); pg.wait_for_timeout(w)
    @step("teklif->fatura")
    def _():
        git("quotes"); shot(pg,"teklif-bos"); meas(pg,"teklif bos")
        tik(pg.get_by_role("button",name="New quote"))
        meas(pg,"yeni teklif formu bos"); shot(pg,"yeni-teklif-bos")
        tik(pg.get_by_role("button",name="Add new client"),300)
        pg.get_by_label("Client name").fill("Test Client"); tik(pg.get_by_role("button",name="Add client",exact=True))
        pg.get_by_label("Description").fill("Pipe repair"); 
        # gecersiz girdiler
        for v in ["abc","-5","99999999999999999999","0"]:
            pg.get_by_label("Unit price").fill(v); pg.wait_for_timeout(300)
            log("unit price",repr(v),"->",repr(pg.get_by_label("Unit price").input_value()),"| totals:",pg.locator(".doc-totals").inner_text().replace("\n"," ")[:120] if pg.locator(".doc-totals").count() else "-")
            meas(pg,"gecersiz "+v); shot(pg,"gecersiz-"+re.sub(r'\W','x',v)[:6])
        pg.get_by_label("Unit price").fill("100.00"); pg.get_by_label("Quantity").fill("2"); pg.get_by_label("Tax %").fill("20"); pg.get_by_label("Deposit (%)").fill("30"); pg.wait_for_timeout(300)
        shot(pg,"teklif-dolu")
        tik(pg.locator("form button[type=submit]"),700); pg.wait_for_selector(".doc-preview"); shot(pg,"teklif-onizleme"); meas(pg,"teklif onizleme")
        log("TEKLIF TOPLAM 240.00 var:", "240.00" in pg.locator("#panel").inner_text())
        tik(pg.get_by_role("button",name="Convert to invoice"),900); pg.wait_for_selector("text=Payments"); shot(pg,"fatura"); meas(pg,"fatura")
        tik(pg.get_by_role("button",name="Add payment"),400)
        log("kapora:",pg.get_by_label("Amount received").input_value()); shot(pg,"odeme-formu")
        tik(pg.get_by_role("button",name="Save payment"),900)
        s=lambda l: pg.locator(".stat",has_text=l).first.locator(".stat-value").inner_text()
        log("TOPLAM/ODENEN/KALAN:",s("Grand total"),s("Paid"),s("Remaining balance"),"(beklenen $240.00 $72.00 $168.00)"); shot(pg,"fatura-odendi")
        # asiri odeme
        tik(pg.get_by_role("button",name="Add payment"),400); pg.get_by_label("Amount received").fill("1000"); tik(pg.get_by_role("button",name="Save payment"),900)
        log("asiri odeme sonrasi kalan:",s("Remaining balance"), "| uyari/hata:",pg.locator("[role=alert],.field-error,.error").all_inner_texts()[:3]); shot(pg,"asiri-odeme"); meas(pg,"asiri odeme")
    @step("pencere-rota")
    def _():
        git("quotes")
        if pg.locator("tbody tr").count()==0: log("liste bos"); return
        pg.locator("tbody tr").first.locator("button").first.click(); pg.wait_for_selector(".doc-preview"); pg.wait_for_timeout(700)
        tik(pg.get_by_role("button",name="Delete",exact=True),700); log("onay penceresi acik:",pg.locator("dialog[open]").count()); shot(pg,"silme-onayi")
        pg.evaluate("location.hash='#/settings'"); pg.wait_for_timeout(700); log("ROTA settings: dialog",pg.locator("dialog[open]").count())
        pg.evaluate("location.hash='#/quotes'"); pg.wait_for_timeout(700); log("ROTA geri quotes: dialog",pg.locator("dialog[open]").count())
        pg.evaluate("location.hash=''"); pg.wait_for_timeout(700); log("ROTA bos: dialog",pg.locator("dialog[open]").count()); shot(pg,"rota-sonrasi")
        # dil degisimi pencere acikken
        git("quotes"); pg.locator("tbody tr").first.locator("button").first.click(); pg.wait_for_selector(".doc-preview"); pg.wait_for_timeout(500)
        tik(pg.get_by_role("button",name="Delete",exact=True),700)
        setlang(pg,"de"); log("DIL de iken pencere:",pg.locator("dialog[open]").count(), pg.locator("dialog[open]").first.inner_text()[:80] if pg.locator("dialog[open]").count() else ""); shot(pg,"pencere-dil-de")
        setlang(pg,"en")
    @step("vardiya")
    def _():
        if not has_shifts: log("vardiya araci yok (quote sitesi)"); return
        git("shifts"); shot(pg,"vardiya-bos"); meas(pg,"vardiya bos")
        tik(pg.get_by_role("button",name="Add person"),600); pg.get_by_label("Name").fill("Ada"); tik(pg.get_by_role("dialog").get_by_role("button",name="Save"),900)
        tik(pg.get_by_role("button",name="Add shift").first,700); d=pg.get_by_role("dialog")
        d.get_by_label("Start").fill("09:00"); d.get_by_label("End").fill("17:00"); d.get_by_label("Unpaid break (min)").fill("0"); shot(pg,"vardiya-formu"); meas(pg,"vardiya formu")
        tik(d.get_by_role("button",name="Save"),900); shot(pg,"vardiya-eklendi"); meas(pg,"vardiya eklendi")
        pg.get_by_role("button").filter(has_text="09:00").first.click(); pg.wait_for_timeout(700)
        d=pg.get_by_role("dialog"); d.get_by_label("End").fill("18:30"); d.get_by_label("Notes").fill("NOT-KORUNSUN") if d.get_by_label("Notes").count() else None
        shot(pg,"vardiya-duzenle")
        tik(d.get_by_role("button",name="Delete"),800); log("silme onayinda pencere sayisi:",pg.locator("dialog[open]").count()); shot(pg,"vardiya-silme-onayi"); meas(pg,"silme onayi")
        # vazgec
        dl=pg.locator("dialog[open]").last; btns=dl.locator("button").all_inner_texts(); log("onay dugmeleri:",btns)
        dl.locator("button.btn-secondary").first.click(); pg.wait_for_timeout(900)
        log("VAZGEC sonrasi: dialog",pg.locator("dialog[open]").count())
        if pg.locator("dialog[open]").count():
            try: log("  End degeri:",pg.get_by_role("dialog").get_by_label("End").input_value(),"(girilen 18:30)")
            except Exception as e: log("  End okunamadi",e)
        shot(pg,"vardiya-vazgec")
        # tekrar sil ve onayla
        if not pg.locator("dialog[open]").count(): pg.get_by_role("button").filter(has_text="09:00").first.click(); pg.wait_for_timeout(600)
        tik(pg.get_by_role("dialog").get_by_role("button",name="Delete"),800)
        tik(pg.locator("dialog[open]").last.locator("button.btn-danger, button.btn-primary").last,900)
        log("ONAY sonrasi dialog:",pg.locator("dialog[open]").count(),"vardiya hucresi 09:00:",pg.get_by_role("button").filter(has_text="09:00").count()); shot(pg,"vardiya-silindi")
        for t in ["pricing","ratecard"]:
            git(t); shot(pg,t); meas(pg,t)
    @step("yedek")
    def _():
        pg.locator("#settings-btn").click(); pg.wait_for_selector("#setting-lang"); shot(pg,"ayarlar"); meas(pg,"ayarlar")
        with pg.expect_download() as d: pg.locator("#btn-backup").click()
        path=f"/tmp/yedek.json"; d.value.save_as(path); raw=open(path).read(); log("yedek bayt:",len(raw))
        def sayi(): return pg.evaluate("async()=>{const k=[];for(const db of (await indexedDB.databases())){k.push(db.name)};return JSON.stringify([Object.keys(localStorage).length,k])}")
        log("veri onceki:",sayi())
        pg.locator("#home-btn").click(); pg.wait_for_timeout(300); git("quotes"); once=pg.locator("tbody tr").count(); onceTxt=pg.locator("#panel").inner_text(); log("YEDEK ONCESI liste satiri:",once); shot(pg,"yedek-oncesi-liste")
        pg.locator("#settings-btn").click(); pg.wait_for_selector("#setting-lang")
        pg.locator("#btn-delete-all").click(); pg.wait_for_timeout(700); shot(pg,"hepsini-sil-onayi")
        pg.locator("dialog[open]").last.locator("button.btn-danger, button.btn-primary").last.click(); pg.wait_for_timeout(1200); shot(pg,"silindi")
        pg.wait_for_timeout(300); git("quotes"); log("silinince liste satiri:",pg.locator("tbody tr").count()); shot(pg,"silindi-liste")
        pg.locator("#settings-btn").click(); pg.wait_for_selector("#setting-lang")
        with pg.expect_file_chooser() as fc: pg.locator("#btn-restore").click()
        fc.value.set_files(path); pg.wait_for_timeout(1000); shot(pg,"geri-onay")
        with pg.expect_download() as _d0:
            pg.locator("dialog[open]").last.locator("button.btn-danger, button.btn-primary").last.click()
        pg.wait_for_timeout(1500); shot(pg,"geri-yuklendi")
        pg.wait_for_timeout(300); git("quotes"); log("GERI YUKLEYINCE liste satiri:",pg.locator("tbody tr").count(),"onceki",once,"| icerik ayni:",pg.locator("#panel").inner_text()==onceTxt); shot(pg,"geri-liste")
    @step("tr->en toast")
    def _():
        setlang(pg,"tr"); pg.locator("#settings-btn").click(); pg.wait_for_selector("#setting-lang")
        for sel in ["#btn-save-business","form button[type=submit]"]:
            if pg.locator(sel).count(): pg.locator(sel).first.click(); pg.wait_for_timeout(500); break
        log("tr toast:",pg.locator("#toast-region").inner_text()); shot(pg,"tr-toast")
        setlang(pg,"en"); log("en'e gecince toast:",repr(pg.locator("#toast-region").inner_text())); shot(pg,"en-toast")
    @step("diller")
    def _():
        for l in LANGS:
            setlang(pg,l)
            pg.locator("#home-btn").click() if pg.locator("#home-btn").is_visible() else None; pg.wait_for_timeout(400)
            for t in (["quotes","shifts","pricing","ratecard"] if has_shifts else ["quotes"]):
                try: git(t)
                except Exception: continue
                meas(pg,f"{l} {t}"); shot(pg,f"{l}-{t}")
                if t=="quotes" and pg.locator("tbody tr").count():
                    pg.locator("tbody tr").first.locator("button").first.click(); pg.wait_for_timeout(700); meas(pg,f"{l} belge"); shot(pg,f"{l}-belge")
            pg.locator("#settings-btn").click(); pg.wait_for_selector("#setting-lang"); meas(pg,f"{l} ayarlar"); shot(pg,f"{l}-ayarlar")
            txt=pg.locator("body").inner_text()
            if l=="en": log("EN'de Turkce harf:",re.findall(r"[çğıöşüÇĞİÖŞÜ]\w*",txt)[:10])
            if l in("tr","zh"): log(l,"icinde Ingilizce dugme:",[x for x in pg.locator("button").all_inner_texts() if re.fullmatch(r"[A-Za-z ().+/-]{4,}",x.strip())][:10])
            pg.locator("#home-btn").click() if pg.locator("#home-btn").is_visible() else None
        setlang(pg,"en")
    log("konsol/sayfa hatalari:",errs[:8])
    print("SONUC: TAMAM")
    b.close()
