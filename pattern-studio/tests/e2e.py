"""Seam check, user journey and layout gate in every installed engine."""
import contextlib, functools, http.server, pathlib, threading, json, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).parent.parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.webmanifest': 'application/manifest+json'}
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT / 'app')))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{server.server_port}/'

SEAM = """async type => {
  const s = window.__studio; s.setRepeat(type);
  const tile = await s.exportCanvas(900);
  const mk = () => { const c = document.createElement('canvas'); c.width = tile.width * 2; c.height = tile.height * 2; return c; };
  const a = mk(), b = mk(), ac = a.getContext('2d'), bc = b.getContext('2d');
  for (const i of [0, 1]) for (const j of [0, 1]) ac.drawImage(tile, i * tile.width, j * tile.height);
  const dims = {straight: [900, 900], halfdrop: [1800, 900], brick: [900, 1800], mirror: [1800, 1800]}[type];
  bc.scale(tile.width / dims[0], tile.width / dims[0]); s.paint(bc, dims[0] * 2, dims[1] * 2);
  const diff = (x, y) => { let n = 0; for (let k = 0; k < x.length; k += 4) if (Math.abs(x[k]-y[k]) + Math.abs(x[k+1]-y[k+1]) + Math.abs(x[k+2]-y[k+2]) > 60) n++; return n / (x.length / 4); };
  const px = c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  // the SVG export, rasterised, must match the PNG tile
  const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent((await s.svgText()).replace(/width="[^"]*in" height="[^"]*in"/, `width="${tile.width}" height="${tile.height}"`));
  await img.decode(); await new Promise(r => setTimeout(r, 300));
  const v = document.createElement('canvas'); v.width = tile.width; v.height = tile.height; v.getContext('2d').drawImage(img, 0, 0);
  return {seam: diff(px(a), px(b)), svg: diff(px(tile), px(v))};
}"""
failed = []
def check(name, ok, info=''):
    print(('OK  ' if ok else 'FAIL'), name, info)
    if not ok: failed.append(name)

with sync_playwright() as p:
    for engine in ('chromium', 'webkit', 'firefox'):
        try: browser = getattr(p, engine).launch()
        except Exception as e:
            print('NOT RUN', engine, str(e).splitlines()[0]); continue
        page = browser.new_page(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        page.goto(URL); page.wait_for_selector('body[data-ready]'); page.select_option('#lang', 'en')
        # draw a stroke across the edge, then add and move a motif
        box = page.locator('#edit').bounding_box()
        def at(x, y): return box['x'] + x * box['width'], box['y'] + y * box['height']
        page.click('#m-brush'); page.mouse.move(*at(.6, .8)); page.mouse.down(); page.mouse.move(*at(.99, .95), steps=8); page.mouse.up()
        page.click('#m-move'); page.click('[data-add="0"]'); page.click('#recolor'); page.click('#savecw')
        for repeat in ('straight', 'halfdrop', 'brick', 'mirror'):
            r = page.evaluate(SEAM, repeat)
            check(f'{engine} {repeat} seam', r['seam'] < .003, r); check(f'{engine} {repeat} svg=png', r['svg'] < .02, r)
        n = page.evaluate('__studio.doc.items.length')
        page.click('#auto'); check(f'{engine} auto arrange', page.evaluate('__studio.doc.items.length') == 13, page.evaluate('__studio.doc.items.length'))
        page.click('#undo'); check(f'{engine} undo', page.evaluate('__studio.doc.items.length') == n)
        page.click('.way'); check(f'{engine} colorway keeps brush', page.evaluate('__studio.doc.items.every(i => !i.pts || i.base > 0)'))
        page.select_option('#size', '2048')
        with page.expect_download() as d: page.click('#png')
        data = pathlib.Path(d.value.path()).read_bytes()
        check(f'{engine} png 300dpi', data[:4] == b'\x89PNG' and b'pHYs' in data, len(data))
        page.click('[data-open="dlg-projects"]'); page.fill('#pname', 'Test 花'); page.click('#psave'); page.wait_for_selector('#plist li')
        with page.expect_download() as d: page.click('#backup')
        saved = d.value.path()
        page.on('dialog', lambda x: x.accept()); page.click('#pnew')
        page.click('[data-open="dlg-projects"]'); page.set_input_files('#restore', saved)
        for _ in range(50):
            if page.evaluate('__studio.doc.items.length') == n: break
            page.wait_for_timeout(100)
        check(f'{engine} restore file', page.evaluate('__studio.doc.items.length') == n)
        page.wait_for_timeout(600); page.reload(); page.wait_for_selector('body[data-ready]')
        check(f'{engine} reload keeps work', page.evaluate('__studio.doc.items.length') == n)
        page.click('[data-open="dlg-settings"]'); page.uncheck('[data-feature="brush"]'); page.click('#dlg-settings form button')
        check(f'{engine} feature off', page.locator('#m-brush').is_hidden())
        for lang in ('de', 'fr', 'es', 'zh', 'tr', 'en'):
            page.select_option('#lang', lang)
            for w, h in ((360, 740), (390, 844), (768, 1024), (1280, 900)):
                page.set_viewport_size({'width': w, 'height': h})
                sw = page.evaluate('document.documentElement.scrollWidth')
                if sw > w: check(f'{engine} {lang} {w}px overflow', False, sw)
            if lang in ('en', 'tr'):
                mark = len(errors)  # WebKit's own screenshot injects a style the CSP refuses; not an app error
                page.set_viewport_size({'width': 390, 'height': 844}); page.screenshot(path=str(ROOT / f'tests/phone-{lang}.png'), full_page=True, caret='initial')
                page.set_viewport_size({'width': 1280, 'height': 900}); page.screenshot(path=str(ROOT / f'tests/desk-{lang}.png'), full_page=True, caret='initial')
                page.wait_for_timeout(300)
                if engine == 'webkit': errors[mark:] = [x for x in errors[mark:] if 'apply a stylesheet' not in x]
        page.set_viewport_size({'width': 390, 'height': 844})
        small = page.evaluate("[...document.querySelectorAll('button,select,.btn')].filter(e => e.offsetParent && (e.offsetHeight < 44 || e.offsetWidth < 44)).map(e => e.id || e.textContent)")
        check(f'{engine} touch targets', not small, small)
        page.evaluate('navigator.serviceWorker.ready.then(() => 1)') if engine == 'chromium' else None
        if engine == 'chromium':
            page.reload(); page.wait_for_selector('body[data-ready]'); page.context.set_offline(True); page.reload(); page.wait_for_selector('body[data-ready]', timeout=10000)
            check(f'{engine} works offline', True)
        check(f'{engine} no errors', not errors, errors[:3])
        browser.close()
server.shutdown()
print('FAILED' if failed else 'PASSED', failed); sys.exit(bool(failed))
