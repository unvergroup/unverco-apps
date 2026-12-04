import os, json, re, time
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; O=os.environ["CIKTI"]; os.makedirs(O,exist_ok=True)
SITE="workbench" if "/workbench/" in B else "quote"
L=json.loads(r'''{"en": {"shifts.staff.add": "Add person", "shifts.templates": "Templates", "shifts.addShift": "Add shift", "shifts.tpl.add": "Save template", "quotes.newQuote": "New quote", "quotes.newInvoice": "New invoice", "quotes.clients": "Clients", "settings.deleteAll": "Delete all data", "settings.restore": "Restore from backup", "common.edit": "Edit", "sample.load": "Load sample data", "sample.remove": "Delete sample data", "common.cancel": "Cancel", "quotes.addPayment": "Add payment", "quotes.form.addClient": "Add new client", "shifts.copyLastWeek": "Copy last week"}, "de": {"shifts.staff.add": "Person hinzufügen", "shifts.templates": "Vorlagen", "shifts.addShift": "Schicht hinzufügen", "shifts.tpl.add": "Vorlage speichern", "quotes.newQuote": "Neues Angebot", "quotes.newInvoice": "Neue Rechnung", "quotes.clients": "Kunden", "settings.deleteAll": "Alle Daten löschen", "settings.restore": "Sicherung einspielen", "common.edit": "Bearbeiten", "sample.load": "Beispieldaten laden", "sample.remove": "Beispieldaten löschen", "common.cancel": "Abbrechen", "quotes.addPayment": "Zahlung erfassen", "quotes.form.addClient": "Neuen Kunden anlegen", "shifts.copyLastWeek": "Vorwoche kopieren"}, "fr": {"shifts.staff.add": "Ajouter une personne", "shifts.templates": "Modèles", "shifts.addShift": "Ajouter un service", "shifts.tpl.add": "Enregistrer le modèle", "quotes.newQuote": "Nouveau devis", "quotes.newInvoice": "Nouvelle facture", "quotes.clients": "Clients", "settings.deleteAll": "Effacer les données", "settings.restore": "Restaurer une sauvegarde", "common.edit": "Modifier", "sample.load": "Charger les exemples", "sample.remove": "Supprimer les exemples", "common.cancel": "Annuler", "quotes.addPayment": "Ajouter un paiement", "quotes.form.addClient": "Ajouter un client", "shifts.copyLastWeek": "Copier la semaine passée"}, "es": {"shifts.staff.add": "Agregar persona", "shifts.templates": "Plantillas", "shifts.addShift": "Agregar turno", "shifts.tpl.add": "Guardar plantilla", "quotes.newQuote": "Nueva cotización", "quotes.newInvoice": "Nueva factura", "quotes.clients": "Clientes", "settings.deleteAll": "Eliminar todos los datos", "settings.restore": "Restaurar desde respaldo", "common.edit": "Editar", "sample.load": "Cargar datos de ejemplo", "sample.remove": "Eliminar datos de ejemplo", "common.cancel": "Cancelar", "quotes.addPayment": "Agregar pago", "quotes.form.addClient": "Agregar cliente nuevo", "shifts.copyLastWeek": "Copiar semana anterior"}, "zh": {"shifts.staff.add": "添加员工", "shifts.templates": "模板", "shifts.addShift": "添加班次", "shifts.tpl.add": "保存模板", "quotes.newQuote": "新建报价单", "quotes.newInvoice": "新建账单", "quotes.clients": "客户", "settings.deleteAll": "删除所有数据", "settings.restore": "从备份恢复", "common.edit": "编辑", "sample.load": "加载示例数据", "sample.remove": "删除示例数据", "common.cancel": "取消", "quotes.addPayment": "添加付款", "quotes.form.addClient": "添加新客户", "shifts.copyLastWeek": "复制上周"}, "tr": {"shifts.staff.add": "Kişi ekle", "shifts.templates": "Şablonlar", "shifts.addShift": "Vardiya ekle", "shifts.tpl.add": "Şablonu kaydet", "quotes.newQuote": "Yeni teklif", "quotes.newInvoice": "Yeni proforma", "quotes.clients": "Müşteriler", "settings.deleteAll": "Tüm verileri sil", "settings.restore": "Yedekten geri yükle", "common.edit": "Düzenle", "sample.load": "Örnek veriyi yükle", "sample.remove": "Örnek veriyi sil", "common.cancel": "Vazgeç", "quotes.addPayment": "Ödeme ekle", "quotes.form.addClient": "Yeni müşteri ekle", "shifts.copyLastWeek": "Geçen haftayı kopyala"}}''')
LANGS=["en","de","fr","es","zh","tr"]
LOC={"en":"en-US","de":"de-DE","fr":"fr-FR","es":"es-ES","zh":"zh-CN","tr":"tr-TR"}
ROUTES=["","quotes","shifts","pricing","ratecard","settings","help"] if SITE=="workbench" else ["","quotes","settings","help"]
WIDTHS=[360,768,1280]
T0=time.time()
shots=[0]; auto=[0]
def log(*a): print(*a, flush=True)
def snap(pg,name,full=False,el=None):
    p=f"{O}/{SITE}-{name}.png"
    try:
        if el is not None: el.screenshot(path=p)
        else: pg.screenshot(path=p,full_page=full)
        shots[0]+=1; log("GORUNTU",p)
    except Exception as e: log("GORUNTU-HATA",name,e)

