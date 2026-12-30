// Guncelleme denetimi (TASINABILIR modul; baska urune kopyalanir, bkz. docs/guncelleme-modulu.md). DOM yok, metin yok.
// Iki yol:
//  a) Barindirilan PWA (http/https + servis calisani): registration.update(); yeni calisan bekliyorsa "sw-available" + apply()
//     (SKIP_WAITING mesaji, controllerchange'de TEK sefer yeniden yukleme).
//  b) Indirilen tek dosya (file:// ya da servis calisani yok): versionUrl (yalniz bu adres; CSP connect-src) "no-store" ile,
//     5 sn zaman asimiyla okunur. Istek GET'tir; govde, sorgu, cerez, yonlendiren (referrer) YOK: kullanici verisi gonderilmez.
// Veri asla silinmez; bu modul depoya dokunmaz.

/** "2.0.0" / "v2.1.3" -> [2, 0, 0]; gecersizse null (on surum eki "-beta" kabul edilmez). */
export function parseSemver(v) {
  const m = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})$/.exec(String(v ?? "").trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** a < b -> -1, a = b -> 0, a > b -> 1; biri gecersizse null. */
export function compareSemver(a, b) {
  const x = parseSemver(a), y = parseSemver(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  return 0;
}

const isHttp = (win) => Boolean(win.location) && /^https?:$/.test(win.location.protocol);

function waitInstalled(worker, ms) {
  return new Promise((resolve) => {
    if (!worker || worker.state === "installed" || worker.state === "activated") { resolve(worker || null); return; }
    const timer = setTimeout(() => resolve(null), ms);
    worker.addEventListener("statechange", () => {
      if (worker.state === "installed") { clearTimeout(timer); resolve(worker); }
      else if (worker.state === "redundant") { clearTimeout(timer); resolve(null); }
    });
  });
}

/** Bekleyen servis calisanina gecis: SKIP_WAITING, sonra controllerchange'de tek yeniden yukleme. */
export function applyWaiting(worker, win = globalThis) {
  let done = false;
  win.navigator.serviceWorker.addEventListener("controllerchange", () => { if (done) return; done = true; win.location.reload(); });
  worker.postMessage({ type: "SKIP_WAITING" });
}

/**
 * -> { kind: "sw-available", apply } | { kind: "available", version } | { kind: "latest", version } | { kind: "manual" } | { kind: "offline" } | { kind: "error" }
 * app: version.json icindeki "app" alani bu degerle ayni olmali (baska urunun dosyasi yanlislikla okunmasin).
 */
export async function checkForUpdate({ currentVersion, versionUrl, app, win = globalThis, timeoutMs = 5000 }) {
  const nav = win.navigator || {};
  const sw = nav.serviceWorker;
  let reg = null;
  if (isHttp(win) && sw && typeof sw.getRegistration === "function") {
    try { reg = await sw.getRegistration(); } catch { reg = null; }
  }
  if (reg) {
    if (nav.onLine === false) return { kind: "offline" };
    // ag yok / sunucuya ulasilamadi / takildi (zaman asimi): hata degil, "offline"
    try {
      let timer;
      const slow = new Promise((_, no) => { timer = setTimeout(() => no(new Error("timeout")), timeoutMs); });
      try { await Promise.race([reg.update(), slow]); } finally { clearTimeout(timer); }
    } catch { return { kind: "offline" }; }
    const waiting = reg.waiting || (await waitInstalled(reg.installing, 10000));
    if (waiting && sw.controller) return { kind: "sw-available", apply: () => applyWaiting(waiting, win) };
    return { kind: "latest", version: currentVersion };
  }
  // Barindirilan surum adresi yoksa (indirilen dosya, updateUrl: null) ag istegi yapilmaz; elle guncelleme yonergesi gosterilir.
  if (!versionUrl) return { kind: "manual" };
  if (nav.onLine === false) return { kind: "offline" };
  const ctrl = typeof win.AbortController === "function" ? new win.AbortController() : null;
  const timer = setTimeout(() => ctrl && ctrl.abort(), timeoutMs);
  let res;
  try {
    res = await win.fetch(versionUrl, { method: "GET", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", mode: "cors", signal: ctrl ? ctrl.signal : undefined });
  } catch {
    return { kind: "offline" }; // ag yok ya da 5 sn zaman asimi
  } finally {
    clearTimeout(timer);
  }
  if (!res || !res.ok) return { kind: "error" };
  let info;
  try { info = await res.json(); } catch { return { kind: "error" }; }
  if (!info || (app && info.app !== app)) return { kind: "error" };
  const cmp = compareSemver(currentVersion, info.version);
  if (cmp === null) return { kind: "error" };
  return cmp < 0 ? { kind: "available", version: info.version } : { kind: "latest", version: currentVersion };
}
