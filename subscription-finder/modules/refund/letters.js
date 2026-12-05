// Mektup taslaklari: 3 tur (bank / merchant / store) x 6 dil (spec §10). Metin locales'ten (letter.*), alanlar burada doldurulur.
// Tarih / para MEKTUP DILININ Intl biciminde; birlestirmede sabit noktalama yok (punct.colon / list.sep). Mektup dili arayuz dilinden ayridir:
// buildLetter yalniz verilen i18n nesnesini kullanir. Kod iddiasi, mevzuat atfi, sure rakami yok.
// Karar 14 (a-c): bankaya giden metin YALNIZ belge anahtarlarini (letter.*, rr.doc.*) kullanir; govde etiketli satirlardir; onay alinmadiysa
// {confirmation} = rr.doc.noConfirmation. letter.closing (aliciya not) mektup metnine GIRMEZ: ekranda mektubun disinda ayri kutuda gosterilir.
import { intlLocaleFor } from "../../core/i18n.js";
import { netByCurrency, latestCancellation } from "./engine.js";
import { formatIn } from "./format.js";

export const LETTER_TYPES = Object.freeze(["bank", "merchant", "store"]);
export const BLANK = "________";
export const defaultLetterType = (billedBy) => (billedBy === "apple" || billedBy === "google" ? "store" : "bank");
export const letterTxtBytes = (letter) => new TextEncoder().encode(letter.text);

const dayText = (i18n, iso) => i18n.formatDate(iso, { dateStyle: "long" });
// Iptal: kayitli saat diliminde (cihazinki degil) tarih + saat, mektup dilinin biciminde.
export function cancelWhen(i18n, canc) {
  const d = new Date(canc.cancelledAt);
  if (!Number.isFinite(d.getTime())) return String(canc.cancelledAt ?? "");
  const fmt = (timeZone) => new Intl.DateTimeFormat(intlLocaleFor(i18n.locale), { dateStyle: "long", timeStyle: "short", timeZone }).format(d);
  try { return fmt(canc.tz); } catch { return fmt("UTC"); }
}

export function buildLetter(i18n, { type, caseRec, chain, charges, fields = {} }) {
  const { t } = i18n;
  const empty = [];
  const val = (name, v) => { const s = String(v ?? "").trim(); if (!s) { empty.push(name); return BLANK; } return s; };
  const colon = t("punct.colon"), sep = t("list.sep");
  const canc = latestCancellation(chain.filter((r) => r.kind === "cancellation"));
  const voided = new Set(chain.filter((r) => r.kind === "void").map((r) => r.targetSeq));
  const net = netByCurrency(charges);
  const proofs = chain.filter((r) => r.kind === "evidence" && !voided.has(r.seq)).map((r) => `${t(`rr.doc.role.${r.role}`)}${sep}${r.fileName || t(`rr.doc.type.${r.type}`)}`);
  const lines = charges.map((c) => `${dayText(i18n, c.date)}${colon}${formatIn({ i18n }, c.amountMinor, c.currency)}${c.kind === "refund" ? `${sep}${t("rr.doc.refund")}` : ""}`);
  const params = {
    merchant: caseRec.name,
    descriptor: val("descriptor", caseRec.descriptor),
    card: val("cardLast4", caseRec.cardLast4),
    cancelledAt: canc ? cancelWhen(i18n, canc) : BLANK,
    channel: canc ? t(`rr.doc.channel.${canc.channel}`) : BLANK,
    confirmation: canc?.noConfirmation === true && !String(canc?.confirmationNumber ?? "").trim() ? t("rr.doc.noConfirmation") : val("confirmationNumber", canc?.confirmationNumber),
    charges: lines.join("\n"),
    net: Object.entries(net).map(([cur, minor]) => formatIn({ i18n }, minor, cur)).join(sep),
    proofs: proofs.length ? proofs.map((p) => `- ${p}`).join("\n") : t("rr.doc.notProvided"),
  };
  const subject = t(`letter.${type}.subject`);
  const body = t(`letter.${type}.body`, params);
  const signer = val("signer", fields.signer);
  const text = `${subject}\n\n${body}\n\n${t("letter.signoff")}\n${signer}`;
  return { subject, body, text, empty };
}
