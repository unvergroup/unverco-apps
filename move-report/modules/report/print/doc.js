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
// Latin + CJK sistem yazi tipleri (Cince PDF / tuval: Han glifi kutu cikmasin). Uzak yazi tipi YOK; hepsi cihazda hazir gelir.
export const FAMILY = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans CJK SC', 'Noto Sans SC', 'Source Han Sans SC', 'WenQuanYi Micro Hei', sans-serif";
export const font = (size, bold = false) => `${bold ? "700" : "400"} ${size}px ${FAMILY}`;

// Han / kana / tam genislikli isaretler: bosluk olmadan HER karakterden sonra satir kirilabilir.
const CJK = /[\u2E80-\u303F\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u{20000}-\u{2FA1F}]/u;
// kapanis isaretleri satir basina dusmez, acilis isaretleri satir sonuna dusmez (kinsoku)
const CJK_CLOSE = /^[，。、；：？！）」』》】〕”’…]$/, CJK_OPEN = /^[（「『《【〔“‘]$/;

/** Bir paragrafi kirilabilir parcalara (atom) boler: her Han karakteri ayri, ardisik Latin / rakam dizisi tek parca; bosluktan sonra gelen parcaya spaceBefore isareti konur. */
const NOBREAK = /[\u00a0\u2007\u202f]/;
// U+2060 (sozcuk birlestirici; logic/plural.js glueNum "2⁠个问题"): iki yanindaki parcalar tek parca olur, isaretin kendisi cizilmez.
const WJ = "\u2060";
function atomsOf(para) {
  const out = [];
  let space = false, run = "", join = false;
  const flush = () => { if (run) { out.push({ text: run, space }); space = false; run = ""; } };
  for (const ch of para) {
    if (ch === WJ) { join = true; continue; }
    if (join) { // onceki parcaya yapistir (Han karakteri de olsa ayri parca olmaz)
      join = false;
      if (!run && out.length) { const last = out.pop(); run = last.text; space = last.space; }
      if (!/\s/.test(ch) || NOBREAK.test(ch)) { run += ch; continue; }
    }
    if (/\s/.test(ch) && !NOBREAK.test(ch)) { flush(); space = true; } // bolunmez bosluk (fr U+202F " :", « ») sozcugun parcasi kalir
    else if (CJK.test(ch)) { flush(); out.push({ text: ch, space }); space = false; }
    else run += ch;
  }
  flush();
  return out;
}

/** Metni maxW'ye sigan satirlara boler. Latin sozcuk bolunmez (sigmayan sozcuk harf harf); Han metni karakter bazli kirilir, kapanis isareti satir basina / acilis isareti satir sonuna dusmez; "\n" yeni satir. */
export function wrap(text, fnt, maxW, measure) {
  const out = [];
  for (const para of String(text ?? "").split("\n")) {
    const lines = []; // her satir: atom dizisi
    let cur = [];
    const str = (atoms) => atoms.map((a, i) => (i && a.space ? " " : "") + a.text).join("");
    for (const atom of atomsOf(para)) {
      const tryL = str([...cur, atom]);
      if (!cur.length || measure(tryL, fnt) <= maxW) { cur.push(atom); }
      else { lines.push(cur); cur = [{ ...atom, space: false }]; }
      // tek parca satira sigmiyorsa (cok uzun Latin dizi): karakter karakter bol
      while (cur.length === 1 && measure(cur[0].text, fnt) > maxW && Array.from(cur[0].text).length > 1) {
        const cs = Array.from(cur[0].text);
        let k = cs.length - 1;
        while (k > 1 && measure(cs.slice(0, k).join(""), fnt) > maxW) k -= 1;
        lines.push([{ text: cs.slice(0, k).join(""), space: false }]);
        cur = [{ text: cs.slice(k).join(""), space: false }];
      }
    }
    lines.push(cur);
    // kinsoku: satir basindaki kapanis isaretini, onceki satirin son parcasiyla birlikte asagi indir; satir sonundaki acilis isaretini asagi indir
    for (let pass = 0; pass < 6; pass += 1) {
      let moved = false;
      for (let i = 1; i < lines.length; i += 1) {
        while (lines[i].length && lines[i - 1].length > 1 && CJK_CLOSE.test(lines[i][0].text)) { lines[i].unshift({ ...lines[i - 1].pop(), space: false }); moved = true; }
        while (lines[i - 1].length > 1 && lines[i].length && CJK_OPEN.test(lines[i - 1].at(-1).text)) { lines[i].unshift({ ...lines[i - 1].pop(), space: false }); moved = true; }
      }
      if (!moved) break;
    }
    // Cince yetim: paragrafin son satiri tek Han karakteri olmaz (PDF uyari kutusu "…添加时 / 间"); onceki satirdan bir parca iner,
    // inen parca kapanis isaretiyse (kinsoku) bir parca daha.
    const last = lines.length - 1;
    if (last > 0 && lines[last].length === 1 && Array.from(lines[last][0].text).length === 1 && CJK.test(lines[last][0].text) && lines[last - 1].length > 2) {
      do lines[last].unshift({ ...lines[last - 1].pop(), space: false }); while (lines[last - 1].length > 1 && CJK_CLOSE.test(lines[last][0].text));
    }
    for (const l of lines) out.push(str(l));
  }
  while (out.length > 1 && out[out.length - 1] === "") out.pop();
  return out;
}

