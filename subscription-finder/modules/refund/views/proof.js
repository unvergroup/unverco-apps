// Refund Ready ana ekrani (#/proof; prototip 02 ve 07) ve Found'daki Refund Ready durum karti (prototip 01). Hesap engine.js / data.js'te; burada yalniz gorunum.
import { h, btn } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { loadRr } from "../data.js";
import { daysBetween } from "../engine.js";
import { freqUnit } from "../../finder/views/common.js";
import { formatIn } from "../format.js";

// ---- Ortak gorunum parcalari (onayli prototip bilesenleri; refund.css rr- siniflari). Satir ici stil ve innerHTML yok: SVG ogeleri
// createElementNS ile kurulur, degrade duraklari sinifla renklenir (CSP). case.js / dispute.js / record.js de buradan alir. ----
const NS = "http://www.w3.org/2000/svg";
let uid = 0;

/** SVG ogesi: s("path", { d }) */
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined && v !== null) el.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k) el.append(k);
  return el;
}

const stops = (list) => list.map(([cls, offset]) => s("stop", { class: cls, offset }));
/** Altin cerceve + zumrut govde degradeleri; her cizim kendi kimligini alir (ayni sayfada birden cok kalkan). */
function shieldDefs(id) {
  return s("defs", {},
    s("linearGradient", { id: `rr-gold-${id}`, x1: 0, y1: 0, x2: 1, y2: 1 }, stops([["rr-g-hi", 0], ["rr-g-mid", ".35"], ["rr-g-lt", ".62"], ["rr-g-lo", 1]])),
    s("radialGradient", { id: `rr-em-${id}`, cx: ".38", cy: ".28", r: ".95" }, stops([["rr-e-hi", 0], ["rr-e-mid", ".45"], ["rr-e-lo", 1]])));
}

/** Durum kartinin zumrut kalkani: altin kenar, beyaz tik cizilir, 3 tur nefes (reduced-motion'da durgun). Dekor: aria-hidden. */
export function shield() {
  const id = ++uid;
  const d = "M28 5 L47 11.5 C47 32 41.5 44.5 28 51.5 C14.5 44.5 9 32 9 11.5 Z";
  return s("svg", { class: "rr-shield", viewBox: "0 0 56 56", "aria-hidden": "true", focusable: "false" }, shieldDefs(id),
    s("path", { d, fill: `url(#rr-em-${id})` }), s("path", { class: "rr-rim", d, stroke: `url(#rr-gold-${id})` }), s("path", { class: "rr-tick", d: "M19.5 28.5 L25.5 34.5 L37 22.5" }));
}

/** Bos durum cizimi (07): iki egik belge, zumrut kalkan, yasak halkali kart, noktali altin yorunge, teal dalga, iki kivilcim. */
export function emptyArt(label) {
  const id = ++uid;
  const big = "M150 34 L203 52 C203 112 188 152 150 176 C112 152 97 112 97 52 Z";
  const paper = (rot, x, lines) => s("g", { transform: rot }, s("rect", { class: "rr-paper1", x, y: x === 52 ? 56 : 52, width: 78, height: 100, rx: 8 }),
    ...lines.map(([x1, y, x2]) => s("line", { class: "rr-paperline", x1, y1: y, x2, y2: y })));
  return s("svg", { class: "rr-empty-art", viewBox: "0 0 300 240", role: "img", "aria-label": label },
    shieldDefs(id), s("defs", {}, s("linearGradient", { id: `rr-wf-${id}`, x1: 0, y1: 0, x2: 0, y2: 1 }, stops([["rr-wf-a", 0], ["rr-wf-b", 1]]))),
    s("path", { d: "M0 190 C 60 160, 110 210, 170 180 S 260 150, 300 160 L300 214 C 250 206, 210 232, 150 222 S 40 200, 0 226 Z", fill: `url(#rr-wf-${id})` }),
    s("path", { class: "rr-waveline", d: "M0 186 C 60 156, 110 206, 170 176 S 260 146, 300 156" }),
    s("ellipse", { class: "rr-orbit", cx: 150, cy: 120, rx: 128, ry: 88 }),
    paper("rotate(-10 92 108)", 52, [[64, 78, 112], [64, 92, 118], [64, 106, 104]]),
    paper("rotate(9 212 104)", 172, [[184, 74, 232], [184, 88, 238], [184, 102, 222]]),
    s("g", { class: "rr-bigshield" }, s("path", { d: big, fill: `url(#rr-em-${id})` }), s("path", { d: big, fill: "none", stroke: `url(#rr-gold-${id})`, "stroke-width": 5 }), s("path", { class: "rr-bigtick", d: "M126 104 L143 121 L176 88" })),
    s("g", { transform: "translate(206 140)" }, s("rect", { class: "rr-card1", x: -20, y: -13, width: 40, height: 27, rx: 4 }), s("circle", { class: "rr-ban", r: 24 }), s("line", { class: "rr-ban", x1: -17, y1: 17, x2: 17, y2: -17 })),
    s("path", { class: "rr-spark", d: "M64 40 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" }), s("path", { class: "rr-spark", d: "M248 34 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2z" }));
}

