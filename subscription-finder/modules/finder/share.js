// Paylasilabilir kart: 1080x1350 PNG. SAF yerlesim (cizim komutlari) + canvas'a boyama. Gizlilik modu ACIKKEN satici adlari kartta YOKTUR.
// Ayrica tuval metninin ortak araclari (rapor da kullanir): yazi tipi zinciri (CJK sistem yazi tipleri dahil), satir kirma, sigdirma.
import { PALETTE, ROLE } from "../../core/palette.js"; // renkler tek kaynaktan (tokens.css ile ayni degerler)
const P = PALETTE.dark; // paylasim karti her zaman koyu
export const CARD_W = 1080, CARD_H = 1350;
// Kural 28: Cince glifler kutu cikmasin diye sistem CJK yazi tipleri zincirde (macOS/iOS, Windows, Android/Linux). Dis yazi tipi yuklenmez.
export const FAMILY = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Noto Sans CJK SC', 'Microsoft YaHei', 'Source Han Sans SC', 'WenQuanYi Micro Hei', sans-serif";
const font = (size, w = 700) => `${w} ${size}px ${FAMILY}`;

// Han / kana / tam genislikli isaretler: bosluk olmadan HER karakterden sonra satir kirilabilir.
const CJK = /[\u2E80-\u303F\u3040-\u30FF\u3400-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u{20000}-\u{2FA1F}]/u;
// Kinsoku: kapanis isaretleri satir basina, acilis isaretleri satir sonuna dusmez.
const CJK_CLOSE = /^[，。、；：？！）」』》】〕”’…·]$/, CJK_OPEN = /^[（「『《【〔“‘]$/;
const NOBREAK = /[\u00a0\u2007\u202f]/; // bolunmez bosluk (fr U+202F " :") sozcugun parcasi kalir

/** Paragrafi kirilabilir parcalara boler: her Han karakteri ayri, ardisik Latin / rakam dizisi tek parca; bosluktan sonraki parca space=true. */
function atomsOf(para) {
  const out = [];
  let space = false, run = "";
  const flush = () => { if (run) { out.push({ text: run, space }); space = false; run = ""; } };
  for (const ch of para) {
    if (/\s/.test(ch) && !NOBREAK.test(ch)) { flush(); space = true; }
    else if (CJK.test(ch)) { flush(); out.push({ text: ch, space }); space = false; }
    else run += ch;
  }
  flush();
  return out;
}

/** Metni maxW'ye sigan satirlara boler. Latin sozcuk bolunmez (tek basina sigmayan sozcuk harf harf); Han metni karakter bazli + kinsoku; "\n" yeni satir. */
export function wrap(text, fnt, maxW, measure) {
  const out = [];
  for (const para of String(text ?? "").split("\n")) {
    const lines = [];
    let cur = [];
    const str = (atoms) => atoms.map((a, i) => (i && a.space ? " " : "") + a.text).join("");
    for (const atom of atomsOf(para)) {
      if (!cur.length || measure(str([...cur, atom]), fnt) <= maxW) cur.push(atom);
      else { lines.push(cur); cur = [{ ...atom, space: false }]; }
      while (cur.length === 1 && measure(cur[0].text, fnt) > maxW && Array.from(cur[0].text).length > 1) {
        const cs = Array.from(cur[0].text);
        let k = cs.length - 1;
        while (k > 1 && measure(cs.slice(0, k).join(""), fnt) > maxW) k -= 1;
        lines.push([{ text: cs.slice(0, k).join(""), space: false }]);
        cur = [{ text: cs.slice(k).join(""), space: false }];
      }
    }
    lines.push(cur);
    for (let pass = 0; pass < 6; pass += 1) {
      let moved = false;
      for (let i = 1; i < lines.length; i += 1) {
        while (lines[i].length && lines[i - 1].length > 1 && CJK_CLOSE.test(lines[i][0].text)) { lines[i].unshift({ ...lines[i - 1].pop(), space: false }); moved = true; }
        while (lines[i - 1].length > 1 && lines[i].length && CJK_OPEN.test(lines[i - 1].at(-1).text)) { lines[i].unshift({ ...lines[i - 1].pop(), space: false }); moved = true; }
      }
      if (!moved) break;
    }
    for (const l of lines) out.push(str(l));
  }
  while (out.length > 1 && out[out.length - 1] === "") out.pop();
  return out;
}

