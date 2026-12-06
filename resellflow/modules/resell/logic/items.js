// ResellFlow stok ve satis mantigi (saf; DOM / ag yok). Her kayit TEK parca urundur; "toplu alim" N kayit uretir ve maliyeti kurusu kurusuna boler.
// Tutarlar en kucuk para biriminin TAMSAYISIdir ve adlari "Minor" ile biter (para birimi degisince core/data-actions otomatik olcekler).
// Kar: satis + alicidan alinan kargo - kargo etiketi - platform kesintisi - diger satis gideri - alis maliyeti. Iade kaybi iade tarihinde ayrica yazilir.
import { diffDays, isIsoDate, todayIso } from "../../../core/dates.js";

export const ITEM_STATUSES = Object.freeze(["stock", "listed", "sold", "gone"]); // gone: bagis / kayip / kendim kullandim (maliyet zarar yazilir)
export const PLATFORM_KEYS = Object.freeze([
  "ebay", "poshmark", "mercari", "etsy", "depop", "vinted", "facebook", "whatnot", "kleinanzeigen", "leboncoin", "wallapop", "local", "other",
]);
export const ITEM_LIMITS = Object.freeze({ items: 20000, platforms: 60, title: 140, sku: 40, category: 60, source: 120, note: 500, platformName: 40, haul: 200 });
export const MAX_MONEY = 10 ** 11;
export const MAX_FEE_BP = 5000; // %50 ust sinir (yuzde * 100)
export const AGING_DAYS = 90; // bu kadar gundur satilmayan urun "dikkat" listesine girer

const str = (v) => (typeof v === "string" ? v.normalize("NFC").replace(/\r\n?/g, "\n").trim() : "");
const ts = (v) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : new Date().toISOString());
const money0 = (v) => (Number.isSafeInteger(v) && v >= 0 && v <= MAX_MONEY ? v : 0);
const num = (v) => (Number.isSafeInteger(v) ? v : 0);

/** Hazir platform kayitlari. Kesinti oranlari bos (0) gelir: kullanici kendi platformunun guncel oranini bir kez yazar (oranlar degisir). */
export function presetPlatformRecords() {
  return PLATFORM_KEYS.map((key) => ({ id: `pf-${key}`, key, name: "", feeBp: 0, fixedMinor: 0, hidden: false }));
}
export const platformLabel = (p, t) => (!p ? "" : p.name ? p.name : p.key ? t(`pf.${p.key}`) : "?");

