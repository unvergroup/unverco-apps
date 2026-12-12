#!/usr/bin/env python3
"""Kurulum denetimi: her uygulama telefonun ana ekranina dogru ad ve dogru ikonla eklenebiliyor mu?

Tarayici acmaz; dosyalari okur (saniyeler surer). Kok dizinde index.html + sw.js tasiyan her klasor icin:
  1. index.html <link rel="manifest"> tasir, dosya vardir, gecerli JSON'dur
  2. name, short_name (en cok 30 karakter), start_url, display (standalone | fullscreen | minimal-ui),
     background_color, theme_color doludur
  3. icons: 192x192 ve 512x512 PNG vardir; yazan her ikon dosyasi vardir ve GERCEK piksel boyutu yazanla aynidir;
     en az bir "maskable" ikon vardir (Android yuvarlak / kare kirpma)
  4. index.html apple-touch-icon tasir (iPhone ana ekran ikonu), dosya vardir, kare ve en az 152 px'tir
  5. index.html viewport ve theme-color meta etiketlerini tasir
  6. Uygulama service worker kaydeder (serviceWorker.register) ve sw.js bos degildir
  7. manifest ad / kisa ad / aciklama Turkce harf icermez (kural 23, 27)

Kullanim: python3 qa/kurulum-kontrol.py            -> 0 tamam, 1 kusur
          python3 qa/kurulum-kontrol.py --test     -> kendi mutasyon testi (denetim gercekten yakaliyor mu)
          python3 qa/kurulum-kontrol.py --out D    -> sonuc satirlarini D/results.json'a da yazar (ortak rapor icin)
"""
import json, os, re, shutil, struct, sys, tempfile

KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TURKCE = re.compile(r"[çğıöşüÇĞİÖŞÜ]")
GORUNUM = ("standalone", "fullscreen", "minimal-ui")
DENETIM = "Kurulum dosyası ve ikon"


def uygulamalar(kok):
    return sorted(d for d in os.listdir(kok)
                  if os.path.isfile(os.path.join(kok, d, "index.html")) and os.path.isfile(os.path.join(kok, d, "sw.js"))
                  and not os.path.isfile(os.path.join(kok, d, ".tasindi")))


def png_boyut(yol):
    """PNG dosyasinin gercek (genislik, yukseklik) degeri; PNG degilse None."""
    try:
        with open(yol, "rb") as f:
            b = f.read(24)
    except OSError:
        return None
    if len(b) < 24 or b[:8] != b"\x89PNG\r\n\x1a\n" or b[12:16] != b"IHDR":
        return None
    return struct.unpack(">II", b[16:24])


def _etiketler(html, ad):
    return re.findall(rf"<{ad}\b[^>]*>", html, flags=re.I)


def _oz(etiket, ad):
    m = re.search(rf"""\b{ad}\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))""", etiket, flags=re.I)
    return (m.group(1) or m.group(2) or m.group(3) or "") if m else ""


def _yerel(klasor, href):
    """Goreli adresi klasor icindeki dosya yoluna cevirir; disari cikan ya da tam adres ise None."""
    href = href.split("?")[0].split("#")[0]
    if not href or re.match(r"^[a-z]+:", href, flags=re.I) or href.startswith("//"):
        return None
    yol = os.path.normpath(os.path.join(klasor, href.lstrip("/") if href.startswith("/") else href))
    return yol if yol.startswith(os.path.normpath(klasor) + os.sep) else None


