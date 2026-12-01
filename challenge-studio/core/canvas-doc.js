import { base64ToBytes, buildPdf } from "./pdf.js";

export const DPI = 200;

function paintOf(c2d, p) {
  if (!p || typeof p === "string") return p;
  const g = p.lin ? c2d.createLinearGradient(...p.lin) : c2d.createRadialGradient(...p.rad);
  for (const [o, col] of p.stops) g.addColorStop(o, col);
  return g;
}

function applyTransform(c2d, tr) {
  if (!tr) return;
  c2d.translate(tr.x || 0, tr.y || 0);
  if (tr.rot) c2d.rotate(tr.rot);
  if (tr.sx || tr.sy) c2d.scale(tr.sx ?? 1, tr.sy ?? 1);
}

const grainCache = new Map();
function grainPattern(c2d, seed) {
  if (!grainCache.has(seed)) {
    const N = 192, cv = typeof OffscreenCanvas === "function" ? new OffscreenCanvas(N, N) : Object.assign(globalThis.document.createElement("canvas"), { width: N, height: N });
    const g = cv.getContext("2d"), img = g.createImageData(N, N);
    let s = (seed * 2654435761) >>> 0;
    const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
    for (let i = 0; i < N * N; i += 1) { const v = rnd() < 0.5 ? 0 : 255; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = Math.round(rnd() * 255); }
    g.putImageData(img, 0, 0);
    grainCache.set(seed, cv);
  }
  return c2d.createPattern(grainCache.get(seed), "repeat");
}

function drawGlyph(c2d, ch, px) {
  if (ch === "★") {
    const R = px * 0.55, r = R * 0.42;
    c2d.beginPath();
    for (let i = 0; i < 10; i += 1) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R; c2d[i ? "lineTo" : "moveTo"](rr * Math.cos(a), rr * Math.sin(a) - px * 0.36); }
    c2d.closePath(); c2d.fill();
  } else c2d.fillText(ch, 0, 0);
}

function paintOps(c2d, ops, image) {
  for (const op of ops) {
    if (op.t === "meta") continue;
    if (op.t === "text") { c2d.font = op.font; c2d.fillStyle = paintOf(c2d, op.color); c2d.textAlign = op.align || "left"; c2d.fillText(op.text, op.x, op.y); }
    else if (op.t === "rect") { c2d.fillStyle = op.color; c2d.fillRect(op.x, op.y, op.w, op.h); }
    else if (op.t === "strokeRect") { c2d.strokeStyle = op.color; c2d.lineWidth = op.lw || 2; c2d.strokeRect(op.x, op.y, op.w, op.h); }
    else if (op.t === "line") { c2d.strokeStyle = op.color; c2d.lineWidth = op.w || 2; c2d.beginPath(); c2d.moveTo(op.x1, op.y1); c2d.lineTo(op.x2, op.y2); c2d.stroke(); }
    else if (op.t === "hatch") {
      c2d.save(); c2d.beginPath(); c2d.rect(op.x, op.y, op.w, op.h); c2d.clip();
      c2d.strokeStyle = op.color; c2d.lineWidth = 2;
      for (let k = -op.h; k < op.w; k += 9) { c2d.beginPath(); c2d.moveTo(op.x + k, op.y + op.h); c2d.lineTo(op.x + k + op.h, op.y); c2d.stroke(); }
      c2d.restore(); c2d.strokeStyle = op.color; c2d.strokeRect(op.x, op.y, op.w, op.h);
    } else if (op.t === "circle") {
      c2d.beginPath(); c2d.arc(op.x, op.y, op.r, 0, Math.PI * 2);
      if (op.fill) { c2d.fillStyle = op.color; c2d.fill(); } else { c2d.strokeStyle = op.color; c2d.lineWidth = op.lw || 2; c2d.stroke(); }
    } else if (op.t === "poly") {
      c2d.fillStyle = op.color; c2d.beginPath();
      op.points.forEach(([px, py], i) => (i ? c2d.lineTo(px, py) : c2d.moveTo(px, py)));
      c2d.closePath(); c2d.fill();
    } else if (op.t === "check") {
      const s = op.s;
      c2d.strokeStyle = op.color; c2d.lineWidth = Math.max(3, s * 0.16); c2d.lineCap = "round"; c2d.lineJoin = "round";
      c2d.beginPath(); c2d.moveTo(op.x - s * 0.45, op.y); c2d.lineTo(op.x - s * 0.1, op.y + s * 0.35); c2d.lineTo(op.x + s * 0.5, op.y - s * 0.35); c2d.stroke();
    } else if (op.t === "image" && image) c2d.drawImage(image, op.x, op.y, op.w, op.h);
    else if (op.t === "path") {
      const p = new Path2D(op.d);
      if (op.fill) { c2d.fillStyle = paintOf(c2d, op.fill); c2d.fill(p, op.rule || "nonzero"); }
      if (op.stroke) { c2d.strokeStyle = paintOf(c2d, op.stroke); c2d.lineWidth = op.lw || 1; c2d.lineJoin = "round"; c2d.lineCap = "round"; c2d.stroke(p); }
    } else if (op.t === "group") {
      c2d.save(); applyTransform(c2d, op.transform);
      if (op.clip) c2d.clip(new Path2D(op.clip), "evenodd");
      if (op.alpha !== undefined) c2d.globalAlpha *= op.alpha;
      paintOps(c2d, op.ops, image); c2d.restore();
    } else if (op.t === "grain") {
      c2d.save(); c2d.clip(new Path2D(op.d), "evenodd"); c2d.globalAlpha *= op.alpha; c2d.globalCompositeOperation = "overlay";
      c2d.fillStyle = grainPattern(c2d, op.seed || 1); c2d.fillRect(-4000, -4000, 8000, 8000); c2d.restore();
    } else if (op.t === "trackedText") {
      c2d.save(); c2d.font = op.font; c2d.fillStyle = paintOf(c2d, op.color); c2d.textAlign = "left";
      const chars = [...op.text], gap = op.tracking * op.px, ws = chars.map((ch) => c2d.measureText(ch).width);
      const total = ws.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
      let x = op.align === "center" ? op.x - total / 2 : op.align === "right" ? op.x - total : op.x;
      chars.forEach((ch, i) => { c2d.fillText(ch, x, op.y); x += ws[i] + gap; });
      c2d.restore();
    } else if (op.t === "textOnArc") {
      c2d.save(); c2d.font = op.font; c2d.fillStyle = paintOf(c2d, op.color); c2d.textAlign = "center";
      const items = [...op.text].map((ch) => ({ ch, w: c2d.measureText(ch).width }));
      if (op.ends === "star") { items.unshift({ ch: "★", w: op.px * 1.1 }, { ch: " ", w: op.px * 0.3 }); items.push({ ch: " ", w: op.px * 0.3 }, { ch: "★", w: op.px * 1.1 }); }
      const gap = (op.tracking || 0) * op.px, total = items.reduce((a, it) => a + it.w, 0) + gap * (items.length - 1);
      const dir = op.side === "bottom" ? -1 : 1;
      let a = op.center - (dir * total) / 2 / op.r;
      for (const it of items) {
        const mid = a + (dir * it.w) / 2 / op.r;
        c2d.save(); c2d.translate(op.cx + op.r * Math.cos(mid), op.cy + op.r * Math.sin(mid)); c2d.rotate(mid + (dir * Math.PI) / 2);
        if (it.ch !== " ") drawGlyph(c2d, it.ch, op.px);
        c2d.restore();
        a += (dir * (it.w + gap)) / op.r;
      }
      c2d.restore();
    }
  }
}


