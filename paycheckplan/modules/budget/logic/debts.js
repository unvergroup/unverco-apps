// Borclar (saf; DOM, saat yok). Tutarlar tamsayi kurus, yillik faiz baz puan (19,99 % = 1999).
// Bakiye = kullanicinin girdigi guncel bakiye - bu borca kaydedilen odemeler (debtId tasiyan gider kayitlari; her odeme TEK kayit).
// Tahmini bitis ayi: aylik faizle basit amortisman, yalniz girilen sayilardan; strateji / siralama / tavsiye YOK.
import { addMonths } from "../../../core/dates.js";
import { payTimeline } from "./schedule.js";
import { periodBills } from "./engine.js";

export const MAX_APR_BP = 10000; // %100
export const ESTIMATE_CAP_MONTHS = 600; // 50 yil: daha uzunsa "tooLong"

export const debtPayments = (debt, transactions) => (transactions ?? []).filter((t) => t.type === "expense" && t.debtId === debt.id);
export const debtPaidMinor = (debt, transactions) => debtPayments(debt, transactions).reduce((n, t) => n + t.amountMinor, 0);
export const debtBalance = (debt, transactions) => Math.max(0, (debt.balanceMinor || 0) - debtPaidMinor(debt, transactions));
/** Baslangic bakiyesine gore odenen pay (0-100). */
export function debtProgress(debt, transactions) {
  const start = Math.max(debt.startBalanceMinor || 0, debt.balanceMinor || 0);
  if (!(start > 0)) return 0;
  return Math.max(0, Math.min(100, ((start - debtBalance(debt, transactions)) / start) * 100));
}

/** Bir aylik faiz (tamsayi kurus, yarim yukari). */
export const monthlyInterest = (balanceMinor, aprBp) => Math.round((balanceMinor * (aprBp || 0)) / 120000);

/**
 * Tahmini bitis ayi. Odemeler bu aydan SONRAKI aydan baslar (her ay bir odeme).
 * -> { status: "done" } | { status: "noPayment" } | { status: "noCover", interestMinor } | { status: "tooLong" }
 *    | { status: "ok", months, month: "YYYY-MM", interestMinor (toplam faiz) }
 */
export function payoffEstimate({ balanceMinor, aprBp = 0, paymentMinor }, todayIso, cap = ESTIMATE_CAP_MONTHS) {
  let bal = Math.max(0, balanceMinor | 0);
  if (bal === 0) return { status: "done" };
  if (!(paymentMinor > 0)) return { status: "noPayment" };
  const first = monthlyInterest(bal, aprBp);
  if (paymentMinor <= first) return { status: "noCover", interestMinor: first };
  let months = 0, interest = 0;
  while (bal > 0) {
    if (months >= cap) return { status: "tooLong" };
    const i = monthlyInterest(bal, aprBp);
    interest += i;
    bal = bal + i - Math.min(paymentMinor, bal + i);
    months += 1;
  }
  return { status: "ok", months, month: addMonths(`${todayIso.slice(0, 7)}-01`, months).slice(0, 7), interestMinor: interest };
}

/** Borca bagli faturanin, odeme kaydedilince "odendi" sayilabilecek ilk acik vadesi: bu donem ya da sonraki maasin donemi. Yoksa null. */
export function linkedDue(state, debt, today) {
  if (!debt.billId || !state.payPlan) return null;
  const bill = (state.bills ?? []).find((b) => b.id === debt.billId);
  if (!bill) return null;
  const tl = payTimeline(state.payPlan, state.transactions ?? [], today);
  const { occurrences } = periodBills({ ...state, bills: [bill], transactions: state.transactions ?? [] }, tl);
  const o = occurrences.find((x) => !x.paid && x.idx <= 1 && x.due >= state.payPlan.startDate);
  return o ? { bill, due: o.due, amountMinor: o.amountMinor } : null;
}
