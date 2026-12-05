// Itiraz dosyasi cizimi: layoutDispute sayfa islemlerini (ops) tuvale boyar, sayfalari JPEG'e ve core/pdf.js ile cok sayfali PDF'e cevirir.
// Renk adlari (ink, muted, navy, gold, rule, tint, paper, ok, alert) core/palette.js PALETTE.print "--doc-*" degerlerine cevrilir; kagit her temada beyazdir.
// Gorseller ONCE cozulur (gercek en-boy orani yerlesime girer), sonra sayfalar cizilir. PDF baytlari burada uretilir: ekrandaki boyut gercek degerdir.
import { PALETTE } from "../../core/palette.js";
import { base64ToBytes, buildPdf } from "../../core/pdf.js";
import { DPI } from "../../core/print.js";
import { layoutDispute } from "./dispute-model.js";

const color = (name) => PALETTE.print[`--doc-${name}`] ?? PALETTE.print["--doc-ink"];
const PAGE_BYTES = 170 * 1024; // yalniz kestirim (gercek boyut renderDisputePages'ten gelir)
export const JPEG_QUALITY = 0.88; // metin keskinligi / dosya boyutu dengesi (200 DPI)

async function loadBitmap(proofStore, sha) {
  if (!proofStore || !sha) return null;
  try {
    const f = await proofStore.get(sha);
    return f ? await createImageBitmap(new Blob([f.bytes], { type: f.mime })) : null;
  } catch { return null; }
}

function paintPage(c2d, page, w, h, bitmaps) {
  c2d.fillStyle = color("paper"); c2d.fillRect(0, 0, w, h);
  c2d.textBaseline = "alphabetic";
  const spacing = "letterSpacing" in c2d;
  for (const op of page.ops) {
    if (op.t === "rect") { c2d.fillStyle = color(op.color); c2d.fillRect(op.x, op.y, op.w, op.h); }
    else if (op.t === "line") { c2d.strokeStyle = color(op.color); c2d.lineWidth = op.width ?? 2; c2d.beginPath(); c2d.moveTo(op.x1, op.y1); c2d.lineTo(op.x2, op.y2); c2d.stroke(); }
    else if (op.t === "text") {
      c2d.font = op.font; c2d.fillStyle = color(op.color); c2d.textAlign = op.align === "right" ? "right" : "left";
      if (spacing) c2d.letterSpacing = op.track ? `${op.track}px` : "0px";
      c2d.fillText(op.text, op.x, op.y);
    } else if (op.t === "image") {
      const bmp = bitmaps.get(op.sha);
      if (!bmp) continue;
      if (op.fill) { c2d.imageSmoothingQuality = "high"; c2d.drawImage(bmp, op.x, op.y, op.maxW, op.maxH); continue; }
      const k = Math.min(op.maxW / bmp.width, op.maxH / bmp.height, 1);
      c2d.drawImage(bmp, op.x, op.y, Math.round(bmp.width * k), Math.round(bmp.height * k));
    }
  }
  c2d.textAlign = "left"; if (spacing) c2d.letterSpacing = "0px";
}

/** model -> { pages: [canvas], count, pdf(title) }. */
export async function renderDisputePages(model, paper, { proofStore } = {}) {
  const probe = document.createElement("canvas").getContext("2d");
  const measure = (t, f) => { probe.font = f; return probe.measureText(t).width; };
  const bitmaps = new Map();
  try {
    for (const s of model.sections) for (const it of s.items ?? []) if (it && it.embed && !bitmaps.has(it.storedSha256)) bitmaps.set(it.storedSha256, await loadBitmap(proofStore, it.storedSha256));
    const images = {};
    for (const [sha, b] of bitmaps) if (b) images[sha] = { w: b.width, h: b.height };
    const lay = layoutDispute(model, paper, measure, { images });
    const pages = lay.pages.map((p) => {
      const canvas = document.createElement("canvas");
      canvas.width = lay.width; canvas.height = lay.height;
      paintPage(canvas.getContext("2d"), p, lay.width, lay.height, bitmaps);
      return canvas;
    });
    return { pages, count: pages.length };
  } finally { for (const b of bitmaps.values()) b?.close?.(); } // hata yolunda da bellek birakilir (guvenlik cilasi 6)
}

export function pagesToPdf(pages, title = "") {
  return buildPdf(pages.map((cv) => ({ jpeg: base64ToBytes(cv.toDataURL("image/jpeg", JPEG_QUALITY)) })), { dpi: DPI, title });
}

/** PDF boyutu kestirimi (yalniz gercek PDF uretilemezse; ekran gercek bayt sayisini gosterir). */
export const estimateBytes = (pageCount, imageBytes = 0) => pageCount * PAGE_BYTES + imageBytes;
export const formatSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