/** Kapak kutusu etiketleri: HEPSI ayni puntoda; sigmayan etiket iki satira kirilir (es "ARRENDADOR / ADMINISTRADOR").
 *  Iki satira da sigmazsa ortak punto size'dan min'e kadar birlikte kuculur. Kesip "…" koymaz. -> { size, lines: [[satir, ...], ...] } */
export function fitLabels(texts, size, min, maxW, measure, bold = true) {
  for (let s = size; s >= min; s -= 1) {
    const lines = texts.map((x) => wrap(x, font(s, bold), maxW, measure));
    if (lines.every((l) => l.length <= 2)) return { size: s, lines };
  }
  return { size: min, lines: texts.map((x) => wrap(x, font(min, bold), maxW, measure).slice(0, 2)) };
}

export const fitText = (s, fnt, maxW, measure) => {
  const cs = Array.from(String(s ?? ""));
  if (measure(cs.join(""), fnt) <= maxW) return cs.join("");
  while (cs.length > 1 && measure(`${cs.join("")}…`, fnt) > maxW) cs.pop();
  return `${cs.join("")}…`;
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
  // maxW: metnin sigmasi gereken genislik (kapak kutulari); cizim kullanmaz, testler measureText <= maxW denetler.
  text(x, y, s, fnt, color = INK, align = "left", maxW) { if (s !== "" && s != null) this.ops.push({ t: "text", x, y, text: String(s), font: fnt, color, align, ...(maxW ? { maxW } : {}) }); }
  rect(x, y, w, h, color) { this.ops.push({ t: "rect", x, y, w, h, color }); }
  line(x1, y1, x2, y2, color = RULE, w = 2) { this.ops.push({ t: "line", x1, y1, x2, y2, color, w }); }
  box(x, y, w, h, { fill = null, stroke = null, lw = 2, r = 14 } = {}) { this.ops.push({ t: "box", x, y, w, h, fill, stroke, lw, r }); }
  chip(x, y, w, h, label, style, size = 24) {
    this.box(x, y, w, h, { fill: style.bg, r: Math.round(h / 2) });
    this.text(x + w / 2, y + h / 2 + size * 0.35, fitText(label, font(size, true), w - 16, this.measure), font(size, true), style.fg, "center");
  }
}

/** Ust bilgi (ilk sayfa disinda), altbilgi, sayfa numarasi ve DEMO filigrani: tum sayfalar bittikten sonra eklenir. */
export const LOGO_RATIO = 230 / 480; // icons/unverco-logo-*.png yukseklik / genislik
export const HEADER_LOGO_W = 130;
export function finishPages(doc, { header, fingerprint, fingerprintLabel, colon = ": ", generated, pageLabel, demo = false, watermark = "DEMO" }) {
  const total = doc.pages.length;
  doc.pages.forEach((pg, i) => {
    const ops = pg.ops;
    const push = (o) => ops.push(o);
    if (i > 0) {
      push({ t: "text", x: doc.L, y: M + 40, text: fitText(header, font(26, true), doc.CW - 220, doc.measure), font: font(26, true), color: MUTED, align: "left" });
      // Logo ust bilgi cizgisinin (M + 62) ve oda basligi seridinin USTUNDE biter (1.1.0: 150 px logo cizgiyi kesip seride biniyordu).
      push({ t: "logo", which: "blue", x: doc.R - HEADER_LOGO_W, y: M + 54 - Math.round(HEADER_LOGO_W * LOGO_RATIO), w: HEADER_LOGO_W });
      push({ t: "line", x1: doc.L, y1: M + 62, x2: doc.R, y2: M + 62, color: RULE, w: 2 });
    }
    const fy = doc.H - M - 70;
    push({ t: "line", x1: doc.L, y1: fy - 18, x2: doc.R, y2: fy - 18, color: RULE, w: 2 });
    push({ t: "text", x: doc.L, y: fy + 18, text: `${fingerprintLabel}${colon}${fingerprint}`, font: font(24, true), color: INK, align: "left" });
    push({ t: "text", x: doc.R, y: fy + 18, text: pageLabel.replace("{n}", String(i + 1)).replace("{total}", String(total)), font: font(24), color: MUTED, align: "right" });
    push({ t: "text", x: doc.L, y: fy + 54, text: fitText(generated, font(21), doc.CW, doc.measure), font: font(21), color: MUTED, align: "left" });
    if (demo) push({ t: "mark", text: watermark });
  });
  return { width: doc.W, height: doc.H, pages: doc.pages.map((p) => p.ops) };
}
