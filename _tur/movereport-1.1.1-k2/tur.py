#!/usr/bin/env python3
"""1.1.1 denetim sonrasi duzeltmeler (Move Report): kalem durumu not yazinca kalir, fotograf silme onayi tek pencere, geri yukleme onayi (de) tek satir,
sayac 14 hane, yardim penceresi tasmaz, kenar cubugu logosu, rapor satiri ayraci, ornek veri bildirimi rota degisince kapanir, yetim fotograf supurme.
Kendi icinde tamdir (tek dosya): bulutta tur betigi olarak kosar (BASE / CIKTI ortam degiskenleri); BASE yoksa urun klasorunu yerelde sunar.
Kullanim: python3 -I e2e/duzeltme111b_e2e.py"""
import contextlib, functools, http.server, os, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CIKTI = os.environ.get("CIKTI", "/tmp/move-report-e2e-b"); os.makedirs(CIKTI, exist_ok=True)
OK, BAD = [], []


def check(name, cond, detail=""):
    (OK if cond else BAD).append(name)
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""), flush=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@contextlib.contextmanager
def serve():
    if os.environ.get("BASE"):
        yield os.environ["BASE"].rstrip("/") + "/"; return
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{httpd.server_address[1]}/"
    finally:
        httpd.shutdown()


def new_page(b, width=360, locale="en-US", height=844):
    c = b.new_context(viewport={"width": width, "height": height}, locale=locale, service_workers="block", accept_downloads=True)
    return c, c.new_page()


def sample(pg, base):
    pg.goto(base + "#/home"); pg.wait_for_selector("#load-sample"); pg.click("#load-sample"); pg.wait_for_selector("#report-head", timeout=90000)


def shot(pg, name):
    pg.screenshot(path=f"{CIKTI}/{name}.png")


PHOTOS = """async () => { const db = await new Promise((res, rej) => { const r = indexedDB.open('unverco-move-report-photos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const n = (s) => new Promise((res) => { const q = db.transaction(s).objectStore(s).count(); q.onsuccess = () => res(q.result); });
  const o = { full: await n('full'), meta: await n('meta') }; db.close(); return o; }"""


