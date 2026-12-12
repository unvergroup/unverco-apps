#!/usr/bin/env python3
"""Gorsel kiyas: degisen her uygulamanin ana ekranlari ONCEKI surumle yan yana karsilastirilir.

Neden: islev testleri "dugme calisiyor mu" der; dugmenin 40 px kaydigini, bir kartin kayboldugunu, yazi boyunun
degistigini soylemez. Bu betik ayni yolculugu (qa/apps.json journey, "shot" adimlari) iki surumde kosturur ve
ekran goruntulerini piksel piksel kiyaslar. Temel goruntu DEPODA TUTULMAZ (kural 22: agir medya git'e girmez);
onceki surum her kosuda git gecmisinden cikarilip o anda cekilir.

  aday  = calisma agaci (push'ta HEAD; telefon-test.sh app_ref ile kosuyorsa o aday surum)
  temel = --base-ref; "auto" ise: aday origin/main'den farkliysa origin/main, ayniysa HEAD~1 (main'e push)

Sonuc satiri "Görsel değişim (önceki sürüme göre)":
  GEÇTİ   ekranlar ayni (esigin altinda)
  UYARI   fark var: hangi ekran, yuzde kac, fark gorseli (out/gorsel-kiyas/*.jpg; solda temel, ortada aday, sagda fark)
  ATLANDI uygulama degismedi / yeni uygulama / temel surum bulunamadi
Bilerek yapilan tasarim degisikligi de fark verir; bu yuzden KALDI degil UYARI'dir: fark gorseline BAKILIR,
istenmeyen kayma varsa surum durdurulur. Kararsiz ekran (ayni surum iki cekimde farkli cikiyorsa) ayiklanir.

Kullanim: python qa/web/gorsel_kiyas.py [--apps a,b] [--profiles iphone-15,masaustu] [--base-ref auto] [--out qa-out/gorsel]
          python qa/web/gorsel_kiyas.py --test   -> kendi testi (kaymis dugme yakalaniyor mu, ayni sayfa temiz mi)
Cikis: 0 (kosuldu), 2 (altyapi hatasi)."""
import argparse, filecmp, json, os, pathlib, shutil, subprocess, sys, tempfile, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "lib"))
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from qa_common import *  # noqa
import run_web
from playwright.sync_api import sync_playwright

DENETIM = "Görsel değişim (önceki sürüme göre)"
SABIT_CSS = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}"
SABIT_JS = "(() => { const ekle = () => { const s = document.createElement('style'); s.setAttribute('data-qa', 'gorsel'); s.textContent = %s; (document.head || document.documentElement).appendChild(s); }; if (document.head) ekle(); else document.addEventListener('DOMContentLoaded', ekle); })();" % json.dumps(SABIT_CSS)
KANAL_ESIK = 24  # bir pikselin "farkli" sayilmasi icin en buyuk kanal farki (kenar yumusatma gurultusunu eler)


def git(*a, **kw):
    return subprocess.run(["git", "-C", str(REPO), *a], capture_output=True, **kw)


def cikar(ref, klasorler, hedef):
    """ref surumundeki klasorleri hedef dizine acar. Donus: acilabilen klasor adlari."""
    var = []
    for d in klasorler:
        if git("cat-file", "-e", f"{ref}:{d}").returncode != 0:
            continue
        ar = subprocess.run(["git", "-C", str(REPO), "archive", ref, "--", d], capture_output=True)
        if ar.returncode != 0:
            continue
        ac = subprocess.run(["tar", "-x", "-C", str(hedef)], input=ar.stdout, capture_output=True)
        if ac.returncode == 0:
            var.append(d)
    return var


def ayni_mi(a, b):
    """Iki klasor agaci dosya dosya ayni mi (icerik karsilastirmasi)."""
    c = filecmp.dircmp(a, b)
    if c.left_only or c.right_only or c.funny_files:
        return False
    _, fark, hata = filecmp.cmpfiles(a, b, c.common_files, shallow=False)
    if fark or hata:
        return False
    return all(ayni_mi(os.path.join(a, d), os.path.join(b, d)) for d in c.common_dirs)


