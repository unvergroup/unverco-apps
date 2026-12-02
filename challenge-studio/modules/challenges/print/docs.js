import { LOGO } from "./logo-path.js";

export const POSTER_SIZE = Object.freeze({ letter: Object.freeze({ w: 1700, h: 2200 }), a4: Object.freeze({ w: 1654, h: 2339 }) });
export const CERT_SIZE = Object.freeze({ w: 1600, h: 1131 });
export const CERT_NAME_MAX = 40;

const INK = "#1A1016", MUTED = "#5E4E56", FAINT = "#8F8189", LINE = "#C9BFC3";
const CORAL = "#FF4D6D", CORAL_D = "#D6304F", AMBER = "#FFC94A", DISC = "#2A1220", CREAM = "#FFF3EC";
const TINT = { done: CORAL, partial: "#FFE0E6", rest: "#FFEFD2" };
const BRIC_OK = /^[\u0000-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]*$/u;
export const CJK_FONTS = '"PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei"';
export const SANS_STACK = `Inter, ${CJK_FONTS}, sans-serif`;
export const DISPLAY_STACK = `"Bricolage Grotesque", ${SANS_STACK}`;
export const displayFamily = (...texts) => (texts.every((s) => BRIC_OK.test(String(s))) ? DISPLAY_STACK : SANS_STACK);
const DISPLAY = (px, fam = displayFamily()) => `700 ${px}px ${fam}`;
const BODY = (px, w = 600) => `${w} ${px}px ${SANS_STACK}`;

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
  const fam = displayFamily(text), disp = (px) => DISPLAY(px, fam);
  const one = fitText(measure, text, disp, big, small, maxW);
  if (one.text === text) return [one];
  const font = disp(small), words = String(text).split(/\s+/).filter(Boolean);
  let first = "";
  for (const w of words) { const next = first ? `${first} ${w}` : w; if (measure(next, font) > maxW) break; first = next; }
  if (!first) { const cps = [...String(text)]; while (cps.length > 1 && measure(cps.join(""), font) > maxW) cps.pop(); first = cps.join(""); }
  const rest = String(text).slice(first.length).trim();
  return rest ? [{ text: first, font }, fitText(measure, rest, disp, small, 56, maxW)] : [{ text: first, font }];
}

function cellOps(ops, kind, x, y, s, { cell, mark, day = null, part = "", blank = false, saver = false, restMark = "R" }) {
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
  else if (kind === "rest") ops.push({ t: "text", tag: `${mark}-rest`, text: restMark, x: cx, y: cy + s * 0.2, font: DISPLAY(Math.round(s * 0.55)), color: INK, align: "center" });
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
    cellOps(ops, kindOf(g.status), x, y, cell, { cell: "cell", mark: "mark", day: g.day, part: g.part ?? "", blank, saver, restMark: L.restMark || "R" });
  });

  if (blank) {
    const f = fitText(measure, L.hintBlank, BODY, 32, 22, W - 2 * M);
    text({ tag: "hint", text: f.text, x: Math.round(W / 2), y: H - 250, font: f.font, color: MUTED, align: "center" });
  } else {
    legendRows.forEach((row, ri) => {
      let lx = Math.round((W - row.w) / 2);
      const ly = legendTop + ri * 70;
      for (const it of row.items) {
        cellOps(ops, it.kind, lx, ly, 52, { cell: "legend", mark: "legend-mark", part: it.kind === "partial" ? "½" : "", saver, restMark: L.restMark || "R" });
        text({ tag: "legend-text", text: it.label, x: lx + 52 + 14, y: ly + 38, font: BODY(30), color: INK });
        lx += it.w + 44;
      }
    });
  }
  text({ text: L.tagline, x: Math.round(W / 2), y: H - 160, font: DISPLAY(60, displayFamily(L.tagline)), color: INK, align: "center" });
  text({ text: L.footer, x: Math.round(W / 2), y: H - 100, font: BODY(28), color: MUTED, align: "center" });
  return { pages: [{ width: W, height: H, ops }] };
}

