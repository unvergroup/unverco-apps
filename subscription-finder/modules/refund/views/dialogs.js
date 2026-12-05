// Refund Ready pencereleri: kanit ekle, onizleme, cekim ekle, ayrintilari duzenle. Hepsi openRrDialog'tan gecer (tek pencere kurali: kural 33).
import { h, btn, field, openDialog, closeAllDialogs } from "../../../core/ui.js";
import { isIsoDate, dayInZone } from "../../../core/dates.js";
import { sha256Hex } from "../../../core/sha256.js";
import { plainMoney, readMoney } from "../../finder/views/common.js";
import { addCharge, addEvidence, voidRecord, updateCaseDetails, ROLES, BILLED_BY, checkCardLast4 } from "../data.js";
import { FILE_ACCEPT, MAX_PDF_BYTES, MAX_TOTAL_BYTES, ProofError, checkSize, detectType, filesSupported } from "../proof-store.js";
import { formatSize } from "../dispute-paint.js";

/** Refund Ready penceresi: once acik tum pencereler kapanir (tek pencere), sonra yenisi acilir; kapaninca odak acan dugmeye doner (#38). */
export function openRrDialog(ctx, opts) {
  closeAllDialogs();
  const opener = document.activeElement;
  const d = openDialog({ closeLabel: ctx.i18n.t("common.close"), sheet: true, ...opts, onClose: (v) => {
    if (opener && opener.isConnected && typeof opener.focus === "function" && opener !== document.body) opener.focus({ preventScroll: true });
    if (opts.onClose) opts.onClose(v);
  } });
  queueMicrotask(() => { const first = d.dialog.querySelector(".dlg-body input:not([type=hidden]), .dlg-body select, .dlg-body textarea") || d.dialog.querySelector(".dlg-foot .primary, .dlg-foot button"); if (first) first.focus({ preventScroll: true }); });
  return d;
}

/** Ayrinti penceresinden onaya: ayrinti kapanir, onay acilir; vazgecilirse ve rota ayniysa ayrinti yeniden acilir (W2). */
export async function confirmFromDetail(ctx, detail, reopen, opts) {
  const hash = location.hash;
  detail.close();
  const ok = await ctx.confirm(opts);
  if (!ok && location.hash === hash) reopen();
  return ok;
}

const roleOptions = (t) => ROLES.map((r) => ({ value: r, label: t(`rr.proof.role.${r}`) }));
/** Dosya hatasi metni: gercek sinir ({limit}); depo doluysa kullanilan yer (F4). */
export function proofErrorText(t, e) {
  if (e.code === "too_large") return t("rr.proof.tooLargeLimit", { limit: `${Math.round((e.limitBytes ?? MAX_PDF_BYTES) / (1024 * 1024))} MB` });
  if (e.code === "too_many_pixels") return t("rr.proof.tooManyPixels");
  if (e.code === "storage_full") return t("rr.proof.storageFullUsed", { used: formatSize(e.usedBytes ?? 0), limit: formatSize(e.limitBytes ?? MAX_TOTAL_BYTES) });
  return t("rr.proof.badType");
}

