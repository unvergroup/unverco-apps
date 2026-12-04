import os, re, json, base64, time
from playwright.sync_api import sync_playwright
BASE = os.environ["BASE"]; CIKTI = os.environ["CIKTI"]; os.makedirs(CIKTI, exist_ok=True)
LOG = open(os.path.join(CIKTI, "gunluk.txt"), "w")
def L(*a):
    s = " ".join(str(x) for x in a); print(s, flush=True); LOG.write(s + "\n"); LOG.flush()
BAD = re.compile(r"(\bnull\b|\bundefined\b|\bNaN\b|\[object Object\]|Invalid Date|-\$0\.00|-0,00|-0\.00)")
IDB_JS = """async () => {
 const open = (n) => new Promise((res, rej) => { const q = indexedDB.open(n); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
 const all = (db, s) => new Promise((res) => { if (!db.objectStoreNames.contains(s)) return res([[], []]); const t = db.transaction(s).objectStore(s); const k = t.getAllKeys(), v = t.getAll(); v.onsuccess = () => res([k.result, v.result]); });
 const ph = await open('unverco-move-report-photos'); const [mk] = await all(ph, 'meta'); const [fk] = await all(ph, 'full');
 const kv = await open('unverco-move-report'); const [kk, kvv] = await all(kv, 'kv'); const txt = JSON.stringify(kvv);
 const refs = new Set([...txt.matchAll(/"(?:photos|photo)":\\s*(\\[[^\\]]*\\]|"[^"]*")/g)].flatMap(m => [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1])));
 return { meta: mk.length, full: fk.length, orphans: mk.filter(i => !txt.includes(i)).length, fullNoMeta: fk.filter(i => !mk.includes(i)).length, metaNoFull: mk.filter(i => !fk.includes(i)).length, refs: refs.size, dangling: [...refs].filter(i => !mk.includes(i)).length, samples: (txt.match(/"sample":true/g) || []).length, kv: kk.length };
}"""
def idb(p): return p.evaluate(IDB_JS)
n = [0]
def run_lang(pw, br, LANG):
    out = os.path.join(CIKTI, LANG); os.makedirs(out, exist_ok=True)
    ctx = br.new_context(viewport={"width": 360, "height": 800}, locale={"en": "en-US", "fr": "fr-FR"}[LANG], accept_downloads=True)
    p = ctx.new_page(); k = [0]
    p.on("pageerror", lambda e: L(LANG, "PAGEERROR", e))
    p.on("console", lambda m: L(LANG, "CONSOLE-ERR", m.text) if m.type == "error" else None)
    def shot(name, full=False):
        k[0] += 1; f = f"{out}/{k[0]:02d}-{name}.png"; p.screenshot(path=f, full_page=full); L(LANG, "SHOT", f)
    def chk(where):
        t = p.evaluate("document.body.innerText"); bad = BAD.findall(t)
        if bad: L(LANG, "!! BOZUK METIN", where, bad)
        L(LANG, "dialog[open]", where, p.evaluate("document.querySelectorAll('dialog[open]').length"))
        ov = p.evaluate("document.documentElement.scrollWidth - innerWidth")
        if ov > 0: L(LANG, "!! YATAY TASMA", where, ov)
    def step(name, fn):
        try: fn()
        except Exception as e:
            L(LANG, "!! ADIM HATASI", name, str(e).split("\n")[0][:200])
            try: shot("hata-" + name)
            except Exception: pass
    w = lambda ms: p.wait_for_timeout(ms)
    # foto uret
    p.goto(BASE + "#/home"); p.wait_for_selector("#load-sample"); w(600)
    imgs = []
    for c in ["#c85040", "#3c8cc8", "#5ab45a"]:
        d = p.evaluate("(c) => { const x = document.createElement('canvas'); x.width = 1200; x.height = 900; const g = x.getContext('2d'); g.fillStyle = c; g.fillRect(0,0,1200,900); g.fillStyle='#eee'; g.fillRect(100,100,600,400); return x.toDataURL('image/jpeg', .85); }", c)
        imgs.append({"name": "f.jpg", "mimeType": "image/jpeg", "buffer": base64.b64decode(d.split(",")[1])})
    def s1():
        if LANG != "en":
            L(LANG, "lang-pick", p.evaluate("document.querySelector('#lang-pick')?.outerHTML.slice(0,200)"))
            p.select_option("#lang-pick select", LANG); w(500)
        shot("ilk-acilis", True); chk("ilk")
        p.click("#load-sample"); p.wait_for_url(re.compile(r"#/report/"), timeout=30000); w(1000); shot("ornek-cikis", True); chk("ornek"); L(LANG, "IDB ornek", idb(p))
        p.goto(BASE + "#/home"); w(700); shot("ana-ornek", True); chk("ana-ornek")
    step("acilis-ornek", s1)
    def s2():
        p.click("#add-property"); p.wait_for_selector("dialog[open]"); shot("mulk-dialog")
        p.fill("#prop-name", "Maple Street Flat"); p.fill("#prop-address", "12 Maple St, Springfield"); p.fill("#prop-unit", "4B"); p.click("#prop-save"); w(800); chk("mulk"); shot("mulk-eklendi", True)
        p.locator('[id^="new-report-"]').last.click(); p.wait_for_selector("dialog[open]"); w(300); shot("rapor-dialog")
        p.fill("#rep-tenant", "Alex Tenant"); p.fill("#rep-landlord", "Lee Landlord"); p.click("#rep-create"); p.wait_for_url(re.compile(r"#/report/")); w(800); shot("yeni-rapor", True); chk("yeni-rapor")
        p.click("#add-room"); p.wait_for_selector("dialog[open]"); shot("oda-ekle"); p.keyboard.press("Escape"); w(300); L(LANG, "escape sonrasi dialog", p.evaluate("document.querySelectorAll('dialog[open]').length"))
        p.click("#add-room"); p.click("#kind-kitchen"); w(800); shot("oda-eklendi", True); chk("oda")
        p.locator('a[id^="room-"]').first.click(); p.wait_for_url(re.compile(r"#/room/")); w(700); shot("oda-ekrani", True); chk("oda-ekrani")
    step("mulk-rapor-oda", s2)
    def s3():
        items = p.locator(".item"); fid = items.first.get_attribute("data-id")
        p.click(f"#st-{fid}-damaged"); p.fill(f"#note-{fid}", "Chip on edge"); w(1300)
        L(LANG, "A durum->not", p.evaluate("(id) => document.querySelector(`#item-${id} .st[aria-pressed=true]`)?.dataset.status ?? 'YOK'", fid), p.inner_text("#room-progress"))
        p.reload(); w(1000)
        L(LANG, "A yenileme sonrasi", p.evaluate("(id) => document.querySelector(`#item-${id} .st[aria-pressed=true]`)?.dataset.status ?? 'YOK'", fid), p.input_value(f"#note-{fid}"))
        c0 = items.count(); p.fill("#new-item", "Granite countertop"); p.click("#add-item"); w(1500); c1 = p.locator(".item").count(); L(LANG, "kalem sayisi", c0, "->", c1)
        it = p.locator(".item").last; nid = it.get_attribute("data-id"); L(LANG, "son kalem", it.inner_text().split("\n")[0])
        p.click(f"#st-{nid}-damaged"); p.fill(f"#note-{nid}", "Chip"); w(1300)
        L(LANG, "B yeni kalem durum->not", p.evaluate("(id) => document.querySelector(`#item-${id} .st[aria-pressed=true]`)?.dataset.status ?? 'YOK'", nid), p.inner_text("#room-progress")); shot("yeni-kalem-durum", True)
        p.reload(); w(1000)
        L(LANG, "B yenileme sonrasi", p.evaluate("(id) => document.querySelector(`#item-${id} .st[aria-pressed=true]`)?.dataset.status ?? 'YOK'", nid), p.inner_text("#room-progress"))
        L(LANG, "IDB once", idb(p)); p.set_input_files(f"#lib-{nid}", imgs[:2]); w(2500); shot("foto-eklendi", True); chk("foto"); L(LANG, "IDB foto sonrasi", idb(p))
        th = p.locator(".item").last.locator("button.thumb"); L(LANG, "thumb", th.count())
        th.first.click(); p.wait_for_selector("dialog[open]"); w(500); shot("foto-pencere"); chk("foto-pencere")
        L(LANG, "pencere metni", p.evaluate("document.querySelector('dialog[open]').innerText").replace("\n", " | ")[:250])
        p.click("#photo-delete"); w(500); shot("foto-sil-onay"); L(LANG, "dialog sayisi onayda", p.evaluate("document.querySelectorAll('dialog[open]').length")); p.click("#confirm-ok"); w(1200); shot("foto-silindi", True); L(LANG, "IDB foto silince", idb(p))
    step("kalem-foto", s3)
    def s4():
        p.click("#back-report"); w(600)
        p.fill("#meter-electric", "12345.6"); p.keyboard.press("Tab"); w(600)
        p.set_input_files("#meter-file-electric", imgs[2]); w(2000); shot("sayac", True); chk("sayac"); L(LANG, "IDB sayac", idb(p))
        p.click("#sign-tenant"); p.wait_for_selector("dialog[open]"); w(300); shot("imza-bos")
        bb = p.locator("#sign-canvas").bounding_box(); p.mouse.move(bb["x"]+30, bb["y"]+60); p.mouse.down()
        for i in range(12): p.mouse.move(bb["x"]+30+i*18, bb["y"]+60+(i%2)*40, steps=4)
        p.mouse.up(); w(200); shot("imza-cizili"); p.click("#sign-save"); w(800); shot("imza-kayit", True); chk("imza")
        p.click("#start-moveout"); p.wait_for_selector("dialog[open]"); w(300); shot("cikis-dialog"); p.click("#rep-create"); p.wait_for_url(re.compile(r"#/report/"), timeout=8000); w(900); shot("cikis-rapor", True); chk("cikis")
        p.click("#go-compare"); p.wait_for_url(re.compile(r"#/compare/")); w(1500); shot("karsilastir", True); chk("karsilastir")
        p.evaluate("window.__printed = 0; window.print = () => { window.__printed++; }"); p.click("#print-compare"); w(3500); shot("yazdir"); L(LANG, "print cagrildi", p.evaluate("window.__printed")); chk("yazdir")
        with p.expect_download(timeout=20000) as dl: p.click("#download-compare")
        d = dl.value; d.save_as(f"{out}/karsilastir.pdf"); L(LANG, "PDF", d.suggested_filename, os.path.getsize(f"{out}/karsilastir.pdf"))
    step("sayac-imza-cikis-pdf", s4)
    def s5():
        p.goto(BASE + "#/settings"); w(800); before = idb(p); L(LANG, "IDB yedek oncesi", before)
        with p.expect_download(timeout=30000) as dl: p.click("#backup-export")
        bf = f"{out}/yedek.json"; dl.value.save_as(bf); L(LANG, "YEDEK", dl.value.suggested_filename, os.path.getsize(bf)); w(500); shot("yedek", True)
        p.click("#delete-all"); p.wait_for_selector("dialog[open]"); shot("sil-onay"); p.click("#confirm-ok"); w(1500); shot("silindi", True); L(LANG, "IDB silince", idb(p))
        p.goto(BASE + "#/settings"); w(600)
        with p.expect_file_chooser() as fc: p.click("#backup-import")
        fc.value.set_files(bf); w(600); shot("geri-yukle-onay"); p.click("#confirm-ok"); w(3500); shot("geri-yuklendi", True)
        after = idb(p); L(LANG, "IDB geri yukleme", after, "AYNI" if (before["meta"], before["full"]) == (after["meta"], after["full"]) else "!! FARKLI"); chk("geri")
        L(LANG, "bildirim", p.evaluate("document.querySelector('#toast-region')?.innerText"))
    step("yedek-geri", s5)
    def s6():
        tgt = "fr" if LANG == "en" else "en"
        p.goto(BASE + "#/settings"); w(700); p.click("#delete-all"); p.wait_for_selector("dialog[open]"); shot("dil-pencere-acik")
        try: p.select_option("#set-lang", tgt, timeout=3000); L(LANG, "pencere acikken dil secildi (!)")
        except Exception: L(LANG, "pencere acikken dil secimi engelli (modal) - beklenen")
        p.keyboard.press("Escape"); w(300)
        p.click("#backup-export", timeout=5000) if False else None
        p.select_option("#set-lang", tgt); w(1200); shot("dil-degisti-" + tgt, True); chk("dil-degisti")
        L(LANG, "toast", p.evaluate("document.querySelector('#toast-region')?.innerText"))
        t = p.evaluate("document.body.innerText")
        pat = r"\b(Delete|Settings|Cancel|Save|Close|Backup|Restore|Print)\b" if tgt == "fr" else r"\b(Supprimer|Réglages|Annuler|Enregistrer|Fermer|Sauvegarde|Restaurer|Imprimer)\b"
        L(LANG, "dil kalintisi", re.findall(pat, t))
        p.goto(BASE + "#/home"); w(800); shot("dil-ana", True); p.reload(); w(1500); shot("yenilendi", True); L(LANG, "html lang", p.evaluate("document.documentElement.lang"), "IDB", idb(p))
    step("dil", s6)
    ctx.close()
