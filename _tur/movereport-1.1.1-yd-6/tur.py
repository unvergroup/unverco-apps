import os, time, json
from playwright.sync_api import sync_playwright
B=os.environ["BASE"]; C=os.environ["CIKTI"]
PH = """async () => { const db = await new Promise((res, rej) => { const r = indexedDB.open('unverco-move-report-photos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
 const n = (s) => new Promise((res, rej) => { const q = db.transaction([s]).objectStore(s).count(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
 const o = { meta: await n('meta'), full: await n('full') }; db.close(); return o; }"""
with sync_playwright() as p:
    b=p.chromium.launch()
    c=b.new_context(viewport={"width":360,"height":780},locale="en-US",service_workers="block",accept_downloads=True); pg=c.new_page(); logs=[]
    pg.on("console", lambda m: logs.append(m.type+": "+m.text)); pg.on("pageerror", lambda e: logs.append("PAGEERR "+str(e)))
    pg.goto(B+"#/home"); pg.wait_for_selector("#load-sample"); pg.click("#load-sample"); pg.wait_for_selector("#report-head, #compare-head", timeout=60000); pg.wait_for_timeout(1500)
    print("onceki foto", pg.evaluate(PH))
    pg.goto(B+"#/settings"); pg.wait_for_selector("#backup-export"); pg.wait_for_timeout(1000)
    with pg.expect_download() as d: pg.click("#backup-export")
    bp="/tmp/y3.json"; d.value.save_as(bp); doc=json.load(open(bp)); print("yedek foto", len(doc["photos"]), "rapor", len(doc["data"].get("reports",[])))
    pg.wait_for_timeout(1000); pg.click("#delete-all"); pg.wait_for_selector("#confirm-ok"); pg.wait_for_timeout(500); pg.click("#confirm-ok"); pg.wait_for_selector("#add-property"); pg.wait_for_timeout(800)
    print("silince", pg.evaluate(PH))
    pg.goto(B+"#/settings"); pg.wait_for_selector("#backup-import"); pg.wait_for_timeout(1000)
    with pg.expect_file_chooser() as fc: pg.click("#backup-import")
    fc.value.set_files(bp); pg.wait_for_selector("#confirm-ok"); pg.wait_for_timeout(800)
    pg.click("#confirm-ok")
    for i in range(8):
        pg.wait_for_timeout(700); print("t", i, pg.evaluate(PH), "toast:", [t.inner_text() for t in pg.locator(".toast").all()], "hash", pg.evaluate("location.hash"))
    pg.screenshot(path=f"{C}/R1-sonra.png")
    pg.goto(B+"#/home"); pg.wait_for_timeout(1500); print("home propcard", pg.locator(".propcard").count(), pg.evaluate(PH)); pg.screenshot(path=f"{C}/R2-home.png")
    pg.reload(); pg.wait_for_timeout(2500); print("reload sonrasi", pg.evaluate(PH), pg.locator(".propcard").count())
    print("LOG", logs[:10])
    b.close()
print("SONUC: GECTI")