MEASURE=r"""() => {
 const de=document.documentElement, W=innerWidth;
 const vis=e=>{const b=e.getBoundingClientRect(); const cs=getComputedStyle(e); return b.width>0&&b.height>0&&cs.visibility!=='hidden'&&cs.display!=='none'};
 const r={lang:de.lang, theme:de.dataset.theme, hscroll:Math.max(0,de.scrollWidth-de.clientWidth), dlgOpen:document.querySelectorAll('dialog[open]').length, multi:[], clip:[], out:[], neg:[], tr:[], overlapHeader:false, btnMinH:null};
 const scope=r.dlgOpen? [...document.querySelectorAll('dialog[open]')] : [document.body];
 const lines=(b)=>{const rg=document.createRange(); rg.selectNodeContents(b); const tops=[...rg.getClientRects()].filter(x=>x.width>1&&x.height>4).map(x=>x.top+x.height/2).sort((a,b)=>a-b); let n=0,last=-1e9; const lh=parseFloat(getComputedStyle(b).fontSize)*0.8; for(const t of tops){ if(t-last>lh){n++; last=t;} } return n;};
 const btns=scope.flatMap(s=>[...s.querySelectorAll('button, a.btn')]).filter(vis);
 for(const b of btns){ const txt=(b.innerText||'').trim(); if(!txt) continue; const n=lines(b); const h=Math.round(b.getBoundingClientRect().height);
   if(r.btnMinH===null||h<r.btnMinH) r.btnMinH=h;
   if(n>1) r.multi.push(`${txt.slice(0,50)} [${n} satir, ${h}px]`);
   if(b.scrollWidth>b.clientWidth+1) r.clip.push(`${txt.slice(0,50)} [sw ${b.scrollWidth}>cw ${b.clientWidth}]`); }
 const scrollAnc=(e)=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const ox=getComputedStyle(p).overflowX; if(ox==='auto'||ox==='scroll'||ox==='hidden'||ox==='clip') return true;} return false;};
 for(const e of document.body.querySelectorAll('*')){ if(!vis(e)) continue; const b=e.getBoundingClientRect(); if((b.right>W+1||b.left<-1) && !scrollAnc(e) && !e.closest('.skip-link') && !e.closest('#print-root')){ r.out.push(`${e.tagName.toLowerCase()}.${(e.className&&e.className.baseVal===undefined?e.className:'').toString().slice(0,30)} "${(e.innerText||'').trim().slice(0,30)}" ${Math.round(b.left)}..${Math.round(b.right)}`); if(r.out.length>6) break; } }
 const text=document.body.innerText;
 const m=text.match(/[-−]\s?(?:[$€£¥₺]|US\$|CHF|R\$|₹)?\s?0(?:[.,]0+)?(?!\d)(?:\s?(?:[$€£¥₺]|TL))?/g); if(m) r.neg=[...new Set(m)].slice(0,5);
 if(de.lang!=='tr'){ const t2=text.match(/[^\n]*[ğĞışŞİ][^\n]*/g); if(t2) r.tr=[...new Set(t2.map(s=>s.trim().slice(0,60)))].slice(0,5); }
 const a=document.getElementById('app-title')?.getBoundingClientRect(), c=document.querySelector('.header-actions')?.getBoundingClientRect();
 if(a&&c) r.overlapHeader = !(a.right<=c.left||c.right<=a.left||a.bottom<=c.top||c.bottom<=a.top);
 r.texts=[...new Set(scope.flatMap(s=>[...s.querySelectorAll('button,h1,h2,h3,h4,label,th,legend,summary,.tool-title')]).filter(vis).map(e=>(e.innerText||'').trim()).filter(s=>s&&s.length>3&&/[A-Za-z]{3}/.test(s)&&s.length<80))];
 return r; }"""

