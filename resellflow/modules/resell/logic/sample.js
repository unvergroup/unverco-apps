// Ornek veri (uydurma; gercek kisi / marka adi yok): 60 urun, bu yil 35 + gecen yil 15 satis, 7 platform, 2 konsinye sahibi, 1 iade, 2 eski urun.
// Saf ve belirlenimci: tarihler "bugun"e gore uretilir (ornek her acilista guncel gorunur), gelecek tarih yoktur. Kayitlar "sample" isaretlidir.
import { addDays, daysInMonth, toIso } from "../../../core/dates.js";
import { cleanItem, cleanPayout, payoutOf } from "./items.js";

// [urun no (sample.item.N), kategori, marka, alis (kurus), satis (kurus)]
const CATALOG = [
  [1, 1, 1, 1400, 7800], [2, 4, 2, 1200, 6400], [3, 3, 3, 900, 5200], [4, 1, 4, 700, 3800], [5, 5, 5, 2200, 9400], [6, 2, 6, 500, 3400],
  [7, 6, 7, 400, 2900], [8, 7, 8, 600, 3100], [9, 3, 2, 1500, 7200], [10, 4, 1, 300, 2400], [11, 4, 5, 1800, 8600], [12, 5, 3, 1100, 4700],
  [13, 5, 7, 3200, 11800], [14, 2, 6, 900, 5600], [15, 2, 8, 450, 2800], [16, 6, 7, 1000, 5400], [17, 7, 8, 800, 4200], [18, 1, 4, 600, 3600],
  [19, 3, 3, 800, 4400], [20, 4, 2, 350, 2600], [21, 5, 5, 1600, 6900], [22, 6, 1, 200, 1900], [23, 7, 6, 350, 2200], [24, 1, 4, 850, 4900],
];
// [platform, kesinti yuzdesi * 100, sabit kesinti, alicidan alinan kargo, kargo etiketi]
const CHANNELS = [
  ["ebay", 1325, 30, 850, 790], ["poshmark", 2000, 0, 0, 0], ["mercari", 1000, 0, 0, 620], ["vinted", 0, 0, 0, 0],
  ["etsy", 950, 45, 699, 640], ["depop", 1000, 0, 500, 500], ["facebook", 0, 0, 0, 0],
];
const CHANNEL_ORDER = [0, 1, 0, 2, 3, 0, 4, 1, 5, 2, 6, 0, 3, 4];
const SEASON = [2, 2, 3, 3, 3, 2, 2, 3, 3, 4, 4, 4]; // bu yil: mevsim dalgasi (toplam 35)
const LAST_YEAR = [1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 2, 2]; // gecen yil: 15 satis
export const SAMPLE_SALES = Object.freeze({ thisYear: 35, lastYear: 15 });

