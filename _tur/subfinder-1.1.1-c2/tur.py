#!/usr/bin/env python3
"""Subscription Finder 1.1.1 cilalar (tek dosya; bulutta tur betigi olarak da kosar: BASE / CIKTI ortam degiskenleri):
(1) acik temada alan / secim kutusu kenarligi >= 3:1, (2) ayrinti ozeti tutari tekrarlamaz (aylik / yillik), (3) 768 px kenar seridinde slogan gizli,
(4) 360 px Bulunanlar kartinda uzun tek sozcuk tasmaz/kesilmez (sarar, 2 satirdan sonra "..."), (5) 6 dilde 360 / 768 goruntuler.
Kullanim: python3 -I e2e/cila111_e2e.py"""
import contextlib, functools, http.server, os, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CIKTI = os.environ.get("CIKTI", "/tmp/sf-cila-e2e"); os.makedirs(CIKTI, exist_ok=True)
OK, BAD = [], []


def check(name, cond, detail=""):
    (OK if cond else BAD).append(name)
    print(("PASS " if cond else "FAIL ") + name + (f"  [{detail}]" if detail and not cond else ""), flush=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@contextlib.contextmanager
def serve():
    if os.environ.get("BASE"):
        yield os.environ["BASE"].rstrip("/") + "/"; return
    httpd = socketserver.ThreadingTCPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        yield f"http://127.0.0.1:{httpd.server_address[1]}/"
    finally:
        httpd.shutdown()


def page(b, width, scheme="light", height=900):
    c = b.new_context(viewport={"width": width, "height": height}, locale="en-US", color_scheme=scheme, service_workers="block")
    return c, c.new_page()


def sample(pg, base, scheme="light"):
    """Ornek veriyi yukler ve temayi AYARLARDAN secer (uygulama sistem renk semasini degil kayitli temayi kullanir; varsayilan koyu)."""
    pg.goto(base); pg.wait_for_selector("#load-sample"); pg.click("#load-sample"); pg.wait_for_selector(".sf-card", timeout=60000); pg.wait_for_timeout(1700)
    pg.goto(base + "#/settings"); pg.wait_for_selector(f"#theme-{scheme}"); pg.click(f"#theme-{scheme}"); pg.wait_for_timeout(400)
    assert pg.evaluate("() => document.documentElement.dataset.theme") == scheme, "tema secilemedi"
    pg.goto(base + "#/found"); pg.wait_for_selector(".sf-card"); pg.wait_for_timeout(300)
    pg.evaluate("() => document.getElementById('toast-region').replaceChildren()")


CONTRAST = r"""(sel) => {
  const rgba = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const el = document.querySelector(sel); const cs = getComputedStyle(el);
  const chain = []; for (let e = el.parentElement; e; e = e.parentElement) chain.unshift(e);
  let bg = [255, 255, 255, 1];
  for (const e of chain) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) bg = over(c, bg); }
  const bgSelf = rgba(cs.backgroundColor); const inner = over(bgSelf, bg);
  const edge = over(rgba(cs.borderTopColor), bg);
  return { edge: ratio(edge, bg), border: cs.borderTopColor, width: cs.borderTopWidth }; }"""


def main():
    with sync_playwright() as p, serve() as base:
        b = p.chromium.launch()
        # (1) kenarlik kontrasti, iki tema; ayarlar ekraninda select + input
        for scheme in ("light", "dark"):
            c, pg = page(b, 390, scheme)
            sample(pg, base, scheme); pg.goto(base + "#/settings"); pg.wait_for_selector("#set-lang"); pg.wait_for_timeout(300)
            for sel in ("#set-lang", ".field input" if pg.locator(".field input").count() else "#set-lang"):
                r = pg.evaluate(CONTRAST, sel)
                check(f"{scheme}: {sel} kenarligi >= 3:1 ({r['edge']:.2f}, {r['border']})", r["edge"] >= 3, str(r))
            pg.screenshot(path=f"{CIKTI}/01-ayarlar-{scheme}-390.png"); c.close()
        # (2) ayrinti ozeti tekrarsiz: ornek verideki her kartin ayrintisi
        for lang in ("en", "de", "fr", "es", "zh", "tr"):
            c, pg = page(b, 390)
            sample(pg, base, "light")
            pg.goto(base + "#/settings"); pg.wait_for_selector("#set-lang"); pg.select_option("#set-lang", lang); pg.wait_for_timeout(500)
            pg.goto(base + "#/found"); pg.wait_for_selector(".sf-card"); pg.wait_for_timeout(300)
            n = pg.locator(".sf-card [data-act='detail']").count(); bad = []; seen = 0
            for i in range(min(n, 12)):
                pg.evaluate("() => document.getElementById('toast-region').replaceChildren()")
                pg.locator(".sf-card [data-act='detail']").nth(i).click(); pg.wait_for_selector("#detail-dlg[open]")
                t = pg.evaluate("() => document.getElementById('detail-sum').textContent")
                amt = t.split(" ")[0] if lang != "zh" else ""
                import re
                money = re.findall(r"[\$€£¥₺]\s?[\d.,   ]+\d|\d[\d.,   ]*\s?[\$€£¥₺]", t)
                seen += 1
                if len(money) != len(set(m.strip() for m in money)): bad.append(t)
                pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
            check(f"{lang}: {seen} ayrinti ozetinde ayni tutar iki kez yazilmaz", seen >= 4 and not bad, str(bad)[:300])
            c.close()
        # (3) 768 px kenar seridi: slogan gizli
        for scheme in ("light", "dark"):
            c, pg = page(b, 768, scheme); sample(pg, base, scheme)
            r = pg.evaluate("() => { const t = document.querySelector('.sidebar .tagline'); const s = document.querySelector('.sidebar').getBoundingClientRect(); return { tag: t ? getComputedStyle(t).display : 'yok', sidebar: Math.round(s.width) }; }")
            check(f"768 {scheme}: kenar seridinde slogan gizli ({r})", r["tag"] in ("none", "yok") and r["sidebar"] > 60, str(r))
            pg.screenshot(path=f"{CIKTI}/02-768-{scheme}.png"); c.close()
        c, pg = page(b, 1280, "dark"); sample(pg, base, "dark")
        r = pg.evaluate("() => { const t = document.querySelector('.sidebar .tagline'); return t ? getComputedStyle(t).display : 'yok'; }")
        check(f"1280: slogan gorunur kalir ({r})", r == "block"); pg.screenshot(path=f"{CIKTI}/03-1280.png"); c.close()
        # (4) 360 px Bulunanlar: uzun tek sozcuk
        for lang in ("en", "de"):
            c, pg = page(b, 360, "light"); sample(pg, base, "light")
            if lang != "en":
                pg.goto(base + "#/settings"); pg.wait_for_selector("#set-lang"); pg.select_option("#set-lang", lang); pg.wait_for_timeout(500)
            pg.goto(base + "#/found"); pg.wait_for_selector(".sf-card .sf-nm"); pg.wait_for_timeout(300)
            pg.evaluate("() => { const e = document.querySelector('.sf-card .sf-nm'); e.textContent = 'Supercalifragilisticexpialidociousnetflixplus'; }"); pg.wait_for_timeout(150)
            r = pg.evaluate("""() => { const e = document.querySelector('.sf-card .sf-nm'); const card = e.closest('.sf-card').getBoundingClientRect();
              const rg = document.createRange(); rg.selectNodeContents(e); const rs = [...rg.getClientRects()].filter((q) => q.width > 0);
              return { sw: e.scrollWidth, cw: e.clientWidth, maxRight: Math.max(...rs.map((q) => q.right)), eRight: e.getBoundingClientRect().right, cardRight: card.right, ellipsis: getComputedStyle(e).textOverflow }; }""")
            check(f"{lang} 360: uzun tek sozcuk yatayda kesilmez (scrollWidth {r['sw']} <= {r['cw']}), kartin icinde, '...' tanimli", r["sw"] <= r["cw"] + 1 and r["maxRight"] <= r["eRight"] + 1 and r["maxRight"] <= r["cardRight"] and r["ellipsis"] == "ellipsis", str(r))
            pg.screenshot(path=f"{CIKTI}/04-uzun-sozcuk-{lang}-360.png"); c.close()
        # (5) 6 dil goruntuleri 360 (acik tema) ve 768
        for lang in ("en", "de", "fr", "es", "zh", "tr"):
            for w in (360, 768):
                c, pg = page(b, w, "light"); sample(pg, base, "light")
                pg.goto(base + "#/settings"); pg.wait_for_selector("#set-lang"); pg.select_option("#set-lang", lang); pg.wait_for_timeout(500)
                pg.goto(base + "#/found"); pg.wait_for_selector(".sf-card"); pg.wait_for_timeout(300)
                pg.evaluate("() => document.getElementById('toast-region').replaceChildren()")
                pg.screenshot(path=f"{CIKTI}/05-found-{lang}-{w}.png")
                pg.locator(".sf-card [data-act='detail']").first.click(); pg.wait_for_selector("#detail-dlg[open]"); pg.wait_for_timeout(300)
                pg.screenshot(path=f"{CIKTI}/06-detay-{lang}-{w}.png"); c.close()
        b.close()
    print(f"SONUC: {len(OK)} gecti / {len(BAD)} kaldi")
    return 0 if not BAD else 1


if __name__ == "__main__":
    sys.exit(main())
