export function initPwa({ swUrl = "sw.js", win = globalThis.window } = {}) {
  const loc = win.location;
  if (!loc || loc.protocol === "file:") return { registered: false };
  const doc = win.document;
  if (doc && typeof doc.querySelector === "function" && !doc.querySelector('link[rel="manifest"]')) return { registered: false };
  const nav = win.navigator;
  if (!nav || !("serviceWorker" in nav)) return { registered: false };
  nav.serviceWorker.register(swUrl).catch((err) => console.info(`[challenge] service worker registration failed: ${err && err.message ? err.message : err}`));
  return { registered: true };
}

export function iosBrowserTab(nav = globalThis.navigator) {
  const ua = nav?.userAgent ?? "";
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1);
  return ios && nav.standalone !== true;
}