CONTRAST=r"""() => {
 const parse=c=>{const m=c.match(/rgba?\(([^)]+)\)/); if(!m) return null; const p=m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0],p[1],p[2],p.length>3?p[3]:1];};
 const lum=([r,g,b])=>{const f=v=>{v/=255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)}; return 0.2126*f(r)+0.7152*f(g)+0.0722*f(b)};
 const bgOf=e=>{for(let p=e;p;p=p.parentElement){const c=parse(getComputedStyle(p).backgroundColor); if(c&&c[3]>0.9) return c; if(getComputedStyle(p).backgroundImage!=='none') return null;} return parse(getComputedStyle(document.body).backgroundColor)||[255,255,255,1];};
 const out=[]; const seen=new Set();
 for(const e of document.querySelectorAll('body *')){ if(!e.childNodes.length) continue; const own=[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()); if(!own) continue;
  const b=e.getBoundingClientRect(); if(!b.width||!b.height) continue; const cs=getComputedStyle(e); if(cs.visibility==='hidden'||parseFloat(cs.opacity)<0.5) continue;
  const fg=parse(cs.color), bg=bgOf(e); if(!fg||!bg) continue; const l1=lum(fg),l2=lum(bg); const ratio=(Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);
  const fs=parseFloat(cs.fontSize), bold=parseInt(cs.fontWeight)>=700; const need=(fs>=24||(bold&&fs>=18.66))?3:4.5;
  if(e.closest('button:disabled')) continue;
  if(ratio<need){ const k=e.tagName+cs.color+cs.backgroundColor; if(seen.has(k)) continue; seen.add(k); out.push(`${e.tagName.toLowerCase()} "${e.textContent.trim().slice(0,30)}" ${ratio.toFixed(2)}<${need} fg ${cs.color}`);} }
 return out.slice(0,12); }"""

FOCUS=r"""() => {const e=document.activeElement; if(!e||e===document.body) return 'body'; const cs=getComputedStyle(e); return `${e.tagName.toLowerCase()}#${e.id} "${(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,30)}" outline=${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor} shadow=${cs.boxShadow.slice(0,40)}`;}"""

