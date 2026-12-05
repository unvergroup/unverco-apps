// Dosya ekrani (#/case/<id>; prototip 04 + 05): iptal sonrasi cekim uyari paneli, altin cerceveli ozet (bilgi kutulari + butunluk),
// "Your proof so far", kontrol gunu, gorsel zaman cizelgesi (dugumler + kisa parmak izi), kanitlar, cekimler, eylemler, notlar.
import { h, btn } from "../../../core/ui.js";
import { dayInZone } from "../../../core/dates.js";
import { icon } from "../../../core/icons.js";
import { downloadText } from "../../../core/files.js";
import { LANG_NAMES } from "../../../core/i18n.js";
import { freqUnit } from "../../finder/views/common.js";
import { loadRr, deleteCase, setCheckAnswer, markResolved, saveNote, addCharges, missingStrongestProof, ROLES } from "../data.js";
import { cancelLocalDay, chargeDraftFromCandidate, hasStatementBox, suggestMarkClear, candidateCurrencyNote, daysBetween } from "../engine.js";
import { verifyChain } from "../chain.js";
import { buildIcs } from "../ics.js";
import { formatIn } from "../format.js";
import { openProofDialog, openChargeDialog, openPreviewDialog, openEditDialog } from "./dialogs.js";
import { statusTag, extraBadges, badge, disclaimer, fp, letterTile, pagehead, paperLines } from "./proof.js";

const CLS_KEY = { before: "before", same_day: "sameDay", after_review: "afterReview", unexpected: "unexpected" };
// Kanit rolu -> "Your proof so far" basligi (PDF bolum adlari; spec §9 sirasi)
const ROLE_TITLE = { confirmation: "rr.pdf.confirmation", policy: "rr.pdf.policy", support: "rr.pdf.support", statement: "rr.proof.role.statement" };
const PROOF_TITLE = { ...ROLE_TITLE, support: "rr.proof.role.support", other: "rr.proof.role.other" };

function notFound(ctx, root) {
  const { t } = ctx.i18n;
  ctx.setActions();
  root.append(pagehead({ eyebrow: t("rr.name"), title: t("rr.case.title") }), h("p", { class: "note", id: "rr-notfound", text: t("rr.notFound") }),
    h("a", { class: "btn primary rr-btn", href: "#/proof", id: "rr-back" }, icon("shield-check", { size: 16 }), h("span", { text: t("rr.name") })));
}

/** Kanit kucuk resmi: depodaki bayttan yerel Blob adresi; okunamazsa kagit cizgili yer tutucu kalir. */
function thumb(ctx, rec, alt, open) {
  const holder = h("button", { type: "button", class: "rr-thumb", "aria-label": alt, on: { click: open } }, paperLines());
  if (rec.type !== "image" || !rec.storedSha256 || rec.mime === "image/heic" || !ctx.proofStore) return holder;
  ctx.proofStore.get(rec.storedSha256).then((f) => {
    if (!f || !holder.isConnected) return;
    const url = URL.createObjectURL(new Blob([f.bytes], { type: f.mime }));
    const img = h("img", { src: url, alt });
    img.addEventListener("load", () => setTimeout(() => URL.revokeObjectURL(url), 5000));
    img.addEventListener("error", () => { URL.revokeObjectURL(url); img.replaceWith(paperLines()); });
    holder.replaceChildren(img);
  }).catch(() => { /* yer tutucu kalir */ });
  return holder;
}

/** Kayit dosyaya atif yapiyor ama dosya bu cihazda yok (yedekte missingFiles ya da dosya deposu olmayan tarayici; karar 14f): "File missing". */
function missingMark(ctx, sha) {
  const el = h("p", { class: "field-error rr-file-missing", "data-missing": "1", text: ctx.i18n.t("rr.proof.fileMissing") });
  if (!ctx.proofStore) return el;
  el.hidden = true;
  ctx.proofStore.has(sha).then((ok) => { if (!ok) el.hidden = false; else el.remove(); }).catch(() => { el.hidden = false; });
  return el;
}

const card = (id, title, ...kids) => h("section", { class: "card glass rr-card rr-reveal", id, "aria-labelledby": `${id}-h` }, h("h2", { id: `${id}-h` }, title), ...kids);

