import { partsOf } from "../../core/icons.js";
export const CARD_W = 1080, CARD_H = 1920;
export const STYLES = Object.freeze({
  ember: { bg: ["#3A0D1E", "#120A10"], g1: "rgba(255,77,109,.38)", g2: "rgba(255,138,61,.30)", g2x: 1 },
  rose: { bg: ["#4A0F33", "#1C0815"], g1: "rgba(255,111,174,.40)", g2: "rgba(190,120,255,.30)", g2x: 0 },
  night: { bg: ["#1A1638", "#0A0814"], g1: "rgba(255,181,71,.26)", g2: "rgba(110,140,255,.30)", g2x: 1 },
});

export function fit(x, text, maxW) {
  const cps = [...String(text)];
  if (x.measureText(cps.join("")).width <= maxW) return cps.join("");
  while (cps.length > 1 && x.measureText(`${cps.join("")}…`).width > maxW) cps.pop();
  return `${cps.join("").trimEnd()}…`;
}

export function ringGradient(x, cx, cy, a0, frac) {
  if (!x.createConicGradient) { const g = x.createLinearGradient(cx - 300, cy - 300, cx + 300, cy + 300); g.addColorStop(0, "#FF4D6D"); g.addColorStop(1, "#FFC94A"); return g; }
  const g = x.createConicGradient(a0, cx, cy);
  g.addColorStop(0, "#FF4D6D"); g.addColorStop(Math.max(0.001, frac * 0.5), "#FF8A3D"); g.addColorStop(Math.max(0.002, Math.min(frac, 0.999)), "#FFC94A"); g.addColorStop(1, "#FF4D6D");
  return g;
}

export function drawMark(x, px, py, size) {
  const k = size / 512;
  x.save(); x.translate(px, py); x.scale(k, k);
  const bg = x.createLinearGradient(0, 0, 0, 512); bg.addColorStop(0, "#2A1220"); bg.addColorStop(1, "#120A10");
  x.fillStyle = bg; x.beginPath(); if (x.roundRect) x.roundRect(0, 0, 512, 512, 112); else x.rect(0, 0, 512, 512); x.fill();
  x.lineWidth = 56; x.lineCap = "round"; x.strokeStyle = "#3A2430"; x.beginPath(); x.arc(256, 256, 150, 0, Math.PI * 2); x.stroke();
  const a1 = x.createLinearGradient(0, 406, 0, 210); a1.addColorStop(0, "#FF8A3D"); a1.addColorStop(1, "#FFC94A");
  x.strokeStyle = a1; x.stroke(new Path2D("M256 406 A150 150 0 0 1 113.34 209.65"));
  const a2 = x.createLinearGradient(0, 106, 0, 406); a2.addColorStop(0, "#FF4D6D"); a2.addColorStop(1, "#FF8A3D");
  x.strokeStyle = a2; x.stroke(new Path2D("M256 106 A150 150 0 0 1 256 406"));
  x.fillStyle = "#FFF3EC"; x.fill(new Path2D("M256 166 C266 226 286 246 346 256 C286 266 266 286 256 346 C246 286 226 266 166 256 C226 246 246 226 256 166 Z"));
  x.restore();
}

export function drawIcon(x, name, cx, cy, size, color) {
  x.save(); x.translate(cx - size / 2, cy - size / 2); x.scale(size / 24, size / 24);
  x.strokeStyle = color; x.lineWidth = 2; x.lineCap = "round"; x.lineJoin = "round";
  for (const [tag, attrs] of partsOf(name)) if (tag === "path") { const d = attrs.find(([k]) => k === "d"); if (d) x.stroke(new Path2D(d[1])); }
  x.restore();
}

export function cardModel(ctx, c, style) {
  const { t, model } = ctx;
  const s = model.summary(c);
  const rec = model.todayRecord(c);
  const day = Math.max(1, s.dayNumber), total = s.totalDays;
  const n = rec ? c.tasks.filter((x) => rec.doneTaskIds.includes(x.id)).length : 0;
  return { style, day, total, name: c.name, streak: s.streak, completed: s.completed, planned: s.plannedDays, tasksDone: n, tasksTotal: c.tasks.length,
    lang: ctx.i18n?.lang, labels: { day: t("share.day"), of: t("share.ofTotal", { m: total }), dayOfTotal: t("share.dayOfTotal", { n: day, m: total }), streak: s.streak === 0 ? t("today.noStreak") : ctx.tn("streak.days", s.streak), today: ctx.tn("share.tasksToday", c.tasks.length, { n, m: c.tasks.length }), footer: t("share.footer") } };
}

export function cardProgress(m) {
  const total = Math.max(1, m.total), day = Math.max(0, Math.min(m.day, total)), N = Math.min(total, 100);
  return { frac: day / total, on: Math.min(N, Math.round((day / total) * N)), N, day, total };
}

export const PILL_PAD = 120, PILL_GAP = 24, PILL_MAX_W = CARD_W - 120;
export function layoutPills(x, texts, names = ["flame", "check"]) {
  const wid = (size) => { x.font = `700 ${size}px Inter, sans-serif`; return texts.map((t, i) => ({ t, name: names[i], w: x.measureText(t).width + PILL_PAD })); };
  for (let size = 40; size >= 26; size -= 2) {
    const ps = wid(size);
    if (ps.reduce((a, p) => a + p.w, 0) + PILL_GAP * (ps.length - 1) <= PILL_MAX_W) return { size, rows: [ps] };
  }
  const size = 26; x.font = `700 ${size}px Inter, sans-serif`;
  return { size, rows: texts.map((t, i) => [{ t: fit(x, t, PILL_MAX_W - PILL_PAD), name: names[i], w: 0 }]).map(([p]) => [{ ...p, w: x.measureText(p.t).width + PILL_PAD }]) };
}

