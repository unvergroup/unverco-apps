// Iptal formu (#/record/<abonelik anahtari>; prototip 03): SF aboneliginden on dolu; kaydedince dosya + zincirde iptal kaydi + SF karari "cancel" tek atomik yazmada.
// Alan gruplari: 1 Ne zaman ve nasil (kanal karolari), 2 Kontrol gunun (canli onizleme), Daha fazla ayrinti (abonelik bilgileri). Kaydet yapiskan alt cubukta.
import { h, btn, field } from "../../../core/ui.js";
import { icon } from "../../../core/icons.js";
import { isIsoDate } from "../../../core/dates.js";
import { plainMoney, readMoney, freqUnit } from "../../finder/views/common.js";
import { INTERVAL_LIST } from "../../finder/schema.js";
import { recordCancellation, loadRr, prefillFromSubscription, CHANNELS, BILLED_BY } from "../data.js";
import { checkDate, firstNoChargeInfo } from "../engine.js";
import { formatIn } from "../format.js";
import { disclaimer, letterTile, pagehead } from "./proof.js";

const pad = (n) => String(n).padStart(2, "0");
const localTime = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; } };
// Kanal karosu simgeleri (tasarim-sistemi §8)
const CHANNEL_ICON = { website: "globe", app: "phone", appStore: "store", googlePlay: "store", email: "mail", phone: "call", chat: "chat", inPerson: "person", other: "circle-dashed" };

