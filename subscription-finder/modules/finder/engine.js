// Tespit motoru (SAF; DOM yok, depo yok). Girdi: harcama satirlari { date: "YYYY-MM-DD", desc, amountMinor (harcama, pozitif tamsayi kurus) }.
// Cikti: tekrarlayan odemeler (abonelik adaylari) + toplamlar. Tum para TAMSAYI kurustur; yuvarlama tek yerde (yearlyOf / monthlyOf).
//
// Akis: 1) satici adi normallestirilir (normalizeMerchant) ve benzer adlar gruplanir (groupKey)
//       2) her grup tarihe gore dizilir; bes aralik sinifindan (haftalik ... yillik) zincir yuruyusu en cok eslesmeyi veren secilir
//       3) tutar tutarliligi: ardisik tutarlar +-%15 icindeyse kararli; TEK basamak (fiyat artisi / deneme) kabul, daha fazlasi duzensiz = abonelik degil
//       4) guven (High / Medium / Possible), rozetler (Price up / Trial / Duplicate), sonraki odeme tarihi, bitmis (lapsed) isareti.
import { addDays, addMonths, diffDays, parseIso } from "../../core/dates.js";

export const AMOUNT_TOLERANCE = 0.15; // +-%15: vergi / kur oynamasi
export const INTERVALS = Object.freeze({
  weekly: Object.freeze({ id: "weekly", min: 6, max: 8, days: 7, perYear: 52 }),
  biweekly: Object.freeze({ id: "biweekly", min: 13, max: 15, days: 14, perYear: 26 }),
  monthly: Object.freeze({ id: "monthly", min: 27, max: 33, months: 1, perYear: 12 }),
  quarterly: Object.freeze({ id: "quarterly", min: 85, max: 97, months: 3, perYear: 4 }),
  yearly: Object.freeze({ id: "yearly", min: 350, max: 380, months: 12, perYear: 1 }),
});
export const INTERVAL_IDS = Object.freeze(["weekly", "biweekly", "monthly", "quarterly", "yearly"]);
const TRIAL_MAX_MINOR = 100; // 1,00 ve alti ilk odeme "deneme" sayilir (0 dahil)
const TRIAL_RATIO = 0.35;
const ANNUAL_HINT = /\b(annual(ly)?|yearly|yr|per year|12 ?mo(nths?)?|renewal)\b/i;

// ---------------------------------------------------------------- Satici adi normallestirme
const STATES = new Set("AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA PR RI SC SD TN TX UT VT VA WA WV WI WY".split(" "));
// Odeme araci / islem turu onekleri: "SQ *", "PAYPAL *", "POS PURCHASE", "RECURRING", "AUTOPAY" ...
const PREFIX_WORDS = "POS|PURCHASE|DEBIT|CREDIT|CHECKCARD|CHECK CARD|CARD|VISA|MASTERCARD|RECURRING|RECUR|AUTOPAY|AUTO[- ]?PAY|AUTOMATIC|ACH|ONLINE|WEB|PMT|PAYMENT|PYMT|BILL PAY|DDA|EFT|PREAUTH|PREAUTHORIZED|AUTHORIZED|SQ|SQU|TST|PP|PAYPAL|PYPL|SP|WWW";
const PREFIX_RE = new RegExp(`^(?:(?:${PREFIX_WORDS})(?=[\\s*:#-]|$)[\\s*:#-]*)+`, "i");
const CORP_SUFFIX = new Set(["INC", "LLC", "LTD", "CORP", "CO", "COMPANY"]);
const TAIL_WORDS = new Set(["AUTOPAY", "PAYMENT", "RECURRING", "PURCHASE", "BILLING", "ONLINE", "POS", "PMT", "ANNUAL", "RENEWAL", "YEARLY", "SUBSCRIPTION", "MEMBERSHIP"]);
const KEEP_UPPER = new Set(["HBO", "AAA", "AMC", "CBS", "NBC", "BMW", "TV", "VPN", "USA", "UK", "AT&T", "ESPN", "IRS", "DMV"]);