/** Tek satira sigdirir; sigmazsa sonu "…" ile kesilir (yildiz duzlemi karakterleri ortadan bolunmez). */
export function fitText(s, fnt, maxW, measure) {
  const cs = Array.from(String(s ?? ""));
  if (measure(cs.join(""), fnt) <= maxW) return cs.join("");
  while (cs.length > 1 && measure(`${cs.join("")}…`, fnt) > maxW) cs.pop();
  return `${cs.join("")}…`;
}

/** model: { headline, big, unit, stats: [{ value, label }], names: [{ name, amount }] | null, groups, hiddenNote, footer, brand } */
// Dikey olcu (piksel): { a: ust tasma (actualBoundingBoxAscent), d: alt tasma (actualBoundingBoxDescent) }. Tarayicida canvas olcer;
// verilmezse (birim test) guvenli tahmin: virgul / noktali virgul / alt uzantili harf alt tasma yapar.
export const guessV = (s, f) => { const px = Number(/(\d+)px/.exec(f)?.[1] ?? 30); return { a: px * 0.74, d: /[,;gjpqyçşğ]/i.test(String(s)) ? px * 0.2 : px * 0.02 }; };
export const UNIT_GAP = 12; // buyuk toplamin en alt pikseli ile alt yazinin en ust pikseli arasi en az bosluk

