#!/usr/bin/env python3
"""Playwright ile web QA: her (profil x uygulama) icin ana yolculuk + ortak denetimler.
Kullanim: python qa/web/run_web.py --engine chromium [--apps habit,budget] [--profiles iphone,masaustu] [--out qa-out/web-chromium] [--env-label ...]
Cikis kodu: 0 (testler kosdu; KALDI satirlari rapor asamasinda degerlendirilir), 2 (altyapi hatasi)."""
import argparse, io, json, pathlib, sys, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "lib"))
from qa_common import *  # noqa
from playwright.sync_api import sync_playwright
import os
# Adim bekleme siniri: Windows Firefox kosucusu yavas (ilk acilis 8 sn'yi asip urunle ilgisiz KALDI veriyordu); is akisi QA_STEP_MS ile buyutur.
STEP_MS = int(os.environ.get("QA_STEP_MS", "8000"))
# Tek profillik KALDI bir kez yeniden denenir (hata defteri 67); is akisi QA_KALDI_RETRY=1 ile acar. Gecerse UYARI olarak raporda kalir.
RETRY = os.environ.get("QA_KALDI_RETRY", "0") == "1"

PRINT_STUB = ("window.__printed = 0; window.print = function () { window.__printed += 1; };"
              "document.addEventListener('securitypolicyviolation', function (e) { console.error('CSP ihlali: ' + e.violatedDirective + ' engellenen=' + e.blockedURI + ' ornek=' + (e.sample || '') + ' kaynak=' + e.sourceFile + ':' + e.lineNumber); }, true);")
LEGACY_STUB = ("delete window.structuredClone; delete Object.hasOwn; delete Array.prototype.at; delete Array.prototype.findLast; delete Array.prototype.findLastIndex;"
               "delete String.prototype.at; delete Element.prototype.replaceChildren;")
PAPERS = [("Letter", {"format": "Letter"}), ("A4", {"format": "A4"}), ("8.5x10.8in", {"width": "8.5in", "height": "10.8in"})]