/** Kanit ekle (#rr-proof-dlg). Gorsel/PDF dosyasi ya da yapistirilan metin. */
export function openProofDialog(ctx, rr, c, { role: role0 = "confirmation" } = {}) {
  const { t } = ctx.i18n;
  const d = openRrDialog(ctx, { title: t("rr.proof.add"), id: "rr-proof-dlg" });
  const files = filesSupported(ctx.adapter) && ctx.proofStore;
  const role = field({ label: t("rr.proof.role"), id: "rr-p-role", value: ROLES.includes(role0) ? role0 : "confirmation", options: roleOptions(t) });
  const file = files ? field({ label: t("rr.proof.file"), id: "rr-p-file", type: "file", attrs: { accept: FILE_ACCEPT } }) : null;
  const text = h("textarea", { id: "rr-p-text", rows: 5, maxlength: 6000, "aria-describedby": "rr-p-text-err" });
  const textErr = h("p", { class: "field-error", id: "rr-p-text-err", role: "alert" });
  const captured = field({ label: t("rr.proof.capturedOn"), id: "rr-p-captured", type: "date" });
  const warn = h("p", { class: "note rr-warn", id: "rr-p-warn", text: t("rr.proof.privacyWarn") });
  const dup = h("p", { class: "note rr-dup", id: "rr-p-dup", role: "status" });
  const fileErr = h("p", { class: "field-error", id: "rr-p-file-err", role: "alert" });
  d.body.append(warn, role.el, file ? file.el : h("p", { class: "note", text: t("rr.proof.filesOff") }), fileErr, dup,
    h("div", { class: "field" }, h("label", { for: "rr-p-text", text: t("rr.proof.paste") }), text, textErr), captured.el);
  let chosen = null;
  if (file) file.input.addEventListener("change", async () => {
    dup.textContent = ""; fileErr.textContent = ""; chosen = null;
    const f = file.input.files && file.input.files[0];
    if (!f) return;
    // Boyut ONCE (guvenlik cilasi 4): tur yalniz bas baytlarindan, sinir File.size ile; buyuk dosya hic okunmaz.
    try { checkSize(detectType(new Uint8Array(await f.slice(0, 64).arrayBuffer())), f.size); } catch (e) { fileErr.textContent = proofErrorText(t, e); return; }
    const bytes = new Uint8Array(await f.arrayBuffer());
    chosen = { bytes, name: f.name, mime: f.type };
    const sha = await sha256Hex(bytes);
    chosen.sha = sha;
    const voided = new Set(c.chain.filter((r) => r.kind === "void").map((r) => r.targetSeq));
    if (c.chain.some((r) => r.kind === "evidence" && !voided.has(r.seq) && r.originalSha256 === sha)) dup.textContent = t("rr.proof.duplicate");
  });
  const save = btn({ label: t("common.save"), cls: "primary", id: "rr-p-save", onClick: async () => {
    textErr.textContent = ""; fileErr.textContent = "";
    const cap = captured.input.value;
    if (cap && !isIsoDate(cap)) { captured.setError(t("err.date")); return; }
    save.disabled = true;
    try {
      let ev;
      const pasted = text.value;
      if (chosen) {
        const meta = await ctx.proofStore.putFile(chosen.bytes, chosen.mime, chosen.name);
        const isPdf = meta.mime === "application/pdf";
        ev = { role: role.input.value, type: isPdf ? "pdf" : "image", fileName: chosen.name, mime: meta.mime, originalSha256: meta.originalSha256, storedSha256: meta.storedSha256, bytes: meta.bytes, capturedOn: cap || undefined };
        if (!isPdf && !meta.embeddable) ctx.notify(t("rr.proof.cannotPreview"));
      } else if (pasted.trim()) {
        if (pasted.length > 5000) { textErr.textContent = t("rr.proof.textTooLong"); save.disabled = false; return; }
        ev = { role: role.input.value, type: "text", text: pasted, capturedOn: cap || undefined };
      } else { textErr.textContent = t("rr.proof.empty"); save.disabled = false; return; }
      await addEvidence(ctx.store, c.id, ev);
      if (chosen && !ctx.persistAsked) { ctx.persistAsked = true; try { await globalThis.navigator?.storage?.persist?.(); } catch { /* izin verilmediyse sorun degil */ } }
      d.close(); ctx.refresh();
    } catch (e) {
      save.disabled = false;
      if (e instanceof ProofError) fileErr.textContent = proofErrorText(t, e);
      else if (e && e.code === "text_too_long") textErr.textContent = t("rr.proof.textTooLong");
      else ctx.fail(e);
    }
  } });
  d.foot.append(btn({ label: t("common.cancel"), id: "rr-p-cancel", onClick: () => d.close() }), save);
}