export async function drawCard(m) {
  try { await document.fonts.load('700 100px "Bricolage Grotesque"'); await document.fonts.load("600 40px Inter"); } catch { }
  const W = CARD_W, H = CARD_H, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const x = cv.getContext("2d"), P = STYLES[m.style] ?? STYLES.ember;
  let g = x.createLinearGradient(0, 0, W * 0.3, H); g.addColorStop(0, P.bg[0]); g.addColorStop(0.7, P.bg[1]); g.addColorStop(1, P.bg[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
  const glow = (cx, cy, r, col) => { const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r); rg.addColorStop(0, col); rg.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = rg; x.fillRect(0, 0, W, H); };
  glow(W / 2, 620, 820, P.g1); glow(P.g2x ? W : 0, H, 900, P.g2);
  const ls = (v) => { if ("letterSpacing" in x) x.letterSpacing = v; };
  drawMark(x, 96, 104, 64);
  x.textAlign = "left"; x.fillStyle = "#E9BD55"; x.font = "700 40px Inter, sans-serif"; ls("8px"); x.fillText("UNVERCO", 184, 150); ls("0px");
  const cx = W / 2, cy = 700, r = 290, lw = 54, frac = cardProgress(m).frac, a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * frac;
  x.lineCap = "round"; x.lineWidth = lw; x.strokeStyle = "rgba(255,255,255,.12)"; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
  if (frac > 0) {
    x.save(); x.shadowColor = "rgba(255,138,61,.6)"; x.shadowBlur = 40;
    x.strokeStyle = ringGradient(x, cx, cy, a0, frac);
    if (frac >= 0.999) x.lineCap = "butt";
    x.beginPath(); x.arc(cx, cy, r, a0, a1); x.stroke(); x.restore();
  }
  x.textAlign = "center"; x.fillStyle = "#B89AA3"; x.font = "700 34px Inter, sans-serif"; ls("10px"); x.fillText(m.labels.day.toLocaleUpperCase(m.lang), cx + 5, cy - 120); ls("0px");
  x.fillStyle = "#FFF3EC"; x.font = '700 250px "Bricolage Grotesque", Inter, sans-serif'; x.fillText(String(m.day), cx, cy + 80);
  x.fillStyle = "#E6CCD2"; x.font = "600 44px Inter, sans-serif"; x.fillText(m.labels.of, cx, cy + 150);
  x.fillStyle = "#FFF3EC"; x.font = '700 120px "Bricolage Grotesque", Inter, sans-serif'; x.fillText(fit(x, m.labels.dayOfTotal, W - 140), cx, 1230);
  x.fillStyle = "#E6CCD2"; x.font = "600 50px Inter, sans-serif"; x.fillText(fit(x, m.name, W - 160), cx, 1310);
  const lay = layoutPills(x, [m.labels.streak, m.labels.today]);
  x.font = `700 ${lay.size}px Inter, sans-serif`;
  lay.rows.forEach((row, ri) => {
    const py = 1380 + ri * 96, ty = py + 56;
    let px = cx - (row.reduce((a, p) => a + p.w, 0) + 24 * (row.length - 1)) / 2;
    for (const p of row) {
      x.fillStyle = "rgba(255,255,255,.10)"; x.beginPath(); if (x.roundRect) x.roundRect(px, py, p.w, 84, 42); else x.rect(px, py, p.w, 84); x.fill();
      drawIcon(x, p.name, px + 44, py + 42, 40, "#FFB547");
      x.fillStyle = "#FFF3EC"; x.textAlign = "left"; x.fillText(p.t, px + 76, ty); x.textAlign = "center";
      px += p.w + 24;
    }
  });
  cv.pillLayout = lay;
  const N = Math.min(m.total, 100), cols = N <= 30 ? 15 : N <= 60 ? 20 : 25, gap = N <= 30 ? 14 : 8;
  const dw = Math.min(52, (W - 192 - (cols - 1) * gap) / cols), ox = (W - (cols * dw + (cols - 1) * gap)) / 2;
  const on = cardProgress(m).on;
  for (let i = 0; i < N; i++) {
    const col = i % cols, row = Math.floor(i / cols), dx = ox + col * (dw + gap) + dw / 2, dy = 1600 + row * (dw + gap);
    if (i < on) { const dg = x.createLinearGradient(dx - dw / 2, dy - dw / 2, dx + dw / 2, dy + dw / 2); dg.addColorStop(0, "#FF4D6D"); dg.addColorStop(1, "#FFC94A"); x.fillStyle = dg; } else x.fillStyle = "rgba(255,255,255,.16)";
    x.beginPath(); x.arc(dx, dy, dw / 2, 0, Math.PI * 2); x.fill();
  }
  x.fillStyle = "#B89AA3"; x.font = "600 34px Inter, sans-serif"; x.fillText(m.labels.footer, cx, 1860);
  return cv;
}
