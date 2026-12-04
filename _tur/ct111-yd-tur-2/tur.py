HELPERS_JS = r"""
window.__lines = el => { const r = document.createRange(); r.selectNodeContents(el); return new Set([...r.getClientRects()].filter(x => x.width > 0 && x.height > 0).map(x => Math.round(x.top / 4))).size; };
window.__vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
window.__broken = (sel) => { const out = []; const seen = new Set();
  for (const root of document.querySelectorAll(sel)) { if (!__vis(root)) continue;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.parentElement || !__vis(n.parentElement) || n.parentElement.closest('#print-root, option, textarea, [aria-hidden=true]')) continue;
      const re = /[^\s]+/g; let m; const t = n.textContent;
      while ((m = re.exec(t))) { const word = m[0]; if (word.length < 4 || /[　-鿿＀-￯]/.test(word) || /[-–—\/·.:,;|()]/.test(word)) continue;
        const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + word.length);
        const tops = new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top / 4)));
        if (tops.size > 1 && !seen.has(word)) { seen.add(word); out.push(word); } } } }
  return out; };
window.__commaStart = (sel) => { const out = [];
  for (const root of document.querySelectorAll(sel)) { if (!__vis(root)) continue;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) { const t = n.textContent;
      for (let i = 1; i < t.length; i++) { if (!',;、'.includes(t[i]) || t[i - 1] === ' ') continue;
        const a = document.createRange(); a.setStart(n, i - 1); a.setEnd(n, i); const b = document.createRange(); b.setStart(n, i); b.setEnd(n, i + 1);
        const ra = a.getClientRects()[0], rb = b.getClientRects()[0]; if (ra && rb && rb.top > ra.bottom - 2) out.push(t.slice(Math.max(0, i - 12), i + 6)); } } }
  return out; };
"""
import os, re, sys, json, pathlib
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]; pathlib.Path(C).mkdir(parents=True,exist_ok=True)
LANGS=["en","de","fr","es","zh","tr"]
STUB="window.__prints=0; window.print=()=>{window.__prints+=1};"
ok=[];bad=[];N=[0]
def chk(c,n,d=""):
    (ok if c else bad).append(n); print(("PASS " if c else "FAIL ")+n+("" if c else f"  [{str(d)[:500]}]"),flush=True)
def shot(pg,name,full=False):
    N[0]+=1
    try: pg.screenshot(path=f"{C}/{N[0]:02d}-{name}.png",full_page=full)
    except Exception as e: print("SHOT-ERR",name,e)
def go(pg,h): pg.evaluate("h=>{location.hash=h}",h if h.startswith("#") else "#/"+h); pg.wait_for_timeout(650)
def setlang(pg,l): pg.locator("#lang-select").select_option(l); pg.wait_for_timeout(700)
def lab(pg,label,val): pg.locator("#checkin-form").get_by_label(label,exact=True).fill(val)
def make_job(pg,name,model,problem,est,fee,dep,phone,serial):
    go(pg,"board"); go(pg,"checkin"); pg.wait_for_selector("#checkin-form",timeout=8000)
    lab(pg,"Phone",phone); lab(pg,"Name",name); lab(pg,"Make and model",model)
    lab(pg,"IMEI / serial number",serial); lab(pg,"What's wrong (customer's words)",problem)
    if est: lab(pg,"Estimate",est)
    if fee: lab(pg,"Diagnosis fee",fee)
    if dep: lab(pg,"Deposit received",dep)
    pg.wait_for_timeout(950); pg.click("#ci-save"); pg.wait_for_selector("#ci-saved",timeout=8000); pg.wait_for_timeout(950)
def card(pg,text):
    c=pg.locator(f"article.job-card:has-text('{text}')")
    if c.count()==0:
        for i in range(pg.locator("#panel [role=tab]").count()):
            pg.locator("#panel [role=tab]").nth(i).click(); pg.wait_for_timeout(400)
            if c.count(): break
    return c
def seed(pg):
    make_job(pg,"Ayse Demir","iPhone 13","Cracked screen","150.00","10.00","20.25","5551234567","356938035643809")
    make_job(pg,"Maximilian-Alexander Wolfeschlegelsteinhausen","Samsung Galaxy Z Fold6 Ultra Limited Edition 1TB Phantom Black","Screen flickers after a drop, hinge squeaks, back glass cracked","9999.99","","","5559876543","359876543210987")
    go(pg,"board")
    for lbl in ("Diagnosing","In repair","Ready for pickup"):
        card(pg,"Ayse Demir").locator("select").select_option(label=lbl); pg.wait_for_timeout(750)
        if pg.locator("dialog[open]").count():
            pg.wait_for_timeout(900); pg.locator("dialog[open] button[value=ok]").click(); pg.wait_for_timeout(500)
    go(pg,"board")
    card(pg,"Ayse Demir").locator("a.job-ticket").click(); pg.wait_for_selector("#pk-totals",timeout=8000)
    h=pg.evaluate("location.hash")
    for kind,nm,q,pr in (("Labor","Screen replacement","1","100.00"),("Part","OLED panel","2","24.99")):
        pg.locator("#ln-kind").select_option(label=kind); pg.locator("#ln-name").fill(nm)
        pg.locator("#ln-form").get_by_label("Qty",exact=True).fill(q); pg.locator("#ln-form").get_by_label("Price",exact=True).fill(pr)
        pg.wait_for_timeout(950); pg.locator("#ln-add").click(); pg.wait_for_timeout(700)
    pg.locator("#pay-amount").fill("50.00"); pg.wait_for_timeout(950); pg.locator("#pay-add").click(); pg.wait_for_timeout(800)
    return h
