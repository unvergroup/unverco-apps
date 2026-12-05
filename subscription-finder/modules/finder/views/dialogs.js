// Pencereler: abonelik ayrintisi, elle ekle / duzenle, paylasilabilir kart.
import { h, btn, field, openDialog } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { isIsoDate } from "../../../core/dates.js";
import { INTERVAL_LIST } from "../schema.js";
import { setDecision, addManual, updateManual, removeManual } from "../data.js";
import { buildShareModel, renderShareCanvas } from "../share.js";
import { canvasToBlob, deliverPng } from "../../../core/share.js";
import { isDemo, money, plainMoney, readMoney, etsyButton } from "./common.js";

export function openDetail(ctx, s) {
  const { t, formatDate } = ctx.i18n;
  const d = openDialog({ title: s.name, id: "detail-dlg", closeLabel: t("common.close") });
  d.body.append(h("p", { class: "sf-detail-sum", id: "detail-sum", text: t(s.interval === "monthly" ? "detail.sumMonthly" : s.interval === "yearly" ? "detail.sumYearly" : "detail.sum", { amount: money(ctx, s.amountMinor), freq: t(`freq.inline.${s.interval}`), year: money(ctx, s.yearlyMinor), month: money(ctx, s.monthlyMinor) }) }));
  if (s.flags.priceUp) d.body.append(h("p", { class: "note" }, icon("trend-up", { size: 14 }), " ", t("detail.priceUp", { from: money(ctx, s.flags.priceUp.from), to: money(ctx, s.flags.priceUp.to) })));
  if (s.flags.trial) d.body.append(h("p", { class: "note" }, icon("gift", { size: 14 }), " ", t("detail.trial")));
  if (s.flags.duplicate) d.body.append(h("p", { class: "note" }, icon("copy", { size: 14 }), " ", t("detail.duplicate", { date: formatDate(s.flags.duplicate[0].date, { month: "short", day: "numeric" }) })));
  if (s.charges.length) d.body.append(h("h3", { text: t("detail.history") }), h("ul", { class: "sf-history", id: "detail-history" }, [...s.charges.map((c) => ({ ...c, extra: false })), ...s.extra.map((c) => ({ ...c, extra: true }))].sort((a, b) => (a.date < b.date ? 1 : -1)).map((c) =>
    h("li", {}, h("span", { text: formatDate(c.date, { dateStyle: "medium" }) }), c.extra ? h("span", { class: "tag coral", text: t("badge.duplicate") }) : null, h("b", { class: "num", text: money(ctx, c.amountMinor) })))));
  // Tarih kendi bolunmez span'inda (zh: "12月7日" karakter arasindan kirilmaz); cumlenin geri kalani dilin kuraliyla kirilir.
  if (s.nextDate) {
    const [pre, post = ""] = t("detail.next", { date: "\u0000" }).split("\u0000");
    d.body.append(h("p", { id: "detail-next" }, pre, h("span", { class: "sf-part", text: formatDate(s.nextDate, { dateStyle: "long" }) }), post));
  }
  // Refund Ready girisleri (yalniz tam surum): iptali kaydet ya da mevcut dosyayi ac. Pencere once kapanir (kural 33).
  if (!isDemo(ctx)) d.foot.append(...[ // DOM append(null) "null" metni yazar (Kasif #8): bos oge listeye girmez
    btn({ label: t("rr.entry.keepProof"), icon: "shield", id: "rr-detail-cancel", onClick: () => { d.close(); ctx.navigate(`record/${encodeURIComponent(s.key)}`); } }),
    s.rrCase ? btn({ label: t("rr.entry.openFile"), icon: "file", id: "rr-detail-open", onClick: () => { d.close(); ctx.navigate(`case/${encodeURIComponent(s.rrCase.id)}`); } }) : null].filter(Boolean));
  const cb = field({ label: t("detail.cancelBy"), id: "detail-cancelby", type: "date", value: s.cancelBy || "", hint: t("detail.cancelByHint") });
  d.body.append(cb.el);
  d.foot.append(btn({ label: t("common.save"), cls: "primary", id: "detail-save", onClick: async () => {
    if (cb.input.value && !isIsoDate(cb.input.value)) { cb.setError(t("err.date")); return; }
    try { await setDecision(ctx.store, s.key, undefined, cb.input.value); d.close(); ctx.refresh(); } catch (e) { ctx.fail(e); }
  } }));
  if (s.source === "manual") {
    d.foot.prepend(btn({ label: t("common.edit"), id: "detail-edit", icon: "pencil", onClick: () => { d.close(); openManual(ctx, s); } }),
      btn({ label: t("common.delete"), cls: "danger", id: "detail-delete", icon: "trash", onClick: async () => {
        if (!(await ctx.confirm({ title: t("manual.deleteTitle"), message: t("manual.deleteMsg", { name: s.name }) }))) return;
        d.close(); await ctx.change(() => removeManual(ctx.store, s.id), t("manual.deleted")); ctx.refresh();
      } }));
  } else {
    d.foot.prepend(btn({ label: t("detail.notSub"), id: "detail-notsub", icon: "ban", onClick: async () => { d.close(); await ctx.markNot(s.key, s.name); } }));
  }
}

