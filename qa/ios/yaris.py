#!/usr/bin/env python3
"""Mac ordusu: ayni iOS istegi birden cok macOS etiketine (or. macos-15-intel + macos-15) ayni anda gonderilir;
hangisi once makine alirsa o kosar. Bu betik isin ILK adimidir (makine alindiktan hemen sonra calisir).

Kural (her kosu ayni kurali uygular, bu yuzden tek kazanan cikar):
  anahtar = (isin baslama zamani, kosu kimligi); en kucuk anahtar KAZANIR.
  - Benden once baslamis (ya da basariyla bitmis) bir kardes varsa: bu kosu kendini iptal eder.
  - Ben kazandiysam: hala kuyrukta bekleyen (makine almamis) kardesleri iptal ederim; boylece
    GitHub'in arm64 kuyrugunda takilan kardes 15 dk "not acquired" bekleyip kirmizi bitmez.
Kardes = ayni workflow'un, run-name'inde ayni istek kimligi gecen, benden farkli kosusu.
Gerekli: GITHUB_TOKEN (actions: write), GITHUB_REPOSITORY, GITHUB_RUN_ID. Istek bos ise (elle kosu) hicbir sey yapmaz.
Cikti: GITHUB_OUTPUT'a kazandi=1|0. Cikis kodu 0 (kaybeden kosu iptal edilir; iptal gelmezse 0 ile adimlar atlanir)."""
import json, os, sys, time, urllib.request

API = os.environ.get("GITHUB_API_URL", "https://api.github.com")
REPO, RUN = os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_RUN_ID"]
TOKEN = os.environ.get("GITHUB_TOKEN") or os.environ.get("GH_TOKEN", "")
ISTEK = (sys.argv[1] if len(sys.argv) > 1 else os.environ.get("ISTEK", "")).strip()
JOB = os.environ.get("YARIS_IS", "simulator")


def api(path, method="GET"):
    req = urllib.request.Request(f"{API}/repos/{REPO}/{path}", method=method,
                                 headers={"Authorization": f"Bearer {TOKEN}", "Accept": "application/vnd.github+json",
                                          "X-GitHub-Api-Version": "2022-11-28"})
    with urllib.request.urlopen(req, timeout=30) as r:
        body = r.read()
    return json.loads(body) if body else {}


def out(k, v):
    print(f"[YARIS] {k}={v}", flush=True)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write(f"{k}={v}\n")


def sim_job(run_id):
    jobs = api(f"actions/runs/{run_id}/jobs?per_page=30").get("jobs", [])
    return next((j for j in jobs if j["name"] == JOB), None)


def main():
    if not ISTEK:
        out("kazandi", 1); print("[YARIS] istek kimligi yok (elle kosu): yaris yok", flush=True); return 0
    time.sleep(15)  # kardeslerin is durumu API'ye yansisin
    me = api(f"actions/runs/{RUN}")
    mj = sim_job(RUN)
    mkey = ((mj or {}).get("started_at") or "9999", int(RUN))
    runs = api(f"actions/workflows/{me['workflow_id']}/runs?event=workflow_dispatch&per_page=50").get("workflow_runs", [])
    kardes = [r for r in runs if ISTEK in (r.get("display_title") or "") and str(r["id"]) != str(RUN)]
    print(f"[YARIS] ben: run {RUN} etiket={','.join((mj or {}).get('labels', []))} basladi={mkey[0]}; kardes sayisi={len(kardes)}", flush=True)
    onde, kuyruktaki = [], []
    for r in kardes:
        j = sim_job(r["id"])
        if r["status"] == "completed":
            if r.get("conclusion") == "success":
                onde.append((r, "basariyla bitmis"))
            continue
        if j and j.get("runner_name") and j.get("started_at"):
            if (j["started_at"], int(r["id"])) < mkey:
                onde.append((r, f"{j['started_at']} basladi ({','.join(j.get('labels', []))})"))
        else:
            kuyruktaki.append((r, ",".join((j or {}).get("labels", [])) or "?"))
    if onde:
        r, neden = onde[0]
        print(f"[YARIS] KAYBETTI: kardes run {r['id']} {neden}. Bu kosu kendini iptal ediyor (urun sonucu degil).", flush=True)
        out("kazandi", 0)
        try:
            api(f"actions/runs/{RUN}/cancel", "POST"); time.sleep(90)
        except Exception as e:
            print(f"[YARIS] kendini iptal edemedi ({e}); kalan adimlar atlanacak", flush=True)
        return 0
    out("kazandi", 1)
    for r, lbl in kuyruktaki:
        try:
            api(f"actions/runs/{r['id']}/cancel", "POST")
            print(f"[YARIS] KAZANDI: kuyrukta bekleyen kardes run {r['id']} ({lbl}) iptal edildi", flush=True)
        except Exception as e:
            print(f"[YARIS] kardes run {r['id']} iptal edilemedi: {e}", flush=True)
    if not kuyruktaki:
        print("[YARIS] KAZANDI: kuyrukta kardes yok", flush=True)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:  # yaris kontrolu bozulursa test yine kosar (en kotu ihtimal: iki kosu birden)
        print(f"[YARIS] denetim yapilamadi ({type(e).__name__}: {e}); test yine de kosuyor", flush=True)
        out("kazandi", 1)
        sys.exit(0)