EN_TEXTS={}
SUSPECT=[]
def check(pg,key,lang,w,route,shot_on_issue=True):
    try: r=pg.evaluate(MEASURE)
    except Exception as e: log("OLCUM-HATA",key,e); return None
    issues=[]
    if r["hscroll"]>0: issues.append(f"yatay-tasma {r['hscroll']}px")
    if r["multi"]: issues.append("2-satir: "+" | ".join(r["multi"][:6]))
    if r["clip"]: issues.append("kesik: "+" | ".join(r["clip"][:6]))
    if r["out"]: issues.append("ekran-disi: "+" | ".join(r["out"][:4]))
    if r["neg"]: issues.append("eksi-sifir: "+" ".join(r["neg"]))
    if r["tr"]: issues.append("turkce-harf: "+" | ".join(r["tr"]))
    if r["overlapHeader"]: issues.append("baslik-cakisma")
    if r["lang"]!=lang: issues.append(f"dil-uyusmuyor html.lang={r['lang']}")
    ek=f"{route}|{w}|{'dlg' if r['dlgOpen'] else ''}|{key.split('-')[-1] if r['dlgOpen'] else ''}"
    if lang=="en": EN_TEXTS[ek]=set(r["texts"])
    elif ek in EN_TEXTS:
        same=[t for t in r["texts"] if t in EN_TEXTS[ek] and not re.fullmatch(r"(Workbench|Quote & Invoice|UNVERCO.*|Lora.*|SIL.*|CSV.*|PDF.*|[A-Z]{1,4}-\d.*|.*\d{3,}.*|English|Deutsch|Español|Français|中文|Türkçe|Email|E-Mail|Total|Status|Notes?)", t)]
        if same: issues.append("en-ile-ayni: "+" | ".join(same[:8]))
    log(f"OLCUM {key} lang={lang} w={w} route=#{route} tema={r['theme']} dlg={r['dlgOpen']} btnMinH={r['btnMinH']} :: "+("TEMIZ" if not issues else " ;; ".join(issues)))
    if issues and shot_on_issue and auto[0]<10 and any(not i.startswith("en-ile-ayni") for i in issues):
        auto[0]+=1; snap(pg,f"OTO-{key}",full=True)
    return r

def go(pg,route,wait=700):
    pg.evaluate(f"location.hash='#/{route}'"); pg.wait_for_timeout(wait)

def btn(pg,label):
    return pg.get_by_role("button",name=label,exact=True).first

def esc(pg):
    pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
    n=pg.evaluate("document.querySelectorAll('dialog[open]').length")
    if n: log("UYARI pencere Escape sonrasi acik:",n)

def theme(pg,val):
    go(pg,"settings",600)
    pg.locator("#setting-theme").select_option(val); pg.wait_for_timeout(500)

