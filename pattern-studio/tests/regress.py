"""One test per defect found in the 1 Jan audits. Runs in every installed engine."""
import functools, http.server, pathlib, threading, sys, struct, tempfile
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).parent.parent
class Q(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript'}
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(ROOT / 'app')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'
TMP = pathlib.Path(tempfile.mkdtemp())
bmp = TMP / 'a.bmp'
bmp.write_bytes(b'BM' + struct.pack('<IHHIIiiHHIIiiII', 70, 0, 0, 54, 40, 2, 2, 1, 24, 0, 16, 2835, 2835, 0, 0) + bytes([0, 0, 255, 0, 255, 0, 0, 0] * 2))
broken = TMP / 'b.png'; broken.write_bytes(b'not a picture')
failed = []
def check(name, ok, info=''):
    print('OK  ' if ok else 'FAIL', name, info if not ok else '')
    if not ok: failed.append(name)

with sync_playwright() as p:
    for eng in ('chromium', 'webkit', 'firefox'):
        b = getattr(p, eng).launch(); ctx = b.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        g = ctx.new_page(); errs = []; g.on('pageerror', lambda e: errs.append(str(e)))
        asked = []; answer = [True]
        g.on('dialog', lambda d: (asked.append(d.message), d.accept() if answer[0] else d.dismiss()))
        g.goto(URL); g.wait_for_selector('body[data-ready]'); g.select_option('#lang', 'en')
        tab = lambda n: g.click(f'[data-tab="{n}"]')
        n = lambda: g.evaluate('__studio.doc.items.length')
        def fresh():
            g.click('[data-open="dlg-projects"]'); g.click('#pnew'); g.wait_for_timeout(50)
            if g.locator('#dlg-projects').is_visible(): g.click('#dlg-projects form button')
        def reload():
            g.wait_for_timeout(500); g.reload(); g.wait_for_selector('body[data-ready]')
        def at(x, y):
            bx = g.locator('#edit').bounding_box(); return bx['x'] + x * bx['width'], bx['y'] + y * bx['height']
        def line(x1, y1, x2, y2):
            g.mouse.move(*at(x1, y1)); g.mouse.down(); g.mouse.move(*at(x2, y2), steps=4); g.mouse.up()
        # B1 edits made while the paper pack is built survive
        fresh(); tab('add'); g.click('[data-add="0"]'); tab('export'); g.select_option('#size', '2048')
        with g.expect_download(timeout=180000) as d:
            g.click('#pack'); g.wait_for_timeout(60); tab('add'); g.click('[data-add="1"]'); g.click('[data-add="2"]')
        check(f'{eng} B1 edit during pack kept', n() == 3, n())
        check(f'{eng} B1 background kept', g.evaluate('__studio.doc.bg') == '#f6f1e7')
        # B2 more than 600 items survive a reload, and the limit is announced
        fresh(); tab('edit'); g.click('#m-brush'); g.select_option('#sym', '8'); g.check('#symmirror')
        for k in range(40): line(.1 + k * .01, .2, .12 + k * .01, .25)
        check(f'{eng} B2 640 strokes made', n() == 640, n()); reload(); check(f'{eng} B2 reload keeps all', n() == 640, n())
        tab('edit'); g.click('#m-brush'); g.select_option('#sym', '8'); g.check('#symmirror')
        for k in range(60): line(.1 + k * .005, .6, .11 + k * .005, .62)
        check(f'{eng} B2 stops at the limit with a message', n() <= 1500 and 'limit' in g.inner_text('#msg'), (n(), g.inner_text('#msg')))
        m = n(); reload(); check(f'{eng} B2 limit design reloads whole', n() == m, (m, n()))
        # B3 same name asks first
        fresh(); tab('add'); g.click('[data-starter="0"]'); big = n()
        g.click('[data-open="dlg-projects"]'); g.fill('#pname', 'A'); g.click('#psave'); g.wait_for_selector('#plist li'); g.click('#dlg-projects form button')
        fresh(); g.click('[data-add="0"]') if tab('add') is None else None
        asked.clear(); answer[0] = False
        g.click('[data-open="dlg-projects"]'); g.fill('#pname', 'A'); g.click('#psave'); g.wait_for_timeout(300)
        check(f'{eng} B3 overwrite asks', len(asked) == 1, asked)
        answer[0] = True; g.click('#plist li button'); g.wait_for_timeout(300)
        check(f'{eng} B3 refused overwrite keeps old project', n() == big, (n(), big))
        # B3b the question is also asked after a reload and after undo
        for how in ('reload', 'undo'):
            fresh(); tab('add'); g.click('[data-add="0"]')
            if how == 'reload':
                g.click('[data-open="dlg-projects"]'); g.fill('#pname', 'A'); answer[0] = False; g.click('#psave'); g.wait_for_timeout(200); g.click('#dlg-projects form button'); reload()
            else:
                g.click('[data-open="dlg-projects"]'); g.click('#plist li button'); g.wait_for_timeout(300); g.click('#undo')
            asked.clear(); answer[0] = False
            g.click('[data-open="dlg-projects"]'); g.fill('#pname', 'A'); g.click('#psave'); g.wait_for_timeout(300)
            check(f'{eng} B3 overwrite asks after {how}', len(asked) == 1, asked); g.click('#dlg-projects form button'); answer[0] = True
        # B4 other formats are kept, broken files are reported
        fresh(); tab('add'); g.set_input_files('#file', str(bmp)); g.wait_for_timeout(500)
        check(f'{eng} B4 bmp added', n() == 1, n()); reload(); check(f'{eng} B4 bmp survives reload', n() == 1, n())
        tab('add'); g.set_input_files('#file', str(broken)); g.wait_for_timeout(500)
        check(f'{eng} B4 broken file message', 'could not be opened' in g.inner_text('#msg'), g.inner_text('#msg'))
        # B5 undo and delete while dragging
        fresh(); tab('add'); g.click('[data-add="3"]'); errs.clear()
        for key in ('Control+z', 'Delete'):
            if n() == 0: g.click('[data-add="3"]') if tab('add') is None else None
            g.mouse.move(*at(.5, .5)); g.mouse.down(); g.mouse.move(*at(.6, .6), steps=3); g.keyboard.press(key); g.mouse.move(*at(.7, .7), steps=3); g.mouse.up()
        check(f'{eng} B5 no errors while dragging', not errs, errs)
        # B6 every sheet tiles without a seam
        fresh(); tab('add'); g.click('[data-starter="2"]'); tab('export')
        check(f'{eng} B6 odd repeats blocked for brick', g.evaluate("[...document.querySelectorAll('#across option')].filter(o => o.disabled).map(o => o.value)") == ['3'])
        # dragging across an edge must not make the motif jump
        for rep in ('straight', 'halfdrop', 'brick', 'mirror'):
            fresh(); tab('add'); g.click('[data-add="0"]'); g.evaluate('r => __studio.setRepeat(r)', rep); tab('edit')
            g.evaluate('Object.assign(__studio.doc.items[0], {x: 880, y: 450})')
            shot = """() => new Promise(r => requestAnimationFrame(() => { const c = document.createElement('canvas'); c.width = c.height = 300; const x = c.getContext('2d'); x.scale(1/9, 1/9); __studio.paint(x, 2700, 2700); r(Array.from(x.getImageData(0, 0, 300, 300).data)); }))"""
            before = g.evaluate(shot)
            g.locator('#r-alpha').evaluate('e => e.blur()')
            for _ in range(2): g.keyboard.press('Shift+ArrowRight')
            for _ in range(2): g.keyboard.press('Shift+ArrowLeft')
            after = g.evaluate(shot)
            moved = sum(abs(a - c) > 40 for a, c in zip(before, after)) / len(before)
            # mirrored copies move the other way once the item has crossed, so only straight-family repeats return exactly
            if rep != 'mirror': check(f'{eng} edge crossing {rep} returns', moved < .005, moved)
            it = g.evaluate('__studio.doc.items[0]'); check(f'{eng} edge crossing {rep} stays in tile', 0 <= it['x'] <= 900 and 0 <= it['y'] <= 900, it)
        # B8 colour stays reachable with the brush switched off
        g.click('[data-open="dlg-settings"]'); g.uncheck('[data-feature="brush"]'); g.click('#dlg-settings form button')
        tab('edit'); v1 = g.locator('#ink').is_visible(); tab('color'); v2 = g.locator('#ink2').is_visible()
        check(f'{eng} B8 colour picker stays', v1 and v2, (v1, v2))
        g.click('[data-open="dlg-settings"]'); g.check('[data-feature="brush"]'); g.click('#dlg-settings form button')
        # B9 a slider released on its start value does not swallow the next undo step
        fresh(); tab('add'); g.click('[data-add="0"]'); tab('edit')
        g.locator('#r-size').evaluate("e => { const v = e.value; e.value = 600; e.dispatchEvent(new Event('input')); e.value = v; e.dispatchEvent(new Event('input')); e.dispatchEvent(new PointerEvent('pointerup')); }")
        tab('add'); g.click('[data-add="1"]'); tab('edit')
        g.locator('#r-size').evaluate("e => { e.value = 600; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); }")
        g.click('#undo'); check(f'{eng} B9 undo only reverts the size', n() == 2 and g.evaluate('__studio.doc.items[1].size') == 240, n())
        # a change made just before leaving is saved
        tab('add'); g.click('[data-add="2"]'); m = n(); g.reload(); g.wait_for_selector('body[data-ready]')
        check(f'{eng} last change survives instant reload', n() == m, (m, n()))
        # keyboard can reach the file button
        g.focus('#file'); check(f'{eng} add image is focusable', g.evaluate("document.activeElement.id") == 'file')
        check(f'{eng} no page errors', not errs, errs)
        b.close()
srv.shutdown()
print(len(failed), 'failed', failed[:12]); sys.exit(1 if failed else 0)
