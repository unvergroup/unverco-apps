// Tutar alani dogrulama (saf; DOM yok): hangi hata iletisi gosterilecek.
import { moneyTooBig } from "../../../core/money.js";
import { MAX_AMOUNT } from "./schema.js";

/** Tutar alani hata anahtari: gecerliyse null; cok buyukse "amount.tooBig"; bos/harf/eksi/0 ise "setup.err.amount". signed: eksi/artı kabul (0 olmaz). */
export function amountErrorKey(text, v, { signed = false } = {}) {
  if (Number.isInteger(v) && (signed ? v !== 0 : v > 0)) return Math.abs(v) > MAX_AMOUNT ? "amount.tooBig" : null;
  return Number.isNaN(v) && moneyTooBig(text) ? "amount.tooBig" : "setup.err.amount";
}

/** Hizli ekleme tus takimi: girilen metindeki RAKAM sayisi (. ve , sayilmaz); QA_MAX_DIGITS sinirinin olcusu. */
export const qaDigitCount = (typed) => String(typed ?? "").replace(/\D/g, "").length;