/** Kanit onizleme (#rr-preview-dlg): gorsel + "Void this proof". */
export async function openPreviewDialog(ctx, rr, c, rec) {
  const { t, formatDate } = ctx.i18n;
  const reopen = () => openPreviewDialog(ctx, rr, c, rec);
  const d = openRrDialog(ctx, { title: rec.fileName || t(`rr.proof.role.${rec.role}`), id: "rr-preview-dlg" });
  const alt = t("rr.proof.alt", { role: t(`rr.proof.role.${rec.role}`), name: rec.fileName || t(`rr.proof.type.${rec.type}`), date: formatDate(dayInZone(rec.recordedAt, rec.tz), { dateStyle: "medium" }) });
  const rec0 = rec.storedSha256 && ctx.proofStore ? await ctx.proofStore.get(rec.storedSha256) : null;
  if (rec.type === "image" && rec0 && rec.mime !== "image/heic") {
    const url = URL.createObjectURL(new Blob([rec0.bytes], { type: rec0.mime }));
    const img = h("img", { class: "rr-preview-img", src: url, alt });
    img.addEventListener("load", () => setTimeout(() => URL.revokeObjectURL(url), 5000));
    img.addEventListener("error", () => { URL.revokeObjectURL(url); img.replaceWith(h("p", { class: "note", text: t("rr.proof.cannotPreview") })); });
    d.body.append(img);
  } else if (rec.type === "text") d.body.append(h("pre", { class: "rr-text", text: rec.text }));
  else d.body.append(h("p", { class: "note", text: t("rr.proof.cannotPreview") }));
  d.body.append(h("dl", { class: "rr-fp" }, rec.originalSha256 ? [h("dt", { text: t("rr.proof.fpChosen") }), h("dd", { text: rec.originalSha256 })] : null, rec.storedSha256 ? [h("dt", { text: t("rr.proof.fpStored") }), h("dd", { text: rec.storedSha256 })] : null));
  const voided = c.chain.some((r) => r.kind === "void" && r.targetSeq === rec.seq);
  d.foot.append(btn({ label: t("common.close"), id: "rr-preview-close", onClick: () => d.close() }));
  if (!voided) d.foot.append(btn({ label: t("rr.proof.void"), cls: "danger", id: "rr-void", onClick: async () => {
    const reason = h("input", { type: "text", id: "rr-void-reason", maxlength: 300, "aria-label": t("rr.proof.voidReason"), placeholder: t("rr.proof.voidReason") });
    const ok = await confirmFromDetail(ctx, d, reopen, { id: "rr-void-confirm", title: t("rr.proof.void"), message: t("rr.proof.voidMsg"), confirmLabel: t("rr.proof.void"), danger: false, extra: h("div", { class: "field" }, h("label", { for: "rr-void-reason", text: t("rr.proof.voidReason") }), reason) });
    if (!ok) return;
    try { await voidRecord(ctx.store, c.id, { targetSeq: rec.seq, reason: reason.value }); ctx.refresh(); } catch (e) { ctx.fail(e); }
  } }));
}

