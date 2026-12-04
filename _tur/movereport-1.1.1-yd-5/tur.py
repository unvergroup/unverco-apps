import os, time, json, re
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
LOC={"en":"en-US","de":"de-DE","fr":"fr-FR","es":"es-ES","zh":"zh-CN","tr":"tr-TR"}
res=[]; bulgu=[]
def R(n, ok, d=""):
    res.append(ok); print(("PASS " if ok else "FAIL ")+n+(("  ["+str(d)+"]") if d else ""), flush=True)
MEAS = """() => {
 const o = {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bad: [], txt: ''};
 const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
 for (const e of document.querySelectorAll('button, .btn, a.btn')) { if (!vis(e)) continue; const r = e.getBoundingClientRect();
   const clipped = e.scrollWidth > e.clientWidth + 1; const tops = new Set(); const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { if (!n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) tops.add(Math.round(q.top / 6)); }
   const lines = tops.size; const out = r.right > innerWidth + 1 || r.left < -1;
   if (clipped || lines >= 2 || out) o.bad.push({t: (e.innerText||'').trim().slice(0,30), h: Math.round(r.height), lines, clipped, out}); }
 for (const e of document.querySelectorAll('input, select, textarea, h1, h2, h3, .card, p, span')) { if (!vis(e)) continue; if (['INPUT','SELECT','TEXTAREA'].includes(e.tagName) ? e.scrollWidth > e.clientWidth + 1 && e.tagName!=='SELECT' && false : false) o.bad.push({el: e.tagName}); }
 const t = document.body.innerText; o.txt = t; o.nulls = (t.match(/\\bnull\\b|NaN|undefined|-\\$0\\.00|\\[object/g) || []);
 o.dlg = document.querySelectorAll('dialog[open]').length; return o; }"""
def chk(pg, tag, shot=False):
    m=pg.evaluate(MEAS); w=m["sw"]<=m["cw"]+1
    if not w or m["bad"] or m["nulls"]:
        bulgu.append((tag,m["sw"],m["cw"],m["bad"][:4],m["nulls"]))
    print(f"  [{tag}] sw={m['sw']} cw={m['cw']} badbtn={m['bad'][:3]} nulls={m['nulls']} dlg={m['dlg']}", flush=True)
    if shot: pg.screenshot(path=f"{C}/{tag}.png")
    return m