export async function mountRecord(ctx, root, { today, param }) {
  const { t, formatDate } = ctx.i18n;
  ctx.setActions();
  let key = "";
  try { key = decodeURIComponent(param); } catch { key = param; }
  const rr = await loadRr(ctx.store, today);
  const existing = rr.cases.find((c) => c.subKey === key) ?? null;
  const sub = rr.subs.find((s) => s.key === key) ?? null;
  const pre = existing
    ? { subKey: key, name: existing.name, amountMinor: existing.amountMinor, interval: existing.interval, lastChargeDate: existing.lastChargeDate ?? "", nextRenewalDate: existing.nextRenewalDate ?? "", trialEndDate: existing.trialEndDate ?? "", descriptor: existing.descriptor ?? "", currency: existing.currency, billedBy: existing.billedBy, cardLast4: existing.cardLast4 ?? "" }
    : sub ? { ...prefillFromSubscription(sub, rr.currency), trialEndDate: "" } : { subKey: key, name: "", amountMinor: 0, interval: "monthly", lastChargeDate: "", nextRenewalDate: "", trialEndDate: "", descriptor: "", currency: rr.currency };
  const now = new Date();
  const md = (iso) => formatDate(iso, { month: "short", day: "numeric" });
  root.append(pagehead({ eyebrow: t("rr.name"), title: t("rr.record.title"), sub: t("rr.record.sub") }));

  const f = {
    name: field({ label: t("manual.name"), id: "rr-f-name", value: pre.name, attrs: { maxlength: 80, autocomplete: "off" } }),
    amount: field({ label: t("rr.field.amount"), id: "rr-f-amount", value: pre.amountMinor ? plainMoney(pre.amountMinor) : "", attrs: { inputmode: "decimal", autocomplete: "off" } }),
    interval: field({ label: t("rr.field.interval"), id: "rr-f-interval", value: pre.interval, options: INTERVAL_LIST.map((i) => ({ value: i, label: t(`freq.${i}`) })) }),
    last: field({ label: t("rr.field.lastCharge"), id: "rr-f-lastcharge", type: "date", value: pre.lastChargeDate }),
    next: field({ label: t("rr.field.nextRenewal"), id: "rr-f-nextrenewal", type: "date", value: pre.nextRenewalDate }),
    trial: field({ label: t("rr.field.trialEnd"), id: "rr-f-trialend", type: "date", value: pre.trialEndDate }),
    access: field({ label: t("rr.record.accessUntil"), id: "rr-f-accessuntil", type: "date" }),
    when: field({ label: t("rr.record.when"), id: "rr-f-when", type: "date", value: today }),
    time: field({ label: t("rr.record.time"), id: "rr-f-time", type: "time", value: localTime(now), hint: t("rr.record.tz", { zone: zone() }) }),
    // Kanal degeri bu secim kutusunda tutulur (UI sozlesmesi #rr-f-channel); ekranda kanal karolari gosterilir ve kutuyla eslesir.
    channel: field({ label: t("rr.record.channel"), id: "rr-f-channel", value: "website", options: CHANNELS.map((c) => ({ value: c, label: t(`rr.channel.${c}`) })), attrs: { tabindex: "-1" } }),
    conf: field({ label: t("rr.record.confirmation"), id: "rr-f-confirmation", attrs: { maxlength: 120, autocomplete: "off" } }),
    agent: field({ label: t("rr.record.agent"), id: "rr-f-agent", attrs: { maxlength: 80, autocomplete: "off" } }),
    billed: field({ label: t("rr.field.billedBy"), id: "rr-f-billedby", value: pre.billedBy ?? "direct", options: BILLED_BY.map((b) => ({ value: b, label: t(`rr.billedBy.${b}`) })) }),
    desc: field({ label: t("rr.field.descriptor"), id: "rr-f-descriptor", value: pre.descriptor ?? "", hint: t("rr.field.descriptorHint"), attrs: { maxlength: 120, autocomplete: "off" } }),
    card: field({ label: t("rr.field.cardLast4"), id: "rr-f-card4", value: pre.cardLast4 ?? "", attrs: { inputmode: "numeric", autocomplete: "off" } }),
  };
  f.channel.el.classList.add("sr", "rr-sel-backing");
  f.channel.el.setAttribute("aria-hidden", "true");

  // ---- Kanal karolari (simge + metin, 44 px+, secili zumrut) ----
  const chips = h("div", { class: "rr-chips", role: "group", "aria-labelledby": "rr-f-chl", id: "rr-f-chips" });
  const paintChips = () => chips.querySelectorAll("[data-channel]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.channel === f.channel.input.value)));
  chips.append(...CHANNELS.map((c) => h("button", { type: "button", class: "rr-chip", "data-channel": c, "aria-pressed": "false", on: { click: () => { f.channel.input.value = c; f.channel.input.dispatchEvent(new Event("change", { bubbles: true })); } } },
    icon(CHANNEL_ICON[c] ?? "circle-dashed", { size: 16 }), h("span", { text: t(`rr.channel.${c}`) }))));
  f.channel.input.addEventListener("change", paintChips);
  paintChips();

  // ---- On dolu abonelik seridi (alanlarla canli) ----
  const strip = h("div", { class: "rr-prefilled rr-reveal", id: "rr-f-strip" });
  const paintStrip = () => {
    const am = readMoney(f.amount.input.value);
    const parts = [t(`freq.${f.interval.input.value}`), isIsoDate(f.last.input.value) ? `${t("rr.field.lastCharge")} ${md(f.last.input.value)}` : null, isIsoDate(f.next.input.value) ? `${t("rr.field.nextRenewal")} ${md(f.next.input.value)}` : null].filter(Boolean);
    strip.replaceChildren(letterTile(f.name.input.value || "?"), h("div", {}, h("b", { text: f.name.input.value || t("manual.name") }), h("small", { text: parts.join(" · ") })),
      h("div", { class: "rr-amt rr-num" }, Number.isInteger(am) ? formatIn(ctx, am, pre.currency) : "", h("small", { text: freqUnit(ctx, f.interval.input.value) })));
  };
  for (const k of ["name", "amount", "interval", "last", "next"]) f[k].input.addEventListener("input", paintStrip);
  f.interval.input.addEventListener("change", paintStrip);
  paintStrip();

  // ---- Canli kontrol gunu onizlemesi: Cancelled -> No charge expected from -> Check day ----
  const preview = h("div", { class: "rr-livepreview", id: "rr-f-preview", "aria-live": "polite" });
  const node = (cls, ic, label, value, attrs = {}) => h("div", { class: `rr-lp${cls ? ` ${cls}` : ""}` }, h("span", { class: "rr-dot", "aria-hidden": "true" }, icon(ic, { size: 16 })), h("small", { text: label }), h("b", { ...attrs, text: value }));
  const calc = () => {
    const info = isIsoDate(f.when.input.value) ? firstNoChargeInfo({ interval: f.interval.input.value, lastChargeDate: f.last.input.value || undefined, nextRenewalDate: f.next.input.value || undefined, trialEndDate: f.trial.input.value || undefined, accessUntil: f.access.input.value || undefined, cancelledOn: f.when.input.value }) : null;
    if (!info) { preview.replaceChildren(h("p", { class: "rr-lp-need", text: t("rr.record.needLastCharge") })); return; }
    const cd = checkDate(info.date, rr.prefs.checkGraceDays);
    preview.replaceChildren(...[h("div", { class: "rr-lp-row" },
      node("rr-ok", "shield-check", t("rr.tl.cancelled"), md(f.when.input.value)),
      node("", "hourglass", t("rr.record.firstNoCharge"), md(info.date), { id: "rr-first-nocharge", "data-date": info.date }),
      node("rr-due", "calendar-check", t("rr.record.checkDay"), cd ? md(cd) : "", { id: "rr-check-day", "data-date": cd ?? "" })),
      info.source === "accessUntil" ? h("p", { class: "rr-lp-src", id: "rr-first-source", text: t("rr.record.fromMerchant") }) : null].filter(Boolean));
  };
  for (const k of ["interval", "last", "next", "trial", "access", "when"]) f[k].input.addEventListener("input", calc);
  f.interval.input.addEventListener("change", calc);
  calc();

  const noConf = h("input", { type: "checkbox", id: "rr-f-noconf" });
  const step = (n, title, text, ...kids) => h("section", { class: "card glass rr-step rr-reveal", "aria-labelledby": `rr-st${n}` },
    h("header", {}, h("span", { class: "rr-n", "aria-hidden": "true", text: String(n) }), h("div", {}, h("h2", { id: `rr-st${n}`, text: title }), text ? h("p", { text }) : null)), ...kids);
  const save = btn({ label: t("rr.record.save"), cls: "primary rr-btn", icon: "shield-check", id: "rr-f-save", type: "submit" });
  const form = h("form", { id: "rr-record-form", class: "rr-form", "data-key": key, novalidate: true, autocomplete: "off" },
    h("div", { class: "rr-cols" },
      h("div", { class: "rr-col" }, h("div", { class: "rr-steps rr-o1" }, strip,
        step(1, t("rr.record.step1"), t("rr.record.step1Text"),
          h("div", { class: "rr-formgrid" }, f.when.el, f.time.el),
          h("p", { class: "rr-field-l", id: "rr-f-chl", text: t("rr.record.channel") }), chips, f.channel.el,
          h("div", { class: "rr-formgrid" }, f.conf.el, f.agent.el),
          h("label", { class: "rr-check" }, noConf, h("span", { text: t("rr.record.noConfirmation") })),
          h("div", { class: "rr-formgrid" }, f.access.el),
          h("p", { class: "rr-ipucu rr-info" }, icon("paperclip", { size: 16 }), h("span", { text: t("rr.record.proofLater") }))))),
      h("div", { class: "rr-col" }, h("div", { class: "rr-steps rr-o2" },
        step(2, t("rr.record.step2"), t("rr.record.step2Text"), preview, h("p", { class: "rr-ipucu" }, icon("calendar-plus", { size: 16 }), h("span", { text: t("rr.ics.closedNote") }))),
        h("section", { class: "card glass rr-step rr-reveal", "aria-labelledby": "rr-st3" },
          h("details", { class: "rr-more-details", open: true }, h("summary", { id: "rr-st3" }, icon("down", { size: 16 }), h("span", { text: t("rr.record.more") })),
            h("div", { class: "rr-formgrid" }, f.name.el, f.amount.el, f.interval.el, f.last.el, f.next.el, f.trial.el, f.billed.el, f.card.el), f.desc.el)),
        h("div", { class: "rr-formfoot" }, btn({ label: t("common.cancel"), cls: "rr-sec rr-btn", id: "rr-f-cancel", onClick: () => ctx.navigate(existing ? `case/${existing.id}` : "found") }), save)))));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    for (const x of Object.values(f)) x.setError("");
    const am = readMoney(f.amount.input.value);
    let bad = false;
    if (!f.name.input.value.trim()) { f.name.setError(t("manual.errName")); bad = true; }
    if (!(Number.isInteger(am) && am >= 0)) { f.amount.setError(t("manual.errAmount")); bad = true; }
    if (!isIsoDate(f.when.input.value)) { f.when.setError(t("err.date")); bad = true; }
    for (const k of ["last", "next", "trial", "access"]) if (f[k].input.value && !isIsoDate(f[k].input.value)) { f[k].setError(t("err.date")); bad = true; }
    if (bad) { form.querySelector("[aria-invalid=true]")?.focus(); return; }
    const at = new Date(`${f.when.input.value}T${f.time.input.value || localTime(now)}`);
    if (!Number.isFinite(at.getTime())) { f.when.setError(t("err.date")); return; }
    save.disabled = true; save.setAttribute("aria-busy", "true");
    try {
      const out = await recordCancellation(ctx.store, {
        subKey: key, name: f.name.input.value, amountMinor: am, currency: pre.currency, interval: f.interval.input.value, billedBy: f.billed.input.value, descriptor: f.desc.input.value, cardLast4: f.card.input.value,
        lastChargeDate: f.last.input.value || undefined, nextRenewalDate: f.next.input.value || undefined, trialEndDate: f.trial.input.value || undefined, accessUntil: f.access.input.value || undefined,
        cancelledAt: at.toISOString(), tz: zone(), channel: f.channel.input.value, confirmationNumber: f.conf.input.value, agentName: f.agent.input.value, noConfirmation: noConf.checked && !f.conf.input.value.trim(),
      });
      ctx.notify(t("rr.record.saved"));
      ctx.navigate(`case/${out.caseId}`);
    } catch (err) {
      save.disabled = false; save.removeAttribute("aria-busy");
      // AS8 B2: kaydetmede donen hata da alana yazilir VE odak o alana gider (telefonda hata gorunur alana gelir).
      if (err && err.code === "future") { f.when.setError(t("rr.record.future")); f.when.input.focus(); }
      else if (err && (err.code === "full_number" || err.code === "bad_card")) { f.card.setError(t("rr.field.cardLast4Error")); f.card.input.focus(); }
      else ctx.fail(err);
    }
  });
  root.append(form, disclaimer(ctx, { help: false }));
}