const isNumTok = (tok) => /^[\d()+.\-#]+$/.test(tok) && /\d/.test(tok);
const isRefTok = (tok) => isNumTok(tok) || (/\d/.test(tok) && /[A-Za-z]/.test(tok) && tok.length >= 5 && !/\./.test(tok)) || /^(ref|id|conf|auth|xx+\d*|x+\d+)[:#]?\d*$/i.test(tok);

function titleToken(tok) {
  if (KEEP_UPPER.has(tok.toUpperCase()) && tok === tok.toUpperCase()) return tok;
  const mixed = /[a-z]/.test(tok) && /[A-Z]/.test(tok);
  if (mixed) return tok;
  const low = tok.toLowerCase();
  return low.charAt(0).toUpperCase() + low.slice(1);
}

/** Ham banka aciklamasi -> { name, key }. name goruntu adi, key gruplama anahtari (kucuk harf, yalniz harf-rakam). */
export function normalizeMerchant(raw) {
  let s = String(raw ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
  const original = s;
  s = s.replace(/https?:\/\//gi, "").replace(/\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b/g, " "); // tarih parcalari
  s = s.replace(/PURCHASE AUTHORIZED ON/gi, " ");
  const hadPrefix = PREFIX_RE.test(s.trim());
  // Oneki tekrar tekrar sok ("RECURRING PAYMENT HULU", "SQ *COFFEE")
  for (let i = 0; i < 4; i++) { const t = s.replace(PREFIX_RE, "").trim(); if (t === s) break; s = t; }
  // '*' sonrasi: referans kodu ise atilir ("Netflix.com*AB12CD"), sozcukse korunur ("GOOGLE *YouTube")
  const star = s.indexOf("*");
  if (star > 0) {
    const left = s.slice(0, star).trim();
    const right = s.slice(star + 1).trim();
    const first = right.split(" ")[0] ?? "";
    s = !first || isRefTok(first) ? left : `${left} ${right}`;
  } else if (star === 0) s = s.slice(1).trim();
  s = s.replace(/\/\S*/g, ""); // ".COM/BILL" kuyrugu
  s = s.replace(/^www\./i, "");
  let toks = s.split(" ").filter(Boolean);
  if (hadPrefix && toks.length > 1 && /^\d{4}$/.test(toks[0])) toks.shift(); // kart/tarih kisaltmasi ("CHECKCARD 0212 ...")
  // Ilk sayi/telefon belirtecinden (magaza no, telefon, kart sonu) itibaren sag taraf konum bilgisidir: kesilir.
  const cut = toks.findIndex((t, i) => i > 0 && isNumTok(t));
  if (cut > 0) toks = toks.slice(0, cut);
  // Sondan: referans kodu / eyalet kisaltmasi / sirket eki
  let guard = 0;
  while (toks.length > 1 && guard++ < 6) {
    const last = toks[toks.length - 1];
    if (isRefTok(last) || (STATES.has(last.toUpperCase()) && last === last.toUpperCase()) || CORP_SUFFIX.has(last.toUpperCase().replace(/\.$/, "")) || TAIL_WORDS.has(last.toUpperCase())) toks.pop();
    else break;
  }
  toks = toks.map((t) => t.replace(/^[^\w&]+|[^\w&.]+$/g, "")).filter(Boolean);
  if (!toks.length) {
    const fb = original.replace(/[^A-Za-z0-9 .&]/g, " ").trim().split(/\s+/)[0] ?? "";
    toks = fb ? [fb] : ["Unknown"];
  }
  const name = toks.map(titleToken).join(" ");
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, "") || "unknown";
  return { name, key };
}

/** Benzer anahtarlari birlestirir: kisa anahtar >= 5 karakter ve uzun olan onunla basliyor, fark <= 3 karakter. -> Map(anahtar -> kanonik anahtar) */
export function mergeKeys(keys) {
  const uniq = [...new Set(keys)].sort((a, b) => a.length - b.length || (a < b ? -1 : 1));
  const canon = new Map();
  for (const k of uniq) {
    let target = k;
    for (const c of uniq) {
      if (c.length >= k.length) break;
      if (c.length >= 5 && k.startsWith(c) && k.length - c.length <= 3 && canon.get(c) === c) { target = c; break; }
    }
    canon.set(k, target);
  }
  return canon;
}

// ---------------------------------------------------------------- Tutar / aralik hesaplari
const inTol = (a, b) => b === 0 ? a === 0 : Math.abs(a - b) / b <= AMOUNT_TOLERANCE + 1e-9;

/** Yillik maliyet (kurus). */
export const yearlyOf = (amountMinor, interval) => Math.round(amountMinor * (INTERVALS[interval]?.perYear ?? 0));
/** Aylik karsilik (kurus): yillik / 12. */
export const monthlyOf = (amountMinor, interval) => Math.round(yearlyOf(amountMinor, interval) / 12);

/** Son odeme tarihinden bir sonraki beklenen tarih. */
export function nextAfter(lastIso, interval) {
  const c = INTERVALS[interval];
  return c.days ? addDays(lastIso, c.days) : addMonths(lastIso, c.months);
}

/** Beklenen sonraki tarih bugunden onceyse ileri sarar (en cok 400 adim). */
export function rollForward(iso, interval, today) {
  let d = iso, n = 0;
  while (d < today && n++ < 400) d = nextAfter(d, interval);
  return d;
}

// Bir aralik sinifi icin zincir yuruyusu. Zincirdeki her halka onceki halkadan sinif araliginda; cok yakin (sinif min'inin %60'indan kisa)
// ve ayni tutardaki odeme "cift" sayilir; aralik asildiysa zincir o noktadan yeniden baslar (kacirilmis donem).
function walk(rows, c) {
  let chain = [rows[0]], pick = [rows[0]];
  const dups = [];
  let matches = 0, pickMatches = 0, misses = 0, ignored = 0;
  for (let i = 1; i < rows.length; i++) {
    const last = chain[chain.length - 1];
    const gap = diffDays(last.date, rows[i].date);
    if (gap >= c.min && gap <= c.max) { chain.push(rows[i]); matches++; }
    else if ((c.id === "monthly" || c.id === "quarterly") && gap >= c.min * 2 && gap <= c.max * 2 && inTol(rows[i].amountMinor, last.amountMinor)) { chain.push(rows[i]); matches++; misses++; } // bir donem atlanmis
    else if (gap < c.min * 0.6 && inTol(rows[i].amountMinor, last.amountMinor)) dups.push({ first: last, second: rows[i] });
    else if (gap < c.min) { ignored++; } // sinifa uymayan yakin odeme: zincire girmez
    else { misses++; chain = [rows[i]]; matches = 0; }
    if (matches > pickMatches || (matches === pickMatches && chain.length > pick.length)) { pick = chain.slice(); pickMatches = matches; }
  }
  return { chain: pick, matches: pickMatches, misses, dups, ignored };
}

/** Zincirdeki tutar basamaklari: ardisik tutarlar +-%15 disindaysa basamak. */
function steps(amounts) {
  const out = [];
  for (let i = 1; i < amounts.length; i++) if (!inTol(amounts[i], amounts[i - 1])) out.push(i);
  return out;
}

/**
 * Bir saticinin satirlarindan abonelik cikarir. rows: tarihe gore sirali, ayni anahtar.
 * Doner: null (abonelik degil) ya da { interval, chain, matches, misses, dups, flags, confidence, amountMinor, ... }.
 */
export function analyzeGroup(rows, { annualHint = false } = {}) {
  if (!rows.length) return null;
  let pick = null;
  for (const id of INTERVAL_IDS) {
    const r = walk(rows, INTERVALS[id]);
    if (r.matches < 1) continue;
    if (!pick || r.matches > pick.matches || (r.matches === pick.matches && r.misses < pick.misses)) pick = { ...r, interval: id };
  }
  if (!pick) {
    // Tek odeme + "annual" ipucu -> olasi yillik (Possible)
    if (annualHint) {
      const last = rows[rows.length - 1];
      return { interval: "yearly", chain: [last], matches: 0, misses: 0, dups: [], flags: {}, confidence: "possible", amountMinor: last.amountMinor, hinted: true };
    }
    return null;
  }
  // Kapsam: zincir (ve cift odemeler) saticinin satirlarinin cogunu aciklamali; aksi halde duzensiz harcamadir (market, yakit).
  if ((pick.chain.length + pick.dups.length) / rows.length < 0.6 || pick.ignored > rows.length * 0.15 || pick.dups.length > pick.chain.length - 1) return null;
  const amounts = pick.chain.map((r) => r.amountMinor);
  if (amounts.every((a) => a === 0)) return null;
  const st = steps(amounts);
  if (st.length > 1) return null; // duzensiz tutar (market, elektrik): abonelik degil
  if (pick.chain.length === 2 && st.length) return null; // 2 odeme yalniz tutar toleransi icindeyse 'Possible'; farkli tutarli ikili abonelik sayilmaz
  const flags = {};
  let from = null;
  if (st.length === 1) {
    const i = st[0];
    const before = amounts[i - 1], after = amounts[i];
    if (i === 1 && after > before && (before <= TRIAL_MAX_MINOR || before < after * TRIAL_RATIO)) flags.trial = { from: before, to: after };
    else if (after > before) { flags.priceUp = { from: before, to: after, delta: after - before }; from = before; }
    else flags.priceDown = { from: before, to: after };
  }
  // Kucuk (tolerans ici) ama kalici artis da fiyat artisidir: son tutar bir oncekinden en az 0,50 ve %3 yuksek.
  if (!st.length && amounts.length >= 2) {
    const prev = amounts[amounts.length - 2], now = amounts[amounts.length - 1];
    if (now - prev >= Math.max(50, prev * 0.03)) { flags.priceUp = { from: prev, to: now, delta: now - prev }; }
  }
  if (pick.dups.length) flags.duplicate = pick.dups.map((d) => ({ date: d.second.date, amountMinor: d.second.amountMinor, of: d.first.date }));
  // Guven
  const gaps = pick.chain.length - 1;
  const total = gaps + pick.misses;
  let confidence;
  if (pick.matches === 1) confidence = "possible";
  else if (pick.matches >= 2 && pick.misses === 0 && !flags.priceDown) confidence = "high";
  else if (pick.matches >= 2 && pick.matches / Math.max(1, total) >= 0.6) confidence = "medium";
  else confidence = "possible";
  return { interval: pick.interval, chain: pick.chain, matches: pick.matches, misses: pick.misses, dups: pick.dups, flags, confidence, amountMinor: amounts[amounts.length - 1], hinted: annualHint };
}

/**
 * Tum satirlardan abonelik listesi. opts: { ignored: Set<anahtar>, today: ISO } -> { subs, dataEnd, ignoredCount }
 * Her abonelik: { key, name, interval, amountMinor, yearlyMinor, monthlyMinor, lastDate, nextDate, firstDate, count, confidence,
 *                 flags, charges: [{date, amountMinor}], lapsed, hits }
 */
export function detectSubscriptions(rows, { ignored = new Set(), today = null } = {}) {
  const clean = rows.filter((r) => r && parseIso(r.date) && Number.isInteger(r.amountMinor) && r.amountMinor >= 0);
  if (!clean.length) return { subs: [], dataEnd: null, ignoredCount: 0 };
  const dataEnd = clean.reduce((m, r) => (r.date > m ? r.date : m), "0000-00-00");
  const norm = clean.map((r) => ({ ...r, ...normalizeMerchant(r.desc) }));
  const canon = mergeKeys(norm.map((r) => r.key));
  const groups = new Map();
  for (const r of norm) {
    const k = canon.get(r.key) ?? r.key;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const subs = [];
  let ignoredCount = 0;
  for (const [key, list] of groups) {
    list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.amountMinor - b.amountMinor));
    const a = analyzeGroup(list, { annualHint: list.some((r) => ANNUAL_HINT.test(r.desc)) && list.length === 1 });
    if (!a) continue;
    if (ignored.has(key)) { ignoredCount++; continue; }
    const names = new Map();
    for (const r of list) names.set(r.name, (names.get(r.name) ?? 0) + 1);
    const name = [...names.entries()].sort((x, y) => y[1] - x[1] || x[0].length - y[0].length)[0][0];
    const last = a.chain[a.chain.length - 1];
    const c = INTERVALS[a.interval];
    const span = c.days ?? c.months * 30.5;
    const lapsed = diffDays(last.date, dataEnd) > span * 1.6 + 5;
    let nextDate = nextAfter(last.date, a.interval);
    if (!lapsed && today) nextDate = rollForward(nextDate, a.interval, today);
    subs.push({
      key, name, interval: a.interval, amountMinor: a.amountMinor, yearlyMinor: yearlyOf(a.amountMinor, a.interval), monthlyMinor: monthlyOf(a.amountMinor, a.interval),
      firstDate: a.chain[0].date, lastDate: last.date, nextDate: lapsed ? "" : nextDate, count: a.chain.length, confidence: a.confidence, flags: a.flags,
      charges: a.chain.map((r) => ({ date: r.date, amountMinor: r.amountMinor })), extra: a.dups.map((d) => ({ date: d.second.date, amountMinor: d.second.amountMinor })), lapsed, source: "detected",
    });
  }
  subs.sort((x, y) => y.yearlyMinor - x.yearlyMinor || (x.name < y.name ? -1 : 1));
  return { subs, dataEnd, ignoredCount };
}

/** Toplamlar. decisions: { anahtar: "keep"|"review"|"cancel" }; bitmis (lapsed) abonelikler sayilmaz. */
export function summarize(subs, decisions = {}) {
  const live = subs.filter((s) => !s.lapsed);
  const yearly = live.reduce((n, s) => n + s.yearlyMinor, 0);
  const cancel = live.filter((s) => decisions[s.key] === "cancel");
  const back = cancel.reduce((n, s) => n + s.yearlyMinor, 0);
  const count = (d) => live.filter((s) => decisions[s.key] === d).length;
  return {
    count: live.length, yearlyMinor: yearly, monthlyMinor: Math.round(yearly / 12), cancelCount: cancel.length, backYearlyMinor: back, backMonthlyMinor: Math.round(back / 12),
    keepCount: count("keep"), reviewCount: count("review"), undecided: live.length - count("keep") - count("review") - cancel.length,
    flagged: live.filter((s) => s.flags.priceUp || s.flags.trial || s.flags.duplicate).length,
  };
}

/** Onumuzdeki gunlerdeki yenilemeler: [{ sub, date, inDays }] tarihe gore. Haftalik / iki haftalik abonelik pencerede birden cok kez yer alir. */
export function upcoming(subs, today, days = 30) {
  const end = addDays(today, days);
  const out = [];
  for (const s of subs) {
    if (s.lapsed || !s.nextDate) continue;
    let d = s.nextDate, n = 0;
    while (d < today && n++ < 400) d = nextAfter(d, s.interval);
    while (d <= end && out.length < 2000) {
      out.push({ sub: s, date: d, inDays: diffDays(today, d) });
      d = nextAfter(d, s.interval);
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.sub.name < b.sub.name ? -1 : 1));
}
