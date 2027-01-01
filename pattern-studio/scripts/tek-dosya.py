"""Builds one offline HTML file from app/. Inline code is allowed by hash, not by 'unsafe-inline'."""
import base64, hashlib, pathlib, re
app = pathlib.Path(__file__).parent.parent / 'app'
read = lambda n: (app / n).read_text(encoding='utf-8')
js = '\n'.join(re.sub(r'^export ', '', re.sub(r'^import .*$', '', read(f'js/{n}.js'), flags=re.M), flags=re.M) for n in ('core', 'i18n', 'mockup', 'app'))
js = '(()=>{\n' + js + '\n})();'
css = read('app.css')
h = lambda s: "'sha256-" + base64.b64encode(hashlib.sha256(s.encode()).digest()).decode() + "'"
icon = 'data:image/png;base64,' + base64.b64encode((app / 'icons/icon-180.png').read_bytes()).decode()
html = read('index.html')
html = html.replace("script-src 'self'; style-src 'self'", f"script-src {h(js)}; style-src {h(css)}")
html = html.replace("connect-src 'self'", "connect-src 'none'")
html = re.sub(r'<link rel="manifest".*?>\n|<link rel="icon".*?>\n|<script type="module".*?</script>\n', '', html)
html = html.replace('src="icons/icon-180.png"', f'src="{icon}"').replace('href="icons/icon-180.png"', f'href="{icon}"').replace('<link rel="stylesheet" href="app.css">', f'<style>{css}</style>')
html = html.replace('</body>', f'<script>{js}</script>\n</body>')
out = app.parent / 'dist' / 'Pattern-Studio.html'
out.write_text(html, encoding='utf-8')
print(out, out.stat().st_size)
