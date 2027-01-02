// Fatura hesaplari (saf; DOM yok). Tutarlar en kucuk para birimi TAMSAYISI; adet yuzde bir tamsayi (1,5 = 150).
// Vergi HESAPLANMAZ: "ek tutar" satirini ve adini kullanici kendisi yazar.
export const MAX_ITEMS = 40;
export const MAX_QTY100 = 10_000_000; // 100.000 adet

export const lineTotal = (it) => Math.round((it.qty100 * it.price) / 100);
export const itemsTotal = (inv) => inv.items.reduce((n, it) => n + lineTotal(it), 0);
export const invoiceTotal = (inv) => itemsTotal(inv) + (inv.extra?.amount ?? 0);

/** "1", "1.5", "2,25" -> 100, 150, 225; gecersizse null. */
export function parseQty(raw) {
  const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(String(raw ?? "").trim());
  if (!m) return null;
  const v = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  return v > 0 && v <= MAX_QTY100 ? v : null;
}
export const qtyText = (qty100) => (qty100 % 100 === 0 ? String(qty100 / 100) : (qty100 / 100).toFixed(2).replace(/0$/, ""));

/** Ayni isletmenin en buyuk sira numarasindan sonraki: INV-0001. */
export function nextInvoiceNumber(invoices) {
  let max = 0;
  for (const i of invoices) {
    const m = /(\d{1,9})\s*$/.exec(i.number ?? "");
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `INV-${String(max + 1).padStart(4, "0")}`;
}

/** Odendi = odeme tarihi var VE bagli gelir kaydi hala duruyor (kayit elle silinirse fatura yeniden acik sayilir). */
export function invoiceStatus(inv, entryIds, today) {
  if (inv.paidOn && entryIds.has(inv.entryId)) return "paid";
  return inv.dueDate && inv.dueDate < today ? "overdue" : "open";
}

export const byNewest = (a, b) => (a.date === b.date ? String(b.number).localeCompare(String(a.number)) : a.date < b.date ? 1 : -1);