// ---------- dogrulama ----------
export function validateItem(i) {
  const errors = {};
  if (!str(i.title)) errors.title = "required";
  else if (str(i.title).length > ITEM_LIMITS.title) errors.title = "too_long";
  if (!Number.isSafeInteger(i.costMinor) || i.costMinor < 0 || i.costMinor > MAX_MONEY) errors.costMinor = "invalid";
  if (i.listMinor !== 0 && (!Number.isSafeInteger(i.listMinor) || i.listMinor < 0 || i.listMinor > MAX_MONEY)) errors.listMinor = "invalid";
  if (!isIsoDate(i.acquired)) errors.acquired = "required";
  for (const [k, max] of [["sku", ITEM_LIMITS.sku], ["category", ITEM_LIMITS.category], ["source", ITEM_LIMITS.source], ["note", ITEM_LIMITS.note]]) {
    if (str(i[k]).length > max) errors[k] = "too_long";
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/** Satis formu: { saleDate, saleMinor > 0, shipChargedMinor, shipCostMinor, feeMinor, otherMinor >= 0, soldOn }. */
export function validateSale(s, acquired = "") {
  const errors = {};
  if (!isIsoDate(s.saleDate)) errors.saleDate = "required";
  else if (acquired && isIsoDate(acquired) && s.saleDate < acquired) errors.saleDate = "before_acquired";
  if (!Number.isSafeInteger(s.saleMinor) || s.saleMinor <= 0 || s.saleMinor > MAX_MONEY) errors.saleMinor = "invalid";
  for (const k of ["shipChargedMinor", "shipCostMinor", "feeMinor", "otherMinor"]) {
    if (!Number.isSafeInteger(s[k]) || s[k] < 0 || s[k] > MAX_MONEY) errors[k] = "invalid";
  }
  if (!str(s.soldOn)) errors.soldOn = "required";
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validatePlatform(p) {
  const errors = {};
  if (!p.key && !str(p.name)) errors.name = "required";
  if (str(p.name).length > ITEM_LIMITS.platformName) errors.name = "too_long";
  if (!Number.isSafeInteger(p.feeBp) || p.feeBp < 0 || p.feeBp > MAX_FEE_BP) errors.feeBp = "invalid";
  if (!Number.isSafeInteger(p.fixedMinor) || p.fixedMinor < 0 || p.fixedMinor > MAX_MONEY) errors.fixedMinor = "invalid";
  return { valid: Object.keys(errors).length === 0, errors };
}

// ---------- temizleme (yedek / depo) ----------
export function cleanItem(r) {
  const status = ITEM_STATUSES.includes(r.status) ? r.status : "stock";
  const sold = status === "sold";
  const acquired = isIsoDate(r.acquired) ? r.acquired : todayIso();
  const rec = {
    businessId: str(r.businessId),
    title: str(r.title).slice(0, ITEM_LIMITS.title) || "?",
    sku: str(r.sku).slice(0, ITEM_LIMITS.sku),
    category: str(r.category).slice(0, ITEM_LIMITS.category),
    source: str(r.source).slice(0, ITEM_LIMITS.source),
    note: str(r.note).slice(0, ITEM_LIMITS.note),
    acquired,
    costMinor: money0(r.costMinor),
    listMinor: money0(r.listMinor),
    listedOn: str(r.listedOn).slice(0, 60),
    listedDate: isIsoDate(r.listedDate) ? r.listedDate : "",
    status,
    saleDate: sold && isIsoDate(r.saleDate) ? r.saleDate : "",
    soldOn: sold ? str(r.soldOn).slice(0, 60) : "",
    saleMinor: sold ? money0(r.saleMinor) : 0,
    shipChargedMinor: sold ? money0(r.shipChargedMinor) : 0,
    shipCostMinor: sold ? money0(r.shipCostMinor) : 0,
    feeMinor: sold ? money0(r.feeMinor) : 0,
    otherMinor: sold ? money0(r.otherMinor) : 0,
    goneDate: status === "gone" && isIsoDate(r.goneDate) ? r.goneDate : "",
    // Iade kayiplari: [{ date, lossMinor }] (geri alinmayan kesinti + iade kargosu). Urun stoga doner.
    returns: Array.isArray(r.returns) ? r.returns.filter((x) => x && isIsoDate(x.date) && Number.isSafeInteger(x.lossMinor) && x.lossMinor >= 0)
      .slice(0, 50).map((x) => ({ date: x.date, lossMinor: money0(x.lossMinor) })) : [],
    source2: r.source2 === "sample" ? "sample" : "",
  };
  if (sold && !rec.saleDate) rec.saleDate = acquired;
  if (status === "gone" && !rec.goneDate) rec.goneDate = acquired;
  return rec;
}

export function cleanPlatform(r) {
  const key = PLATFORM_KEYS.includes(r.key) ? r.key : "";
  const rec = {
    key,
    name: str(r.name).slice(0, ITEM_LIMITS.platformName),
    feeBp: Number.isSafeInteger(r.feeBp) && r.feeBp >= 0 && r.feeBp <= MAX_FEE_BP ? r.feeBp : 0,
    fixedMinor: money0(r.fixedMinor),
    hidden: r.hidden === true,
  };
  if (!key && !rec.name) rec.name = "?";
  return rec;
}

// ---------- hesap ----------
/** Platform kesintisi: satis + alicidan alinan kargo uzerinden yuzde + sabit (cogu platform toplam tutardan keser). */
export function feeFor(platform, saleMinor, shipChargedMinor = 0) {
  if (!platform) return 0;
  const base = num(saleMinor) + num(shipChargedMinor);
  if (base <= 0) return 0;
  return Math.round((base * num(platform.feeBp)) / 10000) + num(platform.fixedMinor);
}

/** Satilan urunun kari (iade kaybi haric). */
export const profitOf = (i) => (i.status === "sold"
  ? num(i.saleMinor) + num(i.shipChargedMinor) - num(i.shipCostMinor) - num(i.feeMinor) - num(i.otherMinor) - num(i.costMinor) : 0);
export const returnLoss = (i) => (i.returns || []).reduce((n, x) => n + num(x.lossMinor), 0);
export const daysToSell = (i) => (i.status === "sold" && i.saleDate ? Math.max(0, diffDays(i.acquired, i.saleDate)) : null);
export const ageDays = (i, today = todayIso()) => Math.max(0, diffDays(i.acquired, today));
export const isActive = (i) => i.status === "stock" || i.status === "listed";

/** Toplu alim: toplam maliyeti n parcaya kurusu kurusuna boler (ilk parcalar 1 kurus fazla alir). */
export function splitCost(totalMinor, n) {
  const count = Math.max(1, Math.min(ITEM_LIMITS.haul, Math.floor(n)));
  const base = Math.floor(num(totalMinor) / count);
  let rest = num(totalMinor) - base * count;
  return Array.from({ length: count }, () => base + (rest-- > 0 ? 1 : 0));
}

const inR = (d, r) => !r || (typeof d === "string" && d >= r.from && d <= r.to);

/** Donem ozeti (yalniz satis tarihi donemde olanlar satis sayilir; stok degeri "bugun" icindir). */
export function summary(items, range, today = todayIso()) {
  const out = { sold: 0, salesMinor: 0, shipChargedMinor: 0, shipCostMinor: 0, feeMinor: 0, otherMinor: 0, cogsMinor: 0, profitMinor: 0,
    returnLossMinor: 0, goneMinor: 0, avgDays: null, stockCount: 0, stockCostMinor: 0, listedCount: 0, listedValueMinor: 0, aging: 0 };
  let daySum = 0;
  for (const i of items) {
    if (i.status === "sold" && inR(i.saleDate, range)) {
      out.sold += 1;
      out.salesMinor += num(i.saleMinor); out.shipChargedMinor += num(i.shipChargedMinor); out.shipCostMinor += num(i.shipCostMinor);
      out.feeMinor += num(i.feeMinor); out.otherMinor += num(i.otherMinor); out.cogsMinor += num(i.costMinor);
      out.profitMinor += profitOf(i);
      daySum += daysToSell(i) ?? 0;
    }
    for (const x of i.returns || []) if (inR(x.date, range)) out.returnLossMinor += num(x.lossMinor);
    if (i.status === "gone" && inR(i.goneDate, range)) out.goneMinor += num(i.costMinor);
    if (isActive(i)) {
      out.stockCount += 1; out.stockCostMinor += num(i.costMinor);
      if (i.status === "listed") { out.listedCount += 1; out.listedValueMinor += num(i.listMinor); }
      if (ageDays(i, today) >= AGING_DAYS) out.aging += 1;
    }
  }
  out.profitMinor -= out.returnLossMinor + out.goneMinor;
  out.avgDays = out.sold ? Math.round(daySum / out.sold) : null;
  return out;
}

/** Platform tablosu: [{ platform, sold, salesMinor, feeMinor, profitMinor, feeShare, avgDays }] kara gore buyukten kucuge. */
export function byPlatform(items, range) {
  const map = new Map();
  for (const i of items) {
    if (i.status !== "sold" || !inR(i.saleDate, range)) continue;
    const m = map.get(i.soldOn) ?? { platform: i.soldOn, sold: 0, salesMinor: 0, feeMinor: 0, profitMinor: 0, days: 0 };
    m.sold += 1; m.salesMinor += num(i.saleMinor) + num(i.shipChargedMinor); m.feeMinor += num(i.feeMinor); m.profitMinor += profitOf(i); m.days += daysToSell(i) ?? 0;
    map.set(i.soldOn, m);
  }
  return [...map.values()].map((m) => ({ platform: m.platform, sold: m.sold, salesMinor: m.salesMinor, feeMinor: m.feeMinor, profitMinor: m.profitMinor,
    feeShare: m.salesMinor ? m.feeMinor / m.salesMinor : 0, avgDays: m.sold ? Math.round(m.days / m.sold) : 0 }))
    .sort((a, b) => b.profitMinor - a.profitMinor || String(a.platform).localeCompare(String(b.platform)));
}

/** Dikkat listesi: en eski aktif urunler (AGING_DAYS ve uzeri), eskiden yeniye. */
export const agingItems = (items, today = todayIso()) => items.filter((i) => isActive(i) && ageDays(i, today) >= AGING_DAYS)
  .sort((a, b) => (a.acquired < b.acquired ? -1 : a.acquired > b.acquired ? 1 : 0));

/** Liste suzgeci: { status ("" | "active" | durum), platform, q }. Satilanlar satis tarihine, digerleri alis tarihine gore yeniden eskiye. */
export function filterItems(items, { status = "", platform = "", q = "", range = null } = {}) {
  const needle = String(q ?? "").trim().toLocaleLowerCase();
  const dateOf = (i) => (i.status === "sold" ? i.saleDate : i.status === "gone" ? i.goneDate : i.acquired);
  return items.filter((i) => (!status || (status === "active" ? isActive(i) : i.status === status))
    && (!platform || i.soldOn === platform || (i.status !== "sold" && i.listedOn === platform))
    && (!range || inR(dateOf(i), range))
    && (!needle || [i.title, i.sku, i.category, i.source, i.note].some((s) => String(s ?? "").toLocaleLowerCase().includes(needle))))
    .sort((a, b) => (dateOf(a) === dateOf(b) ? String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")) : dateOf(a) < dateOf(b) ? 1 : -1));
}

/** Defter kayitlarina cevirir (raporlar ve kar-zarar ayni yerden beslensin). Kayitlar saklanmaz; her cizimde uretilir. */
export function bookEntries(items, platformName = (k) => k) {
  const out = [];
  const add = (i, n, type, cat, amount, date) => {
    if (amount > 0) out.push({ id: `bk-${i.id}-${n}`, businessId: i.businessId, type, date, amount, categoryId: `cat-${cat}`, party: i.title,
      method: "", note: i.status === "sold" ? platformName(i.soldOn) : "", scope: "business", receipt: "", source: "item", itemId: i.id, createdAt: i.updatedAt ?? "" });
  };
  for (const i of items) {
    if (i.status === "sold") {
      add(i, 1, "income", "resale_sales", num(i.saleMinor), i.saleDate);
      add(i, 2, "income", "shipping_charged", num(i.shipChargedMinor), i.saleDate);
      add(i, 3, "expense", "cogs", num(i.costMinor), i.saleDate);
      add(i, 4, "expense", "platform_fees", num(i.feeMinor), i.saleDate);
      add(i, 5, "expense", "shipping_labels", num(i.shipCostMinor), i.saleDate);
      add(i, 6, "expense", "selling_supplies", num(i.otherMinor), i.saleDate);
    }
    if (i.status === "gone") add(i, 7, "expense", "inventory_loss", num(i.costMinor), i.goneDate);
    (i.returns || []).forEach((x, k) => add(i, 10 + k, "expense", "returns", num(x.lossMinor), x.date));
  }
  return out;
}

export const BOOK_CATEGORIES = Object.freeze({
  income: Object.freeze(["resale_sales", "shipping_charged"]),
  expense: Object.freeze(["cogs", "platform_fees", "shipping_labels", "selling_supplies", "returns", "inventory_loss"]),
});