def denetle(klasor):
    """Bir uygulama klasoru -> kusur listesi (bos = temiz)."""
    k = []
    try:
        html = open(os.path.join(klasor, "index.html"), encoding="utf-8", errors="replace").read()
    except OSError:
        return ["index.html okunamadı"]
    linkler = _etiketler(html, "link")
    metalar = _etiketler(html, "meta")

    # 1-3: manifest
    man_link = next((l for l in linkler if _oz(l, "rel").lower() == "manifest"), None)
    man = None
    if not man_link:
        k.append('index.html içinde <link rel="manifest"> yok')
    else:
        man_yol = _yerel(klasor, _oz(man_link, "href"))
        if not man_yol or not os.path.isfile(man_yol):
            k.append(f"manifest dosyası yok: {_oz(man_link, 'href')}")
        else:
            try:
                man = json.load(open(man_yol, encoding="utf-8"))
            except Exception as e:
                k.append(f"manifest geçerli JSON değil: {str(e)[:80]}")
    if isinstance(man, dict):
        man_dir = os.path.dirname(man_yol)
        for alan in ("name", "short_name", "start_url", "background_color", "theme_color"):
            if not str(man.get(alan, "")).strip():
                k.append(f"manifest: {alan} boş")
        if len(str(man.get("short_name", ""))) > 30:
            k.append(f"manifest: short_name 30 karakterden uzun ({len(man['short_name'])}); ana ekranda kesilir")
        if man.get("display") not in GORUNUM:
            k.append(f"manifest: display={man.get('display')!r}; uygulama gibi açılması için {' | '.join(GORUNUM)} olmalı")
        for alan in ("name", "short_name", "description"):
            if TURKCE.search(str(man.get(alan, ""))):
                k.append(f"manifest: {alan} Türkçe harf içeriyor: {man.get(alan)!r}")
        ikonlar = man.get("icons") if isinstance(man.get("icons"), list) else []
        boyutlar, maske = set(), False
        for ik in ikonlar:
            src, sizes = str(ik.get("src", "")), str(ik.get("sizes", ""))
            yol = _yerel(man_dir, src)
            if not yol or not os.path.isfile(yol):
                k.append(f"ikon dosyası yok: {src}")
                continue
            gercek = png_boyut(yol)
            if gercek is None:
                if not src.lower().endswith(".svg"):
                    k.append(f"ikon PNG değil ya da bozuk: {src}")
                continue
            if f"{gercek[0]}x{gercek[1]}" not in sizes.lower().split():
                k.append(f"ikon boyutu uyuşmuyor: {src} manifestte {sizes!r}, gerçekte {gercek[0]}x{gercek[1]}")
            boyutlar.add(gercek)
            if "maskable" in str(ik.get("purpose", "")).split():
                maske = True
        for gerek in ((192, 192), (512, 512)):
            if gerek not in boyutlar:
                k.append(f"manifest: {gerek[0]}x{gerek[1]} PNG ikon yok (Android kurulumu için gerekli)")
        if ikonlar and not maske:
            k.append('manifest: "maskable" ikon yok (Android ikonu kırpınca kenarlar kesilir)')

    # 4: iPhone ana ekran ikonu
    elma = [l for l in linkler if "apple-touch-icon" in _oz(l, "rel").lower()]
    if not elma:
        k.append("index.html içinde apple-touch-icon yok (iPhone ana ekranında ikon yerine ekran görüntüsü çıkar)")
    for l in elma:
        yol = _yerel(klasor, _oz(l, "href"))
        if not yol or not os.path.isfile(yol):
            k.append(f"apple-touch-icon dosyası yok: {_oz(l, 'href')}")
            continue
        g = png_boyut(yol)
        if g is None:
            k.append(f"apple-touch-icon PNG değil ya da bozuk: {_oz(l, 'href')}")
        elif g[0] != g[1] or g[0] < 152:
            k.append(f"apple-touch-icon {g[0]}x{g[1]}; kare ve en az 152 px olmalı (önerilen 180)")

    # 5: meta etiketleri
    adlar = {_oz(m, "name").lower() for m in metalar}
    if "viewport" not in adlar:
        k.append("index.html içinde viewport meta etiketi yok (telefonda küçük görünür)")
    if "theme-color" not in adlar:
        k.append("index.html içinde theme-color meta etiketi yok")

    # 6: service worker
    kayit = "serviceWorker" in html and "register" in html
    if not kayit:
        for kok_, _, dosyalar in os.walk(klasor):
            for d in dosyalar:
                if d.endswith((".js", ".mjs")) and d != "sw.js":
                    try:
                        s = open(os.path.join(kok_, d), encoding="utf-8", errors="replace").read()
                    except OSError:
                        continue
                    if "serviceWorker" in s and "register" in s:
                        kayit = True
                        break
            if kayit:
                break
    if not kayit:
        k.append("service worker kaydı (serviceWorker.register) bulunamadı; çevrimdışı çalışmaz")
    try:
        if os.path.getsize(os.path.join(klasor, "sw.js")) < 200:
            k.append("sw.js neredeyse boş")
    except OSError:
        k.append("sw.js yok")
    return k


