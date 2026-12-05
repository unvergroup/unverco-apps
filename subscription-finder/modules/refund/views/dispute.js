// Itiraz dosyasi ekrani (#/dispute/<id>; prototip 06): "Before you build" kontrol listesi, itiraz edilecek cekimler, mektup (tur, dil, ad),
// sayfa goruntusu onizlemesi (olceklenir), PDF / paylasim / kopyala / .txt.
import { h, btn, field } from "../../../core/ui.js";
import { dayInZone } from "../../../core/dates.js";
import { icon } from "../../../core/icons.js";
import { createI18n, loadMessages, LANGS, LANG_NAMES, LANG_DEFAULTS } from "../../../core/i18n.js";
import { deliverPdf } from "../../../core/print.js";
import { downloadText } from "../../../core/files.js";
import { sha256Hex } from "../../../core/sha256.js";
import { loadRr, recordDispute, ROLES } from "../data.js";
import { buildDisputeModel, canDispute, disputeFileName } from "../dispute-model.js";
import { LETTER_TYPES, defaultLetterType } from "../letters.js";
import { renderDisputePages, pagesToPdf, formatSize } from "../dispute-paint.js";
import { formatIn } from "../format.js";
import { openProofDialog } from "./dialogs.js";
import { lastUnexpected, disclaimer, fp, pagehead } from "./proof.js";

const CLS_KEY = { before: "before", same_day: "sameDay", after_review: "afterReview", unexpected: "unexpected" };
const ROLE_TITLE = { confirmation: "rr.pdf.confirmation", policy: "rr.pdf.policy", support: "rr.pdf.support", statement: "rr.pdf.statement", other: "rr.proof.role.other" };
const card = (id, title, ...kids) => h("section", { class: "card glass rr-card rr-reveal", "aria-labelledby": `${id}-h` }, h("h2", { id: `${id}-h` }, title), ...kids);