/** total adedi agirliklara gore dagitir; her dilim en az 1 alir (en buyuk kalan yontemi). */
function spread(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  const rest = total - weights.length;
  const exact = weights.map((w) => (rest * w) / sum);
  const out = exact.map((x) => 1 + Math.floor(x));
  const order = exact.map((x, k) => [x - Math.floor(x), k]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  for (let n = total - out.reduce((a, b) => a + b, 0), k = 0; n > 0; n -= 1, k += 1) out[order[k][1]] += 1;
  return out;
}
function saleDates(year, counts, lastDay) {
  return counts.flatMap((n, m) => {
    const len = m === counts.length - 1 && lastDay ? lastDay : daysInMonth(year, m + 1);
    // Her ucuncu satis bir oncekiyle ayni gune duser (gunluk tabloda cok satisli gunler olsun).
    return Array.from({ length: n }, (_, k) => toIso(year, m + 1, Math.min(len, Math.floor((((k % 3 === 2 ? k - 1 : k) + 0.5) * len) / n) + 1)));
  });
}

/** -> { items, payouts } (kimlik / zaman damgasi yok; depo ekler). pf(anahtar) -> platform kimligi. */
export function buildResellSample(today, t, businessId, pf) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const owners = [t("sample.item.consignor"), t("sample.item.consignor2")];
  let n = 0;
  const make = (extra, { cost, acquired } = {}) => {
    const [no, cat, brand, baseCost] = CATALOG[n % CATALOG.length];
    const k = n++;
    return cleanItem({ businessId, title: t(`sample.item.${no}`), category: t(`sample.item.cat${cat}`), brand: t(`sample.item.brand${brand}`),
      source: t(`sample.item.src${(k % 5) + 1}`), bin: t(`sample.item.bin${((k * 3) % 8) + 1}`), sku: `RF-${101 + k}`, costMinor: cost ?? baseCost, acquired, status: "stock", source2: "sample", ...extra });
  };
  const sell = (saleDate, k, boost, owner) => {
    const [, , , , price] = CATALOG[n % CATALOG.length];
    const [key, bp, fixed, charged, label] = CHANNELS[CHANNEL_ORDER[k % CHANNEL_ORDER.length]];
    const saleMinor = Math.round((price * (boost + ((k * 7) % 9) * 3)) / 100);
    return make({ status: "sold", soldOn: pf(key), saleDate, saleMinor, shipChargedMinor: charged, shipCostMinor: label,
      feeMinor: bp || fixed ? Math.round(((saleMinor + charged) * bp) / 10000) + fixed : 0, otherMinor: 60 + (k % 4) * 25,
      ...(owner === undefined ? {} : { consignor: owners[owner], consignBp: owner ? 5000 : 6000, consignBasis: owner ? "sale" : "net" }) },
    { acquired: addDays(saleDate, -(8 + ((k * 13) % 55))), ...(owner === undefined ? {} : { cost: 0 }) });
  };

  const items = [];
  saleDates(year - 1, LAST_YEAR, 0).forEach((d, k) => items.push(sell(d, k, 84)));
  const current = saleDates(year, spread(SAMPLE_SALES.thisYear, SEASON.slice(0, month)), Number(today.slice(8, 10)));
  // Sira no -> konsinye sahibi: 0 (kismen odenmis, bakiyeli), 1 (tamami odenmis).
  const consigned = { 4: 1, 11: 1, 17: 0, 19: 1, 24: 0, 29: 0, 33: 0 };
  current.forEach((d, k) => items.push(sell(d, k + 3, 96, consigned[k])));

  const listed = (ago, platform, listedAgo = ago - 1) => [{ status: "listed", listedOn: pf(platform), listedDate: addDays(today, -Math.max(0, listedAgo)) }, { acquired: addDays(today, -ago) }];
  const active = (ago, platform, more = {}, opts = {}) => {
    const [extra, base] = platform ? listed(ago, platform) : [{}, { acquired: addDays(today, -ago) }];
    const listMinor = platform ? CATALOG[n % CATALOG.length][4] : 0;
    items.push(make({ ...extra, listMinor, bin: t(`sample.item.bin${(n % 4) + 1}`), ...more }, { ...base, ...opts }));
  };
  active(152, "ebay"); active(118, "etsy"); // 90 gunden eski
  active(41, "mercari", { returns: [{ date: addDays(today, -6), lossMinor: 940 }] });
  active(27, "poshmark", { consignor: owners[0], consignBp: 6000, consignBasis: "net" }, { cost: 0 });
  active(19, "depop", { consignor: owners[1], consignBp: 5000, consignBasis: "sale" }, { cost: 0 });
  active(33, "vinted"); active(15, "ebay"); active(9, "facebook"); active(5, ""); active(2, "");

  const payDate = (i) => { const d = addDays(i.saleDate, 3); return d > today ? today : d; };
  const payout = (owner, date, amountMinor, noteKey) => cleanPayout({ businessId, consignor: owners[owner], date, amountMinor, note: t(noteKey), source: "sample" });
  const soldOf = (owner) => items.filter((i) => i.status === "sold" && i.consignor === owners[owner]);
  const first = soldOf(0);
  const payouts = [
    payout(0, payDate(first[1]), payoutOf(first[0]) + payoutOf(first[1]), "sample.item.payoutNote"), // kalan iki satis bakiyede
    ...soldOf(1).map((i) => payout(1, payDate(i), payoutOf(i), "sample.item.payoutNote2")),
  ];
  return { items, payouts };
}
