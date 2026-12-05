// Itiraz dosyasi (spec §9): SAF model + SAF cok sayfali yerlesim. buildDisputeModel(state, i18n, opts) bolumleri spec sirasinda dondurur;
// bos bolum sayfa acmaz. layoutDispute(model, paper, measure) sayfa islemleri (ops) uretir; cizimi core/print.js yapar (renkler core/palette.js).
// Renk adlari burada yalniz ADDIR ("ink", "gold" ...); degerleri modules/refund/dispute-paint.js palette.js'ten okur.
import { RrError } from "./data.js";
import { dayInZone } from "../../core/dates.js";
import { cancelLocalDay, deriveCase } from "./engine.js";
import { buildLetter, BLANK } from "./letters.js";
import { netByCurrency } from "./engine.js";
import { formatIn } from "./format.js";
import { intlLocaleFor } from "../../core/i18n.js";

export const canDispute = ({ chain }) => chain.some((r) => r.kind === "cancellation");
export const SECTION_ORDER = Object.freeze(["cover", "letter", "confirmation", "policy", "support", "statement", "timeline", "proofList", "notes", "integrity"]);
const ROLE_SECTIONS = ["confirmation", "policy", "support", "statement"];

export function guardNoGithub(x) {
  const s = typeof x === "string" ? x : JSON.stringify(x);
  if (/github/i.test(s)) throw new Error("github reference found in the dispute file");
  return true;
}
export function disputeFileName(caseRec, todayIso) {
  const slug = String(caseRec.name ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const id = String(caseRec.id ?? "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "file";
  return `subscription-finder-dispute-${slug.length >= 2 ? slug : `case-${id}`}-${todayIso}.pdf`;
}

const CLS_KEY = { before: "before", same_day: "sameDay", after_review: "afterReview", unexpected: "unexpected" };
// Gecersiz saat dilimi -> UTC; gecersiz tarih -> ham metin (RangeError belgeyi dusurmez; guvenlik cilasi 2).
const fmtZone = (i18n, iso, timeZone) => {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return String(iso ?? "");
  const f = (tz) => new Intl.DateTimeFormat(intlLocaleFor(i18n.locale), { dateStyle: "long", timeStyle: "short", timeZone: tz }).format(d);
  try { return f(timeZone); } catch { return f("UTC"); }
};

export function buildDisputeModel(state, i18n, opts = {}) {
  const { caseRec, chain, notes = [], prefs = {} } = state;
  if (!canDispute({ chain })) throw new RrError("cancel_first", "Record the cancellation first");
  const { t } = i18n;
  const sorted = [...chain].sort((a, b) => a.seq - b.seq);
  const voided = new Set(sorted.filter((r) => r.kind === "void").map((r) => r.targetSeq));
  const view = deriveCase(caseRec, sorted, { today: opts.today ?? "1970-01-01", graceDays: opts.graceDays });
  const canc = view.cancellation;
  const charges = view.charges.filter((c) => (opts.chargeSeqs ? opts.chargeSeqs.includes(c.seq) : c.cls === "unexpected"));
  const evidence = sorted.filter((r) => r.kind === "evidence" && !voided.has(r.seq));
  const colon = t("punct.colon"), sep = t("list.sep");
  const proofHeader = (r) => t("rr.pdf.proofHeader", { n: r.seq, role: r.role, date: r.recordedAt, fp: String(r.storedSha256 ?? r.originalSha256 ?? "").slice(0, 12) });
  const shown = (r) => t("rr.pdf.proofHeader", { n: r.seq, role: t(`rr.doc.role.${r.role}`), date: fmtZone(i18n, r.recordedAt, r.tz || "UTC"), fp: String(r.storedSha256 ?? r.originalSha256 ?? r.hash ?? "").slice(0, 12) });
  const item = (r) => ({ n: r.seq, header: proofHeader(r), shown: shown(r), type: r.type, role: r.role, fileName: r.fileName, text: r.text, mime: r.mime, storedSha256: r.storedSha256, embed: r.type === "image" && Boolean(r.storedSha256) && r.mime !== "image/heic",
    attach: r.type === "pdf" || (r.type === "image" && r.mime === "image/heic") ? t("rr.pdf.attachSeparately", { name: r.fileName ?? "" }) : null });
  const letter = buildLetter(i18n, { type: opts.letterType ?? "bank", caseRec, chain: sorted, charges, fields: { signer: opts.signer ?? prefs.signerName ?? "" } });
  const net = netByCurrency(charges);
  const sections = [];
  const provided = {};
  const byRole = Object.fromEntries(ROLE_SECTIONS.map((r) => [r, evidence.filter((e) => e.role === r)]));
  for (const r of ROLE_SECTIONS) provided[r] = byRole[r].length > 0;
  provided.notes = notes.some((n) => String(n.text ?? "").trim());
  const contents = [{ id: "letter", label: t("rr.pdf.letter"), provided: true }, ...ROLE_SECTIONS.map((id) => ({ id, label: t(`rr.pdf.${id}`), provided: provided[id] })),
    { id: "timeline", label: t("rr.pdf.timeline"), provided: true }, { id: "proofList", label: t("rr.pdf.proofList"), provided: true }, { id: "notes", label: t("rr.pdf.notes"), provided: provided.notes }, { id: "integrity", label: t("rr.pdf.integrity"), provided: true }];
  const noConf = canc.noConfirmation === true && !String(canc.confirmationNumber ?? "").trim();
  const summary = [
    [t("rr.doc.merchant"), caseRec.name], [t("rr.doc.descriptor"), caseRec.descriptor || t("rr.doc.notProvided")], [t("rr.doc.billedBy"), t(`rr.doc.billedBy.${caseRec.billedBy ?? "direct"}`)], [t("rr.doc.cardLast4"), caseRec.cardLast4 || t("rr.doc.notProvided")],
    [t("rr.doc.cancelledAt"), t("rr.pdf.localUtc", { local: fmtZone(i18n, canc.cancelledAt, canc.tz), utc: fmtZone(i18n, canc.cancelledAt, "UTC") })], [t("rr.doc.channel"), t(`rr.doc.channel.${canc.channel}`)], [t("rr.doc.confirmation"), canc.confirmationNumber || t(noConf ? "rr.doc.noConfirmation" : "rr.doc.notProvided")],
  ];
  sections.push({ id: "cover", title: t("rr.pdf.cover"), summary, charges: charges.map((c) => ({ seq: c.seq, kind: c.kind, date: c.date, text: `${i18n.formatDate(c.date, { dateStyle: "long" })}${colon}${formatIn({ i18n }, c.amountMinor, c.currency)}`,
    dateText: i18n.formatDate(c.date, { dateStyle: "medium" }), label: c.kind === "refund" ? t("rr.doc.refund") : t(`rr.doc.class.${CLS_KEY[c.cls] ?? "unexpected"}`), amount: `${c.kind === "refund" ? "−" : ""}${formatIn({ i18n }, c.amountMinor, c.currency)}` })),
    net: Object.entries(net).map(([cur, m]) => formatIn({ i18n }, m, cur)).join(sep), currencies: Object.keys(net).join(" · "), contents, codeInfo: t("rr.pdf.codeInfo") });
  const signer = String(opts.signer ?? prefs.signerName ?? "").trim();
  // letter.closing (aliciya not) PDF mektup sayfasina GIRMEZ (karar 14b); altbilgi rr.pdf.footer her sayfada kalir.
  sections.push({ id: "letter", title: t("rr.pdf.letter"), subject: letter.subject, text: letter.text, empty: letter.empty,
    kicker: `${t("rr.pdf.letter")} · ${t(`rr.doc.letterType.${opts.letterType ?? "bank"}`)}`, body: letter.body, signoff: t("letter.signoff"), signer: signer || BLANK,
    byline: [signer, caseRec.cardLast4 ? t("rr.pdf.cardEnding", { card: caseRec.cardLast4 }) : null].filter(Boolean).join(" · ") });
  for (const id of ROLE_SECTIONS) if (provided[id]) sections.push({ id, title: t(`rr.pdf.${id}`), items: byRole[id].map(item) });
  const tl = [];
  if (caseRec.lastChargeDate) tl.push({ date: caseRec.lastChargeDate, label: t("rr.doc.tl.lastCharge") });
  tl.push({ date: cancelLocalDay(canc.cancelledAt, canc.tz), label: t("rr.doc.tl.cancelled"), seq: canc.seq });
  if (view.firstNoCharge) tl.push({ date: view.firstNoCharge, label: t("rr.doc.tl.firstNoCharge") });
  if (view.checkDate) tl.push({ date: view.checkDate, label: t("rr.doc.tl.checkDay") });
  for (const c of view.charges) tl.push({ date: c.date, label: `${t(c.kind === "refund" ? "rr.doc.tl.refund" : "rr.doc.tl.charge")}${sep}${formatIn({ i18n }, c.amountMinor, c.currency)}`, seq: c.seq, cls: c.cls });
  for (const e of evidence) tl.push({ date: dayInZone(e.recordedAt, e.tz), label: `${t("rr.doc.tl.proofAdded")}${sep}${t(`rr.doc.role.${e.role}`)}`, seq: e.seq });
  tl.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.seq ?? 0) - (b.seq ?? 0)));
  sections.push({ id: "timeline", title: t("rr.pdf.timeline"), rows: tl.map((r) => ({ ...r, dateText: i18n.formatDate(r.date, { dateStyle: "medium" }), text: `${i18n.formatDate(r.date, { dateStyle: "medium" })}${colon}${r.label}` })) });
  const proofRows = evidence.map((r) => ({ n: r.seq, role: r.role, type: r.type, fileName: r.fileName, recordedAt: r.recordedAt, originalSha256: r.originalSha256, storedSha256: r.storedSha256, text: r.type === "text" ? r.text : undefined,
    title: [`#${r.seq}`, t(`rr.doc.role.${r.role}`), t(`rr.doc.type.${r.type}`), r.fileName].filter(Boolean).join(" · "), when: fmtZone(i18n, r.recordedAt, r.tz || "UTC") }));
  sections.push({ id: "proofList", title: t("rr.pdf.proofList"), rows: proofRows, labels: { chosen: t("rr.doc.fpChosen"), stored: t("rr.doc.fpStored") } });
  if (provided.notes) sections.push({ id: "notes", title: t("rr.pdf.notes"), items: notes.filter((n) => String(n.text ?? "").trim()).map((n) => n.text) });
  const head = sorted[sorted.length - 1];
  sections.push({ id: "integrity", title: t("rr.pdf.integrity"), chainHead: head?.hash ?? "", count: sorted.length, countText: i18n.tn ? i18n.tn("rr.doc.records", sorted.length) : String(sorted.length), text: t("rr.pdf.integrityText") });
  const model = { sections, proofList: proofRows, title: `${t("rr.name")}${colon}${caseRec.name}`, caseName: caseRec.name, chainHead: head?.hash ?? "", empty: letter.empty,
    footer: { footer: t("rr.pdf.footer"), prepared: t("rr.pdf.prepared"), pageText: (n, total) => t("rr.pdf.page", { n, total }) },
    texts: { name: t("rr.name"), contents: t("rr.pdf.contents"), notProvided: t("rr.doc.notProvided"), net: t("rr.doc.disputed"), netAmount: t("rr.pdf.net"),
      kicker: t("rr.pdf.kicker"), byline: [t("rr.pdf.preparedOn", { date: i18n.formatDate(opts.today ?? "1970-01-01", { dateStyle: "medium" }) }), caseRec.cardLast4 ? t("rr.pdf.cardEnding", { card: caseRec.cardLast4 }) : null].filter(Boolean).join(" · "),
      section: (n) => t("rr.pdf.section", { n }), pages: (n) => (i18n.tn ? i18n.tn("rr.pdf.pages", n) : String(n)), pageRef: (n) => t("rr.pdf.pageRef", { n }) },
    lang: i18n.lang };
  guardNoGithub(model);
  return model;
}

