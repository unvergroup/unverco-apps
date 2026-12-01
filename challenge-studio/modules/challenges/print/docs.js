export const POSTER_SIZE = Object.freeze({ letter: Object.freeze({ w: 1700, h: 2200 }), a4: Object.freeze({ w: 1654, h: 2339 }) });
export const CERT_SIZE = Object.freeze({ w: 1600, h: 1131 });
export const CERT_NAME_MAX = 40;

const INK = "#1A1016", MUTED = "#5E4E56", FAINT = "#8F8189", LINE = "#C9BFC3";
const CORAL = "#FF4D6D", CORAL_D = "#D6304F", AMBER = "#FFC94A", DISC = "#2A1220", CREAM = "#FFF3EC";
const TINT = { done: CORAL, partial: "#FFE0E6", rest: "#FFEFD2" };
const DISPLAY = (px) => `700 ${px}px "Bricolage Grotesque", Inter, sans-serif`;
const BODY = (px, w = 600) => `${w} ${px}px Inter, sans-serif`;

export function fitText(measure, text, fontOf, px, minPx, maxW) {
  let s = px;
  while (s > minPx && measure(text, fontOf(s)) > maxW) s -= 4;
  const cps = [...String(text)];
  if (measure(cps.join(""), fontOf(s)) <= maxW) return { text: cps.join(""), font: fontOf(s) };
  while (cps.length > 1 && measure(`${cps.join("")}…`, fontOf(s)) > maxW) cps.pop();
  return { text: `${cps.join("").trimEnd()}…`, font: fontOf(s) };
}

export function brandMarkOps(ops, cx, cy, r, saver) {
  ops.push({ t: "circle", tag: "brand-mark-ring", x: cx, y: cy, r: r * 0.78, color: saver ? INK : CORAL, fill: false, lw: Math.max(4, Math.round(r * 0.36)) });
  const k = r * 0.46, star = [[0, -1], [0.16, -0.16], [1, 0], [0.16, 0.16], [0, 1], [-0.16, 0.16], [-1, 0], [-0.16, -0.16]].map(([a, b]) => [Math.round(cx + a * k), Math.round(cy + b * k)]);
  ops.push({ t: "poly", tag: "brand-mark-star", points: star, color: saver ? INK : AMBER });
}

export function titleLines(measure, text, maxW, big = 104, small = 72) {
  const one = fitText(measure, text, DISPLAY, big, small, maxW);
  if (one.text === text) return [one];
  const font = DISPLAY(small), words = String(text).split(/\s+/).filter(Boolean);
  let first = "";
  for (const w of words) { const next = first ? `${first} ${w}` : w; if (measure(next, font) > maxW) break; first = next; }
  if (!first) { const cps = [...String(text)]; while (cps.length > 1 && measure(cps.join(""), font) > maxW) cps.pop(); first = cps.join(""); }
  const rest = String(text).slice(first.length).trim();
  return rest ? [{ text: first, font }, fitText(measure, rest, DISPLAY, small, 56, maxW)] : [{ text: first, font }];
}

function cellOps(ops, kind, x, y, s, { cell, mark, day = null, part = "", blank = false, saver = false }) {
  const accent = saver ? INK : CORAL, cx = x + s / 2, cy = y + s / 2;
  const plain = blank || kind === "future" || kind === "missed";
  const fill = !blank && !saver && TINT[kind];
  if (fill) ops.push({ t: "rect", tag: "fill", x, y, w: s, h: s, color: fill });
  const onFill = kind === "done" && fill;
  ops.push({ t: "strokeRect", tag: cell, day, status: blank ? "blank" : kind, x, y, w: s, h: s, color: plain ? (blank ? MUTED : LINE) : kind === "today" ? accent : kind === "done" ? accent : INK, lw: kind === "today" && !blank ? 9 : plain ? 3 : 4 });
  if (day !== null) ops.push({ t: "text", tag: "num", text: String(day), x: x + Math.round(s * 0.09), y: y + Math.round(s * 0.26), font: BODY(Math.round(s * 0.2), 700), color: onFill ? "#FFFFFF" : plain ? (blank ? MUTED : FAINT) : INK });
  if (blank) return;
  if (kind === "missed") ops.push({ t: "hatch", tag: `${mark}-missed`, x, y, w: s, h: s, color: LINE });
  else if (kind === "done") ops.push({ t: "check", tag: `${mark}-done`, x: cx, y: cy + s * 0.04, s: s * 0.42, color: onFill ? "#FFFFFF" : INK });
  else if (kind === "rest") ops.push({ t: "text", tag: `${mark}-rest`, text: "R", x: cx, y: cy + s * 0.2, font: DISPLAY(Math.round(s * 0.55)), color: INK, align: "center" });
  else if (kind === "partial") ops.push({ t: "text", tag: `${mark}-partial`, text: part, x: cx, y: cy + s * 0.14, font: BODY(Math.round(s * 0.3), 700), color: INK, align: "center" });
  else if (kind === "today") ops.push({ t: "circle", tag: `${mark}-today`, x: x + s - Math.round(s * 0.2), y: y + s - Math.round(s * 0.2), r: Math.max(6, Math.round(s * 0.08)), color: accent, fill: true });
}