/** Rozet: simge + metin + renk (renk tek basina anlam tasimaz). kind: ok | alert | due | watch | file | muted */
export const badge = (kind, ic, text, extra = {}) => h("span", { class: `rr-badge rr-b-${kind}${extra.cls ? ` ${extra.cls}` : ""}`, ...(extra.attrs ?? {}) }, icon(ic, { size: 14, cls: extra.draw ? "i rr-draw" : "i" }), h("span", { text }));

// Durum -> rozet rengi ve Lucide simgesi (tasarim-sistemi §7 tablosu).
export const STATUS_LOOK = { watching: ["watch", "eye"], check_due: ["due", "calendar-clock"], charged_again: ["alert", "shield-alert"], clear: ["ok", "circle-check"], resolved: ["muted", "check-check"] };

/** Sayfa basligi: altin ust etiket (simgeli) + h1 + alt satir. */
export function pagehead({ eyebrow, eyebrowIcon = "shield-check", title, sub, subId }) {
  return h("header", { class: "rr-pagehead" },
    eyebrow ? h("span", { class: "rr-eyebrow" }, icon(eyebrowIcon, { size: 14 }), h("span", { text: eyebrow })) : null,
    h("h1", { text: title }),
    sub ? (sub instanceof Node ? sub : h("p", { id: subId, text: sub })) : null);
}

/** Sayac karolari (Watching teal goz, Check due amber takvim, Charged again kirmizi kalkan). ids verilirse #rr-count-* (data-value).
 *  #36: etiket sigmazsa yazi kuculmez ve sozcuk ortasindan bolunmez; DUZEN degisir (.rr-rows: tek sutun yatay satir). */
export function counters(ctx, counts, { ids = false } = {}) {
  const { tn } = ctx.i18n;
  const one = (key, kind, ic) => h("div", { class: `rr-counter rr-c-${kind}`, id: ids ? `rr-count-${key}` : undefined, "data-value": String(counts[key]) },
    h("span", { class: "rr-orb", "aria-hidden": "true" }, icon(ic, { size: 16 })), h("b", { class: "rr-num", text: String(counts[key]) }), h("span", { class: "rr-counter-l", text: tn(`rr.count.${key}`, counts[key]) }));
  const el = h("div", { class: "rr-counters", role: "group", "aria-label": ctx.i18n.t("rr.home.title") },
    one("watching", "watch", "eye"), one("checkDue", "due", "calendar-clock"), one("chargedAgain", "alert", "shield-alert"));
  fitCounters(el);
  return el;
}