const C = Object.freeze({
  paper: "#FBF7EC", paperEdge: "#F4ECD8", ink: "#24180C", muted: "#5B4A36", goldText: "#7A520F",
  navy: "#0A1030", navyDeep: "#050A1E", sealInk: "#3A2205", guill: "#C9A65A",
  sInk: "#1A1016", sMuted: "#5E4E56",
});
const FOIL = [[0, "#9A6214"], [0.16, "#D9A43F"], [0.3, "#FFF0B8"], [0.42, "#E6B548"], [0.58, "#A8701A"], [0.74, "#F1CB6C"], [0.88, "#C99536"], [1, "#8A5A12"]];
const FOIL_LIGHT = [[0, "#C99536"], [0.28, "#F3D27A"], [0.5, "#FFF0B8"], [0.72, "#E6B548"], [1, "#C99536"]];
const LOGO_GOLD_LIGHTBG = [[0, "#A8731E"], [0.22, "#B6801D"], [0.34, "#8A5A12"], [0.44, "#B6801D"], [0.56, "#6E4708"], [0.74, "#B07A1E"], [0.88, "#8A5A12"], [1, "#5E3C06"]];
const SHEEN = [[0, "rgba(255,250,230,0)"], [0.44, "rgba(255,250,230,0)"], [0.5, "rgba(255,252,240,0.6)"], [0.56, "rgba(255,250,230,0)"], [1, "rgba(255,250,230,0)"]];

const CBODY = (px, w = 400) => `${w} ${px}px ${SANS_STACK}`;

const f1 = (n) => Math.round(n * 10) / 10;
const rectD = (x, y, w, h) => `M${f1(x)} ${f1(y)}H${f1(x + w)}V${f1(y + h)}H${f1(x)}Z`;
const circleD = (cx, cy, r) => `M${f1(cx + r)} ${f1(cy)}A${f1(r)} ${f1(r)} 0 1 0 ${f1(cx - r)} ${f1(cy)}A${f1(r)} ${f1(r)} 0 1 0 ${f1(cx + r)} ${f1(cy)}Z`;
const polyD = (pts) => `M${pts.map(([x, y]) => `${f1(x)} ${f1(y)}`).join("L")}Z`;
const diamondD = (cx, cy, s) => polyD([[cx, cy - s], [cx + s, cy], [cx, cy + s], [cx - s, cy]]);
const chamferD = (x, y, w, h, k) => polyD([[x + k, y], [x + w - k, y], [x + w, y + k], [x + w, y + h - k], [x + w - k, y + h], [x + k, y + h], [x, y + h - k], [x, y + k]]);
const lin = (x0, y0, x1, y1, stops) => ({ lin: [x0, y0, x1, y1], stops });
const rad = (x0, y0, r0, x1, y1, r1, stops) => ({ rad: [x0, y0, r0, x1, y1, r1], stops });

function fitC(measure, text, fontOf, px, minPx, maxW, tracking = 0) {
  const width = (t, s) => (tracking ? [...t].reduce((a, ch) => a + measure(ch, fontOf(s)), 0) + tracking * s * ([...t].length - 1) : measure(t, fontOf(s)));
  let s = px;
  while (s > minPx && width(text, s) > maxW) s -= 2;
  const cps = [...String(text)];
  if (width(cps.join(""), s) <= maxW) return { text: cps.join(""), font: fontOf(s), px: s };
  while (cps.length > 1 && width(`${cps.join("")}…`, s) > maxW) cps.pop();
  return { text: `${cps.join("").trimEnd()}…`, font: fontOf(s), px: s };
}

function guillocheBandD(x0, y0, x1, y1, A, lambda) {
  const out = [];
  const side = (ax, ay, bx, by) => {
    const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, nx = -uy, ny = ux;
    for (const [ph, amp, k] of [[0, A, 1], [Math.PI, A, 1], [Math.PI / 2, A * 0.55, 2]]) {
      const pts = [];
      for (let s = 0; s <= len; s += 3) { const o = amp * Math.sin((2 * Math.PI * s * k) / lambda + ph); pts.push(`${f1(ax + ux * s + nx * o)} ${f1(ay + uy * s + ny * o)}`); }
      out.push(`M${pts.join("L")}`);
    }
  };
  side(x0, y0, x1, y0); side(x1, y0, x1, y1); side(x1, y1, x0, y1); side(x0, y1, x0, y0);
  return out.join("");
}

