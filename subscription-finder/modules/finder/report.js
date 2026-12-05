// Tek sayfa rapor (yazdirma / PDF). Iki katman:
//   buildReportModel(state, i18n, today)  SAF: metinler ve satirlar (hesap engine.js'ten; ikinci formul yok)
//   layoutReport(model, paper, measure, logo)  SAF: 200 dpi sayfada cizim komutlari; HER ZAMAN TEK SAYFA (fazla satir "+N more").
// Cizim (canvas), PDF ve yazdirma core/print.js'tedir. Kagit her zaman beyaz.
import { PALETTE } from "../../core/palette.js"; // renkler tek kaynaktan; rapor kagidi her zaman beyaz (murekkep dostu --doc-*)
import { FAMILY, fitText, wrap } from "./share.js"; // CJK yazi tipi zinciri + Han satir kirma (kinsoku) tek kaynakta
export const PAPERS = Object.freeze({ letter: { w: 1700, h: 2200 }, a4: { w: 1654, h: 2339 } });
export const LIMIT_ROWS = 26;
const M = 110;
const D = PALETTE.print;
const INK = D["--doc-ink"], MUTED = D["--doc-muted"], RULE = D["--doc-rule"], SOFT = D["--doc-tint"], ACC = D["--doc-navy"], GOOD = D["--doc-ok"], WARN = D["--doc-warn"];
const font = (size, bold = false) => `${bold ? "700" : "400"} ${size}px ${FAMILY}`;

export function buildReportModel(state, i18n, today) {
  const { t, formatCurrency: money, formatDate } = i18n;
  const upper = (s) => { try { return s.toLocaleUpperCase(i18n.lang); } catch { return s.toUpperCase(); } }; // tr: "i" -> "İ"
  const live = state.subs.filter((s) => !s.lapsed);
  const s = state.summary;
  const rows = live.map((x) => ({
    name: x.name, freq: t(`freq.${x.interval}`), amount: money(x.amountMinor), year: money(x.yearlyMinor),
    next: x.nextDate ? formatDate(x.nextDate, { month: "short", day: "numeric" }) : "—",
    decision: x.decision ? t(`dec.${x.decision}`) : "—", cancel: x.decision === "cancel",
    flag: [x.flags.priceUp ? t("badge.priceUp", { amount: money(x.flags.priceUp.delta) }) : "", x.flags.trial ? t("badge.trial") : "", x.flags.duplicate ? t("badge.duplicate") : ""].filter(Boolean).join(" · "),
  }));
  const keep = rows.slice(0, LIMIT_ROWS - (rows.length > LIMIT_ROWS ? 1 : 0));
  return {
    brand: t("app.name"), title: t("report.title"), printedOn: t("report.printedOn", { date: formatDate(today, { dateStyle: "medium" }) }),
    summary: [
      { label: upper(t("report.perMonth")), value: money(s.monthlyMinor) },
      { label: upper(t("report.perYear")), value: money(s.yearlyMinor) },
      { label: upper(t("report.back")), value: money(s.backYearlyMinor), good: true },
    ],
    countLine: i18n.tn("report.countLine", s.count, { c: s.cancelCount }),
    cols: [t("report.col.name"), t("report.col.freq"), t("report.col.amount"), t("report.col.year"), t("report.col.next"), t("report.col.decision")],
    rows: keep, more: rows.length > keep.length ? t("report.more", { n: rows.length - keep.length }) : "",
    empty: t("report.empty"), disclaimer: t("disclaimer"),
  };
}

