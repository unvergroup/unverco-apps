// Hangi faturayi hangi maas oder (saf; DOM, saat yok). Tum tutarlar tamsayi kurus.
// Kural: vadesi D olan fatura, D'ye esit ya da D'den onceki EN SON maas gununden odenir. Kullanici "One paycheck earlier"
// sectiyse bir onceki maastan. Atama motorun KENDI islevinden gelir (engine.js periodBills -> idx): ekranda ikinci kural yok.
// Gunluk tutar burada hesaplanmaz (yalniz engine.js dailyAmount).
import { payTimeline } from "./schedule.js";
import { periodBills } from "./engine.js";
import { BILL_TYPES } from "./schema.js";

export const BILL_TYPE_ICONS = Object.freeze({ rent: "house", utilities: "zap", internet: "wifi", phone: "phone", card: "card", loan: "landmark", other: "receipt" });
/** Eski kayitlarda tur yok: asgari kart odemesi "card", gerisi "other". */
export const billTypeOf = (bill) => (BILL_TYPES.includes(bill && bill.type) ? bill.type : bill && bill.kind === "debtMin" ? "card" : "other");

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);

/**
 * paycheckPlan(state, today, count = 3) -> { timeline, groups }
 * groups[k]: { k, payday, until (bir sonraki maas, haric), received, amountMinor (duzensiz gelirde gelmeden null),
 *              bills: [{ bill, due, paid, paidDate, amountMinor }], billsMinor, unpaidMinor, leftMinor (maas - faturalar; tutar yoksa null), overMinor }
 * k = 0 bu donem (son maas), 1 = sonraki maas, 2 = ondan sonraki ... (en cok 4 grup).
 */
export function paycheckPlan(state, today, count = 3) {
  const plan = state.payPlan;
  const tx = state.transactions ?? [];
  const tl = payTimeline(plan, tx, today);
  const { bounds, occurrences } = periodBills({ ...state, transactions: tx, bills: state.bills ?? [] }, tl);
  const n = Math.max(1, Math.min(4, Math.trunc(Number(count)) || 3));
  const pays = new Map(tx.filter((t) => t.source === "pay" && t.type === "income" && t.payFor).map((t) => [t.payFor, t]));
  const irregular = plan.frequency === "irregular";
  const groups = [];
  for (let k = 0; k < n; k += 1) {
    const payday = bounds[k];
    const got = pays.get(payday);
    const amountMinor = got ? got.amountMinor : irregular ? null : plan.amountMinor || 0;
    const bills = occurrences
      .filter((o) => o.idx === k && (o.paid || o.due >= plan.startDate))
      .map((o) => ({ bill: o.bill, due: o.due, paid: o.paid, paidDate: o.paid ? o.paidTx.date : "", amountMinor: o.paid ? o.paidTx.amountMinor : o.amountMinor }));
    const billsMinor = sum(bills, (b) => b.amountMinor);
    const leftMinor = amountMinor === null ? null : amountMinor - billsMinor;
    groups.push({
      k, payday, until: bounds[k + 1], received: Boolean(got), amountMinor, bills, billsMinor,
      unpaidMinor: sum(bills.filter((b) => !b.paid), (b) => b.amountMinor),
      leftMinor, overMinor: leftMinor !== null && leftMinor < 0 ? -leftMinor : 0,
    });
  }
  return { timeline: tl, groups };
}