export async function mountCase(ctx, root, { today, param }) {
  const { t, tn, formatDate } = ctx.i18n;
  ctx.setActions();
  let id = "";
  try { id = decodeURIComponent(param); } catch { id = param; }
  const rr = await loadRr(ctx.store, today);
  const c = rr.cases.find((x) => x.id === id);
  if (!c) { notFound(ctx, root); return; }
  const fmt = (m, cur = c.currency) => formatIn(ctx, m, cur);
  const day = (iso) => formatDate(iso, { dateStyle: "medium" });
  const md = (iso) => formatDate(iso, { month: "short", day: "numeric" });
  const stamp = (iso, tz) => { try { return formatDate(iso, { dateStyle: "medium", timeStyle: "short", timeZone: tz || undefined }); } catch { return formatDate(iso, { dateStyle: "medium", timeStyle: "short" }); } };
  const canc = c.cancellation;
  const voids = new Map(c.chain.filter((r) => r.kind === "void").map((r) => [r.targetSeq, r]));
  const evidenceAll = c.chain.filter((r) => r.kind === "evidence");
  const evidenceLive = evidenceAll.filter((r) => !voids.has(r.seq));

  const el = h("div", { id: "rr-case", "data-id": c.id, "data-status": c.status });
  root.append(el);
  const sub = h("p", { id: "rr-linked" }, icon(c.linked ? "check" : "info", { size: 14 }), h("span", { text: t(c.linked ? "rr.linked" : "rr.unlinked") }));
  el.append(pagehead({ eyebrow: t("rr.case.title"), eyebrowIcon: "shield-check", title: c.name, sub }));

  // ---- Ozet (altin cerceve): harf karosu, rozetler, tutar; bilgi kutulari; butunluk satiri ----
  const verifyOut = h("p", { id: "rr-verify-result", role: "status", "aria-live": "polite" });
  const integrity = h("div", { class: "rr-integrity", id: "rr-integrity" },
    h("span", { class: "rr-ic", "aria-hidden": "true" }, icon("shield-check")),
    h("div", {}, verifyOut, h("small", { text: t("rr.pdf.integrityText") })),
    btn({ label: t("rr.verify.run"), cls: "sm rr-sec rr-btn", icon: "fingerprint", id: "rr-verify", onClick: () => verify() }));
  const facts = [
    canc ? [t("rr.tl.cancelled"), stamp(canc.cancelledAt, canc.tz), ""] : null,
    canc ? [t("rr.record.channel"), t(`rr.channel.${canc.channel}`), ""] : null,
    canc && canc.confirmationNumber ? [t("rr.record.confirmation"), canc.confirmationNumber, "rr-mono"] : null,
    [t("rr.field.billedBy"), `${t(`rr.billedBy.${c.billedBy ?? "direct"}`)}${c.cardLast4 ? ` · •• ${c.cardLast4}` : ""}`, ""],
  ].filter(Boolean);
  const head = h("section", { class: "rr-frame rr-casehead rr-reveal rr-o2", "aria-labelledby": "rr-sum-h" },
    h("div", { class: "rr-top" }, letterTile(c.name),
      h("div", { class: "rr-tx" }, h("h2", { class: "sr", id: "rr-sum-h", text: c.name }), h("div", { class: "rr-badges" }, statusTag(ctx, c), extraBadges(ctx, c))),
      h("div", { class: "rr-amt rr-num" }, fmt(c.amountMinor), h("small", { text: freqUnit(ctx, c.interval) }))),
    h("div", { class: "rr-facts" }, facts.map(([k, v, cls]) => h("div", {}, h("small", { text: k }), h("b", { class: cls || undefined, text: v })))),
    integrity);

  // ---- Ekstreden adaylar: iptal sonrasi cekim uyari paneli (04) ya da sakin kutu ----
  let found = null;
  if (hasStatementBox(c)) {
    const n = c.candidates.length;
    if (n) {
      const note = candidateCurrencyNote({ caseCurrency: c.currency, appCurrency: rr.currency });
      const cands = h("ul", { class: "rr-cands" }, c.candidates.map((x) => h("li", { class: "rr-charge" },
        h("b", { text: day(x.date) }), h("span", { class: "rr-big rr-num", text: fmt(x.amountMinor) }),
        h("small", { text: `${c.descriptor || c.name} · ${t("rr.charge.fromStatement")}` }))));
      const first = c.candidates.map((x) => x.date).sort()[0];
      found = h("section", { class: "rr-alertpanel rr-reveal rr-o1", id: "rr-found-box", "data-count": String(n), "aria-labelledby": "rr-found-h" },
        h("div", { class: "rr-top" }, h("span", { class: "rr-pulse", "aria-hidden": "true" }, icon("shield-alert")),
          h("div", {}, h("h2", { id: "rr-found-h", text: t("rr.alert.title") }), h("p", { class: "rr-calm", text: t("rr.alert.calm") }))),
        cands,
        h("div", { class: "rr-gap" },
          c.cancelledOn ? h("div", { class: "rr-c-ok" }, h("small", { text: t("rr.tl.cancelled") }), h("b", { text: md(c.cancelledOn) })) : null,
          c.firstNoCharge ? h("div", {}, h("small", { text: t("rr.tl.firstNoCharge") }), h("b", { text: md(c.firstNoCharge) })) : null,
          h("div", { class: "rr-c-alert" }, h("small", { text: t("rr.tl.charge") }), h("b", { text: md(first) }))),
        h("p", { class: "rr-quiet", text: tn("rr.charge.found", n) }),
        h("ol", { class: "rr-nextsteps" },
          h("li", {}, h("div", {}, h("b", { text: t("rr.alert.step1") }), h("small", { text: t("rr.alert.step1Text") }))),
          h("li", {}, h("div", {}, h("b", { text: t("rr.alert.step2") }), h("small", { text: t("rr.alert.step2Text") }))),
          h("li", {}, h("div", {}, h("b", { text: t("rr.alert.step3") }), h("small", { text: t("rr.alert.step3Text") })))),
        note ? h("p", { class: "rr-ipucu", id: "rr-currency-note" }, icon("circle-alert", { size: 16 }), h("span", { text: t("rr.charge.currencyMismatch", { app: note.appCurrency, file: note.caseCurrency }) })) : null,
        h("div", { class: "rr-btnrow" }, btn({ label: t("rr.charge.addFound"), cls: "primary rr-btn", icon: "shield-check", id: "rr-found-add", onClick: async () => {
          const drafts = c.candidates.map((x) => chargeDraftFromCandidate(x, c, rr.currency));
          if (drafts[0].needsDialog) { openChargeDialog(ctx, rr, c, drafts[0]); return; }
          try { await addCharges(ctx.store, c.id, drafts.map(({ needsDialog, ...d }) => d)); ctx.refresh(); } catch (e) { ctx.fail(e); }
        } })),
        h("p", { class: "rr-reassure" }, icon("shield-check", { size: 16 }), h("span", { text: t("rr.alert.reassure") })),
        h("p", { class: "rr-ipucu rr-info" }, icon("info", { size: 16 }), h("span", { text: t("rr.charge.unmatchedNote") })));
    } else { // aday yok: sakin kutu (UI sozlesmesi: #rr-found-box[data-count] her ekstre baglantili dosyada var)
      const clear = suggestMarkClear({ dataEnd: rr.dataEnd, checkDate: c.checkDate, candidates: c.candidates }) && c.status === "check_due";
      found = h("section", { class: "card glass rr-card rr-reveal rr-o4", id: "rr-found-box", "data-count": "0", "aria-labelledby": "rr-found-h" },
        h("h2", { id: "rr-found-h", text: t("rr.charge.fromStatement") }),
        clear ? h("p", { class: "rr-quiet", text: t("rr.charge.noneInStatement", { date: day(rr.dataEnd) }) }) : null,
        clear ? h("div", { class: "rr-btnrow" }, btn({ label: t("rr.charge.markClear"), cls: "rr-sec rr-btn", icon: "circle-check", id: "rr-found-clear", onClick: async () => { try { await setCheckAnswer(ctx.store, c.id, "no_charge", c.checkDate); ctx.refresh(); } catch (e) { ctx.fail(e); } } })) : null,
        h("p", { class: "rr-ipucu rr-info" }, icon("info", { size: 16 }), h("span", { text: t("rr.charge.unmatchedNote") })));
    }
  }

  // ---- Your proof so far: iptal kaydi + her kanit rolu (tamam / eksik / yok + Add) ----
  const roleItem = (role) => {
    const has = evidenceLive.filter((r) => r.role === role);
    const warn = role === "confirmation" && !has.length && canc?.noConfirmation;
    const st = has.length ? ["ok", "circle-check"] : warn ? ["warn", "circle-alert"] : ["no", "circle-dashed"];
    const small = has.length ? t("rr.proof.addedOn", { date: md(dayInZone(has[has.length - 1].recordedAt, has[has.length - 1].tz)) }) : warn ? t("rr.record.noConfirmation") : t("rr.proof.notAdded");
    return h("li", { "data-role": role }, h("span", { class: `rr-st rr-st-${st[0]}`, "aria-hidden": "true" }, icon(st[1])),
      h("div", {}, h("b", { text: t(ROLE_TITLE[role]) }), h("small", { text: small })),
      has.length ? h("span") : btn({ label: t("rr.proof.add"), cls: "sm rr-sec rr-btn", attrs: { "data-add-role": role }, onClick: () => openProofDialog(ctx, rr, c, { role }) }));
  };
  const soFar = card("rr-sofar", t("rr.case.proofSoFar"),
    h("ul", { class: "rr-checklist" },
      canc ? h("li", { "data-role": "cancellation" }, h("span", { class: "rr-st rr-st-ok", "aria-hidden": "true" }, icon("circle-check")),
        h("div", {}, h("b", { text: t("rr.case.cancelRecorded") }), h("small", { text: `${stamp(canc.cancelledAt, canc.tz)} · ${t(`rr.channel.${canc.channel}`)}` }), canc.hash ? fp(canc.hash) : null), h("span")) : null,
      ROLES.filter((r) => ROLE_TITLE[r]).map(roleItem)),
    missingStrongestProof(c.chain) ? h("p", { class: "rr-ipucu rr-info", id: "rr-missing", role: "status" }, icon("info", { size: 16 }), h("span", { text: t("rr.case.missingConfirmation") })) : null);
  soFar.classList.add("rr-o5");

  // ---- Kontrol gunu ----
  const check = card("rr-check", t("rr.record.checkDay"));
  check.classList.add("rr-o3");
  if (c.checkDate) {
    const after = c.firstNoCharge ? daysBetween(c.firstNoCharge, c.checkDate) : null;
    const ic = c.status === "check_due" ? "calendar-clock" : "calendar-check";
    check.append(h("ul", { class: "rr-rows" }, h("li", { class: "rr-rowi" }, h("span", { class: "rr-ic", "aria-hidden": "true" }, icon(ic, { size: 16 })),
      h("div", { class: "rr-tx" }, h("b", { id: "rr-check-day", "data-date": c.checkDate, text: day(c.checkDate) }), after !== null ? h("small", { text: tn("rr.check.after", after) }) : null),
      h("div", { class: "rr-when" }, statusTag(ctx, c)))));
    if (c.status === "check_due") check.append(h("p", { class: "rr-quiet rr-question", text: t("rr.check.question") }), h("div", { class: "rr-btnrow" },
      btn({ label: t("rr.check.no"), cls: "rr-sec rr-btn", icon: "circle-check", id: "rr-answer-no", onClick: async () => { try { await setCheckAnswer(ctx.store, c.id, "no_charge", c.checkDate); ctx.refresh(); } catch (e) { ctx.fail(e); } } }),
      btn({ label: t("rr.check.yes"), cls: "primary rr-btn", icon: "shield-alert", id: "rr-answer-yes", onClick: () => openChargeDialog(ctx, rr, c, { date: c.checkDate }) })));
    check.append(h("div", { class: "rr-btnrow" }, btn({ label: t("rr.ics.add"), cls: "rr-sec rr-btn", icon: "calendar-plus", id: "rr-ics", onClick: () => {
      const text = buildIcs({ caseId: c.id, checkDate: c.checkDate, summary: t("rr.ics.summary", { name: c.name }), description: `${t("rr.ics.desc", { name: c.name, date: day(c.cancelledOn) })} ${t("rr.ics.noAlert")}` });
      downloadText(`${ctx.config.fileSlug}-check-${c.checkDate}.ics`, text, "text/calendar");
    } })), h("p", { class: "rr-ipucu rr-info" }, icon("info", { size: 16 }), h("span", { text: t("rr.ics.closedNote") })));
  } else check.append(h("p", { class: "rr-quiet", id: "rr-no-check", text: t("rr.record.needLastCharge") }));

  // ---- Zaman cizelgesi (05): dugumler + baglanti cizgisi + kisa parmak izi ----
  const tl = [];
  const dispLabel = (d) => [d.letterType ? t(`rr.letterType.${d.letterType}`) : null, d.lang && LANG_NAMES[d.lang] ? LANG_NAMES[d.lang] : null].filter(Boolean).join(" · ");
  if (c.lastChargeDate) tl.push({ date: c.lastChargeDate, seq: 0, kind: "lastCharge", node: ["", "receipt"], d: day(c.lastChargeDate), title: `${t("rr.tl.lastCharge")} · ${fmt(c.amountMinor)}` });
  for (const r of c.chain) {
    const v = voids.get(r.seq);
    const base = { seq: r.seq, kind: r.kind, hash: r.hash, voided: Boolean(v) };
    if (r.kind === "cancellation") tl.push({ ...base, date: cancelLocalDay(r.cancelledAt, r.tz), node: ["ok", "shield-check"], d: stamp(r.cancelledAt, r.tz), title: `${t("rr.tl.cancelled")} · ${t(`rr.channel.${r.channel}`)}`, text: r.confirmationNumber ? `${t("rr.record.confirmation")}${t("punct.colon")}${r.confirmationNumber}` : r.noConfirmation ? t("rr.record.noConfirmation") : "" });
    else if (r.kind === "evidence") tl.push({ ...base, date: dayInZone(r.recordedAt, r.tz), node: ["ok", r.type === "image" ? "image" : r.type === "pdf" ? "file-text" : "paperclip"], d: stamp(r.recordedAt, r.tz), title: `${t("rr.tl.proofAdded")} · ${t(`rr.proof.role.${r.role}`)}`, text: [t(`rr.proof.type.${r.type}`), r.fileName].filter(Boolean).join(" · "), void: v });
    else if (r.kind === "charge" || r.kind === "refund") {
      const ch = c.charges.find((x) => x.seq === r.seq);
      const cls = ch?.cls ?? "before";
      const alert = r.kind === "charge" && cls === "unexpected";
      tl.push({ ...base, date: r.date, node: [alert ? "alert" : "", alert ? "shield-alert" : "receipt"], alert, d: day(r.date), title: `${r.kind === "refund" ? t("rr.tl.refund") : t(`rr.class.${CLS_KEY[cls]}`)} · ${fmt(r.amountMinor, r.currency)}`, text: [r.descriptor, r.source === "statement" ? t("rr.charge.fromStatement") : null].filter(Boolean).join(" · ") });
    } else if (r.kind === "void") tl.push({ ...base, date: dayInZone(r.recordedAt, r.tz), node: ["muted", "circle-dashed"], d: stamp(r.recordedAt, r.tz), title: t("rr.tl.voided"), text: r.reason ?? "" });
  }
  if (c.firstNoCharge) tl.push({ date: c.firstNoCharge, seq: 0, kind: "firstNoCharge", node: ["watch", "hourglass"], pending: true, d: day(c.firstNoCharge), title: t("rr.record.firstNoCharge") });
  if (c.checkDate) tl.push({ date: c.checkDate, seq: 0, kind: "checkDay", node: ["due", "calendar-check"], d: day(c.checkDate), title: t("rr.tl.checkDay") });
  for (const d of c.disputes) tl.push({ date: String(d.createdAt ?? "").slice(0, 10), seq: 0, kind: "dispute", node: ["file", "file-check"], d: d.createdAt ? stamp(d.createdAt) : "", title: t("rr.tl.disputeCreated"), text: dispLabel(d) });
  tl.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.seq - b.seq));
  const records = c.chain.length;
  const tlCard = card("rr-tl", [h("span", { text: t("rr.case.timeline") }), badge("muted", "history", tn("rr.case.records", records))],
    h("ol", { class: "rr-tl", id: "rr-timeline" }, tl.map((e) => h("li", { "data-seq": String(e.seq), "data-kind": e.kind, "data-date": e.date, class: e.voided ? "voided" : undefined, "data-voided": e.voided ? "1" : undefined },
      h("span", { class: `rr-node${e.node[0] ? ` rr-n-${e.node[0]}` : ""}`, "aria-hidden": "true" }, icon(e.node[1], { size: 16 })),
      h("div", { class: `rr-ev${e.alert ? " rr-ev-alert" : ""}${e.pending ? " rr-ev-pending" : ""}` },
        h("span", { class: "rr-d", text: e.d }), h("b", { text: e.title }), e.text ? h("p", { text: e.text }) : null,
        e.void ? h("p", { class: "rr-void-note", text: `${t("rr.tl.voided")}${t("punct.colon")}${e.void.reason}` }) : null,
        e.hash ? fp(e.hash) : null)))));
  tlCard.classList.add("rr-o6");

  // ---- Kanitlar ----
  const proofs = h("ul", { class: "rr-proofs", id: "rr-proofs" }, [...evidenceAll].reverse().map((r) => {
    const v = voids.get(r.seq);
    const added = day(dayInZone(r.recordedAt, r.tz));
    const alt = t("rr.proof.alt", { role: t(`rr.proof.role.${r.role}`), name: r.fileName || t(`rr.proof.type.${r.type}`), date: added });
    return h("li", { "data-seq": String(r.seq), class: v ? "voided" : "", "data-voided": v ? "1" : undefined },
      thumb(ctx, r, alt, () => openPreviewDialog(ctx, rr, c, r)),
      h("div", { class: "rr-proof-main" }, h("b", { text: t(PROOF_TITLE[r.role] ?? "rr.proof.role.other") }), h("small", { text: [r.fileName, t(`rr.proof.type.${r.type}`), t("rr.proof.addedOn", { date: md(dayInZone(r.recordedAt, r.tz)) })].filter(Boolean).join(" · ") }),
        r.type === "text" ? h("details", { class: "rr-textbox" }, h("summary", { text: t("rr.proof.type.text") }), h("p", { class: "rr-text", text: r.text })) : null,
        r.type === "image" && r.mime === "image/heic" ? h("p", { class: "field-hint", text: t("rr.proof.cannotPreview") }) : null,
        r.storedSha256 ? missingMark(ctx, r.storedSha256) : null,
        v ? h("p", { class: "rr-void-note", text: `${t("rr.tl.voided")}${t("punct.colon")}${v.reason}` }) : null));
  }));
  const proofCard = card("rr-proofcard", [h("span", { text: tn("rr.case.proofs", evidenceLive.length) }),
    h("button", { type: "button", class: "rr-linkbtn", id: "rr-add-proof", on: { click: () => openProofDialog(ctx, rr, c) } }, icon("plus", { size: 16 }), h("span", { text: t("rr.proof.add") }))], proofs);
  proofCard.classList.add("rr-o7");

  // ---- Cekimler ----
  const chargesEl = h("ul", { class: "rr-rows", id: "rr-charges" }, c.charges.map((x) => {
    const alert = x.cls === "unexpected" && x.kind === "charge";
    return h("li", { "data-seq": String(x.seq), "data-cls": x.cls, class: `rr-rowi${alert ? " rr-unexpected" : ""}` },
      h("span", { class: "rr-ic", "aria-hidden": "true" }, icon(alert ? "shield-alert" : "receipt", { size: 16 })),
      h("div", { class: "rr-tx" }, h("b", { text: day(x.date) }),
        alert ? badge("alert", "shield-alert", t("rr.class.unexpected")) : h("small", { text: x.kind === "refund" ? t("rr.charge.kind.refund") : t(`rr.class.${CLS_KEY[x.cls]}`) })),
      h("div", { class: "rr-when" }, h("b", { class: "rr-num", text: `${x.kind === "refund" ? "−" : ""}${fmt(x.amountMinor, x.currency)}` }), x.source === "statement" ? t("rr.charge.fromStatement") : ""));
  }));
  const chargeCard = card("rr-chargecard", tn("rr.case.charges", c.charges.length), chargesEl,
    c.fullyRefunded ? h("p", { class: "rr-quiet", id: "rr-refunded", text: t("rr.charge.fullyRefunded") }) : null);
  chargeCard.classList.add("rr-o8");

  // ---- Eylemler ----
  const charged = c.status === "charged_again";
  const actions = card("rr-actions", t("rr.case.actions"), h("div", { class: "rr-acts" },
    btn({ label: t("rr.dispute.build"), cls: `rr-btn ${charged ? "rr-gold" : "rr-sec"}`, icon: "file-text", id: "rr-build-dispute", onClick: () => ctx.navigate(`dispute/${encodeURIComponent(c.id)}`) }),
    btn({ label: t("rr.charge.add"), cls: "rr-sec rr-btn", icon: "receipt", id: "rr-add-charge", onClick: () => openChargeDialog(ctx, rr, c) }),
    btn({ label: t("rr.case.edit"), cls: "rr-sec rr-btn", icon: "pencil", id: "rr-edit", onClick: () => openEditDialog(ctx, rr, c) }),
    c.status !== "resolved" ? btn({ label: t("rr.charge.markResolved"), cls: "rr-sec rr-btn", icon: "check-check", id: "rr-mark-resolved", onClick: async () => { try { await markResolved(ctx.store, c.id, true); ctx.refresh(); } catch (e) { ctx.fail(e); } } }) : null,
    btn({ label: t("rr.case.delete"), cls: "rr-danger rr-btn", icon: "trash", id: "rr-delete", onClick: async () => {
      if (!(await ctx.confirm({ title: t("rr.case.delete"), message: t("rr.case.deleteConfirm"), confirmLabel: t("common.delete") }))) return;
      try { await ctx.change(() => deleteCase(ctx.store, c.id), t("rr.case.deleted"), { sweep: true }); ctx.navigate("proof"); } catch (e) { ctx.fail(e); }
    } })));
  actions.classList.add("rr-o9");

  // ---- Notlar ----
  const note = h("textarea", { id: "rr-note", rows: 3, maxlength: 2000, "aria-labelledby": "rr-notes-h" });
  note.value = c.notes[0]?.text ?? "";
  const notes = card("rr-notes", t("rr.case.notes"), note, h("div", { class: "rr-btnrow" }, btn({ label: t("common.save"), cls: "rr-sec rr-btn", id: "rr-note-save", onClick: async () => { try { await saveNote(ctx.store, c.id, note.value); ctx.notify(t("done.saved")); } catch (e) { ctx.fail(e); } } })));
  notes.classList.add("rr-o9");

  // Telefonda tek sutun (order ile: uyari, ozet, kontrol gunu, eksik/var kanit, zaman cizelgesi, kanitlar, cekimler, eylemler, notlar);
  // genis ekranda ozet ustte tam genislik, solda uyari + zaman cizelgesi, sagda kontrol gunu + kanit durumu + kanitlar + cekimler + eylemler.
  el.append(h("div", { class: "rr-cols rr-case-cols" },
    h("div", { class: "rr-col rr-col-head" }, head),
    h("div", { class: "rr-col" }, found && found.classList.contains("rr-alertpanel") ? found : null, tlCard),
    h("div", { class: "rr-col" }, check, soFar, found && !found.classList.contains("rr-alertpanel") ? found : null, proofCard, chargeCard, actions, notes)));
  el.append(h("a", { class: "btn rr-btn rr-sec rr-back", href: "#/proof", id: "rr-back" }, icon("shield-check", { size: 16 }), h("span", { text: t("rr.name") })), disclaimer(ctx, { help: false }));

  // ---- Butunluk dogrulamasi: acilista bir kez, "Verify" ile yeniden. Degisen kayit zaman cizelgesinde isaretlenir (D2). ----
  async function verify() {
    const r = await verifyChain(c.chain);
    integrity.dataset.ok = r.ok ? "1" : "0";
    for (const li of el.querySelectorAll("#rr-timeline li.rr-changed")) li.classList.remove("rr-changed");
    if (r.ok) verifyOut.textContent = tn("rr.verify.ok", r.checked);
    else {
      verifyOut.textContent = r.problems.map((p) => `#${p.seq} ${t(p.kind === "changed" ? "rr.verify.changed" : "rr.verify.broken")}`).join(t("list.sep"));
      for (const p of r.problems) el.querySelector(`#rr-timeline li[data-seq="${p.seq}"]`)?.classList.add("rr-changed");
    }
  }
  verify().catch(() => { /* Verify dugmesi yeniden dener */ });
}
