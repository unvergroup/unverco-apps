import os, sys
from playwright.sync_api import sync_playwright
BASE = os.environ["BASE"].rstrip("/") + "/"
CNT = """async () => { const db = await new Promise((res, rej) => { const r = indexedDB.open('unverco-move-report'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const names = [...db.objectStoreNames]; const out = {}; for (const n of names) out[n] = await new Promise((res) => { const q = db.transaction(n).objectStore(n).count(); q.onsuccess = () => res(q.result); }); 
  const keys = await new Promise((res) => { const q = db.transaction(names[0]).objectStore(names[0]).getAllKeys(); q.onsuccess = () => res(q.result); }); db.close(); return {out, keys}; }"""
with sync_playwright() as p:
    b = p.chromium.launch()
    for loc in ("es-ES", "en-US", "de-DE"):
        for i in range(6):
            c = b.new_context(viewport={"width": 768, "height": 900}, locale=loc, service_workers="block", color_scheme="light")
            pg = c.new_page(); pg.goto(BASE); pg.wait_for_selector("#screen h1")
            a = pg.evaluate(CNT); pg.wait_for_timeout(1500); a2 = pg.evaluate(CNT)
            pg.reload(); pg.wait_for_selector("#screen h1"); r = pg.evaluate(CNT); pg.wait_for_timeout(1500); r2 = pg.evaluate(CNT)
            print(loc, i, "once", a["out"], "1.5s", a2["out"], "reload", r["out"], r2["out"], a2["keys"], flush=True)
            c.close()
    b.close()
print("SONUC: bitti")
