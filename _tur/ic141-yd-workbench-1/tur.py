import os, re, json, traceback
from playwright.sync_api import sync_playwright

B = os.environ["BASE"]; C = os.environ["CIKTI"]
LANGS = ["en", "de", "fr", "es", "zh", "tr"]
WIDTHS = [360, 768, 1280]
LOG = []
def log(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.append(s)

MEASURE = r"""
() => {
  const out = {hscroll: null, split: [], twoLine: [], clipped: [], scroller: [], bad: [], dialogs: 0, foreign: [], vals: []};
  const de = document.documentElement;
  if (de.scrollWidth > innerWidth + 1) out.hscroll = [de.scrollWidth, innerWidth];
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('[hidden]'); };
  const tag = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '');
  const lines = (range) => { const tops = new Set(); for (const r of range.getClientRects()) { if (r.width > 0.5) tops.add(Math.round(r.top / 4)); } return tops.size; };
  const root = document.body;
  // kelime bolunmesi (bosluklu diller) + kisa ogelerin cok satiri
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n; let count = 0;
  while ((n = walker.nextNode())) {
    const p = n.parentElement; if (!p || !vis(p) || /^(SCRIPT|STYLE|OPTION)$/.test(p.tagName)) continue;
    const t = n.nodeValue; if (!t.trim()) continue;
    const re = /\S+/g; let m;
    while ((m = re.exec(t))) {
      const w = m[0]; if (w.length < 4 || w.includes('-') || w.includes('/')) continue;
      const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + w.length);
      if (lines(r) > 1 && out.split.length < 25) out.split.push([w, tag(p), p.closest('dialog') ? 'dlg' : '']);
    }
    // zh: bosluksuz; kisa ogelerde (btn, th, stat-value, badge, tab, h1-h3) cok satirli metin
    if (/[一-鿿]/.test(t) && p.closest('.btn,th,.stat-value,.badge,[role=tab],h1,h2,h3,.stat-label')) {
      const r = document.createRange(); r.selectNodeContents(n);
      if (lines(r) > 1 && out.split.length < 25) out.split.push([t.trim().slice(0, 30), tag(p), 'zh-multiline']);
    }
  }
  // iki satir dugme + kesik dugme
  for (const b of document.querySelectorAll('button, a.btn, [role=tab]')) {
    if (!vis(b)) continue;
    const r = document.createRange(); r.selectNodeContents(b);
    const L = lines(r);
    if (L > 1 && out.twoLine.length < 20) out.twoLine.push([b.textContent.trim().slice(0, 40), tag(b), L, Math.round(b.getBoundingClientRect().height)]);
    const br = b.getBoundingClientRect();
    if (br.right > innerWidth + 1 || br.left < -1) { if (out.clipped.length < 20) out.clipped.push([b.textContent.trim().slice(0, 30), tag(b), 'viewport', Math.round(br.left), Math.round(br.right)]); continue; }
    for (let a = b.parentElement; a && a !== document.body; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX !== 'visible') {
        const ar = a.getBoundingClientRect();
        if (br.right > ar.right + 1 || br.left < ar.left - 1) { if (out.clipped.length < 20) out.clipped.push([b.textContent.trim().slice(0, 30), tag(b), 'in ' + tag(a), Math.round(br.right), Math.round(ar.right)]); }
        break;
      }
    }
  }
  for (const e of document.querySelectorAll('.table-wrap, table, .card, main, #panel')) {
    if (vis(e) && e.scrollWidth > e.clientWidth + 1 && out.scroller.length < 10) out.scroller.push([tag(e), e.scrollWidth, e.clientWidth]);
  }
  const txt = document.body.innerText;
  const bre = /[-−]\s?(?:US|A|C|R|HK|NZ)?[$£€¥]\s?0[.,]00\b|\bnull\b|\bNaN\b|\bundefined\b|\[object|[-−]\s?0[.,]00\s?(?:€|\$|£)/g;
  let mm; while ((mm = bre.exec(txt)) && out.bad.length < 10) out.bad.push(txt.slice(Math.max(0, mm.index - 25), mm.index + 25).replace(/\n/g, ' | '));
  out.dialogs = document.querySelectorAll('dialog[open]').length;
  out.lang = document.documentElement.lang;
  // yabanci dil sozcukleri (butonlar, basliklar, etiketler)
  const parts = [...document.querySelectorAll('button, h1, h2, h3, th, label, .stat-label, [role=tab], .badge')].filter(vis).map(e => e.textContent.trim()).filter(Boolean);
  out.foreign = parts;
  out.vals = [...document.querySelectorAll('.stat-value')].filter(vis).map(e => e.textContent.trim());
  return out;
}
"""
EN_WORDS = re.compile(r"\b(Delete|Edit|Save|Cancel|Add|New|Back|Total|Quote|Invoice|Actions|Status|Brand|Client|Settings|Home|Export|Close|Print|Search|Rates?|Deals?|Shift|Hours|Warnings|Payment|Download|Restore|Backup|Language|Currency|Theme|Help|Name|Date|Amount|Staff|Price)\b")
TR_CH = re.compile(r"[çğıöşüÇĞİÖŞÜ]")
NONEN_CH = re.compile(r"[çğıöşüÇĞİÖŞÜäöüßéèêàçñ¿¡]")
SEEN = {}

def pace(pg, ms=900): pg.wait_for_timeout(ms)

def go(pg, route):
    pg.evaluate("(t) => { location.hash = t ? '#/' + t : '#/'; }", route)
    pg.wait_for_timeout(500)

def clk(loc, ms=900):
    loc.page.wait_for_timeout(850)
    loc.click(); loc.page.wait_for_timeout(ms)

def meas(pg, tag, shot=False, lang=None):
    try:
        m = pg.evaluate(MEASURE)
    except Exception as e:
        log("OLCUM-HATA", tag, e); return None
    flags = []
    if m["hscroll"]: flags.append(("HSCROLL", m["hscroll"]))
    if m["split"]: flags.append(("BOLUNME", m["split"][:8]))
    if m["twoLine"]: flags.append(("IKISATIR", m["twoLine"][:8]))
    if m["clipped"]: flags.append(("KESIK", m["clipped"][:8]))
    if m["scroller"]: flags.append(("KAYDIRMA", m["scroller"][:5]))
    if m["bad"]: flags.append(("KOTUMETIN", m["bad"]))
    if m["dialogs"]: flags.append(("PENCERE", m["dialogs"]))
    if lang:
        if lang == "en":
            tr = [x for x in m["foreign"] if NONEN_CH.search(x)]
            if tr: flags.append(("EN-ICINDE-YABANCI", tr[:6]))
        else:
            en = [x for x in m["foreign"] if EN_WORDS.search(x) and not (lang == "fr" and re.search(r"\bNote|Total|Date|Export", x))]
            if en: flags.append(("YABANCI-INGILIZCE", en[:6]))
        if m["lang"] and not m["lang"].startswith(lang): flags.append(("HTML-LANG", m["lang"]))
    log(("FLAG " if flags else "ok   ") + tag + " " + json.dumps(flags, ensure_ascii=False)[:900])
    if shot or flags:
        pg.screenshot(path=f"{C}/{tag.replace(' ', '_').replace('/', '-')}.png", full_page=False)
    return m

def set_lang(pg, lang):
    go(pg, "settings"); pg.wait_for_selector("#setting-lang"); pg.wait_for_timeout(300)
    pg.select_option("#setting-lang", lang); pg.wait_for_timeout(1500)

def confirm_ok(pg):
    d = pg.locator("dialog[open]").last
    clk(d.locator("button.btn-danger, button.btn-primary").last, 700)

def load_sample(pg):
    go(pg, "")
    pg.wait_for_selector("#btn-sample-load"); clk(pg.locator("#btn-sample-load"), 600)
    try: confirm_ok(pg)
    except Exception as e: log("ornek-onay", e)
    pg.wait_for_timeout(2500)

def add_long_data(pg, tools):
    try:
        if "ratecard" in tools:
            go(pg, "ratecard"); pg.wait_for_selector("[role=tab]")
            pg.locator("[role=tab]").nth(0).click(); pg.wait_for_timeout(500)
            clk(pg.locator("#panel .btn-primary").first, 700)
            pg.get_by_label("Brand", exact=True).fill("Wolkenkratzerbau Gesellschaft International")
            clk(pg.locator("form button[type=submit]").first, 900)
            log("uzun-marka eklendi", pg.locator("tbody tr").count())
        if "shifts" in tools:
            go(pg, "shifts"); pg.wait_for_selector("#panel h2")
            btn = pg.get_by_role("button", name="Add person")
            clk(btn.first, 600)
            d = pg.locator("dialog[open]").first
            d.get_by_label("Name").fill("Maximilian Alexander Konstantinopoulos Bartholomew Wolfgang Friedrich von Hohenzollern")
            clk(d.locator("button[type=submit]"), 900)
            log("uzun-personel eklendi")
    except Exception as e:
        log("UZUN-VERI-HATA", repr(e)[:300])

def screens(pg, tools, lang, w, shotkeys):
    L = f"{lang}-{w}"
    # ana ekran
    go(pg, ""); meas(pg, f"{L}-ana", shot=(w == 360 and lang in ("fr", "es", "zh")), lang=lang)
    for t in tools:
        go(pg, t)
        try: pg.wait_for_selector("#panel .module-root h2", timeout=4000)
        except Exception: pass
        pg.wait_for_timeout(400)
        meas(pg, f"{L}-{t}", shot=((t, w) in shotkeys), lang=lang)
        if t == "ratecard":
            tabs = pg.locator("[role=tab]")
            for i in range(tabs.count()):
                tabs.nth(i).click(); pg.wait_for_timeout(500)
                meas(pg, f"{L}-ratecard-tab{i}", shot=(i == 0 and w in (768, 1280)), lang=lang)
        if t == "quotes":
            # belge onizlemeleri: ilk 3 satir (teklif, proforma, fatura)
            rows = pg.locator("tbody tr")
            for i in range(min(3, rows.count())):
                try:
                    go(pg, "quotes"); pg.wait_for_selector("tbody tr"); pg.wait_for_timeout(300)
                    clk(pg.locator("tbody tr").nth(i).locator("button").first, 900)
                    pg.wait_for_selector(".doc-preview", timeout=4000); pg.wait_for_timeout(700)
                    meas(pg, f"{L}-quotes-belge{i}", shot=(w == 360 and i < 2), lang=lang)
                except Exception as e:
                    log("belge-hata", L, i, repr(e)[:120])
    go(pg, "settings"); pg.wait_for_selector("#setting-lang"); meas(pg, f"{L}-ayarlar", shot=(w == 360 and lang in ("tr", "en")), lang=lang)
    go(pg, "help"); pg.wait_for_timeout(500); meas(pg, f"{L}-yardim", lang=lang)

def g1(pg, lang):
    """Teklif formu: sifir miktar -> hata; cok buyuk -> hata + kayit yok; indirim cok buyuk; sonra gecerli -> kaydedilir."""
    L = f"G1-{lang}"
    try:
        go(pg, "quotes"); pg.wait_for_selector("#panel .module-root h2")
        before = pg.locator("tbody tr").count()
        clk(pg.locator("#panel .btn-primary").first, 800)
        pg.wait_for_selector("#quotes-client"); pg.select_option("#quotes-client", index=1)
        row = pg.locator(".li-row").first
        ins = row.locator("input")
        ins.nth(0).fill("Item"); ins.nth(1).fill("0"); ins.nth(2).fill("10")
        clk(pg.locator("form button[type=submit]"), 600)
        errs = lambda: [e.inner_text().strip() for e in pg.locator(".field-error").all() if e.inner_text().strip()]
        log(L, "qty0 hatalari:", errs())
        pg.screenshot(path=f"{C}/{L}-1-qty0.png")
        ins.nth(1).fill("999999"); ins.nth(2).fill("99999999.99"); pg.wait_for_timeout(300)
        log(L, "canli toplam:", pg.locator(".doc-totals").inner_text().replace("\n", " | ")[:200], "satir:", row.locator(".li-out").inner_text())
        clk(pg.locator("form button[type=submit]"), 600)
        e2 = errs(); log(L, "cok buyuk hatalari:", e2, "hala formda:", pg.locator("form").count())
        pg.screenshot(path=f"{C}/{L}-2-buyuk.png", full_page=True)
        ins.nth(1).fill("1"); ins.nth(2).fill("10"); pg.wait_for_timeout(300)
        log(L, "gecerli girdi sonrasi kalan hatalar:", errs())
        pg.select_option("#quotes-disc-kind", "amount")
        dv = pg.locator("form .grid-2:has(#quotes-disc-kind) input").first
        dv.fill("99999999999"); pg.wait_for_timeout(300)
        clk(pg.locator("form button[type=submit]"), 600)
        log(L, "indirim cok buyuk hatalari:", errs(), "formda:", pg.locator("form").count())
        pg.screenshot(path=f"{C}/{L}-3-indirim.png", full_page=True)
        dv.fill("1"); pg.wait_for_timeout(300)
        log(L, "indirim gecerli sonrasi hatalar:", errs())
        clk(pg.locator("form button[type=submit]"), 1000)
        log(L, "kayit sonrasi formda:", pg.locator("form").count(), "belge onizleme:", pg.locator(".doc-preview").count())
        meas(pg, f"{L}-kayit-sonrasi", lang=lang)
        go(pg, "quotes"); pg.wait_for_selector("tbody tr")
        log(L, "satir sayisi once/sonra:", before, pg.locator("tbody tr").count(), "metin $0.00 var mi:", bool(re.search(r"[$€£]\s?0[.,]00|0[.,]00\s?[$€£]", pg.locator("tbody tr").first.inner_text())))
    except Exception as e:
        log("G1-HATA", L, repr(e)[:300]); pg.screenshot(path=f"{C}/{L}-hata.png")

def pencere_testleri(b, site_tools, w=360):
    ctx = b.new_context(viewport={"width": w, "height": 780}, service_workers="block", accept_downloads=True, locale="en-US")
    pg = ctx.new_page(); pg.goto(B); pg.wait_for_selector("#panel h2"); pg.wait_for_timeout(800)
    load_sample(pg)
    try:
        go(pg, "quotes"); pg.wait_for_selector("tbody tr")
        clk(pg.locator("tbody tr").first.locator("button").first, 900); pg.wait_for_selector(".doc-preview")
        clk(pg.get_by_role("button", name="Delete", exact=True), 700)
        log("PENCERE acik (delete onayi):", pg.locator("dialog[open]").count())
        pg.screenshot(path=f"{C}/PENCERE-1-onay.png")
        go(pg, ""); pg.wait_for_timeout(600)
        log("PENCERE rota degisince:", pg.locator("dialog[open]").count(), "(0 olmali)")
        pg.go_back(); pg.wait_for_timeout(800)
        log("PENCERE geri donunce:", pg.locator("dialog[open]").count(), "(<=1)")
        pg.screenshot(path=f"{C}/PENCERE-2-geri.png")
        # Escape
        pg.keyboard.press("Escape"); pg.wait_for_timeout(500)
        log("PENCERE Escape sonrasi:", pg.locator("dialog[open]").count())
    except Exception as e:
        log("PENCERE-HATA", repr(e)[:300]); pg.screenshot(path=f"{C}/PENCERE-hata.png")
    # baska sekmeden dil degisimi (acik onay varken)
    try:
        go(pg, "quotes"); pg.wait_for_selector("tbody tr")
        clk(pg.locator("tbody tr").first.locator("button").first, 900); pg.wait_for_selector(".doc-preview")
        clk(pg.get_by_role("button", name="Delete", exact=True), 700)
        n0 = pg.locator("dialog[open]").count()
        pg2 = ctx.new_page(); pg2.goto(B); pg2.wait_for_selector("#panel h2"); set_lang(pg2, "de"); pg2.wait_for_timeout(1500)
        pg.wait_for_timeout(1500)
        log("DIL-ACIKKEN (ikinci sekme de'ye cevirdi): once", n0, "sonra", pg.locator("dialog[open]").count(), "lang", pg.evaluate("document.documentElement.lang"),
            "pencere metni:", (pg.locator("dialog[open]").first.inner_text()[:80].replace("\n", " ") if pg.locator("dialog[open]").count() else "-"))
        pg.screenshot(path=f"{C}/PENCERE-3-dil.png"); pg2.close()
    except Exception as e:
        log("DIL-PENCERE-HATA", repr(e)[:300])
    if "shifts" in site_tools:
        try:
            set_lang(pg, "en"); go(pg, "shifts"); pg.wait_for_selector("#panel h2"); pg.wait_for_timeout(600)
            ent = pg.locator(".week-cell button:not(.week-add)").first
            clk(ent, 700)
            d = pg.locator("dialog[open]"); log("VARDIYA penceresi:", d.count())
            clk(pg.locator("dialog[open]").get_by_role("button", name="Delete"), 700)
            log("VARDIYA onay acik, pencere sayisi:", pg.locator("dialog[open]").count(), "(1 olmali: tek pencere)")
            pg.screenshot(path=f"{C}/PENCERE-4-vardiya-onay.png")
            clk(pg.locator("dialog[open]").last.get_by_role("button", name="Cancel"), 800)
            log("VARDIYA vazgecince:", pg.locator("dialog[open]").count(), pg.locator("dialog[open]").first.inner_text()[:50].replace("\n", " ") if pg.locator("dialog[open]").count() else "-")
        except Exception as e:
            log("VARDIYA-HATA", repr(e)[:300]); pg.screenshot(path=f"{C}/PENCERE-4-hata.png")
    ctx.close()

def yedek_turu(b, w=360):
    ctx = b.new_context(viewport={"width": w, "height": 780}, service_workers="block", accept_downloads=True, locale="en-US")
    pg = ctx.new_page(); pg.goto(B); pg.wait_for_selector("#panel h2"); pg.wait_for_timeout(800)
    load_sample(pg)
    try:
        def count():
            return pg.evaluate("""async () => { const dbs = await indexedDB.databases(); const o = {}; for (const d of dbs) { const db = await new Promise((r,j)=>{const q=indexedDB.open(d.name);q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error)}); if (![...db.objectStoreNames].includes('kv')) {db.close();continue;} const s = db.transaction('kv').objectStore('kv'); const keys = await new Promise(r=>{const q=s.getAllKeys();q.onsuccess=()=>r(q.result)}); for (const k of keys) { const v = await new Promise(r=>{const q=s.get(k);q.onsuccess=()=>r(q.result)}); if (Array.isArray(v)) o[k]=v.length; } db.close(); } return o; }""")
        c0 = count(); log("YEDEK once:", c0)
        go(pg, "settings"); pg.wait_for_selector("#btn-backup")
        with pg.expect_download() as d:
            pg.locator("#btn-backup").click()
        path = f"{C}/yedek.json"; d.value.save_as(path)
        clk(pg.locator("#btn-delete-all"), 700); pg.screenshot(path=f"{C}/YEDEK-1-sil-onay.png")
        confirm_ok(pg); pg.wait_for_timeout(1500)
        try:
            ok2 = pg.locator("dialog[open]").count()
            if ok2: confirm_ok(pg)
        except Exception: pass
        pg.wait_for_timeout(1200)
        c1 = count(); log("YEDEK silince:", c1)
        pg.screenshot(path=f"{C}/YEDEK-2-silindi.png")
        go(pg, "settings"); pg.wait_for_selector("#btn-restore")
        with pg.expect_file_chooser() as fc:
            pg.locator("#btn-restore").click()
        fc.value.set_files(path); pg.wait_for_timeout(1500)
        if pg.locator("dialog[open]").count():
            confirm_ok(pg); pg.wait_for_timeout(1500)
        c2 = count(); log("YEDEK geri yukleyince:", c2, "ESIT" if c2 == c0 else "FARKLI")
        pg.screenshot(path=f"{C}/YEDEK-3-geri.png")
    except Exception as e:
        log("YEDEK-HATA", repr(e)[:400]); pg.screenshot(path=f"{C}/YEDEK-hata.png")
    ctx.close()

def main():
    with sync_playwright() as p:
        b = p.chromium.launch()
        # site araclari: ana ekrandaki arac kartlarindan
        c = b.new_context(viewport={"width": 1280, "height": 800}, service_workers="block"); pg = c.new_page(); pg.goto(B); pg.wait_for_selector("#panel h2")
        pg.wait_for_timeout(800)
        tools = [t for t in ["pricing", "quotes", "ratecard", "shifts"] if pg.evaluate("(t) => !!document.querySelector(`a[href=\"#/${t}\"], [data-tool=\"${t}\"]`)", t)] or ["quotes"]
        log("ARACLAR", tools, "baslik:", pg.title()); c.close()
        for lang in ["en", "de", "fr", "tr", "zh", "es"]:
            pass
        for w in WIDTHS:
            ctx = b.new_context(viewport={"width": w, "height": 800 if w > 400 else 780}, service_workers="block", accept_downloads=True, locale="en-US")
            pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(B); pg.wait_for_selector("#panel h2"); pg.wait_for_timeout(800)
            meas(pg, f"BOS-{w}-ilk-acilis", shot=(w == 360), lang="en")
            load_sample(pg)
            add_long_data(pg, tools)
            shotkeys = set()
            for lang in LANGS:
                try:
                    set_lang(pg, lang)
                    sk = {("ratecard", w)} if w in (768, 1280) else set()
                    if w == 360: sk |= {("quotes", 360), ("pricing", 360), ("ratecard", 360), ("shifts", 360)} if lang in ("fr", "es", "zh") else set()
                    if w == 1280 and "shifts" in tools: sk |= {("shifts", 1280)}
                    screens(pg, tools, lang, w, sk)
                except Exception as e:
                    log("EKRAN-HATA", lang, w, repr(e)[:300]); traceback.print_exc()
            if errs: log("SAYFA-HATALARI", w, errs[:3])
            ctx.close()
        # G1: 360, 6 dil
        ctx = b.new_context(viewport={"width": 360, "height": 780}, service_workers="block", accept_downloads=True, locale="en-US")
        pg = ctx.new_page(); pg.goto(B); pg.wait_for_selector("#panel h2"); pg.wait_for_timeout(800)
        load_sample(pg)
        for lang in LANGS:
            set_lang(pg, lang); g1(pg, lang)
        ctx.close()
        pencere_testleri(b, tools)
        yedek_turu(b)
        b.close()
    open(f"{C}/gunluk-ozet.txt", "w").write("\n".join(LOG))
    print("SONUC: BITTI")

main()