/** Etiketlerden biri karoya sigmiyorsa (uzun tek sozcuk: "surveillance", "Beobachtet", Han metni) tek sutun satir duzenine gecer. */
function fitCounters(el) {
  if (typeof ResizeObserver !== "function") { el.classList.add("rr-rows"); return; }
  const check = () => {
    if (!el.isConnected || !el.getBoundingClientRect().width) return;
    el.classList.remove("rr-rows");
    const tight = [...el.querySelectorAll(".rr-counter-l")].some((x) => x.scrollWidth > x.clientWidth + 1);
    el.classList.toggle("rr-rows", tight);
  };
  new ResizeObserver(check).observe(el);
}

/** Uyari satiri (kesik altin kenar) + Yardim (H4: Yardim'i Refund Ready bolumunde acar). */
export function disclaimer(ctx, { help = true } = {}) {
  const { t } = ctx.i18n;
  return h("div", { class: "rr-disclaimer", id: "rr-disclaimer" }, icon("info", { size: 16 }), h("span", { text: t("rr.disclaimer") }),
    help ? btn({ label: t("rr.help.open"), cls: "sm rr-sec rr-btn", icon: "help", id: "rr-help", onClick: () => ctx.openHelpAt("rr") }) : null);
}

/** Parmak izi. Ekranda her zaman ilk 12 hex (mono). full=true: tam deger METINDE kalir (itiraz kontrol listesi X9: secilir, kopyalanir,
 *  ekran okuyucu okur), gorunumde ilk 12 karakterden sonra kesilir. tip: hazir title metni (cagiran punct.colon ile kurar); yoksa tam deger. */
export function fp(hex, { tip, full = false } = {}) {
  const v = String(hex ?? "");
  return h("span", { class: "rr-fprint", title: tip || v }, icon("fingerprint", { size: 14 }),
    full ? h("span", { class: "rr-fp-v", text: v }) : h("span", { class: "rr-fp-v rr-fp-short", "data-fp": v.slice(0, 12) }));
}

/** Belge kucuk resmi yer tutucusu (kagit + cizgiler). */
export const paperLines = () => h("span", { class: "rr-lines", "aria-hidden": "true" }, h("i"), h("i"), h("i"), h("i"), h("i"));

/** Harf karosu. */
export const letterTile = (name) => h("span", { class: "rr-tile", "aria-hidden": "true", text: (String(name ?? "").trim()[0] ?? "?").toUpperCase() });

// ---- Refund Ready ana ekrani ----
export const STATUS_KEY = { watching: "watching", check_due: "checkDue", charged_again: "chargedAgain", clear: "clear", resolved: "resolved" };
const FILTERS = ["all", "needsAction", "watching", "closed"];
const inFilter = (c, f) => f === "all" || (f === "needsAction" && (c.status === "check_due" || c.status === "charged_again")) || (f === "watching" && c.status === "watching") || (f === "closed" && (c.status === "clear" || c.status === "resolved"));
let filter = "all";

/** Durum rozeti (simge + metin + renk). Found kartinda, dosya listesinde ve dosya ekraninda ayni. */
export function statusTag(ctx, c) {
  const noDay = c.noCheckDay && c.status === "watching";
  const [kind, ic] = noDay ? ["muted", "circle-dashed"] : STATUS_LOOK[c.status] ?? ["muted", "circle-dashed"];
  return badge(kind, ic, ctx.i18n.t(noDay ? "rr.status.noCheckDay" : `rr.status.${STATUS_KEY[c.status]}`), { cls: `rr-status rr-st-${STATUS_KEY[c.status]}`, attrs: { "data-status": c.status } });
}