export function layoutShareCard(model, measure, vmeasure = guessV) {
  const ops = [];
  const text = (x, y, s, f, color, align = "left", extra = {}) => { if (s) ops.push({ t: "text", x, y, text: String(s), font: f, color, align, ...extra }); };
  // Boyutu min'e kadar kucultur; yine sigmazsa kesilir. -> { size, text }
  const shrink = (s, size, w, maxW, min = 40) => { let n = size; while (n > min && measure(String(s ?? ""), font(n, w)) > maxW) n -= 2; return { size: n, text: fitText(s, font(n, w), maxW, measure) }; };
  const one = (x, y, s, size, w, maxW, color, align = "left", extra = {}) => { const r = shrink(s, size, w, maxW, Math.round(size * 0.7)); text(x, y, r.text, font(r.size, w), color, align, extra); };
  ops.push({ t: "bg" });
  // Ust seri: marka
  ops.push({ t: "pill", x: 84, y: 84, w: 468, h: 64, r: 32, fill: P["--glass-2"], stroke: P["--glass-edge"] });
  one(318, 127, model.brand, 28, 700, 468 - 40, P["--text-1"], "center");
  // Dikey yerlesim: alttaki liste (5 satici ya da 4 grup + not) altbilginin USTUNDE biter (tr bulgusu: 5. ad altbilgiye biniyordu).
  // Once genis duzen denenir; sigmazsa sikisik duzen, o da sigmazsa buyuk rakam kuculur. Liste altbilgi cizgisinden en az 44 px yukarida.
  const nNames = model.names && model.names.length ? Math.min(5, model.names.length) : 0;
  const gsN = nNames ? 0 : Math.min(4, (model.groups || []).length);
  const noteH = !nNames && model.hiddenNote && gsN <= 3 ? 44 + 2 * 36 : 0;
  const listH = nNames ? nNames * 74 : gsN * 66 + noteH;
  const FOOT_TOP = CARD_H - 76 - 28 - 44; // altbilgi satirinin ustu - bosluk
  const bigFit = shrink(model.big, 260, 800, 900).size; // genislige gore en buyuk boy
  const LAYOUTS = [{ hy: 330, a: 70, s: 80, sh: 190, l: 54, max: 260 }, { hy: 260, a: 60, s: 56, sh: 170, l: 40, max: 220 }];
  // Alt yazi taban cizgisi = buyuk toplamin taban cizgisi + toplamin alt tasmasi (virgul kuyrugu) + alt yazinin ust tasmasi + UNIT_GAP.
  // (Eski sabit L.u = 84 px, 260 px'lik rakamda virgul kuyrugunu alt yazinin uzerine bindiriyordu; 6 dil.)
  const unitFit = shrink(model.unit, 58, 600, 912, Math.round(58 * 0.7));
  const unitA = vmeasure(unitFit.text, font(unitFit.size, 600)).a;
  const uGap = (b) => Math.ceil(vmeasure(model.big, font(b, 800)).d + unitA + UNIT_GAP);
  const endOf = (L, b) => L.hy + L.a + b * 0.78 + uGap(b) + L.s + L.sh + L.l + listH;
  let L = LAYOUTS[0], bigSize = Math.min(bigFit, L.max);
  if (endOf(L, bigSize) > FOOT_TOP) { L = LAYOUTS[1]; bigSize = Math.min(bigFit, L.max); }
  while (bigSize > 120 && endOf(L, bigSize) > FOOT_TOP) bigSize -= 4;
  // Baslik
  one(540, L.hy, model.headline, 60, 600, 912, P["--text-2"], "center");
  const big = { size: bigSize, text: fitText(model.big, font(bigSize, 800), 900, measure) };
  text(540, L.hy + L.a + bigSize * 0.78, big.text, font(bigSize, 800), P["--text-1"], "center", { glow: P["--neon"], grad: true });
  const unitY = L.hy + L.a + bigSize * 0.78 + uGap(bigSize);
  text(540, unitY, unitFit.text, font(unitFit.size, 600), P["--text-2"], "center");
  // Istatistik kutulari
  let y = unitY + L.s;
  const n = model.stats.length, gap = 24, w = Math.floor((912 - gap * (n - 1)) / n), h = L.sh;
  model.stats.forEach((s, i) => {
    const x = 84 + i * (w + gap);
    ops.push({ t: "pill", x, y, w, h, r: 36, fill: s.good ? P[ROLE.okSoft] : P["--glass-2"], stroke: s.good ? P[ROLE.okEdge] : P["--glass-edge"] });
    const vs = shrink(s.value, 64, 800, w - 36, 28);
    text(x + w / 2, y + 88 - (190 - h) / 2, vs.text, font(vs.size, 800), s.good ? P[ROLE.ok] : P["--text-1"], "center");
    const lf = font(26, 600);
    const lines = wrap(s.label, lf, w - 30, measure);
    const shown = lines.slice(0, 2);
    if (lines.length > 2) shown[1] = fitText(`${shown[1]}${/\s$/.test(shown[1]) ? "" : " "}${lines.slice(2).join(" ")}`, lf, w - 30, measure);
    shown.forEach((ln, k) => text(x + w / 2, y + 132 - (190 - h) / 2 + k * 30, fitText(ln, lf, w - 30, measure), lf, P["--text-2"], "center"));
  });
  y += h + L.l;
  // Satici listesi (yalniz gizlilik KAPALIyken) ya da gizlilik notu
  const rowText = (ry, label, amount) => {
    const af = font(34, 700), lf = font(34, 600);
    const amt = fitText(amount, af, 360, measure);
    text(960, ry + 38, amt, af, P["--text-1"], "right");
    text(168, ry + 38, fitText(label, lf, Math.min(560, 960 - 168 - measure(amt, af) - 24), measure), lf, P["--text-1"]);
  };
  if (model.names && model.names.length) {
    model.names.slice(0, 5).forEach((r, i) => {
      const ry = y + i * 74;
      ops.push({ t: "circle", x: 120, y: ry + 28, r: 26, fill: P["--cyan-edge"] });
      text(120, ry + 38, (Array.from(r.name)[0] || "?").toUpperCase(), font(30, 800), P["--text-1"], "center");
      rowText(ry, r.name, r.amount);
    });
  } else {
    const gs = (model.groups || []).slice(0, 4);
    gs.forEach((g, i) => {
      const ry = y + i * 66;
      ops.push({ t: "circle", x: 120, y: ry + 28, r: 26, fill: P["--cyan-edge"] });
      text(120, ry + 38, String(g.count), font(28, 800), P["--text-1"], "center");
      rowText(ry, g.label, g.amount);
    });
    if (model.hiddenNote && gs.length <= 3) {
      const nf = font(28, 500);
      wrap(model.hiddenNote, nf, 912, measure).slice(0, 2).forEach((ln, k) => text(540, y + gs.length * 66 + 44 + k * 36, fitText(ln, nf, 912, measure), nf, P["--text-3"], "center"));
    }
  }
  one(540, CARD_H - 76, model.footer, 28, 600, 912, P["--text-3"], "center");
  return { width: CARD_W, height: CARD_H, ops };
}

