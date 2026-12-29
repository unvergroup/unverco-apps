# Safari motorunda Ayarlar ekrani yatay (852x393) tasmasinin KOKUNU bul: ogeleri sirayla gizleyip sayfa genisligini olc.
import os, json
from playwright.sync_api import sync_playwright
BASE, CIKTI = os.environ["BASE"], os.environ["CIKTI"]
BISECT = """() => {
  const doc = document.documentElement, W = doc.clientWidth, base = doc.scrollWidth, log = [];
  const over = () => doc.scrollWidth > W;
  const name = (el) => el.tagName + (el.id ? '#' + el.id : '') + '.' + String(el.className).slice(0, 30) + ' "' + (el.textContent || '').trim().slice(0, 30) + '"';
  let scope = document.body;
  for (let depth = 0; depth < 12; depth++) {
    let hit = null;
    for (const el of scope.children) {
      const old = el.style.display; el.style.display = 'none';
      const gone = !over(); el.style.display = old;
      if (gone) { hit = el; break; }
    }
    if (!hit) { log.push('no single child of ' + name(scope) + ' removes the overflow'); break; }
    const r = hit.getBoundingClientRect(), cs = getComputedStyle(hit);
    log.push({ depth, el: name(hit), rect: [Math.round(r.left), Math.round(r.right), Math.round(r.width)], scrollW: hit.scrollWidth, clientW: hit.clientWidth, display: cs.display, position: cs.position, width: cs.width, minWidth: cs.minWidth, gridCols: cs.gridTemplateColumns.slice(0, 120), overflowX: cs.overflowX });
    scope = hit;
  }
  const wide = [...document.querySelectorAll('body *')].filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0).map((el) => [name(el), el.scrollWidth, el.clientWidth]).slice(0, 12);
  return { W, base, log, wide };
}"""
with sync_playwright() as p:
    b = p.webkit.launch()
    for w, h in ((852, 393), (844, 390), (932, 430), (800, 400), (900, 400)):
        ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, has_touch=True, locale="en-US")
        pg = ctx.new_page()
        pg.goto(BASE); pg.wait_for_selector("#panel h1"); pg.wait_for_timeout(900)
        pg.click(".welcome .row .btn:not(.btn-primary)"); pg.wait_for_selector(".bridge"); pg.wait_for_timeout(600)
        pg.evaluate("() => { location.hash = '#/settings' }"); pg.wait_for_timeout(1000)
        print(f"[olcum] {w}x{h} " + json.dumps(pg.evaluate(BISECT)), flush=True)
        if w == 852: pg.screenshot(path=f"{CIKTI}/webkit-yatay-settings.png", full_page=True)
        ctx.close()
    b.close()
