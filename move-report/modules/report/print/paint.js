// Cizim komutlarini canvas'a boyar (tarayici). Sayfa sayfa calisir: her sayfa icin gereken kucuk resimler yuklenir, sayfa bitince serbest birakilir
// (50+ fotografta bellek sismez). Kagit her zaman beyazdir (koyu tema sizmaz).
import { SOFT } from "./doc.js";

function roundRectPath(c, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  if (typeof c.roundRect === "function") c.roundRect(x, y, w, h, rr); else c.rect(x, y, w, h);
}

function paintOps(c, ops, ctx) {
  c.textBaseline = "alphabetic";
  for (const op of ops) {
    if (op.t === "text") { c.font = op.font; c.fillStyle = op.color; c.textAlign = op.align; c.fillText(op.text, op.x, op.y); }
    else if (op.t === "rect") { c.fillStyle = op.color; c.fillRect(op.x, op.y, op.w, op.h); }
    else if (op.t === "line") { c.strokeStyle = op.color; c.lineWidth = op.w; c.beginPath(); c.moveTo(op.x1, op.y1); c.lineTo(op.x2, op.y2); c.stroke(); }
    else if (op.t === "box") {
      roundRectPath(c, op.x, op.y, op.w, op.h, op.r);
      if (op.fill) { c.fillStyle = op.fill; c.fill(); }
      if (op.stroke) { c.strokeStyle = op.stroke; c.lineWidth = op.lw; c.stroke(); }
    } else if (op.t === "photo") {
      const img = ctx.photos.get(op.id);
      c.save();
      roundRectPath(c, op.x, op.y, op.w, op.h, 12); c.fillStyle = SOFT; c.fill(); c.clip();
      if (img) {
        const iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
        const s = Math.min(op.w / iw, op.h / ih);
        const dw = iw * s, dh = ih * s;
        c.drawImage(img, op.x + (op.w - dw) / 2, op.y + (op.h - dh) / 2, dw, dh);
      }
      c.restore();
      roundRectPath(c, op.x, op.y, op.w, op.h, 12); c.strokeStyle = "#cfd6e0"; c.lineWidth = 2; c.stroke();
    } else if (op.t === "sig") {
      const img = ctx.sigs.get(op.src);
      if (img) {
        const s = Math.min(op.w / img.width, op.h / img.height);
        c.drawImage(img, op.x + (op.w - img.width * s) / 2, op.y + (op.h - img.height * s) / 2, img.width * s, img.height * s);
      }
    } else if (op.t === "logo") {
      const img = op.which === "gold" ? ctx.logos.gold : ctx.logos.blue;
      if (img) { const w = op.w, h = Math.round((img.naturalHeight / img.naturalWidth) * w); c.drawImage(img, op.x, op.y, w, h); }
    } else if (op.t === "mark") {
      c.save();
      c.translate(c.canvas.width / 2, c.canvas.height / 2); c.rotate(-Math.PI / 6);
      c.font = "800 360px -apple-system, 'Segoe UI', Arial, sans-serif"; c.textAlign = "center"; c.fillStyle = "rgba(210, 30, 60, 0.13)";
      c.fillText(op.text, 0, 120);
      c.restore();
    }
  }
}

const loadImg = (src, doc) => new Promise((resolve) => {
  if (!src) return resolve(null);
  const img = doc.createElement("img");
  img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
  img.onerror = () => resolve(null);
  img.src = src;
});

/** layout: { width, height, pages: ops[][] }. env: { document, loadPhoto(id) -> bitmap | img | null, logos: { gold, blue } (src), onPage(canvas, index) }.
 *  Her sayfa icin onPage cagrilir (canvas'i dataURL / bayta cevirmek cagiranin isidir); sonra canvas serbest birakilir. */
export async function paintLayout(layout, { document: d = globalThis.document, loadPhoto, logos = {}, onPage }) {
  const logoImgs = { gold: await loadImg(logos.gold, d), blue: await loadImg(logos.blue, d) };
  const sigs = new Map();
  for (const ops of layout.pages) for (const op of ops) if (op.t === "sig" && !sigs.has(op.src)) sigs.set(op.src, await loadImg(op.src, d));
  for (let i = 0; i < layout.pages.length; i += 1) {
    const ops = layout.pages[i];
    const photos = new Map();
    for (const op of ops) if (op.t === "photo" && !photos.has(op.id)) photos.set(op.id, (await loadPhoto(op.id)) || null);
    const canvas = d.createElement("canvas");
    canvas.width = layout.width; canvas.height = layout.height;
    const c = canvas.getContext("2d");
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, canvas.width, canvas.height);
    paintOps(c, ops, { photos, sigs, logos: logoImgs });
    await onPage(canvas, i);
    for (const img of photos.values()) if (img && typeof img.close === "function") img.close();
    canvas.width = 1; canvas.height = 1;
  }
}