export function openManual(ctx, existing = null) {
  const { t } = ctx.i18n;
  if (isDemo(ctx) && !existing) { const d = openDialog({ title: t("demo.lockedTitle"), id: "demo-lock-dlg", closeLabel: t("common.close") }); d.body.append(h("p", { text: t("demo.lockedManual") })); d.foot.append(etsyButton(ctx)); return; }
  const d = openDialog({ title: existing ? t("manual.editTitle") : t("manual.title"), id: "manual-dlg", sheet: true, closeLabel: t("common.close") });
  const name = field({ label: t("manual.name"), id: "manual-name", value: existing?.name ?? "", attrs: { maxlength: 80, autocomplete: "off" } });
  const amount = field({ label: t("manual.amount"), id: "manual-amount", value: existing ? plainMoney(existing.amountMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" } });
  const freq = field({ label: t("manual.freq"), id: "manual-freq", value: existing?.interval ?? "monthly", options: INTERVAL_LIST.map((i) => ({ value: i, label: t(`freq.${i}`) })) });
  const next = field({ label: t("manual.next"), id: "manual-next", type: "date", value: existing?.nextDate ?? "", hint: t("manual.nextHint") });
  const note = field({ label: t("manual.note"), id: "manual-note", value: existing?.note ?? "", attrs: { maxlength: 200 } });
  d.body.append(name.el, h("div", { class: "formgrid two" }, amount.el, freq.el), next.el, note.el);
  d.foot.append(btn({ label: t("common.cancel"), id: "manual-cancel", onClick: () => d.close() }), btn({ label: t("common.save"), cls: "primary", id: "manual-save", onClick: async () => {
    let bad = false;
    const nm = name.input.value.trim(); const am = readMoney(amount.input.value);
    if (!nm) { name.setError(t("manual.errName")); bad = true; } else name.setError("");
    if (!(Number.isInteger(am) && am > 0)) { amount.setError(t("manual.errAmount")); bad = true; } else amount.setError("");
    if (next.input.value && !isIsoDate(next.input.value)) { next.setError(t("err.date")); bad = true; } else next.setError("");
    if (bad) return;
    const f = { name: nm, amountMinor: am, interval: freq.input.value, nextDate: next.input.value, note: note.input.value };
    try {
      await ctx.change(() => (existing ? updateManual(ctx.store, existing.id, f) : addManual(ctx.store, f)), existing ? t("manual.saved") : t("manual.added"));
      d.close(); ctx.navigate("found"); ctx.refresh();
    } catch (e) { ctx.fail(e); }
  } }));
  name.input.focus();
}

export async function openShare(ctx, { subs, summary }) {
  const { t } = ctx.i18n;
  const d = openDialog({ title: t("share.title"), id: "share-dlg", closeLabel: t("common.close") });
  let privacy = isDemo(ctx) ? true : ctx.prefs.privacy;
  const img = h("img", { id: "share-preview", class: "sf-share-img", alt: t("share.alt"), width: 1080, height: 1350 });
  const draw = () => { const model = buildShareModel({ subs, summary, privacy, i18n: ctx.i18n }); img.src = renderShareCanvas(model).toDataURL("image/png"); img.dataset.privacy = String(privacy); };
  const chk = h("input", { type: "checkbox", id: "share-privacy", checked: privacy, disabled: isDemo(ctx) });
  chk.addEventListener("change", () => { privacy = chk.checked; draw(); });
  d.body.append(h("div", { class: "sf-share-wrap" }, img), h("label", { class: "check" }, chk, t("share.privacy")), h("p", { class: "field-hint", text: t("share.privacyHint") }));
  d.foot.append(btn({ label: t("common.close"), id: "share-close", onClick: () => d.close() }),
    btn({ label: globalThis.navigator && typeof globalThis.navigator.share === "function" ? t("share.go") : t("share.save"), cls: "primary", icon: "share", id: "share-go", onClick: async () => {
      try {
        const blob = await canvasToBlob(renderShareCanvas(buildShareModel({ subs, summary, privacy, i18n: ctx.i18n })));
        const r = await deliverPng(blob, `${ctx.config.fileSlug}-card-${ctx.today()}.png`, { title: t("share.brand"), text: t("share.headline") });
        if (r === "downloaded") ctx.notify(t("share.downloaded")); else if (r === "shared") ctx.notify(t("share.shared"));
      } catch (e) { ctx.fail(e); }
    } }));
  draw();
}