/** Tek sayfa yerlesim. logo: { w, h } ya da null. -> { width, height, ops, bottom, footY } */
export function layoutReport(model, paper = "letter", measure, logo = null) {
  const P = PAPERS[paper] ?? PAPERS.letter;
  const W = P.w, H = P.h, L = M, R = W - M, CW = R - L;
  const ops = [];
  const text = (x, y, s, fnt, color = INK, align = "left") => { if (s) ops.push({ t: "text", x, y, text: String(s), font: fnt, color, align }); };
  const fit = (s, fnt, maxW) => fitText(s, fnt, maxW, measure);
  const line = (x1, y1, x2, y2, color = RULE, w = 2) => ops.push({ t: "line", x1, y1, x2, y2, color, w });
  const rect = (x, y, w, h, color) => ops.push({ t: "rect", x, y, w, h, color });
  const box = (x, y, w, h, color = INK, lw = 2, r = 18) => ops.push({ t: "box", x, y, w, h, color, w2: lw, r });

  let y = M;
  const printed = fit(model.printedOn, font(24), CW * 0.4);
  text(L, y + 50, fit(model.title, font(52, true), CW - measure(printed, font(24)) - 40), font(52, true));
  text(R, y + 40, printed, font(24), MUTED, "right");
  text(L, y + 98, fit(model.countLine, font(28), CW), font(28), MUTED);
  y += 140;
  // Ozet kutulari
  const gap = 24, bw = Math.floor((CW - gap * 2) / 3), bh = 170;
  model.summary.forEach((b, i) => {
    const x = L + i * (bw + gap);
    box(x, y, bw, bh, b.good ? GOOD : INK, b.good ? 3 : 2);
    text(x + 26, y + 46, fit(b.label, font(21, true), bw - 52), font(21, true), MUTED);
    text(x + 26, y + 122, fit(b.value, font(66, true), bw - 52), font(66, true), b.good ? GOOD : INK);
  });
  y += bh + 44;
  // Tablo
  const cx = [L + 14, L + CW * 0.34, L + CW * 0.5, L + CW * 0.66, L + CW * 0.8, R - 14];
  rect(L, y, CW, 46, SOFT);
  const hd = font(21, true);
  // Sutun kutulari (baslik ve deger ayni kutuda, birbirine binmez): ad [cx0, cx1-16], siklik cx1'den 190, tutar sagi cx2+120 (150),
  // yillik sagi cx3+80 (160), sonraki cx4'ten 140, karar sagi cx5 (130). Uzun metin (de / fr, zh) kutuya sigdirilir.
  const AMT = cx[2] + 120, YEAR = cx[3] + 80, COLW = { name: cx[1] - cx[0] - 16, freq: 190, amt: 150, year: 160, next: 140, dec: 130 };
  text(cx[0], y + 31, fit(model.cols[0], hd, COLW.name), hd); text(cx[1], y + 31, fit(model.cols[1], hd, COLW.freq), hd); text(AMT, y + 31, fit(model.cols[2], hd, COLW.amt), hd, INK, "right");
  text(YEAR, y + 31, fit(model.cols[3], hd, COLW.year), hd, INK, "right"); text(cx[4], y + 31, fit(model.cols[4], hd, COLW.next), hd); text(cx[5], y + 31, fit(model.cols[5], hd, COLW.dec), hd, INK, "right");
  y += 46;
  const footTop = H - M - 70 - 30;
  const rowH = Math.max(56, Math.min(86, Math.floor((footTop - y) / (model.rows.length + (model.more ? 1 : 0) + 1))));
  const o = Math.round((rowH - 56) / 2);
  for (const r of model.rows) {
    const nameW = COLW.name;
    text(cx[0], y + o + 28, fit(r.name, font(24, true), nameW), font(24, true), r.cancel ? WARN : INK);
    if (r.flag) text(cx[0], y + o + 50, fit(r.flag, font(17), nameW + 140), font(17), MUTED);
    text(cx[1], y + o + 34, fit(r.freq, font(23), COLW.freq), font(23)); text(AMT, y + o + 34, fit(r.amount, font(23), COLW.amt), font(23), INK, "right");
    text(YEAR, y + o + 34, fit(r.year, font(23, true), COLW.year), font(23, true), INK, "right"); text(cx[4], y + o + 34, fit(r.next, font(23), COLW.next), font(23));
    text(cx[5], y + o + 34, fit(r.decision, font(23, r.cancel), COLW.dec), font(23, r.cancel), r.cancel ? WARN : INK, "right");
    line(L, y + rowH, R, y + rowH);
    y += rowH;
  }
  if (model.more) { text(cx[0], y + 36, fit(model.more, font(22), CW), font(22), MUTED); y += rowH; }
  if (!model.rows.length) { text(cx[0], y + 40, fit(model.empty, font(24), CW), font(24), MUTED); y += rowH; }
  // Altbilgi
  const footY = H - M - 70;
  line(L, footY - 14, R, footY - 14, RULE, 2);
  const lgH = 70, lgW = logo ? Math.round((logo.w / logo.h) * lgH) : 0;
  for (const [i, ln] of wrap(model.disclaimer, font(21), CW - lgW - 30, measure).slice(0, 2).entries()) text(L, footY + 26 + i * 28, ln, font(21), MUTED);
  if (logo) ops.push({ t: "image", x: R - lgW, y: footY, w: lgW, h: lgH });
  else text(R, footY + 40, model.brand, font(22, true), MUTED, "right");
  return { width: W, height: H, ops, bottom: y, footY, accent: ACC };
}

/** Komutlari 2B baglama cizer (tarayici). */
export function paintReport(c2d, lay, image = null) {
  c2d.fillStyle = D["--doc-paper"];
  c2d.fillRect(0, 0, lay.width, lay.height);
  c2d.textBaseline = "alphabetic";
  for (const op of lay.ops) {
    if (op.t === "text") { c2d.font = op.font; c2d.fillStyle = op.color; c2d.textAlign = op.align; c2d.fillText(op.text, op.x, op.y); }
    else if (op.t === "rect") { c2d.fillStyle = op.color; c2d.fillRect(op.x, op.y, op.w, op.h); }
    else if (op.t === "line") { c2d.strokeStyle = op.color; c2d.lineWidth = op.w; c2d.beginPath(); c2d.moveTo(op.x1, op.y1); c2d.lineTo(op.x2, op.y2); c2d.stroke(); }
    else if (op.t === "box") {
      c2d.beginPath();
      if (typeof c2d.roundRect === "function") c2d.roundRect(op.x, op.y, op.w, op.h, op.r); else c2d.rect(op.x, op.y, op.w, op.h);
      if (op.w2) { c2d.strokeStyle = op.color; c2d.lineWidth = op.w2; c2d.stroke(); }
    } else if (op.t === "image" && image) c2d.drawImage(image, op.x, op.y, op.w, op.h);
  }
}