function rosetteD(cx, cy, R, a, k, copies) {
  const out = [];
  for (let c = 0; c < copies; c += 1) {
    const rot = (c * 2 * Math.PI) / (copies * k), pts = [];
    for (let i = 0; i <= 720; i += 1) { const t = (i / 720) * 2 * Math.PI, r = R + a * Math.sin(k * t); pts.push(`${f1(cx + r * Math.cos(t + rot))} ${f1(cy + r * Math.sin(t + rot))}`); }
    out.push(`M${pts.join("L")}Z`);
  }
  return out.join("");
}

const CORNER = {
  strokes: [
    "M0 38A38 38 0 0 0 38 0", "M0 48A48 48 0 0 0 48 0",
    "M27 27L40 40",
    "M54 18C86 18 100 32 132 28C154 25 164 16 180 18",
    "M18 54C18 86 32 100 28 132C25 154 16 164 18 180",
  ],
  fills: [
    diamondD(20, 20, 8),
    "M40 40Q76 46 94 94Q46 76 40 40Z",
    "M107 27.6Q117 42 138 41Q126 30 107 27.6Z", "M27.6 107Q42 117 41 138Q30 126 27.6 107Z",
    "M82.6 21.8Q92 7 110 7Q97 17 82.6 21.8Z", "M21.8 82.6Q7 92 7 110Q17 97 21.8 82.6Z",
    circleD(184, 18, 3.2), circleD(18, 184, 3.2),
  ],
};

function cornerOps(ops, x, y, sx, sy, saver) {
  const sub = [];
  const gold = saver ? C.sInk : lin(0, 0, 190, 190, FOIL);
  for (const d of CORNER.strokes) sub.push({ t: "path", d, stroke: saver ? C.sInk : C.goldText, lw: 1.6 });
  for (const d of CORNER.fills) sub.push(saver ? { t: "path", d, stroke: C.sInk, lw: 1.4 } : { t: "path", d, fill: gold });
  ops.push({ t: "group", tag: "corner", transform: { x, y, sx, sy }, ops: sub });
}

function logoOps(ops, cx, cy, width, saver, stops = LOGO.gold) {
  const s = width / LOGO.width, h = LOGO.height * s, [, by0, , by1] = LOGO.bbox;
  ops.push({ t: "group", tag: "logo", transform: { x: cx - width / 2, y: cy - h / 2, sx: s, sy: s }, ops: [
    { t: "path", d: LOGO.d, rule: LOGO.rule, fill: saver ? C.sInk : lin(0, by0, 0, by1, stops) },
  ] });
}

function headerOps(ops, cx, cy, width, W) {
  const h = LOGO.height * (width / LOGO.width), x0 = cx - width / 2, x1 = cx + width / 2, gap = 26, rx0 = 250, rx1 = W - 250;
  for (const [a, b] of [[rx0, x0 - gap], [x1 + gap, rx1]]) ops.push({ t: "path", tag: "header-rule", d: `M${a} ${cy}H${b}`, stroke: lin(a, 0, b, 0, FOIL), lw: 1.5 });
  for (const px of [rx0 - 8, rx1 + 8, x0 - gap + 8, x1 + gap - 8]) ops.push({ t: "path", d: diamondD(px, cy, 5), fill: C.goldText });
  logoOps(ops, cx, cy, width, false, LOGO_GOLD_LIGHTBG);
  return h;
}

