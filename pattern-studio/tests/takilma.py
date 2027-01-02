import json
import re
"""iPhone freeze guards and the named New flow. Red before 3.1.0."""
import functools, http.server, threading, pathlib, sys, struct, zlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).parent.parent
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(ROOT / 'app'))); threading.Thread(target=srv.serve_forever, daemon=True).start()
bad = []
def check(name, ok, info=''):
    print('OK  ' if ok else 'FAIL', name, info); ok or bad.append(name)
def chunk(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
PNG = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', 1, 1, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(b'\0\xff\0\0\xff')) + chunk(b'IEND', b'')
with sync_playwright() as p:
    for e in (p.chromium, p.webkit, p.firefox):
        b = e.launch(); kw = {} if e.name == 'firefox' else {'has_touch': True}
        pg = b.new_context(viewport={'width': 390, 'height': 844}, **kw).new_page(); err = []; pg.on('pageerror', lambda x: err.append(str(x)))
        pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html'); pg.wait_for_selector('body[data-ready]', timeout=60000); n = e.name
        inner = pg.evaluate("['libgrid','templates'].filter(i => ['auto','scroll'].includes(getComputedStyle(document.getElementById(i)).overflowY))")
        check(f'{n} no list traps the finger', inner == [], inner)
        check(f'{n} canvas lets the page scroll', pg.evaluate("getComputedStyle(document.getElementById('edit')).touchAction") == 'pan-y')
        check(f'{n} templates wait until seen', pg.locator('[data-template]').count() == 0)
        pg.locator('#moretpl').scroll_into_view_if_needed(); pg.wait_for_timeout(600)
        check(f'{n} templates appear when seen', pg.locator('[data-template]').count() >= 6)
        # many colours on large motifs must not pile up bitmap memory
        pg.evaluate("""async () => { const s = __studio; for (let i = 0; i < 40; i++) { s.doc.items.forEach(it => it.tint = '#' + (0x102030 + i * 997).toString(16).padStart(6, '0')); s.screenPaint(document.createElement('canvas').getContext('2d'), 900, 900); await new Promise(r => setTimeout(r, 5)); } }""")
        mb = pg.evaluate('__studio.cacheMB()'); check(f'{n} bitmap cache stays small', mb <= 48, mb)
        pg.click('#new'); check(f'{n} new asks for a name', pg.locator('#dlg-new').is_visible())
        pg.fill('#newname', 'Yaz deseni'); pg.click('#n-blank'); pg.wait_for_timeout(500)
        check(f'{n} named design starts empty', pg.evaluate('__studio.doc.name') == 'Yaz deseni' and pg.evaluate('__studio.doc.items.length') == 0)
        check(f'{n} name is on screen', pg.inner_text('#docname') == 'Yaz deseni')
        pg.click('#libgrid button >> nth=2'); pg.wait_for_timeout(300)
        pg.reload(); pg.wait_for_selector('body[data-ready]'); pg.click('[data-open="dlg-projects"]'); pg.wait_for_timeout(700)
        check(f'{n} named design is kept in projects', 'Yaz deseni' in pg.inner_text('#plist')); pg.keyboard.press('Escape')
        pg.click('#new'); pg.fill('#newname', 'Yaz deseni'); pg.set_input_files('#n-file', {'name': 'a.png', 'mimeType': 'image/png', 'buffer': PNG}); pg.wait_for_timeout(800)
        check(f'{n} upload starts a second design', pg.evaluate('__studio.doc.name') == 'Yaz deseni 2' and pg.evaluate('__studio.doc.items.length') == 1, pg.evaluate('__studio.doc.name'))
        pg.click('#new'); pg.fill('#newname', 'Hazir'); pg.click('#n-blank'); pg.wait_for_timeout(300); pg.click('[data-starter="1"]'); pg.wait_for_timeout(500)
        check(f'{n} starter keeps the new name', pg.evaluate('__studio.doc.name') == 'Hazir')
        pg.click('#libgrid button >> nth=1'); pg.click('#undo'); pg.click('#libgrid button >> nth=4'); pg.wait_for_timeout(300); pg.reload(); pg.wait_for_selector('body[data-ready]'); pg.wait_for_timeout(400)
        k = pg.evaluate('__studio.doc.items.length')
        pg.click('[data-open="dlg-projects"]'); pg.wait_for_timeout(500); pg.click('#plist li:has-text("Hazir") button >> nth=0'); pg.wait_for_timeout(500)
        check(f'{n} project follows edits after undo and reload', pg.evaluate('__studio.doc.items.length') == k, (k, pg.evaluate('__studio.doc.items.length')))
        # no path may lose a design (found by the independent audit)
        pg.on('dialog', lambda d: d.accept())
        def projects():
            return pg.evaluate("""() => new Promise(ok => { const r = indexedDB.open('unverco-pattern', 1); r.onsuccess = () => { const s = r.result.transaction('p').objectStore('p'), k = s.getAllKeys(), v = s.getAll(); v.onsuccess = () => ok(Object.fromEntries(k.result.map((x, i) => [x, v.result[i].items.length]).filter(e => e[0].startsWith('n:')))); }; })""")
        def new(name):
            pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d => d.close())"); pg.click('#new'); pg.fill('#newname', name); pg.click('#n-blank'); pg.wait_for_timeout(500)
        def add(i=0):
            pg.click('[data-tab="add"]') if pg.locator('[data-tab="add"]').count() else None
            pg.click(f'#libgrid button >> nth={i}'); pg.wait_for_timeout(250)
        def mine():
            pg.click('[data-open="dlg-projects"]'); pg.wait_for_timeout(500)
        new('A'); add(); pg.click('#undo'); pg.click('#undo'); pg.click('#redo'); pg.click('#redo'); add(1); add(2); pg.wait_for_timeout(200); new('B')
        check(f'{n} undo/redo keeps the project', projects().get('n:A') == 3 and 'n:A 2' not in projects(), projects())
        add(); mine(); pg.set_input_files('#restore', {'name': 'y.json', 'mimeType': 'application/json', 'buffer': pg.evaluate("JSON.stringify({...__studio.doc, name: 'Yedek'})").encode()}); pg.wait_for_timeout(500); add(1); new('C')
        check(f'{n} restored design survives New', projects().get('n:Yedek') == 2 and projects().get('n:B') == 1, projects())
        add(); mine(); pg.fill('#pname', 'F'); pg.press('#pname', 'Tab'); pg.keyboard.press('Escape'); add(1); new('D')
        check(f'{n} renamed, unsaved design survives New', projects().get('n:F') == 2, projects())
        pg.evaluate("localStorage.removeItem('ps-saved')"); add(); pg.evaluate("localStorage.removeItem('ps-saved')"); pg.reload(); pg.wait_for_selector('body[data-ready]'); add(1); add(2); new('G')
        check(f'{n} upgraded design survives New without overwriting', projects().get('n:D 2') == 3, projects())
        add(); mine(); pg.click('#plist li:has-text("A") button >> nth=0'); pg.wait_for_timeout(500)
        check(f'{n} opening keeps the one on screen', projects().get('n:G') == 1, projects())
        mine(); pg.locator('#plist li', has=pg.locator('span', has_text=re.compile('^A$'))).locator('button').nth(1).click(); pg.wait_for_timeout(500); pg.keyboard.press('Escape'); add(); pg.wait_for_timeout(300)
        check(f'{n} deleted project stays deleted', 'n:A' not in projects(), projects())
        # second audit: a template copies unsaved work first; undo cannot empty an opened project; a second tab cannot roll work back
        pg.evaluate("__studio.doc.name = ''"); mine(); pg.fill('#pname', ''); pg.keyboard.press('Escape')
        new('T'); add(); add(1); mine(); pg.locator('#plist li', has=pg.locator('span', has_text=re.compile('^B$'))).locator('button').nth(0).click(); pg.wait_for_timeout(500)
        # an empty, unrelated design also called "T" sits in the history right before project T is opened
        mine(); pg.set_input_files('#restore', {'name': 't.json', 'mimeType': 'application/json', 'buffer': b'{"name":"T","items":[]}'}); pg.wait_for_timeout(500)
        mine(); pg.locator('#plist li', has=pg.locator('span', has_text=re.compile('^T$'))).locator('button').nth(0).click(); pg.wait_for_timeout(500); pg.click('#undo'); pg.wait_for_timeout(400)
        check(f'{n} undo cannot empty another project of the same name', projects().get('n:T') == 2, projects())
        two = pg.context.new_page(); two.goto(f'http://127.0.0.1:{srv.server_port}/index.html'); two.wait_for_selector('body[data-ready]'); two.click('#libgrid button >> nth=3'); two.wait_for_timeout(300); want = two.evaluate('__studio.doc.items.length')
        pg.bring_to_front(); pg.evaluate("dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(900); pg.wait_for_selector('body[data-ready]')
        check(f'{n} an old tab takes the newer work', pg.evaluate('__studio.doc.items.length') == want, (want, pg.evaluate('__studio.doc.items.length')))
        two.bring_to_front(); two.click('#libgrid button >> nth=4'); two.wait_for_timeout(300); want = two.evaluate('__studio.doc.items.length')
        pg.bring_to_front(); pg.evaluate("dispatchEvent(new Event('focus'))"); pg.wait_for_timeout(900); pg.wait_for_selector('body[data-ready]')
        check(f'{n} an old tab takes the second change too', pg.evaluate('__studio.doc.items.length') == want, (want, pg.evaluate('__studio.doc.items.length')))
        two.close()
        # backup carries every project; restoring adds them without overwriting
        data = pg.evaluate("() => new Promise(ok => { const r = indexedDB.open('unverco-pattern', 1); r.onsuccess = () => { const s = r.result.transaction('p').objectStore('p'), k = s.getAllKeys(), v = s.getAll(); v.onsuccess = () => ok({ name: 'Y', items: [], projects: k.result.map((x, i) => ({ ...v.result[i], name: x.slice(2) })).filter((d, i) => k.result[i].startsWith('n:')) }); }; })")
        mine(); pg.click('#backup'); pg.wait_for_timeout(300); pg.keyboard.press('Escape')
        d = data['projects'][0]; d['name'] = 'B'; before = projects()
        mine(); pg.set_input_files('#restore', {'name': 'all.json', 'mimeType': 'application/json', 'buffer': json.dumps(data).encode()}); pg.wait_for_timeout(1500)
        after = projects()
        check(f'{n} full backup restores without overwriting', all(after.get(k) == v for k, v in before.items() if k != 'n:Y'), (before, after))
        pg.click('[data-open="dlg-help"]'); pg.click('#lic summary'); pg.wait_for_timeout(600)
        check(f'{n} licences open inside the app', 'Apache' in pg.inner_text('#lictext')); pg.keyboard.press('Escape')
        pg.evaluate("__studio.doc.items.length = 0"); pg.click('[data-tab="add"]'); pg.set_input_files('#file', {'name': 'p.png', 'mimeType': 'image/png', 'buffer': PNG}); pg.wait_for_timeout(700)
        pg.click('[data-tab="export"]'); pg.wait_for_timeout(300)
        check(f'{n} no block warning before recolouring', pg.locator('#checks [data-code="boxed"]').count() == 0)
        pg.click('[data-tab="color"]'); pg.click('#lucky'); pg.wait_for_timeout(400); pg.click('[data-tab="export"]'); pg.wait_for_timeout(400)
        check(f'{n} block warning after recolouring a solid photo', pg.locator('#checks [data-code="boxed"]').count() == 1)
        # trying templates one after another must not fill My projects
        pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d => d.close())"); new('Sablon'); pg.click('[data-tab="add"]'); pg.locator('#moretpl').scroll_into_view_if_needed(); pg.wait_for_timeout(600)
        pg.click('#new'); pg.fill('#newname', ''); pg.click('#n-blank'); pg.wait_for_timeout(300); pg.evaluate("__studio.doc.name = ''")
        pg.click('[data-tab="add"]'); pg.locator('#moretpl').scroll_into_view_if_needed(); pg.wait_for_timeout(600); pg.locator('[data-template]').nth(0).click(); pg.wait_for_timeout(300); count = len(projects())
        for i in (1, 2, 3): pg.locator('[data-template]').nth(i).click(); pg.wait_for_timeout(300)
        check(f'{n} untouched templates are not copied', len(projects()) == count, (count, len(projects())))
        new('Bag'); add(); mine(); pg.locator('#plist li', has=pg.locator('span', has_text=re.compile('^B$'))).locator('button').nth(0).click(); pg.wait_for_timeout(500); pg.click('#undo'); pg.wait_for_timeout(300); pg.click('[data-tab="add"]'); add(1); pg.wait_for_timeout(300)
        check(f'{n} undo returns to the linked project', projects().get('n:Bag') == 2, projects())
        check(f'{n} no errors', not err, err[:3]); b.close()
print('PASSED' if not bad else f'FAILED {bad}'); sys.exit(bool(bad))
