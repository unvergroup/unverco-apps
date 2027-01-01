"""Delivery ZIP, PDF guides, listing images and screen videos. Writes to /home/claude/ps-paket."""
import functools, http.server, threading, pathlib, base64, subprocess, shutil, zipfile, time
from playwright.sync_api import sync_playwright
APP = pathlib.Path('/home/claude/unverco-apps/pattern-studio/app'); OUT = pathlib.Path('/home/claude/ps-paket')
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=str(APP))); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/'
uri = lambda p: 'data:image/png;base64,' + base64.b64encode(pathlib.Path(p).read_bytes()).decode()
CSS = "body{font:13pt/1.5 Helvetica,Arial,sans-serif;color:#1a1a1a;margin:0}h1{color:#8a6a1f;border-bottom:3px solid #d8b45a;padding-bottom:8px}h2{color:#8a6a1f;font-size:15pt}li{margin:5px 0}"
DOCS = {
 'Start-Here': '''<h1>UNVERCO Pattern Studio — Start Here</h1><h2>Open it</h2><ol><li>Unzip the download.</li><li>Open <b>Pattern-Studio.html</b> in a current Chrome, Edge, Safari or Firefox on a computer. It works without internet.</li><li>Keep the file in the same place: saved projects belong to the browser and file location. Use “Save to file” for backups.</li></ol><h2>Make a pattern in four steps</h2><ol><li><b>Add</b>: your own images, the built-in motifs, text, or a template.</li><li><b>Arrange</b>: drag, resize, turn, draw with the brush, or use Auto arrange.</li><li><b>Colors</b>: pick a ready palette, recolor motifs, save colorways.</li><li><b>Export</b>: choose a use case, read the Print check, download PNG, SVG or a paper pack.</li></ol><h2>Phones and tablets</h2><p>The layout adapts to small screens. Opening a downloaded HTML file on a phone depends on the device and its file app; a computer is the reliable way to start.</p>''',
 'What-You-Get': '''<h1>What you get</h1><ul><li>Pattern Studio as one offline HTML file.</li><li>19 repeat types, including straight, half-drop, brick and mirror, with live preview.</li><li>Editing tools including brush with symmetry, auto arrange and white-area removal.</li><li>1,700+ built-in motifs, 16 shapes, 222 ready templates, 340+ palettes, 24 lettering fonts, metallic finishes, colorways.</li><li>Print sharpness meter with a one-tap fix.</li><li>Preview on six product shapes (illustrative, not a print proof).</li><li>PNG up to 8192 px with a DPI setting, printing, 12 × 12 in sheets and an 8-palette ZIP (sheets up to 3600 px).</li><li>SVG: brush strokes stay vector; recolored motifs, text and photos are embedded as images.</li><li>Large photos are reduced to 3600 px.</li><li>App in English, German, French, Spanish, Chinese and Turkish. PDF guides are in English.</li></ul><h2>Please note</h2><ul><li>Digital download. No physical item is shipped.</li><li>Use only images you own or are licensed to use.</li><li>Colors are sRGB. Check your printer’s requirements and order a test print.</li><li>iPhone and iPad save PNG files up to 4096 px; use a computer for 6000 or 8192 px.</li><li>No sales or income result is promised.</li></ul><h2>Your license</h2><p>One buyer, for use on your own devices. You may use and sell patterns and products you create with the app, including designs made with the built-in motifs and templates. Do not resell, share or redistribute the app file, or sell the built-in motifs or unchanged templates as stand-alone files.</p><h2>Refunds</h2><p>Because this is a digital download, returns and exchanges are not accepted. If a file is faulty or not as described, message us through your Etsy order and we will make it right. This does not affect your statutory rights.</p><h2>How it was made</h2><p>Designed and directed by UNVERCO. AI tools were used to help create the app’s code and texts. The app itself contains no AI image generator.</p>''',
 'Thank-You': '''<h1>Thank you</h1><p>We hope you enjoy making patterns with UNVERCO Pattern Studio.</p><p>If something does not work, please message us through your Etsy order with your device, browser and a screenshot. We will help you.</p><p>— UNVERCO</p>'''}
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    for name, body in DOCS.items():
        for fmt in ('A4', 'Letter'):
            pg.set_content(f'<meta charset="utf-8"><style>{CSS}' + ('body{font-size:10.5pt;line-height:1.4}h2{font-size:13pt;margin:10px 0 4px}li{margin:2px 0}h1{margin:0 0 8px}p{margin:4px 0}' if name == 'What-You-Get' else '') + f'</style>{body}')
            pg.pdf(path=str(OUT / 'pdf' / f'{name}-{fmt}.pdf'), format=fmt, margin={k: '18mm' for k in ('top', 'bottom', 'left', 'right')})
    # print test of the app itself
    g = b.new_page(viewport={'width': 1280, 'height': 900}); g.goto(URL); g.wait_for_selector('body[data-ready]'); g.select_option('#lang', 'en')
    g.evaluate('window.print = () => 0'); g.click('[data-tab="export"]'); g.click('#print'); g.wait_for_function if False else g.wait_for_timeout(1500)
    for fmt in ('A4', 'Letter'): g.pdf(path=str(OUT / 'shots' / f'app-print-{fmt}.pdf'), format=fmt, print_background=True)
    # screenshots for listing images
    def shot(name, starter, view, tab, product=None, w=1366, h=880):
        s = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2); s.goto(URL); s.wait_for_selector('body[data-ready]'); s.select_option('#lang', 'en')
        s.click('[data-tab="add"]'); s.click(f'[data-starter="{starter}"]'); s.click(f'[data-tab="{tab}"]'); s.click(f'[data-view="{view}"]')
        if tab == 'export': s.select_option('#preset', 'paper')
        if product: s.click(f'[data-product="{product}"]')
        s.wait_for_timeout(700)
        if product: s.locator('#mock').screenshot(path=str(OUT / 'shots' / f'{name}.png'))
        else: s.screenshot(path=str(OUT / 'shots' / f'{name}.png'))
        s.close()
    shot('ui-design', 0, 'design', 'add'); shot('ui-colors', 1, 'repeat', 'color', h=1010); shot('ui-export', 0, 'repeat', 'export', h=1010)
    for k, (st, prod) in enumerate([(5, 'tote'), (1, 'cushion'), (4, 'mug'), (0, 'phone'), (3, 'wall'), (2, 'shirt')]): shot(f'p{k}', st, 'product', 'add', prod)
    shot('phone', 1, 'repeat', 'color', w=390, h=844)
    S = lambda n: uri(OUT / 'shots' / f'{n}.png')
    base = '<meta charset="utf-8"><style>body{margin:0;width:2000px;height:2000px;overflow:hidden;background:radial-gradient(1400px 900px at 30% 0,#25335a,#0a1022);font-family:Helvetica,Arial,sans-serif;color:#fff;text-align:center}h1{color:#f0d488;font-size:124px;margin:0;padding-top:60px;line-height:1.05}h2{font-size:62px;font-weight:500;margin:28px 60px}img{border-radius:28px;box-shadow:0 30px 80px #000a}.row{display:flex;gap:44px;justify-content:center;flex-wrap:wrap;padding:20px 60px}.chip{display:inline-block;border:3px solid #d8b45a;border-radius:60px;padding:22px 44px;font-size:52px;margin:12px;color:#f6e7b8}</style>'
    chips = lambda l: ''.join(f'<span class="chip">{x}</span>' for x in l)
    prods = lambda ks, w: '<div class="row">' + ''.join(f'<img src="{S(f"p{k}")}" width="{w}">' for k in ks) + '</div>'
    note = lambda t: f'<div style="position:absolute;bottom:34px;width:100%;font-size:44px;color:#c9c6bc">{t}</div>'
    IMAGES = [
     f'<h1>UNVERCO<br>SEAMLESS PATTERN STUDIO</h1><h2>Design repeats, see them on products, export for print</h2><img src="{S("ui-design")}" width="1330">{prods((0, 1, 2), 420)}<div style="margin-top:8px">{chips(["PNG · SVG · Print", "Up to 8192 px", "Works offline"])}</div>',
     f'<h1>SEE IT ON PRODUCTS</h1><h2>Illustrative previews inside the app</h2><div class="row">' + ''.join(f'<img src="{S(f"p{k}")}" width="590">' for k in range(6)) + '</div>' + note('App screenshots. Physical products are not included.'),
     f'<h1>FOUR SIMPLE STEPS</h1><h2>Add · Arrange · Colors · Export</h2><img src="{S("ui-colors")}" width="1900" style="margin-top:40px">' + note('Best on a computer.'),
     f'<h1>PRINT CHECK<br>AND PAPER PACKS</h1><h2>Print sharpness meter · 12 × 12 in sheets · 8 palettes in one ZIP</h2><img src="{S("ui-export")}" width="1880">' + note('Basic file check, not a print proof.'),
     f'<h1>WHAT YOU GET</h1><div style="margin-top:20px">' + ''.join(f'<h2 style="margin:16px 60px;font-size:54px">✓ {x}</h2>' for x in ["One offline app file + PDF guides (English)", "19 repeat types, brush with symmetry", "1,700+ motifs · 222 templates · 340+ palettes", "24 fonts and metallic finishes", "Your own images and text", "PNG with DPI setting, SVG, printing", "App in 6 languages", "Digital download · no subscription"]) + f'</div><div style="margin-top:30px">{prods((3, 4, 5), 540)}</div>']
    c = b.new_page(viewport={'width': 2000, 'height': 2000})
    for i, body in enumerate(IMAGES):
        c.set_content(base + body); c.wait_for_timeout(300); c.screenshot(path=str(OUT / 'gorsel' / f'{i + 1}.png'))
    # videos: recorded from the real app; captions sit on their own strip below it
    strip = b.new_page(viewport={'width': 1280, 'height': 80})
    def film(name, how):
        ctx = b.new_context(viewport={'width': 1280, 'height': 800}, record_video_dir=str(OUT / 'video' / name), record_video_size={'width': 1280, 'height': 800}, accept_downloads=True)
        v = ctx.new_page(); t0 = time.time(); v.goto(URL); v.wait_for_selector('body[data-ready]'); v.select_option('#lang', 'en')
        v.wait_for_timeout(400); start = time.time() - t0; caps = []
        def cap(t): caps.append((time.time() - t0 - start, t))
        def go(sel, ms=900): v.click(sel); v.evaluate('scrollTo(0, 0)'); v.wait_for_timeout(ms)
        how(v, cap, go)
        path = v.video.path(); ctx.close()
        cmd = ['ffmpeg', '-v', 'error', '-y', '-ss', f'{start:.2f}', '-i', path]; chain = '[0:v]pad=1280:880:0:0:color=0x0a1022[v0]'
        for k, (at, text) in enumerate(caps):
            strip.set_content(f'<body style="margin:0;width:1280px;height:80px;background:#d8b45a;color:#111;font:600 30px sans-serif;display:flex;align-items:center;justify-content:center">{text}</body>')
            png = OUT / 'video' / name / f'c{k}.png'; strip.screenshot(path=str(png)); cmd += ['-i', str(png)]
            end = caps[k + 1][0] if k + 1 < len(caps) else 99
            chain += f";[v{k}][{k + 1}:v]overlay=0:800:enable='between(t,{0 if k == 0 else at:.2f},{end:.2f})'[v{k + 1}]"
        subprocess.run(cmd + ['-filter_complex', chain, '-map', f'[v{len(caps)}]', '-t', '14.8', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(OUT / 'video' / f'{name}.mp4')], check=True)
        shutil.rmtree(OUT / 'video' / name)
    def intro(v, cap, go):
        cap('Make seamless patterns'); v.wait_for_timeout(1200); go('[data-starter="1"]', 1300); go('[data-view="repeat"]', 1500)
        go('[data-view="product"]', 300); cap('Preview on products (illustrative)')
        for k in ('tote', 'cushion', 'mug', 'phone', 'wall', 'shirt'): go(f'[data-product="{k}"]', 950)
        v.wait_for_timeout(600)
    def howto(v, cap, go):
        cap('1. Unzip, open Pattern-Studio.html, add motifs'); v.wait_for_timeout(1000); go('[data-add="3"]', 800)
        go('[data-tab="edit"]', 200); cap('2. Drag, turn and resize')
        box = v.locator('#edit').bounding_box(); cx, cy = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        it = v.evaluate('__studio.doc.items.at(-1)'); sx, sy = box['x'] + it['x'] / 900 * box['width'], box['y'] + it['y'] / 900 * box['height']
        v.mouse.move(sx, sy); v.mouse.down(); v.mouse.move(sx + 120, sy - 100, steps=20); v.mouse.up(); v.wait_for_timeout(500); go('#rotate', 600); go('#bigger', 600)
        go('[data-tab="color"]', 200); cap('3. Choose a palette'); go('[data-palette="2"]', 800); go('[data-palette="1"]', 800); go('[data-view="repeat"]', 900)
        go('[data-tab="export"]', 200); cap('4. Check and download your PNG'); v.wait_for_timeout(900)
        with v.expect_download() as d: v.click('#png')
        data = 'data:image/png;base64,' + base64.b64encode(pathlib.Path(d.value.path()).read_bytes()).decode()
        v.evaluate("""u => { const b = document.createElement('div'), i = new Image(); i.src = u; i.style.cssText = 'width:520px;border-radius:16px;border:4px solid #d8b45a'; b.style.cssText = 'position:fixed;inset:0;background:#000c;display:flex;flex-direction:column;gap:18px;align-items:center;justify-content:center;color:#f0d488;font:600 34px sans-serif;z-index:9'; b.append('Downloaded PNG tile', i); document.body.append(b); }""", data)
        v.wait_for_timeout(2600)
    film('intro', intro); film('how-to', howto)
    b.close()
# delivery zip
subprocess.run(['python3', 'scripts/tek-dosya.py'], check=True, cwd=APP.parent, capture_output=True)
with zipfile.ZipFile(OUT / 'Pattern-Studio-3.4.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.write(APP.parent / 'dist' / 'Pattern-Studio.html', 'Pattern-Studio.html')
    for f in sorted((OUT / 'pdf').glob('*.pdf')): z.write(f, f.name)
srv.shutdown(); print('done')