const voidedSet = (chain) => new Set(chain.filter((r) => r.kind === "void").map((r) => r.targetSeq));
const liveEvidence = (c) => { const v = voidedSet(c.chain); return c.chain.filter((r) => r.kind === "evidence" && !v.has(r.seq)); };
// Kanit dosyasindaki kontrol listesinin dort turu (AS8 B1: rozet yalniz onay kanitiyla "hepsi eklendi" diyordu).
const CHECKLIST_ROLES = ["confirmation", "policy", "support", "statement"];
/** Ek rozetler: itiraz dosyasi hazir, kanit tamam (onay kaniti var) ya da onay yok. */
export function extraBadges(ctx, c) {
  const { t } = ctx.i18n;
  const out = [];
  if (c.disputes.length) out.push(badge("file", "file-check", t("rr.badge.disputeReady"), { draw: true }));
  const roles = new Set(liveEvidence(c).map((r) => r.role));
  if (CHECKLIST_ROLES.every((k) => roles.has(k))) out.push(badge("ok", "shield-check", t("rr.badge.proofComplete"), { draw: true }));
  else if (c.cancellation?.noConfirmation) out.push(badge("muted", "circle-dashed", t("rr.record.noConfirmation")));
  return out;
}
/** En son "Charged again" cekimi (iptalden sonra, beklenmeyen). */
export const lastUnexpected = (c) => c.charges.filter((x) => x.kind === "charge" && x.cls === "unexpected").sort((a, b) => (a.date < b.date ? 1 : -1))[0] ?? null;

const md = (ctx, iso) => ctx.i18n.formatDate(iso, { month: "short", day: "numeric" });
const rel = (ctx, today, iso) => { const n = daysBetween(today, iso); return n === 0 ? ctx.i18n.t("rr.next.today") : n === 1 ? ctx.i18n.t("up.tomorrow") : n > 0 ? ctx.i18n.tn("rr.next.inDays", n) : ctx.i18n.t("rr.status.checkDue"); };

/** Found ekraninda SF ozetinin altindaki Refund Ready durum karti (01): kalkan, uc sayac, en acil dosya, siradaki kontrol. */
export function rrStatusCard(ctx, rr, today) {
  const { t } = ctx.i18n;
  const head = h("div", { class: "rr-status-head" }, shield(), h("div", {}, h("h2", { id: "rr-found-h", text: t("rr.name") }), h("p", { text: t("rr.subtitle") })));
  const card = h("section", { class: "rr-frame rr-found-rr rr-reveal", id: "rr-found-card", "aria-labelledby": "rr-found-h" });
  if (!rr.cases.length) {
    card.append(head, h("div", { class: "rr-invite" }, h("p", {}, h("b", { text: t("rr.home.empty.title") }), t("rr.home.empty.text"))));
    return card;
  }
  const right = h("div", { class: "rr-fr" });
  const charged = rr.cases.filter((c) => c.status === "charged_again").map((c) => ({ c, x: lastUnexpected(c) })).sort((a, b) => ((a.x?.date ?? "") < (b.x?.date ?? "") ? 1 : -1))[0];
  const due = rr.cases.filter((c) => c.status === "check_due").sort((a, b) => (a.checkDate < b.checkDate ? -1 : 1))[0];
  if (charged) {
    const amount = charged.x ? formatIn(ctx, charged.x.amountMinor, charged.x.currency ?? charged.c.currency) : formatIn(ctx, charged.c.amountMinor, charged.c.currency);
    right.append(h("div", { class: "rr-priority", id: "rr-found-priority", "data-id": charged.c.id }, h("span", { class: "rr-ic", "aria-hidden": "true" }, icon("shield-alert")),
      h("div", {}, h("b", { text: t("rr.home.priority", { name: charged.c.name, amount }) }), h("p", { text: t("rr.home.priorityText") })),
      h("div", { class: "rr-btnrow" }, h("a", { class: "btn rr-btn rr-gold", href: `#/case/${encodeURIComponent(charged.c.id)}`, id: "rr-found-open" }, icon("file-check", { size: 16 }), h("span", { text: t("rr.entry.openFile") })))));
  } else if (due) {
    right.append(h("div", { class: "rr-priority rr-p-due", id: "rr-found-priority", "data-id": due.id }, h("span", { class: "rr-ic", "aria-hidden": "true" }, icon("calendar-clock")),
      h("div", {}, h("b", { text: due.name }), h("p", { text: t("rr.check.question") })),
      h("div", { class: "rr-btnrow" }, h("a", { class: "btn rr-btn rr-sec", href: `#/case/${encodeURIComponent(due.id)}`, id: "rr-found-open" }, icon("calendar-clock", { size: 16 }), h("span", { text: t("rr.entry.checkFile") })))));
  }
  const next = rr.cases.filter((c) => c.status === "watching" && c.checkDate).sort((a, b) => (a.checkDate < b.checkDate ? -1 : 1))[0];
  if (next) right.append(h("p", { class: "rr-nextcheck" }, icon("calendar-check", { size: 16 }), h("span", {}, `${t("rr.record.checkDay")}${t("punct.colon")}`, h("b", { text: next.name }), ` · ${md(ctx, next.checkDate)} · ${rel(ctx, today, next.checkDate)}`)));
  card.append(h("div", { class: "rr-found-split" }, h("div", { class: "rr-fl" }, head, counters(ctx, rr.counts)), right));
  return card;
}

