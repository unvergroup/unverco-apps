"""QA ortak yardimcilari: yapilandirma, sonuc toplama, yerel statik sunucu, ortak denetim yorumlama."""
import contextlib, json, os, pathlib, re, subprocess, sys, time, urllib.request

QA = pathlib.Path(__file__).resolve().parent.parent
REPO = QA.parent
CHECKS_JS = (QA / "lib" / "checks.js").read_text(encoding="utf-8")

# Ortam turleri (rapor sutunu). Gercek cihaz testi bu sistemde YOK.
ENV_MASAUSTU = "Masaüstü taklidi"
ENV_SIM = "Simülatör (gerçek iOS + Mobile Safari)"
ENV_EMU = "Emülatör"

GECTI, KALDI, ATLANDI, UYARI = "GEÇTİ", "KALDI", "ATLANDI", "UYARI"

# Denetim adi -> (oncelik, durum kuralı). P0 en yuksek.
CHECK_ONCELIK = {
    "Ana yolculuk": "P0",
    "Eski tarayıcı uyarısı görünür": "P0",
    "Boş ekran": "P0",
    "Ana eylem erişilebilir": "P0",
    "Veri kalıcılığı": "P0",
    "Konsol hataları": "P1",
    "Çevrimdışı açılış": "P1",
    "Yazdırma sayfa sayısı": "P1",
    "Yazdırma içeriği": "P1",
    "Kurulum dosyası ve ikon": "P1",
    "Görsel değişim (önceki sürüme göre)": "P3",
    "Yatay taşma": "P2",
    "Kırpılmış metin": "P3",
    "Dokunma hedefi 44px": "P3",
}


def img_stats(path):
    """Ekran goruntusu bos mu? (kuantize renk sayisi, baskin rengin orani). PIL yoksa None."""
    try:
        from PIL import Image
        im = Image.open(path).convert("RGB")
        im.thumbnail((200, 400))
        q = im.quantize(colors=64).convert("RGB")
        cols = q.getcolors(100000) or []
        total = sum(c for c, _ in cols) or 1
        top = max((c for c, _ in cols), default=0) / total
        return {"renk": len(cols), "baskin_oran": round(top, 2), "boyut": Image.open(path).size}
    except Exception:
        return None


def load_apps(only=None):
    apps = json.loads((QA / "apps.json").read_text(encoding="utf-8"))["apps"]
    return [a for a in apps if not only or a["id"] in only or a["dir"] in only]


def load_profiles(only=None):
    ps = json.loads((QA / "profiles.json").read_text(encoding="utf-8"))["profiles"]
    if not only:
        return ps
    return [p for p in ps if p["id"] in only or p["group"] in only]


def app_version(app):
    try:
        t = (REPO / app["dir"] / app["version_file"]).read_text(encoding="utf-8")
        m = re.search(app["version_regex"], t)
        return m.group(1) if m else "?"
    except Exception:
        return "?"


KARARSIZ = "Kararsız (yeniden denendi)"


def kos_yeniden_dene(kos, res, retry):
    """Bir (profil x uygulama) kosusunu calistirir; ilk denemede KALDI cikar ve retry acik ise BIR KEZ yeniden kosar.
    Ikinci denemede de KALDI varsa sonuc ikinci denemedir (gercek KALDI). Ikincide KALDI yoksa ilk denemenin KALDI'lari
    gizlenmez: tek bir UYARI satiri ("Kararsız (yeniden denendi)") olarak rapora eklenir. Hata defteri 67 (7 Ara 2026):
    Windows Firefox kosucusunda tek profillik rastgele KALDI'lar (6 Ara AutoLog NS_BINDING_ABORTED, 7 Ara Quote #home-btn).
    kos(): satirlari res.rows'a ekleyen kosu; ilk satirdan engine/profile/app okunur. Doner: True ise yeniden denendi."""
    n0 = len(res.rows)
    kos()
    ilk = res.rows[n0:]
    if not retry or not any(r["status"] == KALDI for r in ilk):
        return False
    del res.rows[n0:]
    e, p, a = ilk[0]["engine"], ilk[0]["profile"], ilk[0]["app"]
    print(f"[YENIDEN] {e} | {p} | {a}: ilk denemede KALDI; bir kez yeniden kosuluyor", flush=True)
    kos()
    if not any(r["status"] == KALDI for r in res.rows[n0:]):
        not_ = "ilk denemede KALDI, yeniden denemede GEÇTİ: " + " | ".join(
            f"{r['check']}: {r['detail']}" for r in ilk if r["status"] == KALDI)
        res.add(e, p, a, KARARSIZ, UYARI, not_[:1500], None, ilk[0].get("repro"))
    return True


