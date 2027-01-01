"""Seam check, user journey and layout gate in every installed engine."""
import functools, http.server, pathlib, threading, sys, zipfile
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
        page.on('response', lambda r: r.status >= 400 and print('HTTP', r.status, r.url))
        page.goto(URL); page.wait_for_selector('body[data-ready]'); page.select_option('#lang', 'en')
        box = page.locator('#edit').bounding_box()
        def at(x, y): return box['x'] + x * box['width'], box['y'] + y * box['height']
        tab = lambda n: page.click(f'[data-tab="{n}"]')
        count = lambda: page.evaluate('__studio.doc.items.length')
        def wait_count(n):
            for _ in range(60):
                if count() == n: return True
                page.wait_for_timeout(100)
            return False
        tab('edit'); page.click('#m-brush'); page.select_option('#sym', '4'); page.check('#symmirror')
        before = count(); box = page.locator('#edit').bounding_box()
        page.mouse.move(*at(.6, .8)); page.mouse.down(); page.mouse.move(*at(.99, .95), steps=8); page.mouse.up()
        check(f'{engine} symmetry 4 mirrored = 8 strokes', count() == before + 8, count() - before)
        page.keyboard.press('Control+z'); check(f'{engine} one undo removes all strokes', count() == before)
        page.select_option('#sym', '1'); page.uncheck('#symmirror'); box = page.locator('#edit').bounding_box()
        page.mouse.move(*at(.6, .8)); page.mouse.down(); page.mouse.move(*at(.99, .95), steps=8); page.mouse.up()
        page.click('#m-move'); tab('add'); page.click('[data-add="0"]'); tab('edit')
        page.locator('#r-alpha').evaluate("e => { e.value = 50; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }")
        check(f'{engine} opacity', page.evaluate('__studio.doc.items.at(-1).a') == 0.5)
        x = page.evaluate('__studio.doc.items.at(-1).x'); page.locator('#r-alpha').blur(); page.keyboard.press('ArrowRight')
        check(f'{engine} arrow nudge', page.evaluate('__studio.doc.items.at(-1).x') != x)
        tab('color'); page.click('#recolor'); page.click('#savecw')
        for repeat in ('straight', 'halfdrop', 'brick', 'mirror'):
            r = page.evaluate(SEAM, repeat)
            check(f'{engine} {repeat} seam', r['seam'] < .003, r); check(f'{engine} {repeat} svg=png', r['svg'] < .02, r)
        n = count()
        tab('edit'); page.click('#auto'); check(f'{engine} auto arrange', count() == 12 + page.evaluate('__studio.doc.items.filter(i => i.pts).length'), count())
        page.click('#undo'); check(f'{engine} undo', count() == n)
        tab('color'); page.click('.way'); check(f'{engine} colorway keeps brush', page.evaluate('__studio.doc.items.every(i => !i.pts || i.base > 0)'))
        page.click('[data-palette="1"]'); check(f'{engine} palette', page.evaluate('__studio.doc.bg') == '#0f1b2d')
        page.click('#undo')
        tab('add'); page.fill('#word', 'Çağ 花'); page.click('#addtext'); check(f'{engine} text motif', wait_count(n + 1))
        page.click('#undo')
        tab('edit')
        page.evaluate("""() => { const c = document.createElement('canvas'); c.width = c.height = 40; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0,0,40,40); x.fillStyle = '#c00'; x.fillRect(10,10,20,20); window.__png = c.toDataURL(); }""")
        import base64
        tab('add'); page.set_input_files('#file', {'name': 'scan.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(page.evaluate('__png').split(',')[1])})
        wait_count(n + 1); tab('edit'); old = page.evaluate('__studio.doc.items.at(-1).src'); page.click('#knock')
        page.wait_for_timeout(500)
        corner = page.evaluate("""async () => { const i = new Image(); i.src = __studio.doc.items.at(-1).src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i,0,0); return [x.getImageData(1,1,1,1).data[3], x.getImageData(20,20,1,1).data[3]]; }""")
        check(f'{engine} remove white background', corner == [0, 255], corner)
        tab('export'); codes = page.eval_on_selector_all('#checks li', 'l => l.map(x => x.dataset.code)')
        check(f'{engine} print check flags small image', 'lowres' in codes, codes)
        page.click('#undo'); page.click('#undo')
        check(f'{engine} back to start', count() == n)
        for prod in ('tote', 'cushion', 'mug', 'phone', 'wall', 'shirt'):
            page.click('[data-view="product"]'); page.click(f'[data-product="{prod}"]'); page.wait_for_timeout(80)
            colours = page.evaluate("() => { const d = document.getElementById('mock').getContext('2d').getImageData(0,0,900,900).data, s = new Set(); for (let i = 0; i < d.length; i += 4000) s.add((d[i]>>5)+','+(d[i+1]>>5)+','+(d[i+2]>>5)); return s.size; }")
            check(f'{engine} mockup {prod}', colours > 6, colours)
            if engine == 'chromium': page.locator('#mock').screenshot(path=str(ROOT / f'tests/mock-{prod}.png'), caret='initial')
        page.click('[data-view="repeat"]'); check(f'{engine} repeat view', page.locator('#preview').is_visible()); page.click('[data-view="design"]')
        tab('export'); page.select_option('#preset', 'fabric'); check(f'{engine} fabric preset', page.input_value('#dpi') == '150')
        page.select_option('#size', '2048'); page.select_option('#dpi', '300')
        for btn, name in (('#png', 'tile png'), ('#sheetpng', 'sheet png')):
            with page.expect_download() as d: page.click(btn)
            data = pathlib.Path(d.value.path()).read_bytes()
            check(f'{engine} {name}', data[:4] == b'\x89PNG' and b'pHYs' in data, len(data))
        with page.expect_download(timeout=120000) as d: page.click('#pack')
        z = zipfile.ZipFile(d.value.path()); check(f'{engine} paper pack zip', z.testzip() is None and len(z.namelist()) == 8 and all(z.read(x)[:4] == b'\x89PNG' for x in z.namelist()), z.namelist()[:2])
        check(f'{engine} pack leaves design unchanged', count() == n)
        for i in range(6):
            tab('add'); page.click(f'[data-starter="{i}"]'); r = page.evaluate(SEAM, page.evaluate('__studio.doc.repeat'))
            check(f'{engine} starter {i} seam', r['seam'] < .003 and r['svg'] < .02, r)
            if engine == 'chromium': page.click('[data-view="repeat"]'); page.wait_for_timeout(150); page.locator('#preview').screenshot(path=str(ROOT / f'tests/starter-{i}.png'), caret='initial'); page.click('[data-view="design"]')
        page.click('#undo'); n = count()
        page.click('[data-open="dlg-projects"]'); page.fill('#pname', 'Test 花'); page.click('#psave'); page.wait_for_selector('#plist li')
        with page.expect_download() as d: page.click('#backup')
        saved = d.value.path()
        page.on('dialog', lambda x: x.accept()); page.click('#pnew')
        page.click('[data-open="dlg-projects"]'); page.set_input_files('#restore', saved)
        check(f'{engine} restore file', wait_count(n))
        page.wait_for_timeout(600); page.reload(); page.wait_for_selector('body[data-ready]')
        check(f'{engine} reload keeps work', count() == n)
        page.click('[data-open="dlg-settings"]'); page.uncheck('[data-feature="brush"]'); page.uncheck('[data-feature="mockups"]'); page.click('#dlg-settings form button')
        tab('edit'); check(f'{engine} feature off', page.locator('#m-brush').is_hidden() and page.locator('[data-view="product"]').is_hidden())
        for lang in ('de', 'fr', 'es', 'zh', 'tr', 'en'):
            page.select_option('#lang', lang)
            for w, h in ((360, 740), (390, 844), (768, 1024), (852, 393), (1024, 768), (1280, 900), (1920, 1080)):
                page.set_viewport_size({'width': w, 'height': h})
                for name in ('add', 'edit', 'color', 'export'):
                    tab(name); sw = page.evaluate('document.documentElement.scrollWidth')
                    if sw > w: check(f'{engine} {lang} {w}px {name} overflow', False, sw)
                tab('add')
            if lang in ('en', 'tr'):
                mark = len(errors)  # WebKit's own screenshot injects a style the CSP refuses; not an app error
                page.set_viewport_size({'width': 390, 'height': 844}); page.screenshot(path=str(ROOT / f'tests/phone-{lang}.png'), full_page=True, caret='initial')
                page.set_viewport_size({'width': 1280, 'height': 900}); page.screenshot(path=str(ROOT / f'tests/desk-{lang}.png'), full_page=True, caret='initial')
                page.wait_for_timeout(300)
                if engine == 'webkit': errors[mark:] = [x for x in errors[mark:] if 'apply a stylesheet' not in x]
        page.set_viewport_size({'width': 390, 'height': 844})
        small = []
        for name in ('add', 'edit', 'color', 'export'):
            tab(name); small += page.evaluate("[...document.querySelectorAll('button,select,.btn')].filter(e => e.offsetParent && (e.offsetHeight < 44 || e.offsetWidth < 44)).map(e => e.id || e.textContent)")
        tab('add'); check(f'{engine} touch targets', not small, small[:6])
        page.evaluate('navigator.serviceWorker.ready.then(() => 1)') if engine == 'chromium' else None
        if engine == 'chromium':
            page.reload(); page.wait_for_selector('body[data-ready]'); page.context.set_offline(True); page.reload(); page.wait_for_selector('body[data-ready]', timeout=10000)
            check(f'{engine} works offline', True)
        check(f'{engine} no errors', not errors, errors[:3])
        browser.close()
server.shutdown()
print('FAILED' if failed else 'PASSED', failed); sys.exit(bool(failed))