/** Komutlari 2B baglama cizer (tarayici). */
export function paintShareCard(c, lay) {
  for (const op of lay.ops) {
    if (op.t === "bg") {
      const g = c.createLinearGradient(0, 0, lay.width, lay.height);
      g.addColorStop(0, P["--bg-0"]); g.addColorStop(0.55, P["--bg-1"]); g.addColorStop(1, P["--bg-2"]);
      c.fillStyle = g; c.fillRect(0, 0, lay.width, lay.height);
      for (const [x, y, r, col] of [[900, 180, 520, P["--glow-gold"]], [120, 1200, 560, P["--glow-teal"]], [540, 620, 600, P[ROLE.glowOk]]]) {
        const rg = c.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, "transparent");
        c.fillStyle = rg; c.fillRect(0, 0, lay.width, lay.height);
      }
    } else if (op.t === "pill") {
      c.beginPath(); if (c.roundRect) c.roundRect(op.x, op.y, op.w, op.h, op.r); else c.rect(op.x, op.y, op.w, op.h);
      c.fillStyle = op.fill; c.fill(); c.strokeStyle = op.stroke; c.lineWidth = 2; c.stroke();
    } else if (op.t === "circle") {
      c.beginPath(); c.arc(op.x, op.y, op.r, 0, Math.PI * 2); c.fillStyle = op.fill; c.fill();
    } else if (op.t === "text") {
      c.font = op.font; c.textAlign = op.align; c.textBaseline = "alphabetic";
      if (op.glow) { c.save(); c.shadowColor = op.glow; c.shadowBlur = 40; c.fillStyle = op.color; c.fillText(op.text, op.x, op.y); c.restore(); }
      c.fillStyle = op.color; c.fillText(op.text, op.x, op.y);
    }
  }
}

/** Tarayicida canvas uretir. */
export function renderShareCanvas(model, doc = globalThis.document) {
  const canvas = doc.createElement("canvas");
  canvas.width = CARD_W; canvas.height = CARD_H;
  const c = canvas.getContext("2d");
  const measure = (s, f) => { c.font = f; return c.measureText(s).width; };
  const vmeasure = (s, f) => { c.font = f; const m = c.measureText(String(s ?? "")); return { a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }; };
  paintShareCard(c, layoutShareCard(model, measure, vmeasure));
  return canvas;
}

/** Kart metinleri (SAF). privacy true: satici adi YOK. summary engine.summarize ciktisi; subs: canli abonelikler. */
export function buildShareModel({ subs, summary, privacy, i18n }) {
  const { t, formatCurrency: money } = i18n;
  const top = [...subs].sort((a, b) => b.yearlyMinor - a.yearlyMinor).slice(0, 5).map((s) => ({ name: s.name, amount: t("share.perYearShort", { amount: money(s.yearlyMinor) }) }));
  const stats = [
    { value: String(summary.count), label: i18n.tn("share.subs", summary.count) },
    { value: String(summary.cancelCount), label: t("share.cancel") },
  ];
  if (summary.cancelCount > 0) stats.push({ value: money(summary.backYearlyMinor), label: t("share.back"), good: true });
  else stats.push({ value: money(summary.monthlyMinor), label: t("share.perMonth") });
  const order = ["monthly", "weekly", "biweekly", "quarterly", "yearly"];
  const groups = order.map((id) => {
    const g = subs.filter((x) => x.interval === id);
    return { count: g.length, label: t(`freq.${id}`), amount: t("share.perYearShort", { amount: money(g.reduce((n, x) => n + x.yearlyMinor, 0)) }) };
  }).filter((g) => g.count > 0);
  return {
    brand: t("share.brand"), headline: t("share.headline"), big: money(summary.yearlyMinor), unit: t("share.unit"), stats,
    names: privacy ? null : top, groups: privacy ? groups : [], hiddenNote: privacy ? t("share.hidden") : "", footer: t("share.footer"),
  };
}