// ---- Cok sayfali yerlesim (SAF) ----
// Sayfa 200 DPI piksel: letter 1700x2200, a4 1654x2339 (1 pt = 2,78 px; govde 29 px = 10,5 pt). Duzen onayli prototipin baski gorunumudur
// (tasarim/prototip 06, ekranlar.md §6): lacivert baslik bandi (altin ust satir, serif baslik, alt bilgi) + altin cizgi; serif bolum basliklari
// ince cizgili, sagda kucuk altin etiket; iki sutunlu ozet tablosu; cekim tablosu ve net tutar; sayfa numarali icindekiler; krem not kutusu.
// Kapak ve mektup kendi sayfasinda; kanit bolumleri, zaman cizelgesi, kanit listesi, notlar ve butunluk ARD ARDA akar (bos sayfa yok).
// ops: text (font, color, align, track) | rect | line | image; renk ADI: ink, muted, navy, gold, rule, tint, paper, ok, alert (bant ustunde: rule = acik altin, tint = krem).
const PAPERS = { letter: { w: 1700, h: 2200 }, a4: { w: 1654, h: 2339 } };
export const SANS = "-apple-system, 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans SC', 'Noto Sans CJK SC', 'Microsoft YaHei', 'Source Han Sans SC', 'WenQuanYi Micro Hei', sans-serif";
export const SERIF = "'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, 'DejaVu Serif', 'Noto Serif CJK SC', 'Songti SC', SimSun, serif";
export const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace";
const FONT = (size, weight = 400, family = SANS) => `${weight} ${size}px ${family}`;
export function wrap(text, font, maxW, measure) {
  const out = [];
  for (const para of String(text ?? "").split("\n")) {
    if (para === "") { out.push(""); continue; }
    let cur = "";
    const tokens = /\s/.test(para) ? para.split(/(\s+)/) : Array.from(para); // bosluksuz (Han) metin karakter karakter
    for (const tok of tokens.flatMap((x) => (measure(x, font) > maxW ? Array.from(x) : [x]))) {
      if (measure(cur + tok, font) <= maxW || cur === "") cur += tok;
      else { out.push(cur.trimEnd()); cur = tok.trimStart(); }
    }
    if (cur !== "") out.push(cur.trimEnd());
  }
  return out;
}

