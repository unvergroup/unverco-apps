#!/usr/bin/env python3
"""kos_yeniden_dene (hata defteri 67) testi; tarayici gerekmez. Kullanim: python qa/web/test_kararsiz.py
Durumlar: (1) ilk KALDI + ikinci GECTI -> KALDI yok, 1 UYARI "Kararsız"; (2) iki deneme de KALDI -> KALDI kalir;
(3) retry kapali -> ilk KALDI aynen kalir; (4) ilk GECTI -> yeniden kosulmaz.
Mutasyonlar: yeniden deneme kaldirilirsa (1) kirmizi; ikinci denemenin KALDI'si yutulursa (2) kirmizi;
ilk denemenin KALDI'si iz birakmadan silinirse (1) kirmizi."""
import io, pathlib, sys, tempfile, contextlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "lib"))
import qa_common as q


def sahte(sonuclar, res):
    it = iter(sonuclar)
    sayac = [0]

    def kos():
        sayac[0] += 1
        for chk, st in next(it):
            res.add("firefox-windows", "iPhone 14", "Quote and Invoice", chk, st, "ayrinti" if st != q.GECTI else "", None, "repro")
    return kos, sayac


def calistir(sonuclar, retry, fn=None):
    fn = fn or q.kos_yeniden_dene
    with tempfile.TemporaryDirectory() as d:
        res = q.Results("env", "runner", pathlib.Path(d) / "r.json")
        kos, sayac = sahte(sonuclar, res)
        with contextlib.redirect_stdout(io.StringIO()):
            fn(kos, res, retry)
        return [(r["check"], r["status"]) for r in res.rows], sayac[0]


GEC = [("Ana yolculuk", q.GECTI), ("Boş ekran", q.GECTI)]
KAL = [("Ana yolculuk", q.KALDI), ("Boş ekran", q.KALDI)]


def denetle(fn=None):
    hatalar = []
    rows, n = calistir([KAL, GEC], True, fn)
    if n != 2 or any(s == q.KALDI for _, s in rows) or (q.KARARSIZ, q.UYARI) not in rows:
        hatalar.append(f"(1) kararsiz: {rows} kosu={n}")
    rows, n = calistir([KAL, KAL], True, fn)
    if n != 2 or [s for _, s in rows].count(q.KALDI) != 2 or any(c == q.KARARSIZ for c, _ in rows):
        hatalar.append(f"(2) gercek KALDI: {rows} kosu={n}")
    rows, n = calistir([KAL, GEC], False, fn)
    if n != 1 or [s for _, s in rows].count(q.KALDI) != 2:
        hatalar.append(f"(3) retry kapali: {rows} kosu={n}")
    rows, n = calistir([GEC, KAL], True, fn)
    if n != 1 or rows != GEC:
        hatalar.append(f"(4) gereksiz yeniden kosu: {rows} kosu={n}")
    return hatalar


def mut_yeniden_yok(kos, res, retry):
    kos(); return False


def mut_ikinci_yutulur(kos, res, retry):
    n0 = len(res.rows); kos()
    if retry and any(r["status"] == q.KALDI for r in res.rows[n0:]):
        del res.rows[n0:]; kos()
        for r in res.rows[n0:]:
            if r["status"] == q.KALDI: r["status"] = q.UYARI
        res.add("e", "p", "a", q.KARARSIZ, q.UYARI)


def mut_iz_yok(kos, res, retry):
    n0 = len(res.rows); kos()
    if retry and any(r["status"] == q.KALDI for r in res.rows[n0:]):
        del res.rows[n0:]; kos()


if __name__ == "__main__":
    h = denetle()
    for x in h: print("HATA", x)
    mut_ok = 0
    for ad, m in (("yeniden deneme yok", mut_yeniden_yok), ("ikinci KALDI yutulur", mut_ikinci_yutulur), ("ilk KALDI iz birakmaz", mut_iz_yok)):
        yakaladi = bool(denetle(m))
        mut_ok += yakaladi
        print(("OK   " if yakaladi else "HATA ") + f"mutasyon yakalandi: {ad}")
    sonuc = not h and mut_ok == 3
    print(f"kararsiz yeniden deneme testi: {'GEÇTİ' if sonuc else 'KALDI'} (4 durum, {mut_ok}/3 mutasyon)")
    sys.exit(0 if sonuc else 1)
