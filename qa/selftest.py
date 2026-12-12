#!/usr/bin/env python3
"""Denetimlerin kendisini sinar: bilerek bozuk sayfalar (qa/fixtures) bulunmali, saglam sayfa temiz cikmali.
Kullanim: python qa/selftest.py [chromium|firefox|webkit]"""
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent / "lib"))
from qa_common import CHECKS_JS, static_server
from playwright.sync_api import sync_playwright

eng = sys.argv[1] if len(sys.argv) > 1 else "chromium"
kanal = sys.argv[2] if len(sys.argv) > 2 else ""  # msedge | chrome (Windows ayagi)
BEKLENEN = {
    "blank.html": lambda r: r["blank"]["blank"],
    "overflow.html": lambda r: r["overflow"]["overflow"],
    "small.html": lambda r: len(r["small"]) == 1,
    "check-label.html": lambda r: len(r["small"]) == 2 and not any("#a" in x for x in r["small"]),
    "clipped.html": lambda r: len(r["clipped"]) >= 1,
    "ok.html": lambda r: not r["blank"]["blank"] and not r["overflow"]["overflow"] and not r["small"] and not r["clipped"],
}
bad = 0
with sync_playwright() as p, static_server(8011) as base:
    b = getattr(p, eng).launch(**({"channel": kanal} if kanal else {}))
    for f, ok in BEKLENEN.items():
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.goto(base + "qa/fixtures/" + f)
        r = pg.evaluate(CHECKS_JS, {"main": "#main"})
        s = ok(r)
        bad += 0 if s else 1
        print(("OK   " if s else "HATA ") + f, flush=True)
    errs = []
    pg = b.new_page(); pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(base + "qa/fixtures/console.html"); pg.wait_for_timeout(300)
    print(("OK   " if errs else "HATA ") + "console.html pageerror yakalandi", flush=True)
    bad += 0 if errs else 1
    if eng == "chromium":
        # Yazdirma icerigi denetimi (qa_common.pdf_icerik_sorunlari): bozuk ciktilar yakalanmali, saglam cikti temiz cikmali.
        import io
        from pypdf import PdfReader
        from qa_common import pdf_icerik_sorunlari
        PDF_BEKLENEN = {
            "print-ok.html": lambda s: not s,
            "print-bos-sayfa.html": lambda s: any("sayfa boş" in x for x in s),
            "print-ham-deger.html": lambda s: any("ham değer" in x and "undefined" in x and "NaN" in x and "[object Object]" in x for x in s),
            "print-bos.html": lambda s: any("neredeyse boş" in x for x in s),
        }
        for f, ok in PDF_BEKLENEN.items():
            pg = b.new_page()
            pg.goto(base + "qa/fixtures/" + f)
            pg.emulate_media(media="print")
            sorun = pdf_icerik_sorunlari(PdfReader(io.BytesIO(pg.pdf(format="Letter"))))
            s = ok(sorun)
            bad += 0 if s else 1
            print(("OK   " if s else "HATA ") + f + ("" if s else f" -> {sorun}"), flush=True)
    b.close()
print(f"SELFTEST {eng}{'/' + kanal if kanal else ''}: {'GECTI' if not bad else 'KALDI'}")
sys.exit(1 if bad else 0)