def stres(pw, br):
    L("== STRES: ornek veri yuklenirken yenile / cift dokun")
    for mode in ["reload", "dbl+reload"]:
        for d in [100, 200, 300, 400, 500, 600, 700, 800]:
            ctx = br.new_context(viewport={"width": 360, "height": 800}, locale="en-US"); p = ctx.new_page()
            try:
                p.goto(BASE + "#/home"); p.wait_for_selector("#load-sample", timeout=15000); b = p.locator("#load-sample").first
                if mode.startswith("dbl"): b.dblclick(delay=20)
                else: b.click()
                p.wait_for_timeout(d); p.reload(); p.wait_for_timeout(3500); a = idb(p)
                b2 = None
                if p.locator("#load-sample").count():
                    p.locator("#load-sample").first.click(); p.wait_for_timeout(6000); b2 = idb(p)
                p.reload(); p.wait_for_timeout(2000); c = idb(p)
                L("STRES", mode, d, "yenileme sonrasi", a, "| tam yukleme", b2, "| 2. yenileme", c)
            except Exception as e: L("STRES HATA", mode, d, str(e).split("\n")[0][:150])
            ctx.close()
    for d in [0, 1500]:  # cift tetik, yenilemesiz
        ctx = br.new_context(viewport={"width": 360, "height": 800}, locale="en-US"); p = ctx.new_page()
        p.goto(BASE + "#/home"); p.wait_for_selector("#load-sample"); p.locator("#load-sample").first.dblclick(delay=20); p.wait_for_timeout(9000); L("STRES cift dokun yenilemesiz", idb(p)); ctx.close()
with sync_playwright() as pw:
    br = pw.chromium.launch()
    for lg in ["en", "fr"]: run_lang(pw, br, lg)
    stres(pw, br)
    br.close()
L("BITTI")