def cek(br, taban, app, prof, hedef, on_ek):
    """Yolculugu kosturur, 'shot' adimlarinda tam ekran goruntu alir. Donus: {ad: yol}, hata metni ya da None."""
    kw = dict(viewport={"width": prof["w"], "height": prof["h"]}, device_scale_factor=1, locale="en-US", has_touch=prof["mobile"])
    if prof["mobile"]:
        kw["is_mobile"] = True
    ctx = br.new_context(**kw)
    ctx.add_init_script(run_web.PRINT_STUB)
    ctx.add_init_script(SABIT_JS)
    pg = ctx.new_page()
    pg.set_default_timeout(run_web.STEP_MS)
    r = run_web.Runner.__new__(run_web.Runner)
    last, cekim, hata = [0.0], {}, None
    try:
        goto_retry(pg, f"{taban}{app['dir']}/", timeout=20000)
        for s in app["journey"]:
            run_web.Runner.step(r, pg, s, last)
            if s.get("shot"):
                pg.wait_for_timeout(250)
                p = hedef / f"{on_ek}-{prof['id']}-{app['id']}-{s['shot']}.png"
                pg.screenshot(path=str(p), scale="css")
                cekim[s["shot"]] = p
    except Exception as e:
        hata = short_err(e)
    ctx.close()
    return cekim, hata