class Results:
    def __init__(self, env, runner, outfile):
        self.env, self.runner, self.outfile, self.rows = env, runner, pathlib.Path(outfile), []

    def add(self, engine, profile, app, check, status, detail="", shot=None, repro=None):
        row = dict(env=self.env, runner=self.runner, engine=engine, profile=profile, app=app, check=check,
                   status=status, detail=detail, shot=shot, repro=repro)
        self.rows.append(row)
        if shot and check in ("Ana yolculuk", "Çevrimdışı açılış"):
            st = img_stats(self.outfile.parent / shot)
            if st:
                row["goruntu"] = st
                print(f"    EKRAN {shot} renk={st['renk']} baskin_oran={st['baskin_oran']} boyut={st['boyut']}", flush=True)
        print(f"[{status}] {engine} | {profile} | {app} | {check}" + (f" :: {detail[:300]}" if detail and status != GECTI else ""), flush=True)
        self.save()
        return row

    def save(self):
        self.outfile.parent.mkdir(parents=True, exist_ok=True)
        self.outfile.write_text(json.dumps(self.rows, ensure_ascii=False, indent=1), encoding="utf-8")


class Server:
    """Depo kokunu qa/lib/sunucu.py ile sunar (HTTP/1.1, genis kuyruk; canli siteye bagimlilik yok). stop()/start(): gercek cevrimdisi sinama."""
    def __init__(self, port=8000, bind="127.0.0.1"):
        self.port, self.bind, self.p = port, bind, None

    def start(self):
        self.p = subprocess.Popen([sys.executable, str(QA / "lib" / "sunucu.py"), str(self.port), self.bind, str(REPO)],
                                  stdout=subprocess.DEVNULL, stderr=None)  # hata ciktisi log'a dussun (46984047545)
        # Yuklu Intel Mac'te Python acilisi 10 sn'yi asabiliyor: 60 sn bekle, surec olduyse hemen bildir.
        son = time.time() + 60
        while time.time() < son:
            if self.p.poll() is not None:
                raise RuntimeError(f"yerel sunucu başlamadı (süreç çıkış kodu {self.p.returncode}; port {self.port} dolu olabilir)")
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{self.port}/", timeout=2)
                return self
            except Exception:
                time.sleep(0.3)
        raise RuntimeError("yerel sunucu 60 sn'de başlamadı")

    def stop(self):
        if self.p:
            self.p.terminate()
            self.p.wait()
            self.p = None
        for _ in range(20):  # port kapandi mi
            try:
                urllib.request.urlopen(f"http://127.0.0.1:{self.port}/", timeout=0.5)
                time.sleep(0.2)
            except Exception:
                return

    @property
    def url(self):
        return f"http://127.0.0.1:{self.port}/"


@contextlib.contextmanager
def static_server(port=8000, bind="127.0.0.1", obj=False):
    sv = Server(port, bind).start()
    try:
        yield sv if obj else sv.url
    finally:
        sv.stop()


def short_err(e):
    t = str(e)
    if "outside of the viewport" in t:
        return "düğme görünüm alanının dışında kalıyor, kaydırılsa da erişilemiyor (" + t.splitlines()[0][:120] + ")"
    if "not visible" in t or "element is not visible" in t:
        return "düğme görünmüyor (" + t.splitlines()[0][:120] + ")"
    return t.splitlines()[0][:200]


GECICI_AG = ("ERR_NO_BUFFER_SPACE", "ERR_CONNECTION_RESET", "ERR_CONNECTION_REFUSED", "ERR_EMPTY_RESPONSE",
             "NS_ERROR_NET_RESET", "NS_ERROR_CONNECTION_REFUSED", "NS_ERROR_NET_INTERRUPT")


def goto_retry(pg, url, timeout=20000, tries=3):
    """Sayfayi ac; Windows runner'daki gecici soket/ag hatalarinda (ERR_NO_BUFFER_SPACE vb.) 3 sn bekleyip yeniden dene.
    Gecici olmayan hata ya da son deneme hatasi oldugu gibi yukari firlatilir."""
    for i in range(tries):
        try:
            return pg.goto(url, wait_until="load", timeout=timeout)
        except Exception as e:
            if i == tries - 1 or not any(k in str(e) for k in GECICI_AG):
                raise
            print(f"GECICI AG HATASI ({i + 1}/{tries}), yeniden deneniyor: {str(e).splitlines()[0][:160]}", flush=True)
            pg.wait_for_timeout(3000)