function plaqueOps(ops, cx, cy, w, h, W) {
  const x = cx - w / 2, y = cy - h / 2, rx0 = 250, rx1 = W - 250;
  for (const [a, b] of [[rx0, x - 18], [x + w + 18, rx1]]) ops.push({ t: "path", tag: "header-rule", d: `M${a} ${cy}H${b}`, stroke: C.sInk, lw: 1.5 });
  for (const px of [rx0 - 8, rx1 + 8, x - 10, x + w + 10]) ops.push({ t: "path", d: diamondD(px, cy, 5), fill: C.sInk });
  ops.push({ t: "path", tag: "plaque", d: chamferD(x, y, w, h, 16), stroke: C.sInk, lw: 1.5 });
}

function sealOps(ops, measure, { cx, cy, R, rot, ring, approved, number, days, lang, saver }) {
  const sub = [], dark = saver ? C.sInk : C.sealInk;
  const tw = R * 0.42, tl = R * 1.42, notch = R * 0.22;
  for (const a of [0.36, -0.30]) {
    const tail = polyD([[-tw / 2, 0], [tw / 2, 0], [tw / 2, tl], [0, tl - notch], [-tw / 2, tl]]);
    const t = [{ t: "path", d: tail, fill: saver ? "#FFFFFF" : lin(-tw / 2, 0, tw / 2, tl, FOIL), stroke: saver ? C.sInk : "#7A4E0E", lw: saver ? 1.6 : 1 }];
    for (const k of [-1, 1]) t.push({ t: "path", d: `M${f1(k * (tw / 2 - 7))} ${f1(R * 0.9)}V${f1(tl - (saver ? notch * 0.35 : notch * 0.3) - 6)}`, stroke: saver ? C.sInk : "rgba(255,244,205,0.85)", lw: saver ? 1 : 1.3 });
    if (!saver) t.push({ t: "grain", d: tail, alpha: 0.22, seed: 7 });
    sub.push({ t: "group", tag: "ribbon", transform: { x: 0, y: 0, rot: a }, ops: t });
  }
  const teeth = 60, pts = [];
  for (let i = 0; i < teeth * 2; i += 1) { const ang = (i * Math.PI) / teeth, r = i % 2 ? R * 0.935 : R; pts.push([r * Math.cos(ang), r * Math.sin(ang)]); }
  const rosette = polyD(pts);
  sub.push(saver ? { t: "path", tag: "seal", d: rosette, fill: "#FFFFFF", stroke: C.sInk, lw: 2 } : { t: "path", tag: "seal", d: rosette, fill: lin(-R, -R, R, R, FOIL), stroke: "#8A5A12", lw: 0.8 });
  const band = `${circleD(0, 0, R * 0.88)}${circleD(0, 0, R * 0.57)}`;
  if (!saver) sub.push({ t: "path", d: band, rule: "evenodd", fill: rad(-R * 0.3, -R * 0.4, 4, 0, 0, R * 0.9, FOIL_LIGHT) });
  for (const [r, lw] of [[R * 0.88, 1.6], [R * 0.57, 1.6], [R * 0.545, 0.8]]) sub.push({ t: "path", d: circleD(0, 0, r), stroke: saver ? C.sInk : "#7A4E0E", lw });
  if (!saver) sub.push({ t: "path", d: circleD(0, 0, R * 0.545), fill: rad(-R * 0.18, -R * 0.25, 2, 0, 0, R * 0.6, [[0, "#FFF3C4"], [0.55, "#F1CB6C"], [1, "#D9A43F"]]) });
  if (!saver) {
    sub.push({ t: "grain", d: rosette, alpha: 0.2, seed: 3 });
    sub.push({ t: "group", clip: rosette, ops: [{ t: "path", d: rectD(-R, -R, 2 * R, 2 * R), fill: lin(-R * 0.9, -R, R * 0.7, R, SHEEN) }] });
  }
  const rTop = R * 0.68, rBot = R * 0.8, spanTop = 2 * (Math.PI / 2 - Math.asin(0.2 / 0.68)), spanBot = 2 * (Math.PI / 2 - Math.asin(0.24 / 0.69));
  const ringFit = (str, maxLen, stars) => {
    let px = Math.round(R * 0.115);
    const w = (q) => [...str].reduce((a, ch) => a + measure(ch, CBODY(q, 700)), 0) + 0.1 * q * ([...str].length - 1) + (stars ? 2 * q * 1.6 : 0);
    while (px > Math.round(R * 0.085) && w(px) > maxLen) px -= 0.5;
    return px;
  };
  const top = String(ring.top).toLocaleUpperCase("en"),
    bot = String(ring.bottom).toLocaleUpperCase(lang);
  const pxT = ringFit(top, rTop * spanTop, false), pxB = ringFit(bot, R * 0.745 * spanBot, true), ringPx = Math.min(pxT, pxB);
  sub.push({ t: "textOnArc", tag: "seal-ring-top", text: top, cx: 0, cy: 0, r: rTop, center: -Math.PI / 2, side: "top", font: CBODY(ringPx, 700), px: ringPx, tracking: 0.1, color: dark });
  sub.push({ t: "textOnArc", tag: "seal-ring-bottom", text: bot, cx: 0, cy: 0, r: rBot, center: Math.PI / 2, side: "bottom", font: CBODY(ringPx, 700), px: ringPx, tracking: 0.1, ends: "star", color: dark });
  const nf = fitC(measure, String(number), (s) => `700 ${s}px ${DISPLAY_STACK}`, Math.round(R * 0.36), Math.round(R * 0.2), R * 0.8);
  sub.push({ t: "text", tag: "seal-number", text: nf.text, x: 0, y: -R * 0.215, font: nf.font, color: dark, align: "center" });
  const df = fitC(measure, String(days).toLocaleUpperCase(lang), (s) => CBODY(s, 700), Math.round(R * 0.12), 10, R * 0.8, 0.16);
  sub.push({ t: "trackedText", tag: "seal-days", text: df.text, x: 0, y: R * 0.39, font: df.font, px: df.px, tracking: 0.16, color: dark, align: "center" });
  const bh = R * 0.3, bx = R * 0.9, fy = R * 0.07;
  for (const k of [-1, 1]) {
    const end = polyD([[k * R * 0.8, -bh / 2 + fy], [k * R * 1.2, -bh / 2 + fy], [k * R * 1.08, fy], [k * R * 1.2, bh / 2 + fy], [k * R * 0.8, bh / 2 + fy]]);
    sub.push(saver ? { t: "path", d: end, fill: "#FFFFFF", stroke: C.sInk, lw: 1.4 } : { t: "path", d: end, fill: C.navyDeep, stroke: lin(-R, 0, R, 0, FOIL), lw: 1.2 });
    const fold = polyD([[k * bx, bh / 2], [k * R * 0.8, bh / 2 + fy], [k * R * 0.8, bh / 2]]);
    sub.push(saver ? { t: "path", d: fold, stroke: C.sInk, lw: 1 } : { t: "path", d: fold, fill: "#000000" });
  }
  const bandD = rectD(-bx, -bh / 2, bx * 2, bh);
  sub.push(saver ? { t: "path", tag: "approved-band", d: bandD, fill: "#FFFFFF", stroke: C.sInk, lw: 2 } : { t: "path", tag: "approved-band", d: bandD, fill: lin(0, -bh / 2, 0, bh / 2, [[0, "#16204A"], [1, C.navy]]), stroke: lin(-bx, 0, bx, 0, FOIL), lw: 2.2 });
  if (!saver) sub.push({ t: "path", d: rectD(-bx + 5, -bh / 2 + 5, bx * 2 - 10, bh - 10), stroke: "rgba(241,203,108,0.55)", lw: 0.8 });
  const af = fitC(measure, String(approved).toLocaleUpperCase(lang), (s) => `700 ${s}px ${DISPLAY_STACK}`, Math.round(R * 0.22), 14, bx * 2 - 26, 0.06);
  sub.push({ t: "trackedText", tag: "seal-approved", text: af.text, x: 0, y: af.px * 0.36, font: af.font, px: af.px, tracking: 0.06, color: saver ? C.sInk : lin(0, -af.px * 0.5, 0, af.px * 0.4, [[0, "#FFF6CF"], [0.5, "#F1CB6C"], [1, "#E6B548"]]), align: "center" });
  ops.push({ t: "group", tag: "seal-group", transform: { x: cx, y: cy, rot }, ops: sub });
}

