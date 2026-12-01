
const BY_CODE = {
  not_found: "error.generic",
  newer_schema: "backup.err.newer_schema",
  invalid_file: "backup.err.invalid_file",
  wrong_app: "backup.err.wrong_app",
  checksum: "backup.err.checksum",
  too_large: "backup.err.too_large",
  too_many: "backup.err.too_many",
  bad_data: "backup.err.invalid_file",
  bad_name: "backup.err.invalid_file",
  active_limit: "msg.activeLimit",
  demo_limit: "msg.demoLimit",
  rest_limit: "msg.restLimit",
  future_day: "msg.futureDay",
};

export function errorKey(e) {
  if (e && (e.name === "QuotaExceededError" || e.code === 22 || e.name === "NS_ERROR_DOM_QUOTA_REACHED")) return "error.quota";
  if (e && typeof e.code === "string" && BY_CODE[e.code]) return BY_CODE[e.code];
  return "error.generic";
}

export function singleFlight(fn) {
  let busy = false;
  return async (...args) => {
    if (busy) return undefined;
    busy = true;
    try {
      return await fn(...args);
    } finally {
      busy = false;
    }
  };
}

export const QUIET_MS = 800;
export const NEAR_PX = 24;
let lastPt = null;
let lastClick = null;
if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
  document.addEventListener("click", (e) => { lastClick = { x: e.clientX, y: e.clientY, t: Date.now(), target: e.target, pointer: e.detail > 0 }; }, true);
}
const finite = (n) => typeof n === "number" && Number.isFinite(n);
function pointOf(ev) {
  if (!ev || typeof ev !== "object") return null;
  if (ev.type === "submit") {
    const c = lastClick;
    const same = c && ev.submitter && (c.target === ev.submitter || (typeof ev.submitter.contains === "function" && ev.submitter.contains(c.target)));
    return c && c.pointer && same && Date.now() - c.t < 100 && finite(c.x) && finite(c.y) ? { x: c.x, y: c.y } : null;
  }
  return ev.detail > 0 && finite(ev.clientX) && finite(ev.clientY) ? { x: ev.clientX, y: ev.clientY } : null;
}
const nearLast = (p) => Boolean(p && lastPt && Date.now() - lastPt.t < QUIET_MS && Math.hypot(p.x - lastPt.x, p.y - lastPt.y) <= NEAR_PX);
export const pointerQuiet = (ev) => nearLast(pointOf(ev));
export function notePointer(ev) { const p = pointOf(ev); if (p) lastPt = { x: p.x, y: p.y, t: Date.now() }; }

export function guardWrite(onError) {
  const busy = new Set();
  let anon = 0;
  const guard = (fn, key) => {
    const own = `anon:${++anon}`;
    return async (...args) => {
      const ev = args[0];
      if (ev && typeof ev === "object" && typeof ev.preventDefault === "function" && ev.type === "submit") ev.preventDefault();
      const k = typeof key === "function" ? key(...args) : key ?? own;
      if (busy.has(k)) return undefined;
      const pt = pointOf(ev);
      if (nearLast(pt)) return undefined;
      if (pt) lastPt = { x: pt.x, y: pt.y, t: Date.now() };
      const btns = [];
      if (ev && typeof ev === "object") {
        for (const b of [ev.submitter, ev.currentTarget]) {
          if (b && b.tagName === "BUTTON" && !b.disabled && !btns.includes(b)) btns.push(b);
        }
      }
      busy.add(k);
      for (const b of btns) { b.disabled = true; b.setAttribute?.("aria-busy", "true"); }
      try {
        return await fn(...args);
      } catch (e) {
        if (onError) onError(e);
        else throw e;
        return undefined;
      } finally {
        busy.delete(k);
        for (const b of btns) { b.disabled = false; b.removeAttribute?.("aria-busy"); }
      }
    };
  };
  return guard;
}

export function serialWrite(onError) {
  let chain = Promise.resolve();
  let pending = 0;
  return (fn, settle) => (...args) => {
    pending++;
    chain = chain
      .then(() => fn(...args))
      .catch((e) => { if (onError) onError(e); })
      .then(async () => {
        pending--;
        if (pending === 0 && settle) { try { await settle(); } catch (e) { if (onError) onError(e); } }
      });
    return chain;
  };
}
