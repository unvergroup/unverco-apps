import { icon } from "../../core/icons.js";

const SVGNS = "http://www.w3.org/2000/svg";
const root = () => document.documentElement;
let effects = "full";
let media = null;

export function setEffects(pref) {
  effects = pref;
  if (!media && globalThis.matchMedia) media = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
  root().dataset.fx = fxNow();
  if (fxNow() !== "full") fxStop();
}
export function fxNow() {
  const m = media ?? (globalThis.matchMedia ? (media = globalThis.matchMedia("(prefers-reduced-motion: reduce)")) : null);
  const reduced = Boolean(m && m.matches);
  if (effects === "off") return "off";
  if (effects === "calm" || reduced) return "subtle";
  return "full";
}
export const reducedMotion = () => Boolean(media && media.matches);
export function watchMotion(fn) { if (media && media.addEventListener) media.addEventListener("change", fn); }
export const defaultEffects = () => (globalThis.matchMedia && globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches ? "calm" : "full");

export function announce(msg) {
  const a = document.getElementById("announce");
  if (!a) return;
  a.textContent = "";
  setTimeout(() => { a.textContent = msg; }, 60);
}

export function buildTicks(svg, total, done) {
  const n = Math.min(total, 60), c = 100, r1 = 92, r2 = 84;
  svg.replaceChildren();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const ln = document.createElementNS(SVGNS, "line");
    if (i < Math.round((done / total) * n)) ln.setAttribute("class", "on");
    ln.setAttribute("x1", (c + Math.cos(a) * r1).toFixed(1));
    ln.setAttribute("y1", (c + Math.sin(a) * r1).toFixed(1));
    ln.setAttribute("x2", (c + Math.cos(a) * r2).toFixed(1));
    ln.setAttribute("y2", (c + Math.sin(a) * r2).toFixed(1));
    svg.append(ln);
  }
}
export function setRing(el, v, total) {
  el.style.setProperty("--p", ((v / total) * 100).toFixed(3));
  el.dataset.zero = v <= 0 ? "1" : "0";
  const n = el.querySelector("[data-n]");
  if (n) n.textContent = String(Math.round(v));
}
let ringRaf = 0;
export function animateRing(el, from, to, total, dur = 900) {
  cancelAnimationFrame(ringRaf);
  if (fxNow() !== "full") { setRing(el, to, total); return; }
  const t0 = performance.now();
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    setRing(el, from + (to - from) * e, total);
    if (k < 1) ringRaf = requestAnimationFrame(step);
  };
  ringRaf = requestAnimationFrame(step);
}
export function countUp(el, to, dur, delay) {
  if (fxNow() !== "full") { el.textContent = String(to); return; }
  const t0 = performance.now() + delay;
  el.textContent = "0";
  const step = (t) => { const k = Math.max(0, Math.min(1, (t - t0) / dur)); el.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}

export function ringEl({ size, th, mini = false, ticks = false, center = null } = {}) {
  const d = (cls) => { const e = document.createElement("div"); e.className = cls; return e; };
  const r = d(`ring${mini ? " mini" : ""}`);
  if (size) r.style.setProperty("--size", `${size}px`);
  if (th) r.style.setProperty("--th", `${th}px`);
  if (!mini) r.append(d("ring-glow"));
  r.append(d("ring-track"), d("ring-fill"), d("ring-start"), d("ring-cap"));
  if (ticks) { const s = document.createElementNS(SVGNS, "svg"); s.setAttribute("class", "ring-ticks"); s.setAttribute("viewBox", "0 0 200 200"); s.setAttribute("aria-hidden", "true"); r.append(s); }
  if (center) r.append(center);
  return r;
}

let cvs = null, ctx2 = null, parts = [], fxRaf = 0, fxEnd = 0, dpr = 1, last = 0;
export const confettiStats = { lastCount: 0, bursts: 0 };
const palette = () => (root().dataset.theme === "light" ? ["#C2341F", "#D4520F", "#B0236A", "#1D7444", "#A86E00"] : ["#FF6B57", "#FFB547", "#FF6FAE", "#5EE0A8", "#FFC94A"]);
function mk(x, y, vx, vy, life) {
  const cols = palette();
  return { x, y, vx, vy, life, age: 0, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3, shape: ["sq", "ci", "rb"][Math.floor(Math.random() * 3)], c: cols[Math.floor(Math.random() * cols.length)], s: 5 + Math.random() * 6, sway: Math.random() * 6.28 };
}
function canvas() {
  if (!cvs) { cvs = document.getElementById("fxc"); ctx2 = cvs.getContext("2d"); }
  return cvs;
}
function fxSize() { const c = canvas(); dpr = Math.min(2, globalThis.devicePixelRatio || 1); c.width = innerWidth * dpr; c.height = innerHeight * dpr; }
function fxStart(dur) {
  fxSize(); canvas().hidden = false;
  fxEnd = Math.max(fxEnd, performance.now() + dur);
  if (!fxRaf) { last = performance.now(); fxRaf = requestAnimationFrame(tick); }
}
export function burstFrom(el, n = 40) {
  if (fxNow() !== "full" || !el) return;
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const cnt = Math.min(n, 40);
  for (let i = 0; i < cnt; i++) { const a = Math.random() * Math.PI * 2, sp = 3 + Math.random() * 6; parts.push(mk(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 4, 900)); }
  confettiStats.lastCount = cnt; confettiStats.bursts++;
  fxStart(900);
}
export function rain(n = 120, dur = 1600) {
  if (fxNow() !== "full") return;
  const w = innerWidth, cnt = Math.min(n, 120);
  for (let i = 0; i < cnt; i++) parts.push(mk(Math.random() * w, -20 - Math.random() * 220, (Math.random() - 0.5) * 2.4, 4 + Math.random() * 5, dur));
  confettiStats.lastCount = cnt; confettiStats.bursts++;
  fxStart(dur);
}
function tick(t) {
  const dt = Math.min(40, t - last) / 16.67; last = t;
  ctx2.setTransform(dpr, 0, 0, dpr, 0, 0); ctx2.clearRect(0, 0, cvs.width, cvs.height);
  parts = parts.filter((p) => (p.age += dt * 16.67) < p.life);
  for (const p of parts) {
    p.vy += 0.18 * dt; p.vx *= 0.99; p.sway += 0.1 * dt; p.x += (p.vx + Math.sin(p.sway) * 0.6) * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    const k = p.age / p.life; ctx2.globalAlpha = k > 0.65 ? 1 - (k - 0.65) / 0.35 : 1;
    ctx2.save(); ctx2.translate(p.x, p.y); ctx2.rotate(p.rot); ctx2.fillStyle = p.c;
    if (p.shape === "sq") ctx2.fillRect(-p.s / 2, -p.s / 2, p.s, p.s);
    else if (p.shape === "ci") { ctx2.beginPath(); ctx2.arc(0, 0, p.s / 2, 0, 6.283); ctx2.fill(); }
    else ctx2.fillRect(-p.s, -p.s / 5, p.s * 2, p.s / 2.5);
    ctx2.restore();
  }
  ctx2.globalAlpha = 1;
  if (parts.length && t < fxEnd + 200) fxRaf = requestAnimationFrame(tick); else fxStop();
}
export function fxStop() {
  cancelAnimationFrame(fxRaf); fxRaf = 0; parts = [];
  if (cvs) { ctx2.setTransform(1, 0, 0, 1, 0, 0); ctx2.clearRect(0, 0, cvs.width, cvs.height); cvs.hidden = true; }
  const l = document.getElementById("fxl");
  if (l) l.replaceChildren();
}
document.addEventListener("visibilitychange", () => { if (document.hidden) fxStop(); });

export function sparkle(el) {
  if (fxNow() !== "full" || !el) return;
  const r = el.getBoundingClientRect(), L = document.getElementById("fxl");
  for (let i = 0; i < 6; i++) {
    const s = document.createElement("span"); s.className = "spark";
    const a = (i / 6) * Math.PI * 2 + Math.random() * 0.5, d = 22 + Math.random() * 14;
    s.style.left = `${r.left + r.width / 2}px`; s.style.top = `${r.top + r.height / 2}px`;
    s.style.setProperty("--dx", `${Math.cos(a) * d}px`); s.style.setProperty("--dy", `${Math.sin(a) * d}px`);
    const svg = document.createElementNS(SVGNS, "svg"); svg.setAttribute("viewBox", "0 0 24 24");
    const u = document.createElementNS(SVGNS, "use"); u.setAttribute("href", "#star4"); svg.append(u); s.append(svg);
    L.append(s);
    s.addEventListener("animationend", () => s.remove());
  }
}
export const star = (cls = "") => { const svg = document.createElementNS(SVGNS, "svg"); svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("class", cls); svg.setAttribute("aria-hidden", "true"); const u = document.createElementNS(SVGNS, "use"); u.setAttribute("href", "#star4"); svg.append(u); return svg; };
export const flameSvg = () => {
  const svg = document.createElementNS(SVGNS, "svg"); svg.setAttribute("viewBox", "0 0 34 40"); svg.setAttribute("class", "fl"); svg.setAttribute("aria-hidden", "true");
  for (const [cls, d] of [["o", "M17 1c2 6 9 10 11 17 3 10-3 21-11 21S3 31 5 22c1-5 4-7 5-11 2 3 2 6 4 7 0-6 1-12 3-17z"], ["in", "M17 21c1 3 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 3-6 1 1 1 2 2 2 0-2 0-4 0-6z"]]) {
    const p = document.createElementNS(SVGNS, "path"); p.setAttribute("class", cls); p.setAttribute("d", d); svg.append(p);
  }
  return svg;
};
export const markSvg = () => { const svg = document.createElementNS(SVGNS, "svg"); svg.setAttribute("aria-hidden", "true"); const u = document.createElementNS(SVGNS, "use"); u.setAttribute("href", "#mark"); svg.append(u); return svg; };