/** images: { [storedSha256]: { w, h } } (istege bagli; varsa gorsel gercek oraniyla yerlestirilir). */
export function layoutDispute(model, paper, measure, { images = {} } = {}) {
  const P = PAPERS[paper] ?? PAPERS.letter;
  const M = 142, W = P.w - 2 * M, FOOT = 150, BOTTOM = P.h - FOOT - 36;
  const up = (x) => String(x ?? "").toLocaleUpperCase(model.lang || undefined);
  const T = model.texts ?? {};
  const fitSize = (text, size, family, weight, maxW, min) => { let z = size; while (z > min && measure(text, FONT(z, weight, family)) > maxW) z -= 1; return z; };

  const run = (starts) => {
    const pages = [];
    const startPage = {};
    let ops, y;
    const page = () => { ops = []; pages.push({ ops }); y = 0; };
    // Lacivert baslik bandi: altin buyuk harf ust satir + serif baslik + kucuk alt bilgi + 6 px altin cizgi.
    const band = (kicker, title, byline, titleSize = 60) => {
      const kf = FONT(21, 700), tf = FONT(titleSize, 700, SERIF), bf = FONT(23, 400);
      const kl = wrap(up(kicker), kf, W, measure), tl = wrap(title, tf, W, measure), bl = byline ? wrap(byline, bf, W, measure) : [];
      const lh = Math.round(titleSize * 1.16);
      const h = 92 + kl.length * 34 + tl.length * lh + (bl.length ? 14 + bl.length * 32 : 0) + 56;
      ops.push({ t: "rect", x: 0, y: 0, w: P.w, h, color: "navy" });
      let yy = 92;
      for (const l of kl) { ops.push({ t: "text", text: l, x: M, y: yy, color: "rule", font: kf, track: 4 }); yy += 34; }
      yy += 10;
      for (const l of tl) { yy += lh; ops.push({ t: "text", text: l, x: M, y: yy - Math.round(lh * 0.22), color: "paper", font: tf }); }
      if (bl.length) { yy += 14; for (const l of bl) { yy += 32; ops.push({ t: "text", text: l, x: M, y: yy - 6, color: "tint", font: bf }); } }
      ops.push({ t: "rect", x: 0, y: h, w: P.w, h: 7, color: "gold" });
      y = h + 7 + 66;
    };
    const runningBand = () => band(T.kicker ?? "", model.caseName ?? "", null, 44);
    const need = (hgt) => { if (y + hgt > BOTTOM) { page(); runningBand(); return true; } return false; };
    const put = (text, { size = 29, weight = 400, color = "ink", x = M, gap = 1.45, w = W, family = SANS } = {}) => {
      const font = FONT(size, weight, family); const lh = Math.round(size * gap);
      for (const line of wrap(text, font, w, measure)) { need(lh); ops.push({ t: "text", text: line, x, y: y + size, color, font }); y += lh; }
    };
    // Bolum basligi: serif lacivert + sagda kucuk altin buyuk harf etiket + ince cizgi.
    const heading = (title, label, room = 220) => {
      need(room);
      const f = FONT(38, 700, SERIF);
      const lw = label ? measure(up(label), FONT(20, 700)) + 4 * up(label).length : 0;
      const lines = wrap(title, f, W - (label ? lw + 24 : 0), measure);
      for (const l of lines) { y += 48; ops.push({ t: "text", text: l, x: M, y, color: "navy", font: f }); }
      if (label) ops.push({ t: "text", text: up(label), x: M + W, y: y - 4, color: "gold", font: FONT(20, 700), align: "right", track: 4 });
      y += 16; ops.push({ t: "line", x1: M, y1: y, x2: M + W, y2: y, color: "rule", width: 2 }); y += 22;
    };
    // Iki (ya da uc) sutunlu satir; her hucre kendi genisliginde sarar; altta ince ayirici.
    const row = (cells, { bold = false, sep = true, color } = {}) => {
      const pad = 13;
      const laid = cells.map((c) => ({ ...c, lines: wrap(c.text, FONT(c.size ?? 28, c.weight ?? (bold ? 700 : 400)), c.w, measure) }));
      const hgt = Math.max(...laid.map((c) => c.lines.length)) * 40 + pad * 2;
      need(hgt);
      for (const c of laid) c.lines.forEach((l, i) => ops.push({ t: "text", text: l, x: c.align === "right" ? c.x + c.w : c.x, y: y + pad + 30 + i * 40, color: c.color ?? color ?? "ink", font: FONT(c.size ?? 28, c.weight ?? (bold ? 700 : 400)), align: c.align }));
      y += hgt;
      if (sep) ops.push({ t: "line", x1: M, y1: y, x2: M + W, y2: y, color: "tint", width: 2 });
    };
    // Krem not kutusu (solda altin cizgi).
    const note = (text, { size = 26, color = "muted" } = {}) => {
      const f = FONT(size); const lines = wrap(text, f, W - 64, measure); const lh = Math.round(size * 1.5); const hgt = lines.length * lh + 40;
      need(hgt + 10);
      ops.push({ t: "rect", x: M, y, w: W, h: hgt, color: "tint" }, { t: "rect", x: M, y, w: 6, h: hgt, color: "gold" });
      lines.forEach((l, i) => ops.push({ t: "text", text: l, x: M + 32, y: y + 20 + size + i * lh, color, font: f }));
      y += hgt + 18;
    };
    const ref = (id) => { const p = starts[id]; return p ? T.pageRef?.(p) ?? String(p) : "?"; };
    // Bolum numarasi = Icindekiler'deki sira (eksik bolum numara atlatir, kaydirmaz; gorsel denetim G1).
    const contents = model.sections.find((x) => x.id === "cover")?.contents ?? [];
    const numberOf = (id) => { const i = contents.findIndex((c) => c.id === id); return i >= 0 ? i + 1 : null; };
    const flowStarts = (id) => { startPage[id] = pages.length; };

    for (const s of model.sections) {
      if (s.id === "cover") {
        page(); band(T.kicker ?? model.texts?.name ?? "", model.caseName ?? "", T.byline ?? "");
        startPage.cover = pages.length;
        heading(s.title, ""); // Ozet numarasiz; bolum numaralari Icindekiler sirasindan (G1)
        const kw = Math.round(W * 0.36);
        for (const [k, v] of s.summary) row([{ text: k, x: M, w: kw - 20, weight: 600, color: "muted" }, { text: v, x: M + kw, w: W - kw }]);
        y += 26;
        heading(T.net ?? "", s.currencies ?? "");
        const c1 = Math.round(W * 0.36), c3 = Math.round(W * 0.24);
        for (const c of s.charges) row([{ text: c.dateText ?? c.text, x: M, w: c1 - 20 }, { text: c.label ?? "", x: M + c1, w: W - c1 - c3 - 20, color: c.kind === "refund" ? "ink" : "alert" }, { text: c.amount ?? "", x: M + W - c3, w: c3, align: "right" }]);
        ops.push({ t: "line", x1: M, y1: y, x2: M + W, y2: y, color: "rule", width: 2 });
        row([{ text: T.netAmount ?? "", x: M, w: W - c3 - 20, color: "navy" }, { text: s.net, x: M + W - c3, w: c3, align: "right", color: "navy" }], { bold: true, sep: false });
        y += 26;
        const total = starts.__total;
        heading(T.contents ?? "", total ? T.pages?.(total) ?? "" : "");
        s.contents.forEach((c, i) => {
          const where = c.provided ? (c.id === "letter" ? ref("letter") : ref(c.id)) : T.notProvided ?? "";
          const label = `${i + 1}. ${c.label}`;
          const f = FONT(28); const lw = measure(`${label} · `, f);
          if (lw + measure(where, f) <= W) { need(42); ops.push({ t: "text", text: `${label} · `, x: M, y: y + 30, color: c.provided ? "ink" : "muted", font: f }, { t: "text", text: where, x: M + lw, y: y + 30, color: "muted", font: f }); y += 42; }
          else { put(label, { size: 28, color: c.provided ? "ink" : "muted", gap: 1.4 }); put(where, { size: 26, color: "muted", gap: 1.4, x: M + 40, w: W - 40 }); }
        });
        y += 22; note(s.codeInfo);
      } else if (s.id === "letter") {
        page(); band(s.kicker ?? s.title, s.subject ?? s.title, s.byline || "", 54);
        startPage.letter = pages.length;
        const body = s.body ?? s.text;
        for (const para of String(body).split(/\n{2,}/)) { put(para, { size: 30, gap: 1.5 }); y += 22; }
        put(s.signoff ?? "", { size: 30, gap: 1.5 }); put(s.signer ?? "", { size: 30, gap: 1.5, weight: 600 }); y += 30;
      } else {
        // Akan bolumler: kanitlar, zaman cizelgesi, kanit listesi, notlar, butunluk. Ilki yeni sayfada baslar.
        if (!startPage.__flow) { page(); runningBand(); startPage.__flow = true; }
        flowStarts(s.id);
        const no = numberOf(s.id);
        heading(s.title, no ? T.section?.(no) ?? "" : "", 260);
        startPage[s.id] = pages.length; // baslik yeni sayfaya tasindiysa gercek baslangic
        if (s.id === "timeline") {
          const c1 = Math.round(W * 0.3);
          for (const r of s.rows) row([{ text: r.dateText ?? "", x: M, w: c1 - 20, color: "muted", weight: 600 }, { text: r.label, x: M + c1, w: W - c1, color: r.cls === "unexpected" ? "alert" : "ink", weight: r.cls === "unexpected" ? 700 : 400 }]);
        } else if (s.id === "proofList") {
          for (const r of s.rows) {
            need(200);
            put(r.title ?? `#${r.n}`, { size: 28, weight: 700, color: "navy", gap: 1.35 }); put(r.when ?? r.recordedAt, { size: 24, color: "muted", gap: 1.4 });
            if (r.originalSha256) { put(s.labels.chosen, { size: 22, color: "muted", gap: 1.3 }); put(r.originalSha256, { size: 22, family: MONO, gap: 1.4 }); }
            if (r.storedSha256) { put(s.labels.stored, { size: 22, color: "muted", gap: 1.3 }); put(r.storedSha256, { size: 22, family: MONO, gap: 1.4 }); }
            if (r.text) put(r.text, { size: 24, color: "muted" });
            y += 10; ops.push({ t: "line", x1: M, y1: y, x2: M + W, y2: y, color: "tint", width: 2 }); y += 20;
          }
        } else if (s.id === "notes") { for (const n of s.items) { put(n, { size: 29 }); y += 12; } }
        else if (s.id === "integrity") {
          put(s.text, { size: 28, color: "ink" }); y += 14;
          put(s.countText ?? String(s.count), { size: 28, weight: 700, color: "navy" }); put(s.chainHead, { size: 22, family: MONO });
        } else { // confirmation / policy / support / statement
          for (const it of s.items) {
            need(140);
            put(it.shown ?? it.header, { size: 23, color: "muted", weight: 600, gap: 1.4 });
            if (it.fileName) put(it.fileName, { size: 29, weight: 700, color: "navy", gap: 1.4 });
            if (it.text) { y += 8; note(it.text, { size: 28, color: "ink" }); }
            if (it.embed) {
              const dim = images[it.storedSha256];
              const box = (room) => { if (!dim) return { w: Math.min(W, 1100), h: Math.min(room, 760) }; const k = Math.min(W / dim.w, room / dim.h, 2.2); return { w: Math.round(dim.w * k), h: Math.round(dim.h * k) }; };
              if (BOTTOM - y - 20 < 420) { page(); runningBand(); }
              const b = box(Math.min(BOTTOM - y - 30, 1150));
              y += 8;
              ops.push({ t: "rect", x: M - 2, y: y - 2, w: b.w + 4, h: b.h + 4, color: "rule" }, { t: "image", sha: it.storedSha256, x: M, y, maxW: b.w, maxH: b.h, fill: true, alt: it.fileName ?? "" });
              y += b.h + 26;
            }
            if (it.attach) put(it.attach, { size: 26, color: "alert", weight: 600 });
            y += 18;
          }
        }
        y += 30;
      }
    }
    return { pages, startPage };
  };

  const first = run({});
  const total = first.pages.length;
  const { pages } = run({ ...first.startPage, __total: total });
  pages.forEach((p, i) => {
    const fy = P.h - FOOT;
    p.ops.push({ t: "line", x1: M, y1: fy, x2: P.w - M, y2: fy, color: "gold", width: 2 });
    const pageText = model.footer.pageText(i + 1, total);
    const pf = FONT(22, 600); const pw = measure(pageText, pf);
    const fz = fitSize(model.footer.footer, 22, SANS, 400, W - pw - 40, 16);
    p.ops.push({ t: "text", text: model.footer.footer, x: M, y: fy + 46, color: "muted", font: FONT(fz) });
    p.ops.push({ t: "text", text: pageText, x: P.w - M, y: fy + 46, color: "muted", font: pf, align: "right" });
    const zz = fitSize(model.footer.prepared, 22, SANS, 400, W, 16);
    p.ops.push({ t: "text", text: model.footer.prepared, x: M, y: fy + 84, color: "muted", font: FONT(zz) });
  });
  return { pages, width: P.w, height: P.h };
}
