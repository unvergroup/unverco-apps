// Paylasilabilir kart: 1080x1350 PNG. SAF yerlesim (cizim komutlari) + canvas'a boyama. Gizlilik modu ACIKKEN satici adlari kartta YOKTUR.
export const CARD_W = 1080, CARD_H = 1350;
const FAMILY = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const font = (size, w = 700) => `${w} ${size}px ${FAMILY}`;

/** model: { headline, big, unit, stats: [{ value, label }], names: [{ name, amount }] | null, hiddenNote, footer, brand } */
export function layoutShareCard(model, measure) {
  const ops = [];
  const text = (x, y, s, f, color, align = "left", extra = {}) => { if (s) ops.push({ t: "text", x, y, text: String(s), font: f, color, align, ...extra }); };
  const fit = (s, size, w, maxW) => { let n = size; while (n > 40 && measure(s, font(n, w)) > maxW) n -= 4; return n; };
  const trunc = (s, f, maxW) => { let v = String(s); if (measure(v, f) <= maxW) return v; while (v.length > 1 && measure(`${v}…`, f) > maxW) v = v.slice(0, -1); return `${v}…`; };
  ops.push({ t: "bg" });
  // Ust seri: marka
  ops.push({ t: "pill", x: 84, y: 84, w: 468, h: 64, r: 32, fill: "rgba(255,255,255,0.10)", stroke: "rgba(255,255,255,0.22)" });
  text(318, 127, model.brand, font(28, 700), "#f3eaff", "center");
  // Baslik
  text(540, 330, model.headline, font(60, 600), "#d9c8ff", "center");
  const bigSize = fit(model.big, 260, 800, 900);
  text(540, 330 + 70 + bigSize * 0.78, model.big, font(bigSize, 800), "#ffffff", "center", { glow: "#b07cff", grad: true });
  const unitY = 330 + 70 + bigSize * 0.78 + 84;
  text(540, unitY, model.unit, font(58, 600), "#d9c8ff", "center");
  // Istatistik kutulari
  let y = unitY + 80;
  const n = model.stats.length, gap = 24, w = Math.floor((912 - gap * (n - 1)) / n), h = 190;
  model.stats.forEach((s, i) => {
    const x = 84 + i * (w + gap);
    ops.push({ t: "pill", x, y, w, h, r: 36, fill: s.good ? "rgba(61,255,168,0.14)" : "rgba(255,255,255,0.09)", stroke: s.good ? "rgba(61,255,168,0.55)" : "rgba(255,255,255,0.20)" });
    const vs = fit(s.value, 64, 800, w - 36);
    text(x + w / 2, y + 88, s.value, font(vs, 800), s.good ? "#8dffd8" : "#ffffff", "center");
    const lf = font(26, 600);
    const lines = s.label.split("\n");
    lines.forEach((ln, k) => text(x + w / 2, y + 132 + k * 30, trunc(ln, lf, w - 30), lf, "#cdbcf5", "center"));
  });
  y += h + 54;
  // Satici listesi (yalniz gizlilik KAPALIyken) ya da gizlilik notu
  if (model.names && model.names.length) {
    model.names.slice(0, 5).forEach((r, i) => {
      const ry = y + i * 74;
      ops.push({ t: "circle", x: 120, y: ry + 28, r: 26, fill: "rgba(176,124,255,0.35)" });
      text(120, ry + 38, (r.name[0] || "?").toUpperCase(), font(30, 800), "#ffffff", "center");
      text(168, ry + 38, trunc(r.name, font(34, 600), 560), font(34, 600), "#ffffff");
      text(960, ry + 38, r.amount, font(34, 700), "#e9ddff", "right");
    });
  } else {
    const gs = (model.groups || []).slice(0, 4);
    gs.forEach((g, i) => {
      const ry = y + i * 66;
      ops.push({ t: "circle", x: 120, y: ry + 28, r: 26, fill: "rgba(176,124,255,0.35)" });
      text(120, ry + 38, String(g.count), font(28, 800), "#ffffff", "center");
      text(168, ry + 38, g.label, font(34, 600), "#ffffff");
      text(960, ry + 38, g.amount, font(34, 700), "#e9ddff", "right");
    });
    if (model.hiddenNote && gs.length <= 3) text(540, y + gs.length * 66 + 44, model.hiddenNote, font(28, 500), "#b9a6e6", "center");
  }
  text(540, CARD_H - 76, model.footer, font(28, 600), "#bba8ec", "center");
  return { width: CARD_W, height: CARD_H, ops };
}

/** Komutlari 2B baglama cizer (tarayici). */
export function paintShareCard(c, lay) {
  for (const op of lay.ops) {
    if (op.t === "bg") {
      const g = c.createLinearGradient(0, 0, lay.width, lay.height);
      g.addColorStop(0, "#0a0620"); g.addColorStop(0.55, "#2a0f66"); g.addColorStop(1, "#7a1fb0");
      c.fillStyle = g; c.fillRect(0, 0, lay.width, lay.height);
      for (const [x, y, r, col] of [[900, 180, 520, "rgba(196,80,255,0.35)"], [120, 1200, 560, "rgba(0,200,255,0.20)"], [540, 620, 600, "rgba(176,124,255,0.20)"]]) {
        const rg = c.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, col); rg.addColorStop(1, "rgba(0,0,0,0)");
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
  paintShareCard(c, layoutShareCard(model, measure));
  return canvas;
}

/** Kart metinleri (SAF). privacy true: satici adi YOK. summary engine.summarize ciktisi; subs: canli abonelikler. */
export function buildShareModel({ subs, summary, privacy, i18n }) {
  const { t, formatCurrency: money } = i18n;
  const top = [...subs].sort((a, b) => b.yearlyMinor - a.yearlyMinor).slice(0, 5).map((s) => ({ name: s.name, amount: t("share.perYearShort", { amount: money(s.yearlyMinor) }) }));
  const stats = [
    { value: String(summary.count), label: t(summary.count === 1 ? "share.subs.one" : "share.subs") },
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