/** Bos durum (07): altin cerceveli kart, cizim, iki dugme, 3 adim; sayaclar 0 / 0 / 0 (sozlesme: #rr-count-* her durumda gorunur). */
function emptyView(ctx, rr) {
  const { t } = ctx.i18n;
  const title = t("rr.home.empty.title");
  const cut = title.lastIndexOf(" ");
  const h1 = h("h1", { id: "rr-empty-h" }, cut > 0 ? [title.slice(0, cut + 1), h("em", { text: title.slice(cut + 1) })] : title);
  const sample = ctx.proofStore ? h("button", { type: "button", class: "btn rr-btn rr-sec", id: "rr-sample", on: { click: async (e) => {
    const b = e.currentTarget; b.setAttribute("aria-busy", "true"); b.disabled = true;
    try { await ctx.change(() => ctx.loadSample(), t("start.sampleLoaded")); ctx.refresh(); } catch (err) { b.disabled = false; b.removeAttribute("aria-busy"); ctx.fail(err); }
  } } }, icon("sparkle", { size: 16 }), h("span", { text: t("rr.empty.try") })) : null;
  const step = (ic, b, sm) => h("li", {}, h("span", { class: "rr-ic", "aria-hidden": "true" }, icon(ic)), h("div", {}, h("b", { text: b }), h("small", { text: sm })));
  return h("section", { class: "rr-frame rr-empty rr-reveal", id: "rr-empty", "aria-labelledby": "rr-empty-h" },
    h("div", { class: "rr-cols rr-even" },
      h("div", { class: "rr-col" }, emptyArt(t("rr.empty.art"))),
      h("div", { class: "rr-col" },
        h("span", { class: "rr-eyebrow" }, icon("shield-check", { size: 14 }), h("span", { text: t("rr.name") })), h1,
        h("p", { class: "rr-lead", text: t("rr.empty.lead") }),
        h("div", { class: "rr-btnrow" }, h("a", { class: "btn primary rr-btn", href: "#/found", id: "rr-empty-go" }, icon("search", { size: 16 }), h("span", { text: t("rr.home.empty.cta") })), sample),
        h("ol", { class: "rr-how" }, step("scan-search", t("rr.empty.how1"), t("rr.empty.how1Text")), step("shield-check", t("rr.empty.how2"), t("rr.empty.how2Text")), step("file-check", t("rr.empty.how3"), t("rr.empty.how3Text"))),
        h("div", { class: "rr-empty-counts" }, counters(ctx, rr.counts, { ids: true })))));
}

