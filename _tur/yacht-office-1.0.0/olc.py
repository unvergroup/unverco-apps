# Safari motorunda (WebKit) tasan ogeyi OLC: tahmin yok. iPhone 15 yatay (852x393) ve dikey (393x852).
import os, json
from playwright.sync_api import sync_playwright
BASE, CIKTI = os.environ["BASE"], os.environ["CIKTI"]
JS = """() => { const W = document.documentElement.clientWidth; const out = [];
  for (const el of document.querySelectorAll('body *')) { const r = el.getBoundingClientRect(); if (r.width > 0 && r.right > W + 1 && !el.closest('.table-wrap, .paper, dialog')) out.push([el.tagName + '.' + String(el.className).slice(0, 40), Math.round(r.left), Math.round(r.right), Math.round(r.width), (el.textContent || '').trim().slice(0, 50)]); }
  return { W, scrollWidth: document.documentElement.scrollWidth, n: out.length, first: out.slice(0, 14) }; }"""
ROUTES = ["#/bridge", "#/due", "#/l/bookings", "#/r/bookings/sample-bookings-k1", "#/l/tasks", "#/l/passages", "#/l/spares", "#/l/ledger", "#/checklists", "#/reports", "#/reports/charter-file/sample-bookings-k3", "#/settings", "#/help", "#/more"]
with sync_playwright() as p:
    for motor in ("webkit", "chromium"):
        b = getattr(p, motor).launch()
        for ad, (w, h) in {"yatay": (852, 393), "dikey": (393, 852), "tablet": (820, 1180)}.items():
            ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=(motor == "chromium"), has_touch=True, locale="en-US")
            pg = ctx.new_page(); errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.goto(BASE); pg.wait_for_selector("#panel h1"); pg.wait_for_timeout(900)
            pg.click(".welcome .row .btn:not(.btn-primary)"); pg.wait_for_selector(".bridge"); pg.wait_for_timeout(600)
            for r in ROUTES:
                pg.evaluate("h => { location.hash = h }", r); pg.wait_for_timeout(900)
                m = pg.evaluate(JS)
                durum = "TASMA" if m["scrollWidth"] > m["W"] else "tamam"
                print(f"[{durum}] {motor} {ad} {r} scrollWidth={m['scrollWidth']} W={m['W']} " + (json.dumps(m["first"]) if durum == "TASMA" else ""), flush=True)
                if durum == "TASMA" or r in ("#/bridge", "#/settings"):
                    pg.screenshot(path=f"{CIKTI}/{motor}-{ad}-{r.replace('#/', '').replace('/', '_')}.png", full_page=True)
            print(f"[hata] {motor} {ad}: {errs}", flush=True)
            ctx.close()
        b.close()
