// Sayfa yerlesim yardimcilari (saf): sayfa tasima, metin sarma, ortak renkler. Bir blok ASLA sayfa ortasinda bolunmez:
// need(h) blok sigmiyorsa yeni sayfa acar. Cizim komutlari { t: text | rect | line | box | photo | sig | logo | mark }; boyama paint.js'te.
export const PAPERS = Object.freeze({ letter: { w: 1700, h: 2200 }, a4: { w: 1654, h: 2339 } });
export const M = 110; // kenar boslugu (200 dpi'da ~0.55 in)
export const INK = "#101418";
export const MUTED = "#566070";
export const RULE = "#d5dae1";
export const SOFT = "#f2f5f9";
export const NAVY = "#0b1f4d";
export const ACCENT = "#1f6fe5";
export const WHITE = "#ffffff";
export const STATUS_STYLE = Object.freeze({
  good: { fg: "#13763f", bg: "#dff4e7" }, fair: { fg: "#8a5200", bg: "#ffeccc" }, damaged: { fg: "#b01d35", bg: "#fde0e5" },
  missing: { fg: "#6a2bb8", bg: "#ece0fa" }, na: { fg: "#4b5565", bg: "#e8ecf1" }, none: { fg: "#4b5565", bg: "#f2f5f9" },
});
export const RESULT_STYLE = Object.freeze({ worse: { fg: "#b01d35", bg: "#fde0e5" }, better: { fg: "#13763f", bg: "#dff4e7" }, same: { fg: "#4b5565", bg: "#eef1f5" }, added: { fg: "#1f5bbf", bg: "#e1ecfd" }, removed: { fg: "#4b5565", bg: "#e8ecf1" } });
const FAMILY = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";
export const font = (size, bold = false) => `${bold ? "700" : "400"} ${size}px ${FAMILY}`;

/** Metni maxW'ye sigan satirlara boler (sigmayan sozcuk harf harf; "\n" yeni satir). */
export function wrap(text, fnt, maxW, measure) {
  const out = [];
  for (const para of String(text ?? "").split("\n")) {
    let line = "";
    for (const w of para.split(/\s+/).filter(Boolean)) {
      const tryL = line ? `${line} ${w}` : w;
      if (measure(tryL, fnt) <= maxW) { line = tryL; continue; }
      if (line) out.push(line);
      let rest = w;
      while (measure(rest, fnt) > maxW && rest.length > 1) {
        let k = rest.length - 1;
        while (k > 1 && measure(rest.slice(0, k), fnt) > maxW) k -= 1;
        out.push(rest.slice(0, k)); rest = rest.slice(k);
      }
      line = rest;
    }
    out.push(line);
  }
  while (out.length > 1 && out[out.length - 1] === "") out.pop();
  return out;
}

export const fitText = (s, fnt, maxW, measure) => {
  let v = String(s ?? "");
  if (measure(v, fnt) <= maxW) return v;
  while (v.length > 1 && measure(`${v}…`, fnt) > maxW) v = v.slice(0, -1);
  return `${v}…`;
};

/** Cok sayfali belge kurucu. */
export class Doc {
  constructor(paper, measure, { topBody = M + 100, bottom = 190 } = {}) {
    const P = PAPERS[paper] ?? PAPERS.letter;
    this.W = P.w; this.H = P.h; this.L = M; this.R = P.w - M; this.CW = P.w - 2 * M;
    this.measure = measure;
    this.topBody = topBody; // ilk sayfadan sonraki sayfalarda govdenin basladigi y
    this.limit = P.h - bottom; // govde en fazla buraya kadar (altbilgi icin yer birakilir)
    this.pages = [];
    this.y = 0;
    this.newPage();
  }
  newPage(top = this.topBody) { this.pages.push({ ops: [] }); this.y = top; return this.page; }
  get page() { return this.pages[this.pages.length - 1]; }
  get ops() { return this.page.ops; }
  /** h yukseklikte blok sigmiyorsa yeni sayfa; yeni sayfa acildiysa true. */
  need(h, onNew) { if (this.y + h <= this.limit) return false; this.newPage(); if (onNew) onNew(); return true; }
  text(x, y, s, fnt, color = INK, align = "left") { if (s !== "" && s != null) this.ops.push({ t: "text", x, y, text: String(s), font: fnt, color, align }); }
  rect(x, y, w, h, color) { this.ops.push({ t: "rect", x, y, w, h, color }); }
  line(x1, y1, x2, y2, color = RULE, w = 2) { this.ops.push({ t: "line", x1, y1, x2, y2, color, w }); }
  box(x, y, w, h, { fill = null, stroke = null, lw = 2, r = 14 } = {}) { this.ops.push({ t: "box", x, y, w, h, fill, stroke, lw, r }); }
  chip(x, y, w, h, label, style, size = 24) {
    this.box(x, y, w, h, { fill: style.bg, r: Math.round(h / 2) });
    this.text(x + w / 2, y + h / 2 + size * 0.35, fitText(label, font(size, true), w - 16, this.measure), font(size, true), style.fg, "center");
  }
}

/** Ust bilgi (ilk sayfa disinda), altbilgi, sayfa numarasi ve DEMO filigrani: tum sayfalar bittikten sonra eklenir. */
export function finishPages(doc, { header, fingerprint, fingerprintLabel, generated, pageLabel, demo = false, watermark = "DEMO" }) {
  const total = doc.pages.length;
  doc.pages.forEach((pg, i) => {
    const ops = pg.ops;
    const push = (o) => ops.push(o);
    if (i > 0) {
      push({ t: "text", x: doc.L, y: M + 40, text: fitText(header, font(26, true), doc.CW - 220, doc.measure), font: font(26, true), color: MUTED, align: "left" });
      push({ t: "logo", which: "blue", x: doc.R - 150, y: M + 6, w: 150 });
      push({ t: "line", x1: doc.L, y1: M + 62, x2: doc.R, y2: M + 62, color: RULE, w: 2 });
    }
    const fy = doc.H - M - 70;
    push({ t: "line", x1: doc.L, y1: fy - 18, x2: doc.R, y2: fy - 18, color: RULE, w: 2 });
    push({ t: "text", x: doc.L, y: fy + 18, text: `${fingerprintLabel}: ${fingerprint}`, font: font(24, true), color: INK, align: "left" });
    push({ t: "text", x: doc.R, y: fy + 18, text: pageLabel.replace("{n}", String(i + 1)).replace("{total}", String(total)), font: font(24), color: MUTED, align: "right" });
    push({ t: "text", x: doc.L, y: fy + 54, text: fitText(generated, font(21), doc.CW, doc.measure), font: font(21), color: MUTED, align: "left" });
    if (demo) push({ t: "mark", text: watermark });
  });
  return { width: doc.W, height: doc.H, pages: doc.pages.map((p) => p.ops) };
}