with sync_playwright() as p:
    b=p.chromium.launch()
    for lang in LANGS:
        if time.time()-T0>1200: log("SURE-SINIRI: dil atlandi",lang); continue
        l=L[lang]
        ctx=b.new_context(locale=LOC[lang],viewport={"width":360,"height":800},service_workers="block")
        pg=ctx.new_page()
        errs=[]; pg.on("pageerror",lambda e: errs.append(str(e)))
        pg.goto(B); pg.wait_for_selector("#panel h2")
        if lang=="en":
            check(pg,f"{lang}-360-bos-ana",lang,360,"bos-ana"); snap(pg,"en-360-bos-ana",full=True)
            go(pg,"quotes"); check(pg,f"{lang}-360-bos-quotes",lang,360,"bos-quotes"); snap(pg,"en-360-bos-quotes")
            go(pg,"")
            # klavye: odak gorunurlugu
            for i in range(4): pg.keyboard.press("Tab"); pg.wait_for_timeout(120); log(f"ODAK tab{i+1}:",pg.evaluate(FOCUS))
            snap(pg,"en-360-odak-tab4")
            # kontrast acik tema
            for rt in ROUTES:
                go(pg,rt,500); log(f"KONTRAST acik #{rt}:",pg.evaluate(CONTRAST))
            go(pg,"")
        pg.locator("#btn-sample-load").click(); pg.wait_for_selector("#btn-sample-remove",timeout=15000); pg.wait_for_timeout(400)
        for w in WIDTHS:
            pg.set_viewport_size({"width":w,"height":800}); pg.wait_for_timeout(300)
            for rt in ROUTES:
                go(pg,rt); check(pg,f"{lang}-{w}-{rt or 'ana'}",lang,w,rt)
                if w==360 and rt=="shifts" and SITE=="workbench": snap(pg,f"{lang}-360-shifts",full=True)
                if w==360 and rt=="quotes" and SITE=="quote": snap(pg,f"{lang}-360-quotes",full=True)
                if lang=="en" and w==360 and rt in ("","pricing","ratecard") : snap(pg,f"en-360-{rt or 'ana'}",full=True)
                if lang=="en" and w==768 and rt in ("shifts","quotes"): snap(pg,f"en-768-{rt}",full=True)
                if lang=="en" and w==1280 and rt in ("","quotes"): snap(pg,f"en-1280-{rt or 'ana'}",full=True)
                if lang=="de" and w==1280 and rt==("shifts" if SITE=="workbench" else "quotes"): snap(pg,f"de-1280-{rt}",full=True)
                if lang=="zh" and w==768 and rt=="settings": snap(pg,f"zh-768-settings")
            # pencereler ve sayfalar bu genislikte
            dw = (w==360) or (lang=="en")
            if not dw: continue
            if SITE=="workbench":
                go(pg,"shifts")
                for k,lab in (("staff",l["shifts.staff.add"]),("tpl",l["shifts.templates"]),("shift",l["shifts.addShift"])):
                    try:
                        btn(pg,lab).click(); pg.wait_for_selector("dialog[open]",timeout=4000); pg.wait_for_timeout(300)
                        check(pg,f"{lang}-{w}-dlg-{k}",lang,w,"shifts")
                        if (w==360 and (k=="staff" or lang=="en")) or (w==1280 and lang=="en" and k=="shift"): snap(pg,f"{lang}-{w}-dlg-{k}")
                        esc(pg)
                    except Exception as e: log("PENCERE-HATA",lang,w,k,e)
                # personel duzenle (ilk Edit)
                try:
                    btn(pg,l["common.edit"]).click() if False else pg.get_by_role("button",name=re.compile("^"+re.escape(l["common.edit"]))).first.click()
                    pg.wait_for_selector("dialog[open]",timeout=4000); pg.wait_for_timeout(300); check(pg,f"{lang}-{w}-dlg-staffedit",lang,w,"shifts")
                    if lang=="tr" and w==360: snap(pg,"tr-360-dlg-staffedit")
                    esc(pg)
                except Exception as e: log("PENCERE-HATA staffedit",lang,w,e)
            go(pg,"quotes")
            try:
                pg.locator("#panel table td button").first.click(); pg.wait_for_timeout(700)
                check(pg,f"{lang}-{w}-quote-detay",lang,w,"quotes-detay")
                if (w==360 and SITE=="quote") or (lang=="en" and w in (360,1280)): snap(pg,f"{lang}-{w}-quote-detay",full=True)
            except Exception as e: log("DETAY-HATA",lang,w,e)
            go(pg,""); go(pg,"quotes")
            for k,lab in (("yeni-teklif",l["quotes.newQuote"]),("yeni-fatura",l["quotes.newInvoice"]),("musteriler",l["quotes.clients"])):
                try:
                    btn(pg,lab).click(); pg.wait_for_timeout(700); check(pg,f"{lang}-{w}-{k}",lang,w,"quotes-"+k)
                    if lang=="en" and w==360: snap(pg,f"en-360-{k}",full=True)
                    if lang in ("fr","zh") and w==360 and k=="yeni-fatura": snap(pg,f"{lang}-360-{k}",full=True)
                    go(pg,""); go(pg,"quotes")
                except Exception as e: log("TEKLIF-HATA",lang,w,k,e)
            go(pg,"settings")
            try:
                btn(pg,l["settings.deleteAll"]).click(); pg.wait_for_selector("dialog[open]",timeout=4000); pg.wait_for_timeout(300)
                check(pg,f"{lang}-{w}-dlg-silonay",lang,w,"settings")
                if w==360 and lang in ("en","de","fr"): snap(pg,f"{lang}-360-dlg-silonay")
                btn(pg,l["common.cancel"]).click(); pg.wait_for_timeout(300)
                n=pg.evaluate("document.querySelectorAll('dialog[open]').length"); log("silonay iptal sonrasi acik pencere:",n)
            except Exception as e: log("SILONAY-HATA",lang,w,e)
            if w==360:
                try:
                    pg.locator("#btn-restore").scroll_into_view_if_needed(); snap(pg,f"{lang}-360-veri-dugmeleri",el=pg.locator("#btn-restore").locator("xpath=.."))
                except Exception as e: log("VERI-DUGME-HATA",e)
                try: snap(pg,f"{lang}-360-lisans",el=pg.locator("#settings-licenses"))
                except Exception as e: log("LISANS-HATA",e)
                log(f"LISANS {lang}:", pg.locator("#settings-licenses").inner_text().replace("\n"," / ")[:400])
        pg.set_viewport_size({"width":360,"height":800})
        # guncelleme denetimi
        if lang in ("en","de"):
            go(pg,"")
            try:
                pg.locator("#update-btn").click(); pg.wait_for_timeout(3500)
                log(f"GUNCELLEME {lang}: dlg={pg.evaluate('document.querySelectorAll(\"dialog[open]\").length')} toast={pg.locator('#toast-region').inner_text()[:150]!r}")
                snap(pg,f"{lang}-360-guncelleme-denetimi"); esc(pg)
            except Exception as e: log("GUNCELLEME-HATA",e)
            # kurulum bandi (sentetik beforeinstallprompt)
            pg.evaluate("window.dispatchEvent(new Event('beforeinstallprompt'))"); pg.wait_for_timeout(500)
            check(pg,f"{lang}-360-kurulum-bandi",lang,360,"bant"); snap(pg,f"{lang}-360-kurulum-bandi")
            pg.set_viewport_size({"width":1280,"height":800}); pg.wait_for_timeout(300); check(pg,f"{lang}-1280-kurulum-bandi",lang,1280,"bant")
            pg.set_viewport_size({"width":360,"height":800})
        # koyu tema
        if lang in ("en","tr"):
            theme(pg,"dark")
            for w in WIDTHS:
                pg.set_viewport_size({"width":w,"height":800}); pg.wait_for_timeout(250)
                for rt in ROUTES:
                    go(pg,rt); check(pg,f"{lang}-{w}-koyu-{rt or 'ana'}",lang,w,rt)
                    if lang=="en" and w==360:
                        log(f"KONTRAST koyu #{rt}:",pg.evaluate(CONTRAST))
                        if rt in ("",("shifts" if SITE=="workbench" else "quotes"),"settings"): snap(pg,f"en-360-koyu-{rt or 'ana'}",full=(rt!="settings"))
                    if lang=="tr" and w==1280 and rt=="quotes": snap(pg,"tr-1280-koyu-quotes",full=True)
            pg.set_viewport_size({"width":360,"height":800})
            if SITE=="workbench" and lang=="en":
                go(pg,"shifts"); btn(pg,l["shifts.staff.add"]).click(); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(300)
                log("KONTRAST koyu pencere:",pg.evaluate(CONTRAST)); snap(pg,"en-360-koyu-dlg-staff"); esc(pg)
            if SITE=="quote" and lang=="en":
                go(pg,"quotes"); pg.locator("#panel table td button").first.click(); pg.wait_for_timeout(700); snap(pg,"en-360-koyu-quote-detay",full=True); log("KONTRAST koyu detay:",pg.evaluate(CONTRAST))
            theme(pg,"light")
        # uzun metin / buyuk sayi / gecersiz girdi (yalniz en)
        if lang=="en":
            LONG="Maximiliana Konstantinopoulou-Wolfeschlegelsteinhausenbergerdorff Featherstonehaugh Ltd"
            go(pg,"quotes")
            try:
                btn(pg,l["quotes.newQuote"]).click(); pg.wait_for_timeout(700)
                cs=pg.locator("#quotes-client"); opts=cs.locator("option").all()
                cs.select_option(index=1 if len(opts)>1 else 0)
                pg.get_by_label("Description").first.fill(LONG+" "+LONG)
                pg.get_by_label("Quantity").first.fill("abc"); pg.get_by_label("Unit price").first.fill("-5")
                btn(pg,"Save").click(); pg.wait_for_timeout(700)
                check(pg,"en-360-hatali-girdi",lang,360,"form-hata"); snap(pg,"en-360-hatali-girdi",full=True)
                pg.get_by_label("Quantity").first.fill("999999"); pg.get_by_label("Unit price").first.fill("99999999.99")
                pg.wait_for_timeout(400); snap(pg,"en-360-buyuk-sayi-form",full=True)
                btn(pg,"Save").click(); pg.wait_for_timeout(900)
                check(pg,"en-360-buyuk-sayi-kayit",lang,360,"buyuk"); snap(pg,"en-360-buyuk-sayi-kayit",full=True)
                go(pg,""); go(pg,"quotes"); check(pg,"en-360-buyuk-sayi-liste",lang,360,"buyuk-liste"); snap(pg,"en-360-buyuk-sayi-liste",full=True)
                pg.set_viewport_size({"width":1280,"height":800}); pg.wait_for_timeout(300); check(pg,"en-1280-buyuk-sayi-liste",lang,1280,"buyuk-liste")
                pg.set_viewport_size({"width":360,"height":800})
            except Exception as e: log("UZUN-HATA quotes",e)
            if SITE=="workbench":
                try:
                    go(pg,"shifts"); btn(pg,l["shifts.staff.add"]).click(); pg.wait_for_selector("dialog[open]")
                    ins=pg.locator("dialog[open] input"); ins.nth(0).fill(LONG[:80]); ins.nth(1).fill("Senior Assistant Pastry Chef and Weekend Inventory Coordinator"[:80])
                    pg.locator("dialog[open] button[type=submit]").click(); pg.wait_for_timeout(700)
                    log("uzun personel kayit sonrasi acik pencere:",pg.evaluate("document.querySelectorAll('dialog[open]').length"))
                    for w in WIDTHS:
                        pg.set_viewport_size({"width":w,"height":800}); pg.wait_for_timeout(300); check(pg,f"en-{w}-uzun-personel",lang,w,"uzun-personel")
                        if w in (360,1280): snap(pg,f"en-{w}-uzun-personel",full=True)
                    pg.set_viewport_size({"width":360,"height":800})
                except Exception as e: log("UZUN-HATA shifts",e)
        log(f"SAYFA-HATALARI {lang}: {errs[:5]}")
        ctx.close()
    # iOS kurulum seridi
    for lang in ("en","zh"):
        ctx=b.new_context(locale=LOC[lang],viewport={"width":360,"height":800},service_workers="block",user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1")
        pg=ctx.new_page(); pg.goto(B); pg.wait_for_selector("#panel h2"); pg.wait_for_timeout(600)
        check(pg,f"{lang}-360-ios-serit",lang,360,"ios"); snap(pg,f"{lang}-360-ios-serit")
        ctx.close()
    b.close()
log(f"BITTI goruntu={shots[0]} oto={auto[0]} sure={int(time.time()-T0)}s")
print("SONUC: GECTI")