export function paintPage(c2d, page, image = null) {
  c2d.fillStyle = "#ffffff";
  c2d.fillRect(0, 0, page.width, page.height);
  c2d.textBaseline = "alphabetic";
  paintOps(c2d, page.ops, image);
}

export function canvasMeasure(d = globalThis.document) {
  const c2d = d.createElement("canvas").getContext("2d");
  return (t, fnt) => { c2d.font = fnt; return c2d.measureText(String(t)).width; };
}

export function renderJpegs(doc, image, d = globalThis.document) {
  const canvas = d.createElement("canvas");
  const out = [];
  for (const pg of doc.pages) {
    canvas.width = pg.width; canvas.height = pg.height;
    paintPage(canvas.getContext("2d"), pg, image);
    const url = canvas.toDataURL("image/jpeg", 0.92);
    const jpeg = base64ToBytes(url);
    if (!jpeg) throw new Error("page_render_failed");
    out.push({ jpeg, url, width: pg.width, height: pg.height });
  }
  canvas.width = 1; canvas.height = 1;
  return out;
}

export const docToPdf = (doc, image, title = "") => buildPdf(renderJpegs(doc, image).map(({ jpeg }) => ({ jpeg })), { dpi: DPI, title });

export async function deliverFile({ bytes, filename, type = "application/pdf", title = "" }, { win = globalThis.window } = {}) {
  const nav = win.navigator;
  if (typeof win.File === "function" && typeof nav.share === "function") {
    const file = new win.File([bytes], filename, { type });
    if (typeof nav.canShare !== "function" || nav.canShare({ files: [file] })) {
      try { await nav.share({ files: [file], title }); return "shared"; }
      catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
    }
  }
  const url = win.URL.createObjectURL(new win.Blob([bytes], { type }));
  const a = win.document.createElement("a");
  a.href = url; a.download = filename; a.rel = "noopener";
  win.document.body.append(a); a.click(); a.remove();
  win.setTimeout(() => win.URL.revokeObjectURL(url), 60000);
  return "downloaded";
}