def kendi_testi():
    """Mutasyon: saglam bir uygulamanin kopyasi tek tek bozulur; her bozukluk yakalanmali, saglam kopya temiz cikmali."""
    aday = next((d for d in uygulamalar(KOK) if not denetle(os.path.join(KOK, d))), None)
    if not aday:
        print("KENDİ TESTİ ATLANDI: kusursuz uygulama yok, önce kusurlar giderilmeli")
        return 0
    hata = 0

    def kopya():
        t = tempfile.mkdtemp(prefix="kurulum-")
        shutil.copytree(os.path.join(KOK, aday), os.path.join(t, "app"))
        return t, os.path.join(t, "app")

    def man_yolu(app):
        html = open(os.path.join(app, "index.html"), encoding="utf-8").read()
        l = next(x for x in _etiketler(html, "link") if _oz(x, "rel").lower() == "manifest")
        return _yerel(app, _oz(l, "href"))

    def man_degis(fn):
        def uygula(app):
            y = man_yolu(app)
            m = json.load(open(y, encoding="utf-8"))
            fn(m, app, os.path.dirname(y))
            json.dump(m, open(y, "w", encoding="utf-8"))
        return uygula

    def html_degis(desen):
        def uygula(app):
            y = os.path.join(app, "index.html")
            s = open(y, encoding="utf-8").read()
            s2 = re.sub(desen, "", s, flags=re.I)
            assert s2 != s, f"mutasyon uygulanamadı: {desen}"
            open(y, "w", encoding="utf-8").write(s2)
        return uygula

    def ikon_kucult(m, app, mdir):
        # 512'lik ikonun yerine 192'lik dosyanin kopyasi: manifest 512 der, dosya 192'dir
        i192 = next(i for i in m["icons"] if "192x192" in i["sizes"])
        i512 = next(i for i in m["icons"] if "512x512" in i["sizes"] and "maskable" not in str(i.get("purpose", "")))
        shutil.copyfile(os.path.join(mdir, i192["src"]), os.path.join(mdir, i512["src"]))

    mutasyonlar = [
        ("manifest bağlantısı silindi", html_degis(r"""<link\b[^>]*rel\s*=\s*["']manifest["'][^>]*>"""), "manifest"),
        ("display=browser", man_degis(lambda m, a, d: m.__setitem__("display", "browser")), "display"),
        ("short_name boş", man_degis(lambda m, a, d: m.__setitem__("short_name", "")), "short_name"),
        ("512 ikon kaldırıldı", man_degis(lambda m, a, d: m.__setitem__("icons", [i for i in m["icons"] if "512x512" not in i["sizes"]])), "512x512"),
        ("ikon dosyası silindi", man_degis(lambda m, a, d: os.remove(os.path.join(d, m["icons"][0]["src"]))), "ikon dosyası yok"),
        ("ikon gerçek boyutu yanlış", man_degis(ikon_kucult), "boyutu uyuşmuyor"),
        ("maskable kaldırıldı", man_degis(lambda m, a, d: [i.__setitem__("purpose", "any") for i in m["icons"]]), "maskable"),
        ("apple-touch-icon silindi", html_degis(r"""<link\b[^>]*apple-touch-icon[^>]*>"""), "apple-touch-icon"),
        ("theme-color silindi", html_degis(r"""<meta\b[^>]*name\s*=\s*["']theme-color["'][^>]*>"""), "theme-color"),
        ("Türkçe ad", man_degis(lambda m, a, d: m.__setitem__("name", "Günlük Bütçe")), "Türkçe"),
    ]
    for ad, uygula, beklenen in mutasyonlar:
        t, app = kopya()
        try:
            uygula(app)
            bulgu = denetle(app)
            ok = any(beklenen in b for b in bulgu)
        except Exception as e:
            ok, bulgu = False, [f"mutasyon hatası: {e}"]
        finally:
            shutil.rmtree(t, ignore_errors=True)
        print(("OK   " if ok else "HATA ") + f"{ad} -> " + ("yakalandı" if ok else f"YAKALANMADI {bulgu[:2]}"))
        hata += 0 if ok else 1
    print(f"KURULUM KENDİ TESTİ ({aday} kopyasında {len(mutasyonlar)} mutasyon): {'GEÇTİ' if not hata else 'KALDI'}")
    return 1 if hata else 0


def main():
    if "--test" in sys.argv:
        return kendi_testi()
    satirlar, kusurlu = [], 0
    try:
        adlar = {a.get("dir", "").strip("/"): a.get("name", "") for a in json.load(open(os.path.join(KOK, "qa", "apps.json"), encoding="utf-8")).get("apps", [])}
    except Exception:
        adlar = {}
    for d in uygulamalar(KOK):
        bulgu = denetle(os.path.join(KOK, d))
        kusurlu += 1 if bulgu else 0
        durum = "KALDI" if bulgu else "GEÇTİ"
        # Satir bicimi diger QA satirlariyla ayni (motor | profil | uygulama | denetim): rapor ve telefon-test.sh ozeti sayar.
        satirlar.append({"env": "Dosya denetimi (tarayıcısız)", "runner": os.environ.get("RUNNER_OS", "yerel"), "engine": "dosya", "profile": "-",
                         "app": adlar.get(d) or d, "check": DENETIM, "status": durum, "detail": " | ".join(bulgu), "shot": None,
                         "repro": f"python3 qa/kurulum-kontrol.py (klasör: {d}/)"})
        print(f"[{durum}] dosya | - | {adlar.get(d) or d} | {DENETIM}" + (" :: " + " | ".join(bulgu) if bulgu else ""), flush=True)
    if "--out" in sys.argv:
        hedef = sys.argv[sys.argv.index("--out") + 1]
        os.makedirs(hedef, exist_ok=True)
        json.dump(satirlar, open(os.path.join(hedef, "results.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"KURULUM: {len(satirlar) - kusurlu} GEÇTİ, {kusurlu} KALDI ({len(satirlar)} uygulama)")
    return 1 if kusurlu else 0


if __name__ == "__main__":
    sys.exit(main())