with sync_playwright() as p:
    b=p.chromium.launch(ignore_default_args=["--hide-scrollbars"])
    for lang,loc in LOC.items():
        for w in (360,768,1280):
            c=b.new_context(viewport={"width":w,"height":800},locale=loc,service_workers="block",accept_downloads=True); pg=c.new_page(); errs=[]
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(B+"#/home"); pg.wait_for_selector("#load-sample"); chk(pg,f"{lang}-{w}-bos",shot=(w==360 or lang=="de"))
            pg.click("#load-sample"); pg.wait_for_selector("#report-head, #compare-head", timeout=60000); pg.wait_for_timeout(400)
            pg.screenshot(path=f"{C}/{lang}-{w}-ornek-bildirim.png")
            chk(pg,f"{lang}-{w}-rapor",shot=True)
            # oda
            pg.locator(".roomcard:not(.add)").first.click(); pg.wait_for_selector("#items .item"); pg.wait_for_timeout(400)
            # bildirim oda kartlarina bindi mi (madde 11): rota degisince toast sayisi
            tc=pg.locator(".toast").count()
            chk(pg,f"{lang}-{w}-oda",shot=True)
            if tc: print("  toast sayisi odada:", tc)
            # sayac 14 hane: rapor ekraninda meter alanlari
            pg.goto(B+"#/home"); pg.wait_for_selector(".propcard"); 
            if w==1280: pg.screenshot(path=f"{C}/{lang}-1280-home.png")
            logo=pg.evaluate("()=>{const e=document.querySelector('.sidebar img, aside img, nav img, .brand img'); if(!e) return null; const r=e.getBoundingClientRect(); return [Math.round(r.width),Math.round(r.height)]}")
            if w==1280 and lang in("en","de"): print("  logo boyutu:", logo)
            pg.goto(B+"#/settings"); pg.wait_for_selector("#open-help"); chk(pg,f"{lang}-{w}-ayarlar",shot=(w==360))
            pg.click("#open-help"); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(400)
            d=pg.evaluate("()=>{const d=document.querySelector('dialog[open]'); const r=d.getBoundingClientRect(); const x=d.querySelector('button'); return {l:r.left,r:r.right,iw:innerWidth,cw:document.documentElement.clientWidth,sw:d.scrollWidth,cwd:d.clientWidth}}")
            R(f"{lang}-{w} yardim penceresi yatay tasmaz ve sag kenar clientWidth icinde", d["r"]<=d["cw"]+1 and d["sw"]<=d["cwd"]+1, str(d))
            chk(pg,f"{lang}-{w}-yardim",shot=(w==360))
            # pencere acikken rota
            pg.evaluate("()=>{location.hash='#/home'}"); pg.wait_for_timeout(500); n0=pg.evaluate("()=>document.querySelectorAll('dialog[open]').length")
            pg.evaluate("()=>{history.back()}"); pg.wait_for_timeout(500); n1=pg.evaluate("()=>document.querySelectorAll('dialog[open]').length")
            R(f"{lang}-{w} rota degisince dialog 0, geri donunce <=1", n0==0 and n1<=1, f"{n0},{n1}")
            if w==360:
                # pencere acikken dil degisimi
                other = "de" if lang!="de" else "fr"
                if n1==0 or True:
                    pg.goto(B+"#/settings"); pg.wait_for_selector("#open-help"); pg.click("#open-help"); pg.wait_for_selector("dialog[open]")
                    pg.evaluate("(o)=>{const s=document.getElementById('set-lang'); s.value=o; s.dispatchEvent(new Event('change',{bubbles:true}))}", other); pg.wait_for_timeout(800)
                    nd=pg.evaluate("()=>document.querySelectorAll('dialog[open]').length"); h1=pg.evaluate("()=>document.documentElement.lang")
                    R(f"{lang}->{other} pencere acikken dil degisimi: pencere <=1 ve dil {h1}", nd<=1, f"{nd} {h1}")
                    pg.screenshot(path=f"{C}/{lang}-dil-degisim-pencereli.png")
                # geri yukleme onayi
                pg.goto(B+"#/settings"); pg.wait_for_selector("#backup-export")
                if lang=="en" or True:
                    with pg.expect_download() as dl: pg.click("#backup-export")
                    bp=f"/tmp/y-{lang}.json"; dl.value.save_as(bp)
                    # dil degisimini geri al (secici dilini sifirla degil; mevcut dil other olabilir)
                    with pg.expect_file_chooser() as fc: pg.click("#backup-import")
                    fc.value.set_files(bp); pg.wait_for_selector("#confirm-ok", timeout=15000); pg.wait_for_timeout(300)
                    ok=pg.evaluate("()=>{const e=document.getElementById('confirm-ok'); const r=e.getBoundingClientRect(); const cs=getComputedStyle(e); const lh=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.3; return {t:e.innerText,h:Math.round(r.height),lines:Math.round((r.height-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom))/lh),clip:e.scrollWidth>e.clientWidth+1, c:document.getElementById('confirm-cancel').getBoundingClientRect().height}}")
                    R(f"{lang}->{other} 360 geri yukleme onay dugmesi '{ok['t']}' yukseklik {ok['h']} (tek satir ~46)", ok['h']<=50 and not ok['clip'], str(ok))
                    pg.screenshot(path=f"{C}/{lang}-geri-yukle-onay.png"); pg.click("#confirm-cancel")
            R(f"{lang}-{w} sayfa hatasi yok", not errs, errs)
            c.close()
    # sayac 14 hane (en, 360/1024)
    for w in (360,1024):
        c=b.new_context(viewport={"width":w,"height":800},locale="en-US",service_workers="block"); pg=c.new_page()
        pg.goto(B+"#/home"); pg.wait_for_selector("#load-sample"); pg.click("#load-sample"); pg.wait_for_selector("#report-head, #compare-head", timeout=60000)
        pg.evaluate("()=>{location.hash=document.querySelector('a[href*=\"#/report\"]')?.getAttribute('href').replace(/^.*#/,'#')||location.hash}"); pg.wait_for_timeout(700)
        info=pg.evaluate("()=>[...document.querySelectorAll('input[maxlength=\"14\"]')].map(i=>{i.value='12345678901234'; i.dispatchEvent(new Event('input',{bubbles:true})); return {sw:i.scrollWidth,cw:i.clientWidth,v:i.value.length}})")
        print("sayac alanlari", w, info); pg.screenshot(path=f"{C}/sayac-{w}.png")
        R(f"sayac {w}: 14 hane sigiyor", len(info)>0 and all(i["sw"]<=i["cw"] for i in info), str(info)); c.close()
    b.close()
print("BULGU-OZET:", json.dumps(bulgu, ensure_ascii=False)[:6000])
print("SONUC:", sum(res), "gecti /", len(res)-sum(res), "kaldi"); print("SONUC: GECTI" if all(res) else "SONUC: KALDI")