export function certificateDoc(m, measure) {
  const { w: W, h: H } = CERT_SIZE, L = m.labels, cx = W / 2, saver = m.ink === "saver", ops = [];
  const ink = saver ? C.sInk : C.ink, muted = saver ? C.sMuted : C.muted, accent = saver ? C.sInk : C.goldText;
  const text = (o) => ops.push({ t: "text", align: "center", x: cx, ...o });
  const name = [...String(m.name ?? "")].slice(0, CERT_NAME_MAX).join("").trim();

  if (!saver) {
    ops.push({ t: "path", tag: "paper", d: rectD(0, 0, W, H), fill: rad(cx, H * 0.45, 80, cx, H / 2, W * 0.62, [[0, C.paper], [1, C.paperEdge]]) });
    ops.push({ t: "grain", tag: "paper-grain", d: rectD(0, 0, W, H), alpha: 0.05, seed: 11 });
    ops.push({ t: "path", tag: "watermark", d: rosetteD(cx, 520, 250, 26, 18, 3), stroke: "rgba(201,166,90,0.16)", lw: 0.9 });
  }
  const o = 28, ow = 12, gi = 66;
  if (!saver) {
    ops.push({ t: "path", tag: "frame-outer", d: rectD(o, o, W - 2 * o, H - 2 * o) + rectD(o + ow, o + ow, W - 2 * (o + ow), H - 2 * (o + ow)), rule: "evenodd", fill: lin(0, 0, W, H, FOIL.concat()) });
    ops.push({ t: "grain", d: rectD(o, o, W - 2 * o, H - 2 * o) + rectD(o + ow, o + ow, W - 2 * (o + ow), H - 2 * (o + ow)), alpha: 0.2, seed: 5 });
    ops.push({ t: "group", clip: rectD(o, o, W - 2 * o, H - 2 * o) + rectD(o + ow, o + ow, W - 2 * (o + ow), H - 2 * (o + ow)), ops: [
      { t: "path", d: rectD(0, 0, W, H), fill: lin(W * 0.2, 0, W * 0.5, H, SHEEN) },
    ] });
    const g0 = o + ow + 1, g1 = gi - 1;
    ops.push({ t: "group", tag: "guilloche", clip: rectD(g0, g0, W - 2 * g0, H - 2 * g0) + rectD(g1, g1, W - 2 * g1, H - 2 * g1), ops: [
      { t: "path", d: guillocheBandD((g0 + g1) / 2, (g0 + g1) / 2, W - (g0 + g1) / 2, H - (g0 + g1) / 2, (g1 - g0) / 2 - 1, 22), stroke: C.guill, lw: 0.8 },
    ] });
    ops.push({ t: "path", tag: "frame-inner", d: rectD(gi, gi, W - 2 * gi, H - 2 * gi), stroke: lin(0, H, W, 0, FOIL), lw: 2.2 });
    ops.push({ t: "path", d: rectD(gi + 6, gi + 6, W - 2 * (gi + 6), H - 2 * (gi + 6)), stroke: "rgba(154,98,20,0.45)", lw: 0.8 });
    for (const [x, y] of [[(o + gi) / 2 + 3, (o + gi) / 2 + 3], [W - (o + gi) / 2 - 3, (o + gi) / 2 + 3], [(o + gi) / 2 + 3, H - (o + gi) / 2 - 3], [W - (o + gi) / 2 - 3, H - (o + gi) / 2 - 3]]) {
      ops.push({ t: "path", d: diamondD(x, y, 13), fill: lin(x - 13, y - 13, x + 13, y + 13, FOIL), stroke: "#7A4E0E", lw: 0.8 });
    }
  } else {
    ops.push({ t: "path", tag: "frame-outer", d: rectD(o + 4, o + 4, W - 2 * (o + 4), H - 2 * (o + 4)), stroke: C.sInk, lw: 4 });
    ops.push({ t: "path", tag: "frame-inner", d: rectD(gi, gi, W - 2 * gi, H - 2 * gi), stroke: C.sInk, lw: 1.5 });
  }
  const k = gi + 8;
  cornerOps(ops, k, k, 1, 1, saver); cornerOps(ops, W - k, k, -1, 1, saver);
  cornerOps(ops, k, H - k, 1, -1, saver); cornerOps(ops, W - k, H - k, -1, -1, saver);

  if (saver) { plaqueOps(ops, cx, 154, 292, 140, W); logoOps(ops, cx, 154, 216, true); }
  else headerOps(ops, cx, 150, 280, W);
  ops.push({ t: "meta", tag: "brand", text: L.brand });

  const hf = fitC(measure, L.heading.toLocaleUpperCase(L.lang), (s) => CBODY(s, 700), 40, 26, 1080, 0.22);
  ops.push({ t: "trackedText", tag: "heading", text: hf.text, x: cx, y: 300, font: hf.font, px: hf.px, tracking: 0.22, color: ink, align: "center" });
  ops.push({ t: "path", tag: "divider", d: `M${cx - 150} 332H${cx - 16}M${cx + 16} 332H${cx + 150}`, stroke: saver ? C.sInk : lin(cx - 150, 0, cx + 150, 0, FOIL), lw: 1.5 });
  ops.push({ t: "path", d: diamondD(cx, 332, 6), fill: accent });
  text({ tag: "awarded", text: L.awarded, y: 398, font: CBODY(30), color: muted });
  const fam = displayFamily(name, m.challenge);
  if (name) {
    const f = fitC(measure, name, (s) => `700 ${s}px ${fam}`, 92, 44, 1080);
    text({ tag: "name", text: f.text, y: 502, font: f.font, color: ink });
    ops.push({ t: "path", tag: "name-line", d: `M330 536H${W - 330}`, stroke: saver ? C.sInk : lin(330, 0, W - 330, 0, [[0, "rgba(154,98,20,0)"], [0.12, "#B9791B"], [0.5, "#E6B548"], [0.88, "#B9791B"], [1, "rgba(154,98,20,0)"]]), lw: 2 });
  } else {
    ops.push({ t: "path", tag: "write-line", d: `M360 516H${W - 360}`, stroke: saver ? C.sInk : C.goldText, lw: 2 });
    for (const x of [348, W - 348]) ops.push({ t: "path", d: diamondD(x, 516, 5), fill: accent });
  }
  text({ tag: "completed", text: L.completed, y: 602, font: CBODY(30), color: muted });
  const ch = fitC(measure, m.challenge, (s) => `700 ${s}px ${fam}`, 60, 34, 1000);
  text({ tag: "challenge", text: ch.text, y: 680, font: ch.font, color: ink });
  text({ tag: "daysOf", text: L.daysOf, y: 748, font: CBODY(36, 700), color: accent });
  const rf = fitC(measure, L.range, (s) => CBODY(s), 28, 18, 400);
  ops.push({ t: "text", tag: "range", text: rf.text, x: 400, y: 880, font: rf.font, color: muted, align: "center" });
  ops.push({ t: "path", tag: "range-line", d: "M210 902H590", stroke: saver ? C.sInk : lin(210, 0, 590, 0, [[0, "rgba(154,98,20,0)"], [0.15, "#B9791B"], [0.5, "#E6B548"], [0.85, "#B9791B"], [1, "rgba(154,98,20,0)"]]), lw: 1.6 });
  ops.push({ t: "path", d: diamondD(400, 902, 5), fill: accent });
  text({ tag: "footer", text: L.footer, y: 1030, font: CBODY(21), color: muted });

  sealOps(ops, measure, { cx: 1200, cy: 850, R: 134, rot: -0.1, ring: { top: L.sealTop, bottom: L.sealBottom }, approved: L.approved, number: L.number, days: L.days, lang: L.lang, saver });
  return { pages: [{ width: W, height: H, ops }] };
}