/** Son etkinlik: zincir kayitlari + itiraz dosyalari, en yeni ustte. */
function activity(ctx, rr) {
  const { t } = ctx.i18n;
  const names = new Map(rr.cases.map((c) => [c.id, c.name]));
  const role = (r) => t(`rr.proof.role.${r.role}`);
  const items = [
    ...rr.chain.filter((r) => names.has(r.caseId)).map((r) => {
      const at = String(r.recordedAt ?? "");
      if (r.kind === "cancellation") return { at, ic: "shield-check", label: t("rr.case.cancelRecorded"), name: names.get(r.caseId) };
      if (r.kind === "evidence") return { at, ic: "paperclip", label: `${t("rr.tl.proofAdded")} · ${role(r)}`, name: names.get(r.caseId) };
      if (r.kind === "charge" || r.kind === "refund") return { at, ic: "receipt", label: `${t(r.kind === "refund" ? "rr.tl.refund" : "rr.tl.charge")} · ${formatIn(ctx, r.amountMinor, r.currency)}`, name: names.get(r.caseId) };
      if (r.kind === "void") return { at, ic: "circle-dashed", label: t("rr.tl.voided"), name: names.get(r.caseId) };
      return null;
    }),
    ...rr.disputes.filter((d) => names.has(d.caseId)).map((d) => ({ at: String(d.createdAt ?? ""), ic: "file-text", label: t("rr.tl.disputeCreated"), name: names.get(d.caseId) })),
  ].filter((x) => x && x.at).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 4);
  if (!items.length) return null;
  return h("section", { class: "card glass rr-card rr-reveal", id: "rr-activity", "aria-labelledby": "rr-activity-h" }, h("h2", { id: "rr-activity-h", text: t("rr.activity.title") }),
    h("ul", { class: "rr-rows" }, items.map((x) => h("li", { class: "rr-rowi" }, h("span", { class: "rr-ic", "aria-hidden": "true" }, icon(x.ic, { size: 16 })),
      h("div", { class: "rr-tx" }, h("b", { text: x.label }), h("small", { text: x.name })), h("div", { class: "rr-when", text: md(ctx, x.at.slice(0, 10)) })))));
}

function fileCard(ctx, c) {
  const { t, tn } = ctx.i18n;
  const evidence = liveEvidence(c).length;
  const sub = [c.cancelledOn ? t("rr.file.cancelledOn", { date: md(ctx, c.cancelledOn) }) : null, c.cancellation ? t(`rr.channel.${c.cancellation.channel}`) : null, tn("rr.case.proofs", evidence)].filter(Boolean).join(" · ");
  const cands = c.candidates.length;
  let line;
  const x = lastUnexpected(c);
  if (c.status === "charged_again" && x) line = h("p", { class: "rr-case-found" }, t("rr.file.chargedAfter", { amount: formatIn(ctx, x.amountMinor, x.currency ?? c.currency), date: md(ctx, x.date) }));
  else if (cands) line = h("p", { class: "rr-case-found", text: ctx.i18n.tn("rr.charge.found", cands) });
  else if (c.status === "check_due") line = h("p", { text: t("rr.check.question") });
  else if (c.status === "watching" && c.checkDate) line = h("p", {}, `${t("rr.record.checkDay")}${t("punct.colon")}`, h("b", { text: md(ctx, c.checkDate) }), ` · ${rel(ctx, ctx.today(), c.checkDate)}`);
  else if (c.status === "watching") line = h("p", { text: t("rr.record.needLastCharge") });
  else if (c.status === "clear") line = h("p", { text: t("rr.file.clear") });
  else line = h("p", { text: t("rr.status.resolved") });
  const alert = c.status === "charged_again";
  return h("a", { class: `rr-pfile glass rr-reveal${alert ? " rr-is-alert" : ""}`, href: `#/case/${encodeURIComponent(c.id)}`, "data-rr-case": "1", "data-id": c.id, "data-name": c.name, "data-status": c.status, "data-candidates": String(cands) },
    letterTile(c.name),
    h("div", { class: "rr-tx" }, h("b", { class: "rr-case-name", text: c.name }), h("small", { text: sub })),
    h("div", { class: "rr-amt rr-num" }, formatIn(ctx, c.amountMinor, c.currency), h("small", { text: freqUnit(ctx, c.interval) })),
    h("div", { class: "rr-badges" }, statusTag(ctx, c), extraBadges(ctx, c)),
    h("div", { class: "rr-more" }, line, h("span", { class: `rr-open${alert ? " rr-gold" : ""}`, "aria-hidden": "true" }, h("span", { text: t("rr.file.open") }), icon("right", { size: 16 }))));
}

