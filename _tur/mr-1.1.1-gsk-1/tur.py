import os, json, time
from playwright.sync_api import sync_playwright
B=os.environ["BASE"].rstrip("/")+"/"; C=os.environ["CIKTI"]
LANGS=["en","de","fr","es","tr","zh"]; WS=[345,360,390,768]
MEAS=r"""() => { const out=[]; const cw=document.documentElement.clientWidth, sw=document.documentElement.scrollWidth;
 for (const row of document.querySelectorAll('#meters-card .meterrow')) {
  const g=(s)=>{const e=row.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect(); if(!r.width) return null; return {l:Math.round(r.left),t:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),h:Math.round(r.height),w:Math.round(r.width)};};
  const rr=row.getBoundingClientRect(); const lab=row.querySelector('label');
  const parts={icon:g('.mr-icon'),label:g('label'),unit:g('.unit, select.unit-select'),input:g('.meter-input'),thumb:g('.thumb'),cam:g('.iconbtn')};
  const items=Object.entries(parts).filter(([k,v])=>v);
  const ov=[]; for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i][1],b=items[j][1]; if(a.l<b.r-1&&b.l<a.r-1&&a.t<b.b-1&&b.t<a.b-1) ov.push(items[i][0]+'/'+items[j][0]);}
  const tops=new Set(items.map(([k,v])=>Math.round(v.t+v.h/2)));
  const lh=parseFloat(getComputedStyle(lab).lineHeight)||20;
  out.push({label:lab.textContent, unitTxt:(row.querySelector('select.unit-select')?row.querySelector('select.unit-select').selectedOptions[0].textContent:(row.querySelector('.unit')||{}).textContent), rowH:Math.round(rr.height), rowR:Math.round(rr.right), parts, ov,
    labelLines:Math.round(lab.getBoundingClientRect().height/lh), inSW:row.querySelector('.meter-input').scrollWidth, inCW:row.querySelector('.meter-input').clientWidth,
    line1:parts.label&&parts.unit? Math.abs((parts.label.t+parts.label.b)/2-(parts.unit.t+parts.unit.b)/2)<14 : null,
    line2:parts.input&&parts.cam? Math.abs((parts.input.t+parts.input.b)/2-(parts.cam.t+parts.cam.b)/2)<6 && parts.input.t>parts.label.b-2 : null});
 }
 return {cw,sw,rows:out}; }"""
def log(*a): print(*a, flush=True)
with sync_playwright() as p:
    b=p.chromium.launch()
    for theme in ("light","dark"):
        c=b.new_context(viewport={"width":360,"height":900},locale="en-US",color_scheme=theme,service_workers="block"); pg=c.new_page()
        pg.goto(B+"#/home"); pg.wait_for_selector("#load-sample"); pg.click("#load-sample"); pg.wait_for_selector("#report-head",timeout=90000); pg.wait_for_timeout(1200)
        rep=pg.url; log("rapor url",rep)
        # 14 hane bir sayaca, cok uzun deger
        pg.fill("#meter-electric","12345678901234"); pg.locator("#meter-electric").dispatch_event("change"); pg.wait_for_timeout(900)
        pg.goto(B+"#/settings"); pg.wait_for_selector(f"#theme-{theme}"); pg.wait_for_timeout(900); pg.click(f"#theme-{theme}"); pg.wait_for_timeout(500)
        for lang in LANGS:
            pg.goto(B+"#/settings"); pg.wait_for_selector("#set-lang"); pg.select_option("#set-lang",lang); pg.wait_for_timeout(600)
            for w in WS:
                pg.set_viewport_size({"width":w,"height":900}); pg.goto(rep); pg.wait_for_selector("#meters-card"); pg.wait_for_timeout(500)
                pg.evaluate("() => { const t=document.getElementById('toast-region'); if(t) t.replaceChildren(); document.querySelectorAll('.toast').forEach(e=>e.remove()); }")
                m=pg.evaluate(MEAS)
                bad=[r for r in m["rows"] if r["ov"] or r["line1"] is False or r["line2"] is False or r["inSW"]>r["inCW"]+1 or r["rowR"]>m["cw"]]
                log(f"OLCU {theme} {lang} {w}: sw={m['sw']} cw={m['cw']} tasma={'VAR' if m['sw']>m['cw'] else 'yok'} sorunlu_satir={len(bad)}")
                for r in m["rows"]:
                    log("   ", json.dumps({k:r[k] for k in ("label","unitTxt","rowH","labelLines","ov","line1","line2","inSW","inCW")},ensure_ascii=False), "unit",r["parts"]["unit"], "input",r["parts"]["input"], "cam",r["parts"]["cam"], "thumb",r["parts"]["thumb"])
                if lang in ("en","de","fr","tr","zh") or w==345:
                    pg.locator("#meters-card").screenshot(path=f"{C}/mr-{theme}-{lang}-{w}.png")
        # sekme sirasi (en 360)
        pg.goto(B+"#/settings"); pg.wait_for_selector("#set-lang"); pg.select_option("#set-lang","en"); pg.wait_for_timeout(500)
        pg.set_viewport_size({"width":360,"height":900}); pg.goto(rep); pg.wait_for_selector("#meters-card"); pg.wait_for_timeout(400)
        pg.focus("#meter-electric"); seq=[]
        for i in range(8):
            seq.append(pg.evaluate("() => { const e=document.activeElement; const r=e.getBoundingClientRect(); return (e.id||e.className)+'@'+Math.round(r.top); }")); pg.keyboard.press("Tab")
        log("SEKME", theme, seq)
        pg.focus("#meter-electric"); pg.keyboard.press("Tab"); pg.wait_for_timeout(200)
        pg.locator("#meters-card").screenshot(path=f"{C}/mr-{theme}-odak-360.png")
        # 1280
        pg.set_viewport_size({"width":1280,"height":900}); pg.goto(rep); pg.wait_for_selector("#meters-card"); pg.wait_for_timeout(500)
        pg.locator("#meters-card").screenshot(path=f"{C}/mr-{theme}-en-1280.png")
        m=pg.evaluate(MEAS); log("OLCU 1280",theme,"sw",m["sw"],"cw",m["cw"],[ (r["ov"],r["line1"],r["line2"]) for r in m["rows"]])
        c.close()
    b.close()
print("SONUC: BITTI")