def fark_orani(a, b, cikti=None):
    """Iki PNG -> (farkli piksel orani 0..1, not). cikti verilirse yan yana fark gorseli (JPEG) yazilir."""
    from PIL import Image, ImageChops
    x, y = Image.open(a).convert("RGB"), Image.open(b).convert("RGB")
    notu = ""
    if x.size != y.size:
        notu = f"boyut {x.size[0]}x{x.size[1]} -> {y.size[0]}x{y.size[1]}"
        w, h = max(x.size[0], y.size[0]), max(x.size[1], y.size[1])
        xx, yy = Image.new("RGB", (w, h), (255, 0, 255)), Image.new("RGB", (w, h), (0, 255, 255))
        xx.paste(x, (0, 0)); yy.paste(y, (0, 0))
        x, y = xx, yy
    d = ImageChops.difference(x, y).convert("L").point(lambda v: 255 if v > KANAL_ESIK else 0)
    hist = d.histogram()
    oran = hist[255] / float(x.size[0] * x.size[1])
    if cikti is not None and oran > 0:
        kirmizi = Image.new("RGB", x.size, (230, 0, 60))
        vurgu = Image.composite(kirmizi, y.point(lambda v: 160 + v * 3 // 8), d)
        yan = Image.new("RGB", (x.size[0] * 3 + 16, x.size[1]), (40, 40, 40))
        yan.paste(x, (0, 0)); yan.paste(y, (x.size[0] + 8, 0)); yan.paste(vurgu, (x.size[0] * 2 + 16, 0))
        yan.save(str(cikti), "JPEG", quality=72)
    return oran, notu


def temel_sec(istenen, klasorler):
    """Temel surumu secer. Donus: (ref, gecici dizin, o surumde var olan klasorler) ya da (None, None, neden)."""
    adaylar = [istenen] if istenen != "auto" else ["origin/main", "HEAD~1"]
    for ref in adaylar:
        if git("rev-parse", "--verify", "-q", f"{ref}^{{commit}}").returncode != 0:
            continue
        t = pathlib.Path(tempfile.mkdtemp(prefix="gorsel-temel-"))
        var = cikar(ref, klasorler, t)
        if istenen == "auto" and ref == "origin/main" and all(ayni_mi(str(REPO / d), str(t / d)) for d in var) and len(var) == len(klasorler):
            shutil.rmtree(t, ignore_errors=True)  # aday main ile ayni: main'e push kosusu, bir onceki commit'e bak
            continue
        return ref, t, var
    return None, None, "temel sürüm bulunamadı (sığ klon ya da ilk commit)"


def kos(a):
    out = pathlib.Path(a.out)
    gk = out / "gorsel-kiyas"
    gk.mkdir(parents=True, exist_ok=True)
    apps = load_apps([x for x in a.apps.split(",") if x])
    profs = load_profiles([x for x in a.profiles.split(",") if x])
    res = Results(ENV_MASAUSTU, a.runner, out / "results.json")
    ref, temel, var = temel_sec(a.base_ref, [x["dir"] for x in apps])
    if ref is None:
        for app in apps:
            res.add("chromium", "-", app["name"], DENETIM, ATLANDI, var)
        return 0
    sha = git("rev-parse", "--short", ref, text=True).stdout.strip()
    print(f"TEMEL: {ref} ({sha})", flush=True)
    degisen = []
    for app in apps:
        if app["dir"] not in var:
            res.add("chromium", "-", app["name"], DENETIM, ATLANDI, f"temel sürümde ({ref}) yok: yeni uygulama")
        elif ayni_mi(str(REPO / app["dir"]), str(temel / app["dir"])):
            res.add("chromium", "-", app["name"], DENETIM, ATLANDI, f"uygulama dosyaları {ref} ({sha}) ile aynı")
        else:
            degisen.append(app)
    if not degisen:
        shutil.rmtree(temel, ignore_errors=True)
        return 0
    ham = out / "_ham"
    ham.mkdir(exist_ok=True)
    temel_sv = subprocess.Popen([sys.executable, str(QA / "lib" / "sunucu.py"), "8031", "127.0.0.1", str(temel)], stdout=subprocess.DEVNULL)
    try:
        with sync_playwright() as pw, static_server(obj=True) as server:
            time.sleep(1.0)
            br = pw.chromium.launch()
            for app in degisen:
                for prof in profs:
                    eski, h1 = cek(br, "http://127.0.0.1:8031/", app, prof, ham, "temel")
                    yeni, h2 = cek(br, server.url, app, prof, ham, "aday")
                    ortak = [k for k in yeni if k in eski]
                    if not ortak:
                        res.add("chromium", prof["name"], app["name"], DENETIM, ATLANDI,
                                f"karşılaştırılacak ortak ekran yok (temel: {h1 or 'ekran yok'}; aday: {h2 or 'ekran yok'})")
                        continue
                    bulgu, tekrar = [], None
                    for k in ortak:
                        oran, notu = fark_orani(eski[k], yeni[k])
                        print(f"    KIYAS {prof['id']} {app['id']} {k}: %{oran * 100:.2f} {notu}", flush=True)
                        if oran * 100 <= a.esik and not notu:
                            continue
                        if tekrar is None:  # kararsizlik olcumu: aday bir kez daha cekilir
                            tekrar, _ = cek(br, server.url, app, prof, ham, "aday2")
                        gurultu = fark_orani(yeni[k], tekrar[k])[0] if k in tekrar else 0.0
                        if not notu and oran <= gurultu * 1.5 + a.esik / 100:
                            continue  # ayni surum de bu kadar oynuyor: kararsiz ekran (saat, rastgele ornek veri)
                        hedef = gk / f"{prof['id']}-{app['id']}-{k}.jpg"
                        fark_orani(eski[k], yeni[k], hedef)
                        bulgu.append(f"{k}: %{oran * 100:.1f}" + (f" ({notu})" if notu else "") + f" → gorsel-kiyas/{hedef.name}")
                    ek = "" if len(ortak) == len(yeni) else f" ({len(yeni) - len(ortak)} yeni ekran kıyaslanmadı)"
                    res.add("chromium", prof["name"], app["name"], DENETIM, UYARI if bulgu else GECTI,
                            (f"{ref} ({sha}) sürümüne göre {len(bulgu)}/{len(ortak)} ekran değişti: " + "; ".join(bulgu) if bulgu else "") + ek,
                            None, f"Fark görselleri artifact içinde: gorsel-kiyas/ (solda {ref}, ortada aday, sağda fark kırmızı).")
            br.close()
    finally:
        temel_sv.terminate()
        shutil.rmtree(temel, ignore_errors=True)
        shutil.rmtree(ham, ignore_errors=True)
    return 0


def kendi_testi():
    """Kaymis dugme yakalanmali; ayni sayfa temiz cikmali."""
    from PIL import Image, ImageDraw
    t = pathlib.Path(tempfile.mkdtemp(prefix="gorsel-test-"))

    def sayfa(ad, x):
        im = Image.new("RGB", (390, 844), (248, 250, 252))
        d = ImageDraw.Draw(im)
        d.rectangle([20, 20, 370, 120], fill=(26, 92, 58))
        d.rectangle([x, 700, x + 200, 760], fill=(20, 20, 20))
        im.save(t / ad)
        return t / ad
    a, b, c = sayfa("a.png", 40), sayfa("b.png", 40), sayfa("c.png", 80)
    ayni = fark_orani(a, b)[0]
    kaymis, _ = fark_orani(a, c, t / "fark.jpg")
    ok = ayni == 0 and kaymis * 100 > 0.5 and (t / "fark.jpg").exists()
    print(("OK   " if ayni == 0 else "HATA ") + f"aynı ekran temiz (fark %{ayni * 100:.2f})")
    print(("OK   " if kaymis * 100 > 0.5 else "HATA ") + f"40 px kaymış düğme yakalandı (fark %{kaymis * 100:.2f})")
    shutil.rmtree(t, ignore_errors=True)
    print(f"GÖRSEL KIYAS KENDİ TESTİ: {'GEÇTİ' if ok else 'KALDI'}")
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--apps", default="")
    ap.add_argument("--profiles", default="iphone-15,masaustu")
    ap.add_argument("--base-ref", default="auto")
    ap.add_argument("--out", default="qa-out/gorsel")
    ap.add_argument("--runner", default="ubuntu-latest")
    ap.add_argument("--esik", type=float, default=0.5, help="yüzde: bu orandan az farklı piksel 'aynı' sayılır")
    ap.add_argument("--test", action="store_true")
    a = ap.parse_args()
    if a.test:
        return kendi_testi()
    try:
        return kos(a)
    except Exception as e:
        print("ALTYAPI HATASI:", e, file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