export async function mountProof(ctx, root, { today, banners }) {
  const { t, tn } = ctx.i18n;
  ctx.setActions();
  const rr = await loadRr(ctx.store, today);
  if (!rr.cases.length) { // bos durum (07): baslik kartin icinde (ust etiket + h1); ayri sayfa basligi yok
    root.append(emptyView(ctx, rr), disclaimer(ctx));
    void banners;
    return;
  }
  root.append(pagehead({ title: t("rr.name"), sub: t("rr.subtitle") }));
  const need = rr.counts.checkDue + rr.counts.chargedAgain;
  root.append(h("section", { class: "rr-frame rr-reveal", id: "rr-summary", "aria-labelledby": "rr-files-h" },
    h("div", { class: "rr-status-head" }, shield(), h("div", {}, h("h2", { id: "rr-files-h", text: t("rr.home.title") }), h("p", { text: `${tn("rr.home.files", rr.cases.length)} · ${tn("rr.home.needAction", need)}` }))),
    counters(ctx, rr.counts, { ids: true })));

  const list = h("div", { class: "rr-files", id: "rr-list" });
  const chips = h("div", { class: "seg rr-seg", role: "group", "aria-label": t("rr.home.title"), id: "rr-filters" });
  const draw = () => {
    chips.replaceChildren(...FILTERS.map((f) => h("button", { type: "button", id: `rr-filter-${f}`, "aria-pressed": String(filter === f), on: { click: () => { filter = f; draw(); } } },
      t("filter.count", { label: t(`rr.filter.${f}`), n: rr.cases.filter((c) => inFilter(c, f)).length }))));
    list.replaceChildren(...rr.cases.filter((c) => inFilter(c, filter)).map((c) => fileCard(ctx, c)));
  };
  draw();

  const checks = rr.cases.filter((c) => (c.status === "watching" || c.status === "check_due") && c.checkDate).sort((a, b) => (a.checkDate < b.checkDate ? -1 : 1)).slice(0, 5);
  const next = checks.length ? h("section", { class: "card glass rr-card rr-reveal", id: "rr-next", "aria-labelledby": "rr-next-h" }, h("h2", { id: "rr-next-h", text: t("rr.next.title") }),
    h("ul", { class: "rr-rows rr-next" }, checks.map((c) => h("li", { class: "rr-rowi" }, h("span", { class: "rr-ic", "aria-hidden": "true" }, icon(c.status === "check_due" ? "calendar-clock" : "calendar-check", { size: 16 })),
      h("div", { class: "rr-tx" }, h("b", { text: c.name }), h("small", { text: t("rr.record.checkDay") })),
      h("div", { class: "rr-when" }, h("b", { text: md(ctx, c.checkDate) }), rel(ctx, today, c.checkDate)))))) : null;
  root.append(h("div", { class: "rr-cols" },
    h("div", { class: "rr-col" }, h("section", { class: "rr-o1", "aria-labelledby": "rr-files-h" }, chips, list)),
    h("div", { class: "rr-col" }, next ? h("div", { class: "rr-o2" }, next) : null, (() => { const a = activity(ctx, rr); return a ? h("div", { class: "rr-o3" }, a) : null; })())),
    disclaimer(ctx));
  void banners;
}