/** Cekim / iade ekle (#rr-charge-dlg). prefill: { date, amountMinor, currency, txnId, source }. */
export function openChargeDialog(ctx, rr, c, prefill = {}) {
  const { t } = ctx.i18n;
  const d = openRrDialog(ctx, { title: t("rr.charge.add"), id: "rr-charge-dlg" });
  const cur = prefill.currency || c.currency;
  const curs = [...new Set([cur, c.currency, rr.currency])];
  const date = field({ label: t("rr.charge.date"), id: "rr-c-date", type: "date", value: prefill.date ?? "" });
  const amount = field({ label: t("rr.field.amount"), id: "rr-c-amount", value: prefill.amountMinor ? plainMoney(prefill.amountMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" } });
  const currency = field({ label: t("rr.field.currency"), id: "rr-c-currency", value: cur, options: curs.map((x) => ({ value: x, label: x })) });
  const kind = field({ label: t("rr.charge.kind"), id: "rr-c-kind", value: "charge", options: ["charge", "refund"].map((k) => ({ value: k, label: t(`rr.charge.kind.${k}`) })) });
  d.body.append(date.el, h("div", { class: "formgrid two" }, amount.el, currency.el), kind.el);
  d.foot.append(btn({ label: t("common.cancel"), id: "rr-c-cancel", onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "rr-c-save", onClick: async () => {
    let bad = false;
    const am = readMoney(amount.input.value);
    if (!isIsoDate(date.input.value)) { date.setError(t("err.date")); bad = true; } else date.setError("");
    if (!(Number.isInteger(am) && am > 0)) { amount.setError(t("manual.errAmount")); bad = true; } else amount.setError("");
    if (bad) return;
    try {
      await addCharge(ctx.store, c.id, { kind: kind.input.value, date: date.input.value, amountMinor: am, currency: currency.input.value, txnId: prefill.txnId, source: prefill.source });
      d.close(); ctx.refresh();
    } catch (e) { ctx.fail(e); }
  } }));
}

/** Ayrintilari duzenle (yalniz anlik kopya alanlari; zincir degismez). */
export function openEditDialog(ctx, rr, c) {
  const { t } = ctx.i18n;
  const d = openRrDialog(ctx, { title: t("rr.case.edit"), id: "rr-edit-dlg" });
  const name = field({ label: t("manual.name"), id: "rr-e-name", value: c.name, attrs: { maxlength: 80 } });
  const amount = field({ label: t("rr.field.amount"), id: "rr-e-amount", value: plainMoney(c.amountMinor), attrs: { inputmode: "decimal" } });
  const billed = field({ label: t("rr.field.billedBy"), id: "rr-e-billedby", value: c.billedBy ?? "direct", options: BILLED_BY.map((b) => ({ value: b, label: t(`rr.billedBy.${b}`) })) });
  const desc = field({ label: t("rr.field.descriptor"), id: "rr-e-descriptor", value: c.descriptor ?? "", attrs: { maxlength: 120 } });
  const card = field({ label: t("rr.field.cardLast4"), id: "rr-e-card", value: c.cardLast4 ?? "", attrs: { inputmode: "numeric", autocomplete: "off" } });
  const last = field({ label: t("rr.field.lastCharge"), id: "rr-e-lastcharge", type: "date", value: c.lastChargeDate ?? "" });
  const next = field({ label: t("rr.field.nextRenewal"), id: "rr-e-nextrenewal", type: "date", value: c.nextRenewalDate ?? "" });
  const trial = field({ label: t("rr.field.trialEnd"), id: "rr-e-trialend", type: "date", value: c.trialEndDate ?? "" });
  d.body.append(name.el, h("div", { class: "formgrid two" }, amount.el, billed.el), desc.el, card.el, last.el, next.el, trial.el);
  d.foot.append(btn({ label: t("common.cancel"), onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "rr-e-save", onClick: async () => {
    const am = readMoney(amount.input.value);
    const k = checkCardLast4(card.input.value);
    if (!(Number.isInteger(am) && am >= 0)) { amount.setError(t("manual.errAmount")); return; } amount.setError("");
    if (!k.ok) { card.setError(t("rr.field.cardLast4Error")); return; } card.setError("");
    try {
      await updateCaseDetails(ctx.store, c.id, { name: name.input.value, amountMinor: am, billedBy: billed.input.value, descriptor: desc.input.value, cardLast4: card.input.value, lastChargeDate: last.input.value, nextRenewalDate: next.input.value, trialEndDate: trial.input.value });
      d.close(); ctx.refresh();
    } catch (e) { ctx.fail(e); }
  } }));
}