class Runner:
    def __init__(self, pw, engine, out, res, server, channel="", label=""):
        self.pw, self.engine, self.out, self.res, self.server, self.base = pw, engine, pathlib.Path(out), res, server, server.url
        # channel: Playwright'in kurulu markali tarayiciyi kullanmasi (Windows: msedge = Microsoft Edge, chrome = Google Chrome)
        self.label = label or (channel or engine)
        self.br = getattr(pw, engine).launch(**({"channel": channel} if channel else {}))
        self.shots = self.out / "screenshots"
        self.shots.mkdir(parents=True, exist_ok=True)

    def new_ctx(self, prof):
        kw = dict(viewport={"width": prof["w"], "height": prof["h"]}, device_scale_factor=prof["dpr"], locale="en-US",
                  has_touch=prof["mobile"], accept_downloads=True)
        if prof["mobile"] and self.engine != "firefox":
            kw["is_mobile"] = True
        c = self.br.new_context(**kw)
        c.add_init_script(PRINT_STUB)
        if prof.get("legacy"):
            c.add_init_script(LEGACY_STUB)
        return c

    def attach_logs(self, pg, logs):
        def on_console(m):
            if m.type != "error":
                return
            loc = m.location or {}
            t = m.text
            # Playwright WebKit denetcisi (web-inspector://) sayfaya satir ici <style> ekler; urunun CSP ihlali degildir.
            if str(loc.get("url", "")).startswith("web-inspector://") or (self.engine == "webkit" and ("Refused to apply a stylesheet" in t or ("CSP ihlali: style-src-elem" in t and "kaynak=:" in t))):
                return
            logs.append(f"console.error: {t} @ {loc.get('url', '')}:{loc.get('lineNumber', '')}")
        pg.on("console", on_console)
        pg.on("pageerror", lambda e: logs.append(f"pageerror: {e}"))
        pg.on("response", lambda r: logs.append(f"HTTP {r.status} {r.url}") if r.status >= 400 else None)
        pg.on("requestfailed", lambda r: logs.append(f"requestfailed {r.url} {r.failure}") if not self.offline_now else None)

    offline_now = False

    # ---- adim yurutucu ----
    def step(self, pg, s, last):
        if "goto" in s:
            pg.evaluate("h => { location.hash = h; }", s["goto"])
        if "fill" in s:
            pg.fill(s["fill"][0], s["fill"][1], timeout=STEP_MS)
        if "select" in s:
            pg.select_option(s["select"][0], s["select"][1], timeout=STEP_MS)
        if "clickIf" in s:
            # Istege bagli tik: oge 1,5 sn icinde gorunurse tiklanir, yoksa adim atlanir (or. ornek veri zaten yuklu).
            try:
                pg.locator(s["clickIf"]).first.wait_for(state="visible", timeout=1500)
                pg.click(s["clickIf"], timeout=STEP_MS)
                last[0] = time.time()
            except Exception:
                pass
        if "click" in s:
            if not s.get("rapid"):
                gap = time.time() - last[0]
                if gap < 0.9:
                    time.sleep(0.9 - gap)
            sels = s["click"] if isinstance(s["click"], list) else [s["click"]]
            pick = next((x for x in sels if pg.locator(x).first.is_visible()), sels[0])
            pg.click(pick, timeout=STEP_MS)
            last[0] = time.time()
        if "wait" in s:
            pg.wait_for_selector(s["wait"], state="attached", timeout=max(STEP_MS, s.get("waitMs", 0)))
        if "waitGone" in s:
            pg.wait_for_selector(s["waitGone"], state="detached", timeout=STEP_MS)
        if "sleep" in s:
            pg.wait_for_timeout(s["sleep"])

    def layout(self, pg, app):
        r = pg.evaluate(CHECKS_JS, {"main": app["main"]})
        for i in range(8):  # gec cizim payi: bos gorunuyorsa yeniden bak (yavas Windows runner'da Firefox 4 sn'yi asabiliyor)
            if not r["blank"]["blank"]:
                break
            if i == 3:
                # cizimi durtme: 1 px kaydir ve geri al (Firefox arka plan cizim kisitlamasi)
                try:
                    pg.mouse.move(5, 5)
                    pg.evaluate("() => { window.scrollBy(0, 1); window.scrollBy(0, -1); }")
                except Exception:
                    pass
            pg.wait_for_timeout(1000)
            r = pg.evaluate(CHECKS_JS, {"main": app["main"]})
        if r["blank"]["blank"]:
            # Capraz kontrol: DOM olcumu bos ama ekranda icerik ciziliyse gercek bos ekran degildir (UYARI, KALDI degil).
            try:
                tmp = self.shots / f"_bos-kontrol-{int(time.time() * 1000)}.png"
                pg.screenshot(path=str(tmp), scale="css")
                st = img_stats(tmp)
                if st and st["renk"] >= 12 and st["baskin_oran"] < 0.85:
                    r["blank"]["ekranDolu"] = True
                    r["blank"]["ekranStat"] = st
                    r["blank"]["ekranYol"] = tmp.name
            except Exception:
                pass
        return r

    def run_app(self, prof, app):
        eng, pname, aid = self.label, prof["name"], app["name"]
        tag = f"{eng}-{prof['id']}-{app['id']}"
        repro = repro_text(app, pname, eng, self.res.env)
        ctx = self.new_ctx(prof)
        pg = ctx.new_page()
        pg.set_default_timeout(STEP_MS)
        logs = []
        self.offline_now = False
        self.attach_logs(pg, logs)
        agg = {}  # denetim -> [(durum, ayrinti)]
        last = [0.0]
        journey_err, shot_first, nshots = None, None, 0

        def add_agg(label, summ):
            for k, (st, d) in summ.items():
                agg.setdefault(k, []).append((st, f"[{label}] {d}" if d else ""))

        try:
            goto_retry(pg, f"{self.base}{app['dir']}/", timeout=20000)
            for s in app["journey"]:
                try:
                    self.step(pg, s, last)
                    if s.get("check"):
                        if self.engine != "firefox" or True:
                            pass
                        add_agg(s["label"], summarize_checks(self.layout(pg, app)))
                    if s.get("shot"):
                        p = self.shots / f"{tag}-{s['shot']}.png"
                        pg.screenshot(path=str(p), scale="css")
                        nshots += 1
                        if nshots == 2 or shot_first is None:
                            shot_first = p
                except Exception as e:
                    journey_err = f"'{s.get('label')}' adimi: {short_err(e)}"
                    p = self.shots / f"{tag}-HATA.png"
                    try:
                        pg.screenshot(path=str(p))
                        add_agg(s.get("label", "?"), summarize_checks(self.layout(pg, app)))
                    except Exception:
                        pass
                    shot_first = p
                    break
        except Exception as e:
            journey_err = f"sayfa acilamadi: {str(e).splitlines()[0][:200]}"
        rel = lambda p: str(pathlib.Path(p).relative_to(self.out)) if p else None
        self.res.add(eng, pname, aid, "Ana yolculuk", KALDI if journey_err else GECTI, journey_err or "", rel(shot_first), repro)
        for k in ("Boş ekran", "Yatay taşma", "Kırpılmış metin", "Dokunma hedefi 44px"):
            if k == "Dokunma hedefi 44px" and prof["group"] == "desktop":
                self.res.add(eng, pname, aid, k, ATLANDI, "masaüstünde uygulanmaz", None, repro)
                continue
            rows = agg.get(k, [])
            if not rows:
                self.res.add(eng, pname, aid, k, ATLANDI, "yolculuk bu ekrana ulaşmadı", None, repro)
                continue
            st = KALDI if any(r[0] == KALDI for r in rows) else UYARI if any(r[0] == UYARI for r in rows) else GECTI
            self.res.add(eng, pname, aid, k, st, " | ".join(r[1] for r in rows if r[1])[:1500], rel(shot_first), repro)

        if journey_err:
            self.res.add(eng, pname, aid, "Veri kalıcılığı", ATLANDI, "yolculuk tamamlanmadı", None, repro)
            self.res.add(eng, pname, aid, "Çevrimdışı açılış", ATLANDI, "yolculuk tamamlanmadı", None, repro)
        else:
            self.persistence(ctx, pg, app, prof, repro, last)
            self.offline(ctx, pg, app, prof, repro)
        errs = sorted(set(logs))
        errs = [e for e in errs if "favicon" not in e]
        self.res.add(eng, pname, aid, "Konsol hataları", KALDI if errs else GECTI, " | ".join(errs)[:1500], None, repro)
        if prof.get("print"):
            self.printing(pg, ctx, app, prof, repro, last)
        ctx.close()

    def persistence(self, ctx, pg, app, prof, repro, last):
        eng, pname, aid, cfg = self.label, prof["name"], app["name"], app["persistence"]
        try:
            pre = pg.inner_text(cfg["probe"]).strip()
            for s in cfg["steps"]:
                try:
                    self.step(pg, s, last)
                except Exception as e:
                    self.res.add(eng, pname, aid, "Ana eylem erişilebilir", KALDI, f"{cfg['label']}: {short_err(e)}", None, repro)
                    self.res.add(eng, pname, aid, "Veri kalıcılığı", ATLANDI, "ana eylem yapılamadığı için sınanamadı", None, repro)
                    return
            self.res.add(eng, pname, aid, "Ana eylem erişilebilir", GECTI, "", None, repro)
            before = pg.inner_text(cfg["probe"]).strip()
            for _ in range(12):  # ekran guncellemesi gecikebilir: metin degisene kadar bekle
                if before != pre:
                    break
                pg.wait_for_timeout(500)
                before = pg.inner_text(cfg["probe"]).strip()
            pg.reload(wait_until="load")
            pg.wait_for_selector(cfg["ready"], state="attached", timeout=STEP_MS)
            pg.wait_for_timeout(500)
            after = pg.inner_text(cfg["probe"]).strip()
            for _ in range(12):  # yavas motor (Windows Firefox): yeniden cizim bitene kadar bekle; esitlik sarti degismez
                if after == before:
                    break
                pg.wait_for_timeout(500)
                after = pg.inner_text(cfg["probe"]).strip()
            ok = before == after and len(after) > 0
            self.res.add(eng, pname, aid, "Veri kalıcılığı", GECTI if ok else KALDI,
                         "" if ok else f"{cfg['label']}: yenileme öncesi/sonrası metin farklı. önce={before[:120]!r} sonra={after[:120]!r}", None, repro)
        except Exception as e:
            self.res.add(eng, pname, aid, "Veri kalıcılığı", KALDI, f"{cfg['label']}: {short_err(e)}", None, repro)

    def offline(self, ctx, pg, app, prof, repro):
        eng, pname, aid = self.label, prof["name"], app["name"]
        try:
            pg.evaluate("navigator.serviceWorker.ready.then(function(){return 1})")
            pg.reload(wait_until="load")
            pg.wait_for_timeout(600)
            controlled = pg.evaluate("!!navigator.serviceWorker.controller")
            self.offline_now = True
            self.server.stop()  # gercek cevrimdisi: sunucu kapali, tek kaynak service worker onbellegi
            pg.reload(wait_until="load", timeout=15000)
            pg.wait_for_selector(app["offline"]["ready"], state="attached", timeout=10000)
            res = self.layout(pg, app)
            ok = not res["blank"]["blank"]
            p = self.shots / f"{eng}-{prof['id']}-{app['id']}-cevrimdisi.png"
            pg.screenshot(path=str(p), scale="css")
            self.res.add(eng, pname, aid, "Çevrimdışı açılış", GECTI if ok else KALDI,
                         "" if ok else "sunucu kapalıyken ana ekran boş", str(p.relative_to(self.out)), repro)
            if not controlled:
                self.res.rows[-1]["detail"] += " (not: sayfa sw denetiminde değildi)"
        except Exception as e:
            self.res.add(eng, pname, aid, "Çevrimdışı açılış", KALDI, f"sunucu kapalıyken açılamadı: {str(e).splitlines()[0][:200]}", None, repro)
        finally:
            self.offline_now = False
            self.server.start()

    def printing(self, pg, ctx, app, prof, repro, last):
        eng, pname, aid = self.label, prof["name"], app["name"]
        if self.engine != "chromium":
            self.res.add(eng, pname, aid, "Yazdırma sayfa sayısı", ATLANDI, "page.pdf yalnızca Chromium'da var; iOS yazdırma için gerçek cihaz gerekir", None, repro)
            self.res.add(eng, pname, aid, "Yazdırma içeriği", ATLANDI, "page.pdf yalnızca Chromium'da var", None, repro)
            return
        if not app.get("print"):
            # Tanimsiz yazdirma "GEÇTİ" sayilmaz (12 Ara 2026: 13 uygulama bos yere yesil gorunuyordu).
            for k in ("Yazdırma sayfa sayısı", "Yazdırma içeriği"):
                self.res.add(eng, pname, aid, k, ATLANDI, "bu uygulama için yazdırma testi tanımlı değil (qa/apps.json print)", None, repro)
            return
        from pypdf import PdfReader
        prn, icerik = [], []
        for pr in app.get("print", []):
            try:
                counts, printed, sorun = {}, 1, []
                # Her kagit boyutu icin yazdirma akisi bastan baslatilir: ilk PDF'ten sonra uygulama afterprint ile
                # #print-root'u temizler (dogru davranis); ayni sayfada ikinci pdf() tum uygulamayi basar (yanlis 2 sayfa).
                for name, kw in PAPERS:
                    if name not in pr.get("papers", [n for n, _ in PAPERS]): continue
                    pg.goto(f"{self.base}{app['dir']}/", wait_until="load")
                    pg.wait_for_selector(app["offline"]["ready"], state="attached", timeout=STEP_MS)
                    pg.emulate_media(media="screen")
                    for s in pr["steps"]:
                        self.step(pg, s, last)
                    printed = min(printed, pg.evaluate("window.__printed"))
                    pg.emulate_media(media="print")
                    pdf = pg.pdf(**kw)
                    okuyucu = PdfReader(io.BytesIO(pdf))
                    counts[name] = len(okuyucu.pages)
                    sorun += [f"{name}: {x}" for x in pdf_icerik_sorunlari(okuyucu, pr.get("minText", 40))]
                pg.emulate_media(media="screen")
                # pages: tam beklenen sayfa sayisi (tek sayfa vaat eden belgeler). Yoksa maxPages (vars. 12) ust siniri uygulanir.
                if "pages" in pr:
                    bad = {k: v for k, v in counts.items() if v != pr["pages"]}
                    bekl = f"beklenen {pr['pages']} sayfa"
                else:
                    ust = pr.get("maxPages", 12)
                    bad = {k: v for k, v in counts.items() if not 1 <= v <= ust}
                    bekl = f"beklenen 1-{ust} sayfa"
                prn.append((KALDI if bad or not printed else GECTI, f"{pr['label']}: {bekl}; ölçülen {counts}" + ("" if printed else " (window.print çağrılmadı)")))
                icerik.append((KALDI if sorun else GECTI, f"{pr['label']}: " + "; ".join(sorun[:6])))
            except Exception as e:
                prn.append((KALDI, f"{pr['label']}: {str(e).splitlines()[0][:200]}"))
                icerik.append((ATLANDI, f"{pr['label']}: PDF üretilemedi"))
        bad = [d for st, d in prn if st == KALDI]
        self.res.add(eng, pname, aid, "Yazdırma sayfa sayısı", KALDI if bad else GECTI, " | ".join(bad), None, repro)
        badi = [d for st, d in icerik if st == KALDI]
        hepsi_atlandi = bool(icerik) and all(st == ATLANDI for st, _ in icerik)
        self.res.add(eng, pname, aid, "Yazdırma içeriği", KALDI if badi else ATLANDI if hepsi_atlandi else GECTI,
                     (" | ".join(badi) or ("PDF üretilemedi (sayfa sayısı satırına bak)" if hepsi_atlandi else ""))[:1500], None, repro)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--engine", required=True, choices=["chromium", "firefox", "webkit"])
    ap.add_argument("--apps", default="")
    ap.add_argument("--profiles", default="")
    ap.add_argument("--out", default="qa-out/web")
    ap.add_argument("--runner", default="ubuntu-latest")
    ap.add_argument("--env", default=ENV_MASAUSTU)
    ap.add_argument("--channel", default="", help="msedge | chrome (kurulu markali tarayici; Windows ayagi)")
    ap.add_argument("--label", default="", help="sonuc satirlarindaki motor adi (vars. channel ya da engine)")
    a = ap.parse_args()
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    apps = load_apps([x for x in a.apps.split(",") if x])
    profs = load_profiles([x for x in a.profiles.split(",") if x])
    res = Results(a.env, a.runner, out / "results.json")
    t0 = time.time()
    try:
        with sync_playwright() as pw, static_server(obj=True) as server:
            r = Runner(pw, a.engine, out, res, server, a.channel, a.label)
            for prof in profs:
                if prof.get("engines") and a.engine not in prof["engines"]:
                    continue
                for app in apps:
                    kos_yeniden_dene(lambda: r.run_app(prof, app), res, RETRY)
            r.br.close()
    except Exception as e:
        print("ALTYAPI HATASI:", e, file=sys.stderr)
        return 2
    (out / "meta.json").write_text(json.dumps({"engine": a.label or a.channel or a.engine, "seconds": round(time.time() - t0), "versions": {x["id"]: app_version(x) for x in apps}}), encoding="utf-8")
    print(f"BITTI {round(time.time() - t0)} sn, {len(res.rows)} satir")
    return 0


if __name__ == "__main__":
    sys.exit(main())