export async function mountDispute(ctx, root, { today, param }) {
  const { t, tn, formatDate } = ctx.i18n;
  ctx.setActions();
  let id = "";
  try { id = decodeURIComponent(param); } catch { id = param; }
  const rr = await loadRr(ctx.store, today);
  const c = rr.cases.find((x) => x.id === id);
  const head = (sub) => pagehead({ eyebrow: t("rr.name"), eyebrowIcon: "file-text", title: t("rr.dispute.title"), sub });
  if (!c) { root.append(head(), h("p", { class: "note", id: "rr-notfound", text: t("rr.notFound") }), h("a", { class: "btn primary rr-btn", href: "#/proof" }, h("span", { text: t("rr.name") }))); return; }
  if (!canDispute({ chain: c.chain })) {
    root.append(head(c.name), h("p", { class: "note", id: "rr-d-cancelfirst", text: t("rr.dispute.cancelFirst") }),
      h("a", { class: "btn primary rr-btn", href: `#/record/${encodeURIComponent(c.subKey)}` }, icon("shield-check", { size: 16 }), h("span", { text: t("rr.record.title") })));
    return;
  }
  const md = (iso) => formatDate(iso, { month: "short", day: "numeric" });
  const x0 = lastUnexpected(c);
  const el = h("div", { id: "rr-dispute", "data-id": c.id });
  root.append(head(x0 ? t("rr.dispute.subCharged", { name: c.name, date: md(x0.date) }) : c.name), el);
  const voided = new Set(c.chain.filter((r) => r.kind === "void").map((r) => r.targetSeq));
  const evidence = c.chain.filter((r) => r.kind === "evidence" && !voided.has(r.seq));

  // ---- Before you build: kanit rolleri (spec §9 sirasi); her kanit icin iki parmak izi (X9: tam deger metinde, ekranda ilk 12 hex) ----
  const roles = ROLES.filter((r) => r !== "other" || evidence.some((e) => e.role === "other"));
  const checklist = h("ul", { id: "rr-d-checklist", class: "rr-checklist" }, roles.map((role) => {
    const has = evidence.filter((r) => r.role === role);
    const last = has[has.length - 1];
    return h("li", { "data-role": role }, h("span", { class: `rr-st rr-st-${has.length ? "ok" : "no"}`, "aria-hidden": "true" }, icon(has.length ? "circle-check" : "circle-dashed")),
      h("div", {}, h("b", { text: t(ROLE_TITLE[role]) }),
        h("small", { text: has.length ? t("rr.proof.addedOn", { date: md(dayInZone(last.recordedAt, last.tz)) }) : t("rr.proof.notAdded") }),
        has.map((r) => h("div", { class: "rr-fprints", "data-seq": String(r.seq) },
          r.originalSha256 ? fp(r.originalSha256, { full: true, tip: `${t("rr.proof.fpChosen")}${t("punct.colon")}${r.originalSha256}` }) : null,
          r.storedSha256 ? fp(r.storedSha256, { full: true, tip: `${t("rr.proof.fpStored")}${t("punct.colon")}${r.storedSha256}` }) : null))),
      has.length ? h("span") : btn({ label: t("rr.proof.add"), cls: "sm rr-sec rr-btn", attrs: { "data-add-role": role }, onClick: () => openProofDialog(ctx, rr, c, { role }) }));
  }));

  // ---- Itiraz edilecek cekimler (varsayilan: iptal sonrasi beklenmeyen) ----
  const unexpected = c.charges.filter((x) => x.cls === "unexpected" && x.kind === "charge");
  const picked = new Set(unexpected.map((x) => x.seq));
  const chargeBoxes = c.charges.filter((x) => x.kind === "charge").map((x) => {
    const cb = h("input", { type: "checkbox", checked: picked.has(x.seq), "data-seq": String(x.seq) });
    cb.addEventListener("change", () => { if (cb.checked) picked.add(x.seq); else picked.delete(x.seq); refresh(); });
    return h("label", { class: `rr-cand${x.cls === "unexpected" ? " rr-c-unexpected" : ""}` }, cb,
      h("span", {}, h("b", { text: formatDate(x.date, { dateStyle: "medium" }) }), h("small", { text: [t(`rr.class.${CLS_KEY[x.cls]}`), x.source === "statement" ? t("rr.charge.fromStatement") : null].filter(Boolean).join(" · ") })),
      h("span", { class: "rr-camt rr-num", text: formatIn(ctx, x.amountMinor, x.currency) }));
  });

  // ---- Mektup: tur (dugme grubu #rr-d-type), dil (secim, 48 px), ad ----
  let letterType = defaultLetterType(c.billedBy);
  const typeSeg = h("div", { class: "seg rr-seg", role: "group", id: "rr-d-type", "aria-label": t("rr.dispute.letterType"), "data-value": letterType });
  const paintType = () => { typeSeg.dataset.value = letterType; typeSeg.querySelectorAll("[data-type]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.type === letterType))); };
  typeSeg.append(...LETTER_TYPES.map((k) => h("button", { type: "button", "data-type": k, "aria-pressed": "false", on: { click: () => { if (letterType === k) return; letterType = k; paintType(); refresh(); } } }, t(`rr.letterType.${k}`))));
  paintType();
  const lang = field({ label: t("rr.dispute.letterLang"), id: "rr-d-lang", value: ctx.i18n.lang, options: LANGS.map((l) => ({ value: l, label: LANG_NAMES[l] })) });
  const signer = field({ label: t("rr.dispute.signer"), id: "rr-d-signer", value: rr.prefs.signerName ?? "", attrs: { maxlength: 80, autocomplete: "name" } });

  const preview = h("div", { id: "rr-d-preview", class: "rr-d-preview", "aria-live": "polite" });
  const pageInfo = h("span", { class: "rr-d-pages" });
  const letterBox = h("pre", { class: "rr-letter", id: "rr-d-letter" });
  const empty = h("span", { id: "rr-d-empty", role: "status" });
  const size = h("span", { id: "rr-d-size" });
  const status = h("p", { class: "rr-quiet", id: "rr-d-status", role: "status" });

  let built = null, seq = 0, i18nL = ctx.i18n;
  const state = () => ({ caseRec: c, chain: c.chain, notes: c.notes, prefs: { signerName: signer.input.value } });
  const opts = () => ({ letterType, signer: signer.input.value, chargeSeqs: [...picked], today, graceDays: rr.prefs.checkGraceDays });
  async function letterI18n() {
    const l = lang.input.value;
    if (l === ctx.i18n.lang) return ctx.i18n;
    await loadMessages(l);
    return createI18n({ lang: l, locale: LANG_DEFAULTS[l].locale, currency: c.currency });
  }
  async function refresh() {
    const mine = ++seq;
    try {
      i18nL = await letterI18n();
      const model = buildDisputeModel(state(), i18nL, opts());
      const letter = model.sections.find((s) => s.id === "letter");
      if (mine !== seq) return;
      letterBox.textContent = letter.text;
      empty.textContent = model.empty.length ? tn("rr.dispute.emptyFields", model.empty.length) : "";
      const { pages, count } = await renderDisputePages(model, ctx.prefs.paper, { proofStore: ctx.proofStore });
      if (mine !== seq) return;
      // Ekrandaki sayfa sayisi ve boyut GERCEK PDF'ten gelir (indirilen dosyayla ayni bayt; kestirim yok).
      const bytes = pagesToPdf(pages, `${model.title}`);
      if (mine !== seq) return;
      built = { model, letter, pages, count, bytes };
      size.textContent = `${tn("rr.pdf.pages", count)} · ${t("rr.dispute.size", { size: formatSize(bytes.length) })}`;
      pageInfo.textContent = `${count > 1 ? "1–2" : "1"} / ${count}`; // dilden bagimsiz sayfa sayaci (gosterilen sayfalar / toplam)
      // Sayfa goruntuleri olceklenir (#37): telefonda yeniden akitilmaz, oran PDF sayfasiyla ayni. Ilk iki sayfa (kapak + mektup) gosterilir.
      preview.replaceChildren(...pages.slice(0, 2).map((p, i) => h("img", { alt: i ? `${t("rr.dispute.preview")} · ${t("rr.pdf.page", { n: 2, total: count })}` : t("rr.dispute.preview"), class: "rr-d-page", src: p.toDataURL("image/jpeg", 0.7) })));
    } catch (e) { if (mine === seq) ctx.fail(e); }
  }
  lang.input.addEventListener("change", refresh);
  signer.input.addEventListener("input", () => { clearTimeout(signer.timer); signer.timer = setTimeout(refresh, 250); });

  const need = async () => { if (!built) await refresh(); return built; };
  const makePdf = async () => {
    const b = await need();
    if (!b) return null;
    const bytes = b.bytes ?? pagesToPdf(b.pages, `${b.model.title}`);
    const filename = disputeFileName(c, today);
    return { bytes, filename, model: b.model };
  };
  // Itiraz kaydi PDF teslim edilmeden ONCE yazilir (karar 14i, matris #44): dosya verilip kayit eksik kalmaz.
  const record = async ({ bytes, model }, how) => recordDispute(ctx.store, c.id, { createdAt: new Date().toISOString(), pdfSha256: await sha256Hex(bytes), chainHead: model.chainHead, letterType, lang: lang.input.value, pages: built.count, chargeSeqs: [...picked].join(","), how });
  const deliver = (how) => async (e) => {
    const b = e?.currentTarget;
    if (b) { b.disabled = true; b.setAttribute("aria-busy", "true"); }
    try {
      const out = await makePdf();
      if (!out) return;
      await record(out, how);
      const r = await deliverPdf({ bytes: out.bytes, filename: out.filename, title: out.model.title });
      if (r !== "cancelled") ctx.notify(t("rr.dispute.created"));
    } catch (err) { ctx.fail(err); } finally { if (b) { b.disabled = false; b.removeAttribute("aria-busy"); } }
  };
  const copy = async () => {
    const b = await need();
    try { await globalThis.navigator.clipboard.writeText(b.letter.text); ctx.notify(t("rr.dispute.copied")); } catch { ctx.notify(t("err.generic"), "error"); }
  };
  const txt = async () => {
    const b = await need();
    downloadText(`${ctx.config.fileSlug}-letter-${today}.txt`, b.letter.text, "text/plain");
  };

  el.append(h("div", { class: "rr-cols rr-doc" },
    h("div", { class: "rr-col" },
      h("div", { class: "rr-o1" }, card("rr-d-cl", t("rr.dispute.checklist"), checklist)),
      h("div", { class: "rr-o2" }, card("rr-d-sel", t("rr.dispute.select"), h("div", { class: "rr-picks" }, chargeBoxes))),
      h("div", { class: "rr-o3" }, card("rr-d-let", t("rr.pdf.letter"), typeSeg, h("div", { class: "rr-formgrid rr-d-fields" }, lang.el, signer.el),
        h("p", { class: "rr-ipucu rr-d-emptyrow" }, icon("circle-alert", { size: 16 }), empty),
        h("p", { class: "rr-size" }, icon("file-down", { size: 16 }), size),
        h("div", { class: "rr-btnrow" },
          btn({ label: t("rr.dispute.pdf"), cls: "rr-gold rr-btn", icon: "file-down", id: "rr-d-pdf", onClick: deliver("pdf") }),
          btn({ label: t("rr.dispute.share"), cls: "rr-sec rr-btn", icon: "share", id: "rr-d-share", onClick: deliver("share") }),
          btn({ label: t("rr.dispute.copy"), cls: "rr-sec rr-btn", icon: "copy", id: "rr-d-copy", onClick: copy }),
          btn({ label: t("rr.dispute.txt"), cls: "rr-sec rr-btn", icon: "download", id: "rr-d-txt", onClick: txt })), status,
        // Aliciya not (letter.closing): mektubun DISINDA, arayuz dilinde; kopyalanan metne / .txt / PDF'e girmez (karar 14b).
        h("p", { class: "note rr-d-closing", id: "rr-d-closing", text: t("letter.closing") })))),
    h("div", { class: "rr-col" }, h("section", { class: "rr-paperwrap rr-reveal rr-o4", "aria-labelledby": "rr-d-pv-h" },
      h("h2", { class: "rr-h2", id: "rr-d-pv-h" }, h("span", { text: t("rr.dispute.preview") }), pageInfo), preview,
      h("details", { class: "rr-letterbox" }, h("summary", { text: t("rr.pdf.letter") }), letterBox)))),
    disclaimer(ctx, { help: false }));
  await refresh();
}
