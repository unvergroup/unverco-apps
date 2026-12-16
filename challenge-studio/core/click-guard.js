export const QUIET_MS = 800;
export const NEAR_PX = 30;
const NAV = "nav, [role=tablist], [data-nav]";
const CONTROL = "button, a[href], summary, [role=button], [role=tab], [role=menuitem]";

export function controlKey(el) {
  const a = (n) => (el.getAttribute ? el.getAttribute(n) : null);
  return `${(el.tagName || "").toLowerCase()}|${a("data-action") || el.id || a("aria-label") || (el.textContent || "").trim().slice(0, 60)}`;
}

export function decide(state, { x, y, key, now, rapid = false, nav = false, multi = false }) {
  const near = state && now - state.t < QUIET_MS && Math.hypot(x - state.x, y - state.y) <= NEAR_PX;
  if (near && key !== state.key && !rapid && !(nav && !multi)) return { swallow: true, next: state };
  return { swallow: false, next: { x, y, t: now, key } };
}

export function installClickGuard(doc = typeof document !== "undefined" ? document : null) {
  if (!doc || typeof doc.addEventListener !== "function") return null;
  let state = null;
  const onClick = (e) => {
    if (!(e.detail > 0) || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    const el = e.target && e.target.closest ? e.target.closest(CONTROL) : null;
    if (!el || el.disabled) return;
    const dlg = el.closest("dialog");
    const scope = dlg && doc.querySelectorAll ? [...doc.querySelectorAll("dialog[open]")].indexOf(dlg) : -1;
    const r = decide(state, { x: e.clientX, y: e.clientY, key: `${scope}:${controlKey(el)}`, now: Date.now(), rapid: Boolean(el.closest("[data-rapid]")), nav: Boolean(el.closest(NAV)), multi: e.detail >= 2 });
    state = r.next;
    if (r.swallow) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  doc.addEventListener("click", onClick, true);
  return () => doc.removeEventListener("click", onClick, true);
}

