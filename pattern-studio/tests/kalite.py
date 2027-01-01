"""Print quality and the single-file build: it opens, large exports stay sharp, Turkish letters use the chosen font."""
import pathlib, struct, subprocess, sys, zlib
_c = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
PNG = b'\x89PNG\r\n\x1a\n' + _c(b'IHDR', struct.pack('>IIBBBBB', 40, 40, 8, 2, 0, 0, 0)) + _c(b'IDAT', zlib.compress(b''.join(b'\x00' + b'\x30\x60\x90' * 40 for _ in range(40)))) + _c(b'IEND', b'')
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).parent.parent
subprocess.run([sys.executable, str(root / 'scripts/tek-dosya.py')], check=True, capture_output=True)
url = (root / 'dist/Pattern-Studio.html').as_uri(); bad = []
def check(name, ok, info=''):
    print('OK  ' if ok else 'FAIL', name, info)
    if not ok: bad.append(name)
with sync_playwright() as p:
    for eng in (p.chromium, p.webkit, p.firefox):
        b = eng.launch(); pg = b.new_page(viewport={'width': 390, 'height': 780}, device_scale_factor=3); err = []; n = eng.name
        pg.on('pageerror', lambda e: err.append(str(e)))
        pg.goto(url); pg.wait_for_selector('body[data-ready]', timeout=20000)
        # one motif 400 units wide on an 8192 px tile must be drawn from a bitmap of its own size, not an enlarged small one
        edge = pg.evaluate("""() => { const s = __studio; s.doc.items.length = 0; s.doc.clear = true;
          s.doc.items.push({ id: 'q', src: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><circle cx="400" cy="400" r="380"/></svg>'), tint: '#000000', x: 450, y: 450, size: 400, rot: 0, flip: false, a: 1 });
          return new Promise(ok => { const img = new Image(); img.src = s.doc.items[0].src; img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 3600; const x = c.getContext('2d'); x.setTransform(4, 0, 0, 4, 0, 0); s.paint(x, 900, 900);
            setTimeout(() => { s.paint(x, 900, 900); const d = x.getImageData(0, 1800, 3600, 1).data; let soft = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 10 && d[i] < 245) soft++; ok(soft); }, 300); }; }); }""")
        check(f'{n} large export has crisp edges', edge <= 6, f'{edge} soft pixels')
        check(f'{n} screen canvas is high resolution', pg.evaluate("document.getElementById('edit').width") >= 1350)
        pg.evaluate("document.fonts.ready"); pg.wait_for_timeout(800)
        faces = pg.evaluate("[...document.fonts].filter(f => f.family.includes('Pacifico')).map(f => f.unicodeRange)")
        check(f'{n} latin-ext font part keeps its range', any('U+100' in r.upper() or 'U+0100' in r.upper() for r in faces), len(faces))
        # print sharpness: new text is 100 %, a small photo blown up is reported and fixed with one button
        pg.evaluate("__studio.doc.items.length = 0")
        pg.click('[data-tab="add"]'); pg.fill('#word', 'Ay'); pg.click('#addtext'); pg.wait_for_timeout(1200)
        pg.click('[data-tab="export"]'); pg.wait_for_timeout(600)
        check(f'{n} a short word is print sharp', '100%' in pg.inner_text('#sharpness'), pg.inner_text('#sharpness'))
        pg.click('[data-tab="add"]'); pg.set_input_files('#file', {'name': 'a.png', 'mimeType': 'image/png', 'buffer': PNG}); pg.wait_for_timeout(700)
        pg.click('[data-tab="export"]'); pg.wait_for_timeout(600)
        check(f'{n} a tiny photo is reported', pg.locator('#checks [data-code="lowres"]').count() == 1 and pg.locator('#fixsharp').is_visible(), pg.inner_text('#sharpness'))
        pg.click('#fixsharp'); pg.wait_for_timeout(600)
        check(f'{n} one button makes it sharp', '100%' in pg.inner_text('#sharpness') and pg.locator('#fixsharp').is_hidden(), pg.inner_text('#sharpness'))
        check(f'{n} no errors', not err, err[:3]); b.close()
print('PASSED' if not bad else f'FAILED {bad}'); sys.exit(bool(bad))