TOO={"en":"too large","de":"zu groß","fr":"trop élevé","es":"demasiado grande","zh":"太大","tr":"çok büyük"}
GEN=["Enter an amount like 12.50"]
MEAS=r"""()=>{const o={};const de=document.documentElement;o.hscroll=de.scrollWidth-innerWidth;
 o.clippedBtns=[...document.querySelectorAll('#panel button,#panel a.btn,#main-nav a,.app-header button,.tab,[role=tab]')].filter(e=>__vis(e)&&!e.closest('#print-root')&&e.tagName!=='SELECT').map(e=>{const r=e.getBoundingClientRect();let bad=[];if(r.right>innerWidth+1||r.left<-1)bad.push('viewport');
   for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const cs=getComputedStyle(p);if(/(auto|scroll|hidden)/.test(cs.overflowX)){const pr=p.getBoundingClientRect();if(r.right>pr.right+1||r.left<pr.left-1){bad.push('anc:'+(p.id||p.className).toString().slice(0,20));break}}}
   return bad.length?[(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,25),bad.join()]:null}).filter(Boolean);
 o.multiline=[...document.querySelectorAll('#panel button,#panel a.btn,#main-nav a,.app-header button:not(.icon-btn),.tab,[role=tab],#pwa-bar button')].filter(e=>__vis(e)&&!e.closest('#print-root')&&e.tagName!=='SELECT'&&__lines(e)>1).map(e=>[(e.innerText||'').trim().replace(/\n/g,'/').slice(0,30),__lines(e)]);
 o.broken=__broken('#panel, .app-header, #main-nav');
 o.tables=[...document.querySelectorAll('#panel .table-wrap')].filter(__vis).map(w=>({fit:w.scrollWidth<=w.clientWidth+1,stacked:w.classList.contains('is-stacked')})).filter(x=>!x.fit);
 o.ph=[...document.querySelectorAll('#panel input[type=search]')].filter(__vis).map(i=>{const cs=getComputedStyle(i);const c=document.createElement('canvas').getContext('2d');c.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;return c.measureText(i.placeholder).width>i.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight)+0.5?i.placeholder:null}).filter(Boolean);
 o.labels=[...document.querySelectorAll('#panel label')].filter(__vis).filter(l=>l.getBoundingClientRect().width>4&&l.scrollWidth>l.clientWidth+1).map(l=>l.textContent.trim().slice(0,25));
 o.text=document.body.innerText; o.nulls=/\bnull\b|NaN|undefined|-\$0\.00/.test(document.body.innerText.replace(/[\s\S]*/,m=>m)); return o}"""
ENWORDS=["Save","Delete","Cancel","Search","Settings","Edit","Print","Back","Customer","Repair","Deposit","Phone","Close"]
TRCH=re.compile(r"[ğşıİĞŞ]")
def lang_contam(l,txt):
    out=[]
    if l=="en" and TRCH.search(txt): out.append("TR harf:"+"".join(sorted(set(TRCH.findall(txt)))))
    if l in("tr","zh","de","fr","es"):
        for w in ENWORDS:
            if re.search(r"(^|\n|\s)"+w+r"(\s|\n|$)",txt): out.append("EN:"+w)
    return out