const kindOf = (st) => (st === "done" || st === "partial" || st === "rest" || st === "today" || st === "missed" ? st : "future");
const gridCols = (n) => (n <= 7 ? 4 : n <= 14 ? 5 : n <= 42 ? 7 : 10);

export function posterDoc(m, paper, measure) {
  const { w: W, h: H } = POSTER_SIZE[paper] ?? POSTER_SIZE.letter;
  const L = m.labels, M = 136, saver = m.ink === "saver", blank = Boolean(m.blank), accent = saver ? INK : CORAL;
  const n = m.grid.length, ops = [];
  const text = (o) => ops.push({ t: "text", ...o });

  brandMarkOps(ops, M + 34, 128, 34, saver);
  text({ tag: "brand", text: L.brand, x: M + 90, y: 150, font: BODY(34, 700), color: saver ? INK : CORAL_D });
  const lines = titleLines(measure, m.name, W - 2 * M), dy = (lines.length - 1) * 84;
  lines.forEach((ln, i) => text({ tag: "title", text: ln.text, x: M, y: 290 + i * 84, font: ln.font, color: INK }));
  text({ text: blank ? L.duration : `${L.duration}  ·  ${L.start}`, x: M, y: 352 + dy, font: BODY(40), color: MUTED });
  if (blank) {
    const sw = measure(L.startBlank, BODY(36, 700)), gw = measure(L.streakBlank, BODY(36, 700));
    text({ text: L.startBlank, x: M, y: 418 + dy, font: BODY(36, 700), color: INK });
    ops.push({ t: "line", tag: "write-line", x1: M + sw + 18, y1: 418 + dy, x2: M + sw + 18 + 360, y2: 418 + dy, color: INK, w: 3 });
    const gx = Math.round(W / 2) + 20;
    text({ text: L.streakBlank, x: gx, y: 418 + dy, font: BODY(36, 700), color: INK });
    ops.push({ t: "line", tag: "write-line", x1: gx + gw + 18, y1: 418 + dy, x2: gx + gw + 18 + 220, y2: 418 + dy, color: INK, w: 3 });
  } else {
    ops.push({ t: "circle", x: M + 14, y: 408 + dy, r: 12, color: accent, fill: true });
    text({ text: L.streak, x: M + 44, y: 418 + dy, font: BODY(40, 700), color: INK });
  }
  ops.push({ t: "line", tag: "bar", x1: M, y1: 462 + dy, x2: W - M, y2: 462 + dy, color: accent, w: 6 });

  const legendItems = blank ? [] : L.legend.map(([kind, label]) => ({ kind, label, w: 52 + 14 + measure(label, BODY(30)) }));
  const legendRows = [];
  for (const it of legendItems) { const row = legendRows[legendRows.length - 1]; if (row && row.w + 44 + it.w <= W - 2 * M) { row.items.push(it); row.w += 44 + it.w; } else legendRows.push({ items: [it], w: it.w }); }
  const legendTop = H - 300 - Math.max(0, legendRows.length - 1) * 70;

  const gap = 14, cols = gridCols(n), rows = Math.ceil(n / cols), bottom = legendTop - 40, cap = n <= 14 ? 300 : 190;
  const cellFor = (k) => {
    const top = 490 + dy + (k ? 30 + k * 52 : 0);
    return { top, cell: Math.max(0, Math.min(Math.floor((W - 2 * M - (cols - 1) * gap) / cols), Math.floor((bottom - top - (rows - 1) * gap) / rows), cap)) };
  };
  let k = Math.min(m.tasks.length, 6);
  while (k > 0 && cellFor(k).cell < 120) k -= 1;
  const { top, cell } = cellFor(k);
  for (let i = 0; i < k; i += 1) {
    const ty = 520 + dy + i * 52;
    ops.push({ t: "strokeRect", tag: "task-box", x: M, y: ty - 26, w: 28, h: 28, color: INK, lw: 3 });
    const f = fitText(measure, m.tasks[i], BODY, 34, 24, W - 2 * M - 60);
    text({ tag: "task", text: f.text, x: M + 50, y: ty, font: f.font, color: INK });
  }

  const ox = Math.round((W - (cols * cell + (cols - 1) * gap)) / 2);
  const oy = top + Math.max(0, Math.round((bottom - top - (rows * cell + (rows - 1) * gap)) / 2));
  m.grid.forEach((g, i) => {
    const x = ox + (i % cols) * (cell + gap), y = oy + Math.floor(i / cols) * (cell + gap);
    cellOps(ops, kindOf(g.status), x, y, cell, { cell: "cell", mark: "mark", day: g.day, part: g.part ?? "", blank, saver });
  });

  if (blank) {
    const f = fitText(measure, L.hintBlank, BODY, 32, 22, W - 2 * M);
    text({ tag: "hint", text: f.text, x: Math.round(W / 2), y: H - 250, font: f.font, color: MUTED, align: "center" });
  } else {
    legendRows.forEach((row, ri) => {
      let lx = Math.round((W - row.w) / 2);
      const ly = legendTop + ri * 70;
      for (const it of row.items) {
        cellOps(ops, it.kind, lx, ly, 52, { cell: "legend", mark: "legend-mark", part: it.kind === "partial" ? "½" : "", saver });
        text({ tag: "legend-text", text: it.label, x: lx + 52 + 14, y: ly + 38, font: BODY(30), color: INK });
        lx += it.w + 44;
      }
    });
  }
  text({ text: L.tagline, x: Math.round(W / 2), y: H - 160, font: DISPLAY(60), color: INK, align: "center" });
  text({ text: L.footer, x: Math.round(W / 2), y: H - 100, font: BODY(28), color: MUTED, align: "center" });
  return { pages: [{ width: W, height: H, ops }] };
}