def repro_text(app, profile_name, engine, env, extra=""):
    steps = " -> ".join(s.get("label", "") for s in app["journey"] if s.get("label"))
    return (f"Ortam: {env} / {engine} / {profile_name}. Depoyu klonla, kokte `python -m http.server 8000` calistir, "
            f"`http://localhost:8000/{app['dir']}/` ac. Yolculuk: {steps}. {extra}").strip()


def summarize_checks(res):
    """checks.js ciktisini {denetim: (durum, ayrinti)} haritasina cevirir (tek ekran)."""
    out = {}
    b = res["blank"]
    if b["blank"] and b.get("ekranDolu"):
        # DOM olcumu bos, ekran goruntusu dolu: olcum/altyapi kaynakli; KALDI sayilmaz ama raporda gorunur.
        out["Boş ekran"] = (UYARI, f"DOM ölçümü boş (metin={b['textLen']} gorunen={b['visible']}) ama ekran görüntüsü dolu "
                                   f"(renk={b['ekranStat']['renk']}, baskın oran={b['ekranStat']['baskin_oran']}, {b.get('ekranYol', '')}); ölçüm/altyapı")
    else:
        out["Boş ekran"] = (KALDI if b["blank"] else GECTI, f"ana alan bulundu={b['mainFound']} metin={b['textLen']} gorunen={b['visible']}" if b["blank"] else "")
    o = res["overflow"]
    out["Yatay taşma"] = (KALDI if o["overflow"] else GECTI, f"scrollWidth {o['scrollWidth']} > {o['innerWidth']}; " + "; ".join(o["offenders"]) if o["overflow"] else "")
    out["Kırpılmış metin"] = (UYARI if res["clipped"] else GECTI, "; ".join(res["clipped"]) if res["clipped"] else "")
    out["Dokunma hedefi 44px"] = (UYARI if res["small"] else GECTI, (f"{len(res['small'])} hedef: " + "; ".join(res["small"][:8])) if res["small"] else "")
    return out


# ---- Yazdirma icerigi (12 Ara 2026): sayfa sayisi dogru olsa da cikti bos / bozuk olabilir ----
_PDF_BOZUK = re.compile(r"(?<![A-Za-z])(undefined|NaN|\[object Object\])(?![A-Za-z])")


def pdf_icerik_sorunlari(okuyucu, min_metin=40):
    """pypdf PdfReader -> sorun listesi (bos liste = temiz).
    1. Bos sayfa: metin yok, gorsel yok ve cizim komutu yok denecek kadar az (klasik: sonda bos 2. sayfa).
    2. Belge neredeyse bos: toplam metin min_metin karakterden kisa VE gomulu gorsel 8 KB'tan kucuk.
    3. Alicinin gormemesi gereken ham deger: undefined, NaN, [object Object]."""
    sorun, toplam, gorsel_bayt = [], "", 0
    for i, sayfa in enumerate(okuyucu.pages, 1):
        try:
            metin = (sayfa.extract_text() or "").strip()
        except Exception:
            metin = ""
        toplam += metin + "\n"
        try:
            gorseller = list(sayfa.images)
            gorsel = len(gorseller)
            gorsel_bayt += sum(len(g.data) for g in gorseller)
        except Exception:
            gorsel = 0
        try:
            ic = sayfa.get_contents()
            akis = len(ic.get_data()) if ic is not None else 0
        except Exception:
            akis = 0
        if not metin and not gorsel and akis < 600:
            sorun.append(f"{i}. sayfa boş")
    # Bazi belgeler tek gorsel olarak basilir (canvas: Habit yili, PaycheckPlan plani); o zaman olcu gorselin dolulugudur.
    if len(toplam.strip()) < min_metin and gorsel_bayt < 8000:
        sorun.append(f"belge neredeyse boş (metin {len(toplam.strip())} karakter < {min_metin}, görsel {gorsel_bayt} bayt)")
    m = sorted(set(_PDF_BOZUK.findall(toplam)))
    if m:
        sorun.append("çıktıda ham değer: " + ", ".join(m))
    return sorun