with sync_playwright() as p:
    br=p.chromium.launch()
    for w in (345,360,768):
        c=br.new_context(viewport={"width":w,"height":900},service_workers="block",locale="en-US"); c.add_init_script(STUB)
        pg=c.new_page(); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        pg.goto(B); pg.wait_for_selector("#panel > *",timeout=20000)
        pg.evaluate("()=>{"+HELPERS_JS+"}")
        try: pkh=seed(pg)
        except Exception as e:
            chk(False,f"{w} seed",repr(e)[:300]); shot(pg,f"{w}-seed-hata"); c.close(); continue
        for l in LANGS:
            setlang(pg,l)
            for scr in ("board","checkin","find","pickup","settings"):
                go(pg,pkh if scr=="pickup" else scr); pg.wait_for_timeout(300)
                m=pg.evaluate(MEAS); tag=f"{w} {l} {scr}"
                chk(m["hscroll"]<=1,f"{tag}: sayfa yatay tasma yok",m["hscroll"])
                chk(not m["clippedBtns"],f"{tag}: dugme kesik/kaydirma arkasinda degil",m["clippedBtns"][:3])
                chk(not m["multiline"],f"{tag}: dugme tek satir",m["multiline"][:3])
                chk(not m["broken"],f"{tag}: kelime ortasi bolunme yok",m["broken"][:4])
                chk(not m["tables"],f"{tag}: tablo kabi tasmiyor",m["tables"])
                chk(not m["ph"],f"{tag}: arama yer tutucusu sigar",m["ph"])
                chk(not m["labels"],f"{tag}: etiket tasmiyor",m["labels"])
                chk(not re.search(r"\bnull\b|NaN|undefined|-\$0\.00",m["text"]),f"{tag}: null/NaN/-$0.00 yok")
                lc=lang_contam(l,m["text"])
                chk(not lc,f"{tag}: dil karisimi yok",lc)
                if scr=="checkin" and w in(345,360) and l in("de","fr","es","en"):
                    try: pg.locator("#panel .card:has(#ci-price, [id*=price], input)").last.scroll_into_view_if_needed(); pg.evaluate("window.scrollTo(0,document.body.scrollHeight)"); pg.wait_for_timeout(300)
                    except Exception: pass
                    shot(pg,f"{w}-{l}-checkin-unten")
                if scr=="pickup" and w in(360,768) and l in("en","de","es","zh","tr"):
                    pg.evaluate("window.scrollTo(0,0)"); 
                    try: pg.locator("#panel .table-wrap").first.scroll_into_view_if_needed(); pg.wait_for_timeout(200)
                    except Exception: pass
                    shot(pg,f"{w}-{l}-pickup-tablo")
                if scr=="board" and w in(360,768) and l in("de","es","tr"):
                    pg.evaluate("window.scrollTo(0,0)"); shot(pg,f"{w}-{l}-board")
                if scr=="find" and w in(360,768) and l in("de","es"):
                    pg.evaluate("window.scrollTo(0,0)"); shot(pg,f"{w}-{l}-find")
            # B3
            go(pg,pkh); pg.locator("#pay-amount").fill("99999999999999999999"); pg.locator("#pay-add").click(); pg.wait_for_timeout(500)
            msg=pg.evaluate("()=>document.querySelector('#pay-amount')?.closest('.field')?.querySelector('.field-error')?.textContent??''")
            chk(TOO[l] in msg,f"B3 {w} {l}: cok buyuk iletisi",msg)
            pg.locator("#pay-amount").fill("")
            # roller
            r=pg.evaluate("""()=>[...document.querySelectorAll('#panel .table-wrap')].filter(__vis).map(w=>{const t=w.querySelector('table');return{st:w.classList.contains('is-stacked'),t:t.getAttribute('role'),r:t.querySelector('tbody tr')?.getAttribute('role'),c:t.querySelector('tbody td')?.getAttribute('role')}})""")
            chk(all((x['t']=='table' and x['r']=='row' and x['c']=='cell') if x['st'] else (x['t'] is None and x['r'] is None and x['c'] is None) for x in r),f"roller {w} {l}",r)
            if w<=768 and l in("en","de"): 
                chk(any(x['st'] for x in r),f"{w} {l}: kart gorunumu etkin (bilgi)",r)
            # kart gorunumunde islem tiklanabilir
            btns=pg.evaluate("""()=>[...document.querySelectorAll('#panel .table-wrap.is-stacked .btn')].filter(__vis).map(b=>{b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();const e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return(e===b||b.contains(e))?null:b.textContent.trim()}).filter(Boolean)""")
            chk(not btns,f"{w} {l}: kart islemleri ustte/tiklanabilir",btns)
            # pencere + dil degisimi / rota
            go(pg,pkh); pg.locator("input[name=pk-tried][value=yes]").check(); pg.wait_for_timeout(900)
            pg.click("#pk-handover"); 
            try: pg.wait_for_selector("dialog[open]",timeout=4000)
            except Exception: pass
            n1=pg.locator("dialog[open]").count()
            nl=LANGS[(LANGS.index(l)+1)%6]; setlang(pg,nl); n2=pg.locator("dialog[open]").count()
            if n2: shot(pg,f"{w}-{l}-to-{nl}-dialogacik")
            chk(n1==1 and n2<=1,f"{w} {l}->{nl}: dil degisince pencere (once {n1}, sonra {n2})")
            if n2:
                txt=pg.locator("dialog[open]").inner_text(); chk(not lang_contam(nl,txt),f"{w}: acik pencere yeni dilde",txt[:80])
            go(pg,"board"); n3=pg.locator("dialog[open]").count(); chk(n3==0,f"{w} {l}: rota degisince pencere 0",n3)
            setlang(pg,l)
        chk(not errs,f"{w}: sayfa hatasi yok",errs[:2])
        c.close()
    br.close()
print(f"SONUC: {len(ok)} gecti / {len(bad)} kaldi")
