// Cizgi grafigi (SVG, DOM ile; metin yalniz textContent): kullanicinin aralik bandi + her tahlil icin nokta.
const NS = "http://www.w3.org/2000/svg";
const el = (tag, attrs = {}, text) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
};

// points: [{ value, label, status }]; low / high: sayi ya da null (gosterim biriminde).
// opts: { width, height, valueLabels, topLabel, bottomLabel, ariaLabel, fmt, marks: [{ pos, label }] }  (marks: zaman cizelgesi notlari, dikey isaret)
export function lineChart(points, low, high, opts = {}) {
  const W = Math.max(240, Math.round(opts.width ?? 420));
  // Aralik etiketleri grafigin ust kenarindaki ayri satirlarda (sol kenar), cizim alaninin DISINDA durur: veri noktasi, deger ve not isaretiyle cakismaz.
  const showTop = Number.isFinite(high) && !!opts.topLabel, showBottom = Number.isFinite(low) && !!opts.bottomLabel;
  const headH = (showTop ? 17 : 0) + (showBottom ? 17 : 0);
  const H = (opts.height ?? 170) + headH;
  const fmt = opts.fmt ?? String;
  const padL = 28, padR = 18, padT = (opts.valueLabels ? 28 : 16) + headH, padB = 26;
  const vals = points.map((p) => p.value).filter(Number.isFinite);
  const bounds = [...vals, ...[low, high].filter((n) => Number.isFinite(n))];
  let min = Math.min(...bounds), max = Math.max(...bounds);
  if (!bounds.length) { min = 0; max = 1; }
  if (!(max > min) || max - min < Math.abs(max) * 1e-9) { const bump = Math.max(1, Math.abs(max) * 0.1); max += bump; min -= bump; }
  const pad = (max - min) * 0.18;
  const a = min - pad, b = max + pad;
  const x = (i) => (points.length === 1 ? (padL + W - padR) / 2 : padL + (i * (W - padL - padR)) / (points.length - 1));
  const y = (v) => H - padB - ((v - a) / (b - a)) * (H - padT - padB);
  const xAt = (pos) => (points.length === 1 ? (padL + W - padR) / 2 : padL + (pos * (W - padL - padR)) / (points.length - 1));
  const svg = el("svg", { class: "chart", viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": opts.ariaLabel ?? "" });
  const topY = Number.isFinite(high) ? y(high) : padT - 6;
  const botY = Number.isFinite(low) ? y(low) : H - padB + 4;
  if (Number.isFinite(low) || Number.isFinite(high)) {
    svg.append(el("rect", { class: "band", x: padL, y: topY, width: W - padL - padR, height: Math.max(2, botY - topY), rx: 6 }));
    if (Number.isFinite(high)) {
      svg.append(el("line", { class: "edge", x1: padL, x2: W - padR, y1: topY, y2: topY }));

    }
    if (Number.isFinite(low)) {
      svg.append(el("line", { class: "edge", x1: padL, x2: W - padR, y1: botY, y2: botY }));

    }
  }
  { let ty = 11;
    if (showTop) { svg.append(el("text", { class: "rlabel", x: padL, y: ty, "text-anchor": "start" }, opts.topLabel)); ty += 17; }
    if (showBottom) svg.append(el("text", { class: "rlabel", x: padL, y: ty, "text-anchor": "start" }, opts.bottomLabel)); }
  for (const mk of opts.marks ?? []) {
    const g = el("g", { class: "mark" });
    g.append(el("title", {}, mk.label), el("line", { class: "markline", x1: xAt(mk.pos).toFixed(1), x2: xAt(mk.pos).toFixed(1), y1: padT - 6, y2: H - padB }), el("circle", { class: "markdot", cx: xAt(mk.pos).toFixed(1), cy: padT - 6, r: 4 }));
    svg.append(g);
  }
  svg.append(el("polyline", { class: "line", points: points.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ") }));
  points.forEach((p, i) => {
    const last = i === points.length - 1;
    const cls = last ? (p.status === "in" ? "i" : p.status === "none" ? "" : "o") : "";
    svg.append(el("circle", { class: `dot ${cls}`.trim(), cx: x(i).toFixed(1), cy: y(p.value).toFixed(1), r: last ? 6 : 4 }));
    if (opts.valueLabels) svg.append(el("text", { class: "vlabel", x: x(i).toFixed(1), y: (y(p.value) - 12).toFixed(1), "text-anchor": "middle" }, fmt(p.value)));
    if (points.length <= 8 || i % Math.ceil(points.length / 8) === 0 || last) svg.append(el("text", { x: x(i).toFixed(1), y: H - 6, "text-anchor": "middle" }, p.label));
  });
  return svg;
}

// Konteyner genisligine uyan grafik: boyut degisince yeniden cizilir (metin okunur boyutta kalir).
export function chartHost(build, { minWidth = 240 } = {}) {
  const host = document.createElement("div");
  let w = 0;
  const draw = () => {
    const cw = Math.max(minWidth, host.clientWidth || 0);
    if (Math.abs(cw - w) < 8 && host.firstChild) return;
    w = cw;
    host.replaceChildren(build(cw));
  };
  host.draw = draw;
  // Gozlemci geri cagrisinda DOGRUDAN cizmek WebKit'te "ResizeObserver loop completed with undelivered notifications" hatasi verir: ciziz sonraki karede.
  let queued = false;
  const later = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; draw(); }); };
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(later).observe(host);
  queueMicrotask(draw);
  return host;
}