def main():
    with sync_playwright() as p, serve() as base:
        b = p.chromium.launch(ignore_default_args=["--hide-scrollbars"])
        # ---- 3) kalem durumu not yazinca kalir ----
        c, pg = new_page(b); sample(pg, base)
        pg.click("a.roomcard >> nth=0"); pg.wait_for_selector("#items .item"); pg.wait_for_timeout(400)
        item = pg.locator("#items .item").first
        iid = item.get_attribute("data-id")
        cur = item.get_attribute("data-status") or ""
        target = "missing" if cur != "missing" else "damaged"
        pg.click(f"#st-{iid}-{target}"); pg.fill(f"#note-{iid}", "scratch near the door"); pg.wait_for_timeout(1300)
        done0 = pg.inner_text("#room-progress")
        pg.reload(); pg.wait_for_selector("#items .item"); pg.wait_for_timeout(500)
        item = pg.locator("#items .item").first
        check("kalem durumu not yazildiktan sonra yenilemede korunur", item.get_attribute("data-status") == target, str(item.get_attribute("data-status")))
        check("not da korunur", pg.input_value(f"#note-{iid}") == "scratch near the door")
        check("ilerleme metni yenilemede ayni", pg.inner_text("#room-progress") == done0, f"{done0} -> {pg.inner_text('#room-progress')}")
        # ---- 4) fotograf silme onayi: tek pencere ----
        thumb = pg.locator("#items .thumb").first
        if thumb.count() == 0:
            pg.go_back(); pg.click("a.roomcard >> nth=1"); pg.wait_for_selector("#items .item"); thumb = pg.locator("#items .thumb").first
        n0 = pg.locator("#items .thumb").count()
        thumb.click(); pg.wait_for_selector("#photo-big"); pg.wait_for_timeout(300)
        pg.click("#photo-delete"); pg.wait_for_selector("#confirm-dlg"); pg.wait_for_timeout(300)
        check("silme onayi acikken yalniz 1 pencere (goruntuleyici kapali)", pg.locator("dialog[open]").count() == 1 and pg.locator("#photo-dlg").count() == 0, str(pg.locator("dialog[open]").count()))
        shot(pg, "01-silme-onayi-360")
        pg.click("#confirm-cancel"); pg.wait_for_selector("#photo-dlg"); pg.wait_for_timeout(300)
        check("vazgecilince goruntuleyici geri acilir (tek pencere)", pg.locator("dialog[open]").count() == 1 and pg.locator("#photo-big").count() == 1)
        pg.click("#photo-delete"); pg.wait_for_selector("#confirm-dlg"); pg.click("#confirm-ok"); pg.wait_for_timeout(800)
        check("onaylaninca fotograf silinir ve pencere kalmaz", pg.locator("dialog[open]").count() == 0 and pg.locator("#items .thumb").count() == n0 - 1, f"{n0} -> {pg.locator('#items .thumb').count()}")
        c.close()
        # ---- 6) de 360: geri yukleme onayi tek satir ----
        c, pg = new_page(b, locale="de-DE")
        pg.goto(base + "#/settings"); pg.wait_for_selector("#backup-import")
        with pg.expect_file_chooser() as fc:
            pg.click("#backup-import")
        fc.value.set_files({"name": "b.json", "mimeType": "application/json", "buffer": b"{}"})
        pg.wait_for_selector("#confirm-ok"); pg.wait_for_timeout(300)
        hh = pg.evaluate("() => Math.round(document.getElementById('confirm-ok').getBoundingClientRect().height)")
        check(f"de 360: Geri yukleme onay dugmesi tek satir ({hh} px <= 48)", hh <= 48)
        shot(pg, "02-de-geri-yukleme-360")
        pg.click("#confirm-cancel"); c.close()
        # ---- 7) sayac: 14 hane eksiksiz gorunur (360 / 1024; en ve de) ----
        for w, loc in ((360, "en-US"), (360, "de-DE"), (1024, "en-US")):
            c, pg = new_page(b, width=w, locale=loc); sample(pg, base)
            pg.wait_for_selector("#meter-electric")
            pg.fill("#meter-electric", "00000000000000"); pg.wait_for_timeout(150)
            r = pg.evaluate("() => { const i = document.getElementById('meter-electric'); const cs = getComputedStyle(i); const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:' + cs.font + ';font-variant-numeric:' + cs.fontVariantNumeric; probe.textContent = i.value; document.body.append(probe); const need = probe.getBoundingClientRect().width; probe.remove(); const inner = i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); return { need, inner, vw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: Math.round(document.querySelector('.meterrow').getBoundingClientRect().height) }; }")
            check(f"{loc} {w}: sayac alani 14 haneyi gosterir (gerek {r['need']:.0f} <= alan {r['inner']:.0f})", r["need"] <= r["inner"] + 0.5, str(r))
            check(f"{loc} {w}: sayac satiri sayfayi tasirmaz", r["vw"] <= r["cw"] + 1, str(r))
            if w == 360 and loc == "en-US":
                pg.locator("#meters-card").scroll_into_view_if_needed(); shot(pg, "03-sayac-14-hane-360")
            c.close()
        # ---- 8) yardim penceresi klasik kaydirma cubugunda tasmaz ----
        c, pg = new_page(b); pg.goto(base + "#/home"); pg.wait_for_selector("#home-help"); pg.click("#home-help"); pg.wait_for_selector("#help-dlg"); pg.wait_for_timeout(400)
        r = pg.evaluate("() => { const d = document.getElementById('help-dlg').getBoundingClientRect(); const x = document.getElementById('help-dlg-close').getBoundingClientRect(); return { right: d.right, left: d.left, cw: document.documentElement.clientWidth, xr: x.right, sw: document.documentElement.scrollWidth }; }")
        check(f"yardim penceresi gorunur genislige sigar (sag {r['right']:.0f} <= {r['cw']})", r["right"] <= r["cw"] + 0.5 and r["xr"] <= r["cw"] - 4, str(r))
        shot(pg, "04-yardim-360"); c.close()
        # ---- 9) masaustu kenar cubugu logosu okunur ----
        c, pg = new_page(b, width=1280, height=800); pg.goto(base + "#/home"); pg.wait_for_selector(".sidebar .brandlogo"); pg.wait_for_timeout(400)
        h = pg.evaluate("() => { const e = document.querySelector('.sidebar .brandlogo'); const r = e.getBoundingClientRect(); const s = document.querySelector('.sidebar').getBoundingClientRect(); return { h: r.height, w: r.width, right: r.right, side: s.right }; }")
        check(f"1280: kenar cubugu logosu en az 40 px yuksek ({h['h']:.0f}) ve cubuga sigar", h["h"] >= 40 and h["right"] <= h["side"] + 0.5, str(h))
        shot(pg, "05-kenar-cubugu-1280"); c.close()
        # ---- 10) de 360: rapor satirinda ayrac satir basina dusmez ----
        c, pg = new_page(b, locale="de-DE"); sample(pg, base); pg.goto(base + "#/home"); pg.wait_for_selector(".reportrow, .rr-main"); pg.wait_for_timeout(400)
        r = pg.evaluate("""() => { const out = []; for (const el of document.querySelectorAll('.rr-main > span.muted')) { const tn = el.firstChild; const rg = document.createRange(); let lastTop = null, line = ''; const t = tn.textContent; const lines = []; for (let i = 0; i < t.length; i++) { rg.setStart(tn, i); rg.setEnd(tn, i + 1); const top = Math.round(rg.getBoundingClientRect().top); if (lastTop === null || Math.abs(top - lastTop) > 4) { lines.push(''); lastTop = top; } lines[lines.length - 1] += t[i]; } out.push(lines); } return out; }""")
        starts = [l.strip()[:1] for lines in r for l in lines]
        check("de 360: hicbir satir ayracla baslamaz", "·" not in starts and len(r) > 0, str(r))
        nb = pg.evaluate("() => [...document.querySelectorAll('.rr-main > span.muted')].every((e) => !e.textContent.includes(' · ') && e.textContent.includes('\\u00a0· '))")
        check("de 360: ayrac onceki kelimeye bitisik (NBSP + ayrac); sade bosluk + ayrac yok", nb is True)
        shot(pg, "06-de-ana-ekran-360"); c.close()
        # ---- 11) ornek veri bildirimi rota degisince kapanir ----
        c, pg = new_page(b); pg.goto(base + "#/home"); pg.wait_for_selector("#load-sample"); pg.click("#load-sample"); pg.wait_for_selector("#report-head", timeout=90000)
        pg.wait_for_selector(".toast"); shot(pg, "07-ornek-bildirimi-360")
        pg.wait_for_timeout(300)  # taze bildirim (yasi < 1,5 sn): rota degisince yine kapanmali
        check("ornek veri bildirimi rapor ekraninda GORUNUR (hashchange onu silmez)", pg.locator(".toast").count() == 1, str(pg.locator(".toast").count()))
        pg.click("a.roomcard >> nth=0"); pg.wait_for_selector("#items .item"); pg.wait_for_timeout(250)
        shot(pg, "07b-oda-ekrani-360")
        check("taze ornek veri bildirimi oda ekranina gecince kalmaz (yasina bakmadan)", pg.locator(".toast").count() == 0, str(pg.locator(".toast").count()))
        pg.evaluate("() => { location.hash = '#/compare'; }"); pg.wait_for_timeout(400)
        check("rota degisince eski bildirim (Sample data loaded) kalmaz", pg.locator(".toast").count() == 0, str(pg.locator(".toast").count()))
        pg.goto(base + "#/home"); pg.wait_for_timeout(300)
        c.close()
        # ---- 12) 'Kalanlari Iyi isaretle' dugmesi 6 dilde 360 px'te tek satir ----
        for loc in ("en-US", "de-DE", "fr-FR", "es-ES", "zh-CN", "tr-TR"):
            c, pg = new_page(b, locale=loc); sample(pg, base)
            pg.click("a.roomcard >> nth=0"); pg.wait_for_selector("#mark-good"); pg.wait_for_timeout(300)
            r = pg.evaluate("() => { const e = document.getElementById('mark-good').getBoundingClientRect(); return { h: Math.round(e.height), r: Math.round(e.right), cw: document.documentElement.clientWidth }; }")
            check(f"{loc} 360: oda ekrani 'kalanlari Iyi isaretle' dugmesi tek satir ({r['h']} px <= 48) ve sigar", r["h"] <= 48 and r["r"] <= r["cw"], str(r))
            if loc == "es-ES":
                pg.locator("#mark-good").scroll_into_view_if_needed(); shot(pg, "08-es-oda-360")
            c.close()
        # ---- 2) yetim fotograf acilista supurulur ----
        c, pg = new_page(b); pg.goto(base + "#/home"); pg.wait_for_selector("#load-sample")
        pg.evaluate("""async () => { const db = await new Promise((res, rej) => { const r = indexedDB.open('unverco-move-report-photos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
          await new Promise((res, rej) => { const t = db.transaction(['meta', 'full'], 'readwrite'); const m = { id: 'yetim-1', w: 10, h: 10, tw: 5, th: 5, hash: 'abc', takenAt: 1, addedAt: Date.now(), source: 'sample', stamped: false, thumb: new ArrayBuffer(4) };
            t.objectStore('meta').put(m, 'yetim-1'); t.objectStore('full').put({ id: 'yetim-1', bytes: new ArrayBuffer(8) }, 'yetim-1'); t.oncomplete = res; t.onerror = () => rej(t.error); }); db.close(); }""")
        before = pg.evaluate(PHOTOS)
        pg.reload(); pg.wait_for_selector("#load-sample"); pg.wait_for_timeout(800)
        after = pg.evaluate(PHOTOS)
        check("acilista hicbir kayitta gecmeyen (yarim kalan ornek) fotograf silinir", before["meta"] == 1 and after == {"full": 0, "meta": 0}, f"{before} -> {after}")
        pg.click("#load-sample"); pg.wait_for_selector("#report-head", timeout=90000); pg.wait_for_timeout(500)
        pg.reload(); pg.wait_for_selector("#screen h1"); pg.wait_for_timeout(1200)
        a = pg.evaluate(PHOTOS)
        check("kayitlarda kimligi gecen 12 ornek fotograf supurmede KORUNUR", a == {"full": 12, "meta": 12}, str(a))
        c.close()
        b.close()
    print(f"SONUC: {len(OK)} gecti / {len(BAD)} kaldi")
    return 0 if not BAD else 1


if __name__ == "__main__":
    sys.exit(main())