function badgeOps(ops, cx, cy, r, number, daysLabel) {
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI) / 8, long = i % 2 === 0, tip = r * (long ? 1.3 : 1.16), spread = long ? 0.1 : 0.12;
    const pt = (rad, ang) => [Math.round(cx + Math.cos(ang) * rad), Math.round(cy + Math.sin(ang) * rad)];
    ops.push({ t: "poly", tag: "ray", points: [pt(r * 0.96, a - spread), pt(tip, a), pt(r * 0.96, a + spread)], color: long ? CORAL : AMBER });
  }
  ops.push({ t: "circle", tag: "badge", x: cx, y: cy, r, color: AMBER, fill: true });
  ops.push({ t: "circle", x: cx, y: cy, r: r * 0.86, color: DISC, fill: true });
  ops.push({ t: "circle", x: cx, y: cy, r: r * 0.93, color: CORAL, fill: false, lw: 6 });
  const sc = r * 0.2, sx = cx, sy = cy - r * 0.46;
  const star = [[0, -1], [0.14, -0.14], [1, 0], [0.14, 0.14], [0, 1], [-0.14, 0.14], [-1, 0], [-0.14, -0.14]].map(([a, b]) => [Math.round(sx + a * sc), Math.round(sy + b * sc)]);
  ops.push({ t: "poly", tag: "star", points: star, color: CREAM });
  ops.push({ t: "text", tag: "badge-number", text: String(number), x: cx, y: Math.round(cy + r * 0.3), font: DISPLAY(Math.round(r * 0.62)), color: CREAM, align: "center" });
  ops.push({ t: "text", text: String(daysLabel).toUpperCase(), x: cx, y: Math.round(cy + r * 0.58), font: BODY(Math.round(r * 0.17), 700), color: AMBER, align: "center" });
}

export function certificateDoc(m, measure) {
  const { w: W, h: H } = CERT_SIZE, L = m.labels, cx = W / 2, ops = [];
  const text = (o) => ops.push({ t: "text", align: "center", x: cx, ...o });
  const name = [...String(m.name ?? "")].slice(0, CERT_NAME_MAX).join("").trim();
  ops.push({ t: "strokeRect", x: 36, y: 36, w: W - 72, h: H - 72, color: CORAL, lw: 8 });
  ops.push({ t: "strokeRect", x: 62, y: 62, w: W - 124, h: H - 124, color: AMBER, lw: 3 });
  const bw = measure(L.brand, BODY(30, 700)), bx = Math.round(cx - (bw + 66) / 2);
  brandMarkOps(ops, bx + 24, 122, 26, false);
  text({ tag: "brand", text: L.brand, x: bx + 66, align: "left", y: 132, font: BODY(30, 700), color: CORAL_D });
  const head = fitText(measure, L.heading, DISPLAY, 80, 48, W - 300);
  text({ tag: "heading", text: head.text, y: 225, font: head.font, color: INK });
  text({ text: L.awarded, y: 300, font: BODY(34), color: MUTED });
  if (name) {
    const f = fitText(measure, name, DISPLAY, 88, 44, W - 400);
    text({ tag: "name", text: f.text, y: 395, font: f.font, color: INK });
    ops.push({ t: "line", x1: 300, y1: 420, x2: W - 300, y2: 420, color: AMBER, w: 3 });
  } else ops.push({ t: "line", tag: "write-line", x1: 300, y1: 410, x2: W - 300, y2: 410, color: INK, w: 3 });
  text({ text: L.completed, y: 480, font: BODY(34), color: MUTED });
  const ch = fitText(measure, m.challenge, DISPLAY, 66, 36, W - 300);
  text({ tag: "challenge", text: ch.text, y: 558, font: ch.font, color: INK });
  text({ text: L.daysOf, y: 622, font: BODY(44, 700), color: CORAL_D });
  text({ text: L.range, y: 676, font: BODY(34), color: MUTED });
  badgeOps(ops, cx, 880, 112, L.number, L.days);
  text({ text: L.footer, y: 1058, font: BODY(26), color: MUTED });
  return { pages: [{ width: W, height: H, ops }] };
}
