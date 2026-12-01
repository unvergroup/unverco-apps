// Sayi animasyonu: from -> to, ~900 ms, yavaslayan egri. prefers-reduced-motion acikken (ya da sure 0) aninda biter.
// Son deger her zaman data-value ozniteliginde (testler ve ekran okuyucu icin); metin yalniz gorunumdur.
export const reducedMotion = (win = globalThis) => Boolean(win.matchMedia && win.matchMedia("(prefers-reduced-motion: reduce)").matches);

export function animateNumber(el, from, to, format, { ms = 900, win = globalThis } = {}) {
  el.dataset.value = String(to);
  if (el._anim) { win.cancelAnimationFrame(el._anim); el._anim = 0; }
  if (from === to || ms <= 0 || reducedMotion(win) || typeof win.requestAnimationFrame !== "function") { el.textContent = format(to); return; }
  const t0 = win.performance.now();
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - (1 - k) ** 3;
    el.textContent = format(Math.round(from + (to - from) * e));
    if (k < 1) el._anim = win.requestAnimationFrame(step); else { el._anim = 0; el.textContent = format(to); }
  };
  el._anim = win.requestAnimationFrame(step);
}
