// CSV okuma (SAF). Cok dilli / cok bicimli banka ekstresi ayristirici.
// - Kodlama: decodeStatement (UTF-8, UTF-8/16 BOM, GBK/GB18030, Windows-1252/1254). Ayrac (virgul / noktali virgul / sekme / dikey cizgi) otomatik.
// - Sutunlar basliktan taninir: EN, DE, FR, ES, TR, ZH basliklari (aksan/buyuk-kucuk harf/parantezli para birimi fark etmez); baslik yoksa elle eslemeye dusulur.
// - Tarih: AA/GG/YYYY, GG/AA/YYYY (belirsizse dosyanin tamamindan cikarim; yoksa kullaniciya sorulur), YYYY-MM-DD, 2026年1月5日, ay adlari 6 dilde.
// - Tutar: 1,234.56 / 1.234,56 / 1 234,56 / (12.99) / 12.99- / 39.00元 / CR-DR-H-S ekleri / ayri Borc-Alacak sutunlari.
import { isIsoDate, toIso } from "../../core/dates.js";
import { parseMoneyLoose } from "../../core/money.js";
import { foldText } from "./engine.js";

export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const MAX_ROWS = 60000;
export const MAX_CELL_CHARS = 4000; // tek hucre en cok bu kadar karakter tutulur (banka satiri bunun cok altinda; asiri uzun hucre sonraki islemleri yormaz)

export function stripBom(text) { return String(text ?? "").replace(/^﻿/, ""); }

// ---------------------------------------------------------------- Kodlama
/**
 * Bayt -> metin. BOM'lu UTF-8 / UTF-16LE / UTF-16BE, BOM'suz UTF-16, UTF-8; UTF-8 degilse GBK/GB18030 (Cin bankalari: yeterince Han
 * karakteri cikarsa) ya da Windows-1254 (Turkce harf izi varsa) / Windows-1252.
 */
export function decodeStatement(input) {
  const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) return new TextDecoder("utf-8").decode(u8.subarray(3));
  if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder("utf-16le").decode(u8.subarray(2));
  if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder("utf-16be").decode(u8.subarray(2));
  if (u8.length >= 8) { // BOM'suz UTF-16: ASCII agirlikli metinde bayt ciftlerinden biri hep 0
    let even = 0, odd = 0; const n = Math.min(u8.length, 400) & ~1;
    for (let i = 0; i < n; i += 2) { if (u8[i] === 0) even++; if (u8[i + 1] === 0) odd++; }
    if (odd > n / 4 && even === 0) return new TextDecoder("utf-16le").decode(u8);
    if (even > n / 4 && odd === 0) return new TextDecoder("utf-16be").decode(u8);
  }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(u8); } catch { /* UTF-8 degil */ }
  try {
    const gb = new TextDecoder("gb18030", { fatal: true }).decode(u8);
    const han = (gb.match(/\p{Script=Han}{2,}/gu) ?? []).join("").length;
    if (han >= 4) return gb;
  } catch { /* GBK degil */ }
  const w1252 = new TextDecoder("windows-1252").decode(u8);
  if (/[ÐðÝýÞþ]/.test(w1252)) { try { return new TextDecoder("windows-1254").decode(u8); } catch { /* etiket yok */ } }
  return w1252;
}

/** Satir basina tirnak disindaki ayrac sayilarindan ayraci secer. */
export function detectDelimiter(text) {
  const lines = stripBom(text).split(/\r\n|\n|\r/).filter((l) => l.trim()).slice(0, 60);
  let pick = ",", pickScore = 0;
  for (const d of [",", ";", "\t", "|"]) {
    const counts = lines.map((l) => { let q = false, n = 0; for (const ch of l) { if (ch === '"') q = !q; else if (ch === d && !q) n++; } return n; });
    const nz = counts.filter((n) => n > 0);
    if (!nz.length) continue;
    const mode = nz.sort((a, b) => a - b)[Math.floor(nz.length / 2)];
    const consistent = counts.filter((n) => n === mode).length;
    const score = consistent * 10 + mode;
    if (score > pickScore) { pick = d; pickScore = score; }
  }
  return pick;
}

/** Metin -> satir dizisi (hucre dizileri). Bos satirlar atilir. */
export function parseCsv(text, delimiter) {
  const src = stripBom(text);
  const d = delimiter || detectDelimiter(src);
  const rows = [];
  let row = [], cell = "", q = false, i = 0;
  const endRow = () => { row.push(cell); cell = ""; if (row.some((c) => c.trim() !== "")) rows.push(row); row = []; };
  while (i < src.length) {
    const ch = src[i];
    if (q) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i += 2; continue; } q = false; i++; continue; }
      if (cell.length < MAX_CELL_CHARS) cell += ch;
      i++; continue;
    }
    if (ch === '"' && cell === "") { q = true; i++; continue; }
    if (ch === d) { row.push(cell); cell = ""; i++; continue; }
    if (ch === "\r") { if (src[i + 1] === "\n") i++; endRow(); i++; continue; }
    if (ch === "\n") { endRow(); i++; continue; }
    if (cell.length < MAX_CELL_CHARS) cell += ch;
    i++;
  }
  if (cell !== "" || row.length) endRow();
  return rows.map((r) => r.map((c) => c.trim()));
}

// ---------------------------------------------------------------- Tarih
// Ay adlari (katlanmis: kucuk harf, aksansiz). Tam ad + yaygin kisaltmalar; 3+ harfli on ek, tek bir aya cikiyorsa kabul edilir.
const MONTH_LISTS = {
  1: "january januar janvier enero ocak jan janv ene oca",
  2: "february februar fevrier febrero subat feb fev sub",
  3: "march marz mars marzo mart mar mrz",
  4: "april avril abril nisan apr avr abr nis",
  5: "may mai mayo mayis may mai",
  6: "june juni juin junio haziran jun haz",
  7: "july juli juillet julio temmuz jul juil tem",
  8: "august aout agosto agustos aug ago agu",
  9: "september septembre septiembre setiembre eylul sep sept eyl",
  10: "october oktober octobre octubre ekim oct okt eki",
  11: "november novembre noviembre kasim nov kas",
  12: "december dezember decembre diciembre aralik dec dez dic ara",
};
const MONTH = {};
for (const [n, list] of Object.entries(MONTH_LISTS)) for (const w of list.split(" ")) MONTH[w] = +n;
const MONTH_KEYS = Object.keys(MONTH);
function monthOf(word) {
  const w = foldText(word).replace(/\.$/, "");
  if (MONTH[w]) return MONTH[w];
  if (w.length >= 3) {
    const hits = new Set();
    for (const k of MONTH_KEYS) if (k.startsWith(w)) hits.add(MONTH[k]);
    if (hits.size === 1) return [...hits][0];
  }
  return 0;
}
const validIso = (y, m, d) => { const iso = toIso(y, m, d); return isIsoDate(iso) ? iso : null; };
const fullYear = (y) => (y < 100 ? (y >= 70 ? 1900 + y : 2000 + y) : y);
const TIME_TAIL = /[T ]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?\s*(AM|PM|am|pm)?\s*(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Tek hucre -> { iso, kind, a, b } ya da null. kind: "ymd" | "named" | "num" (a/b/yil, sirasi belirsiz). order: "MDY" | "DMY" (yalniz num).
 * Nokta ayracli sayisal tarih (05.01.2026) her yerde GG.AA.YYYY'dir: sira "DMY" sayilir.
 */
export function parseDateCell(value, order = "MDY") {
  let s = String(value ?? "").normalize("NFKC").trim().replace(TIME_TAIL, "").trim();
  if (!s) return null;
  let m = /^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?$/.exec(s);
  if (m) { const iso = validIso(+m[1], +m[2], +m[3]); return iso ? { iso, kind: "ymd" } : null; }
  m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (m) { const iso = validIso(+m[1], +m[2], +m[3]); return iso ? { iso, kind: "ymd" } : null; }
  m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (m) { const iso = validIso(+m[1], +m[2], +m[3]); return iso ? { iso, kind: "ymd" } : null; }
  m = /^(\d{1,2})([-/. ])(\d{1,2})[-/. ](\d{2}|\d{4})\.?$/.exec(s);
  if (m) {
    const a = +m[1], b = +m[3], y = fullYear(+m[4]);
    const dmy = order === "DMY" || m[2] === ".";
    const iso = dmy ? validIso(y, b, a) : validIso(y, a, b);
    return iso ? { iso, kind: "num", a, b } : null;
  }
  const t = s.replace(/,/g, " ").replace(/(?<![\p{L}])(?:de|del|of)(?![\p{L}])/giu, " ").replace(/\s+/g, " ").trim();
  m = /^(\d{1,2})(?:st|nd|rd|th)?\.?[\s/-]*(\p{L}+)\.?[\s/-]*(\d{2}|\d{4})$/u.exec(t); // 5 Oca 2026, 5. Jan. 2026, 05-ene-2026, 5 janv. 2026
  if (m && monthOf(m[2])) { const iso = validIso(fullYear(+m[3]), monthOf(m[2]), +m[1]); return iso ? { iso, kind: "named" } : null; }
  m = /^(\p{L}+)\.?[\s/-]*(\d{1,2})(?:st|nd|rd|th)?[\s/-]+(\d{2}|\d{4})$/u.exec(t); // Jan 5 2026
  if (m && monthOf(m[1])) { const iso = validIso(fullYear(+m[3]), monthOf(m[1]), +m[2]); return iso ? { iso, kind: "named" } : null; }
  m = /^(\d{4})[\s/.-]*(\p{L}+)\.?[\s/.-]*(\d{1,2})$/u.exec(t); // 2026 Jan 05
  if (m && monthOf(m[2])) { const iso = validIso(+m[1], monthOf(m[2]), +m[3]); return iso ? { iso, kind: "named" } : null; }
  return null;
}

/**
 * Hucre listesinden tarih sirasi. -> { order: "MDY"|"DMY", ambiguous: bool }
 * Birinci sayi 12'den buyukse GG/AA, ikinci sayi 12'den buyukse AA/GG; nokta ayraci GG.AA. Hepsi <= 12 ise belirsiz (kullaniciya sorulur).
 */
export function detectDateOrder(cells, fallback = "MDY") {
  let dmy = 0, mdy = 0, num = 0;
  for (const c of cells) {
    const m = /^(\d{1,2})([-/. ])(\d{1,2})[-/. ](\d{2}|\d{4})(?:\D.*)?$/.exec(String(c ?? "").normalize("NFKC").trim());
    if (!m) continue;
    num++;
    if (m[2] === "." || (+m[1] > 12 && +m[3] <= 12)) dmy++;
    else if (+m[3] > 12 && +m[1] <= 12) mdy++;
  }
  if (!num) return { order: fallback, ambiguous: false };
  if (dmy && !mdy) return { order: "DMY", ambiguous: false };
  if (mdy && !dmy) return { order: "MDY", ambiguous: false };
  if (dmy && mdy) return { order: fallback, ambiguous: false, mixed: true };
  return { order: fallback, ambiguous: true };
}

// ---------------------------------------------------------------- Tutar
const CUR_WORDS = "USD|EUR|GBP|TRY|TL|CNY|RMB|CHF|JPY|CAD|AUD|MXN|SEK|NOK|DKK|PLN|CZK|HUF|HKD|KRW|INR|BRL|RUB|EUROS?";
const CUR_RE = new RegExp(`(?<![\\p{L}])US(?=\\$)|(?<![\\p{L}])(?:${CUR_WORDS})(?![\\p{L}])|\\p{Sc}|[元圆円]|人民[币幣]`, "giu");
const CUR_CODE = { "€": "EUR", EURO: "EUR", EUROS: "EUR", "£": "GBP", "₺": "TRY", TL: "TRY", "元": "CNY", "圆": "CNY", "人民币": "CNY", "人民幣": "CNY", RMB: "CNY", "円": "JPY" };
/** Para birimi belirteci -> ISO kodu; belirsiz semboller ($, ¥) "" doner. */
export function currencyCode(token) {
  const t = String(token ?? "").normalize("NFKC").trim().toUpperCase();
  if (CUR_CODE[t]) return CUR_CODE[t];
  return /^[A-Z]{3}$/.test(t) && new RegExp(`^(?:${CUR_WORDS})$`).test(t) ? t : "";
}

/** "$1,234.56" "(12.99)" "-12.99" "12.99-" "12.99 CR" "DR 5.00" "39.00元" "¥39" "1.234,56 H" -> { minor (isaretli), cr, currency? } ; gecersiz -> null. cr: alacak isareti. */
export function parseAmountCell(value) {
  let s = String(value ?? "").normalize("NFKC").replace(/[−‒–—]/g, "-").trim();
  if (!s) return null;
  let neg = false, cr = false, currency = "";
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  const tag = /(?:^|\s)(CR|DR|DB)\.?$|^(CR|DR|DB)\.?(?=\s|\d)/i.exec(s);
  const tagHS = tag ? null : /(?:^|\s)([HS])$/.exec(s); // DE: S = Soll (Belastung), H = Haben (Gutschrift)
  if (tag || tagHS) {
    const t = (tag ? tag[1] || tag[2] : tagHS[1]).toUpperCase();
    if (t === "CR" || t === "H") cr = true; else neg = true;
    s = s.replace((tag ?? tagHS)[0], "").trim();
  }
  let sym = "";
  s = s.replace(CUR_RE, (x) => { if (!sym) sym = x; return ""; });
  if (sym) currency = currencyCode(sym);
  s = s.replace(/\s+/g, "");
  if (/-$/.test(s)) { s = s.slice(0, -1); neg = true; }
  if (s.startsWith("(") && s.endsWith(")")) { neg = true; s = s.slice(1, -1); }
  if (!s) return null;
  const v = parseMoneyLoose(s, { allowNegative: true });
  if (Number.isNaN(v)) return null;
  const out = { minor: neg ? -Math.abs(v) : v, cr };
  if (currency) out.currency = currency;
  return out;
}

// ---------------------------------------------------------------- Sutun eslemesi
// Baslik hucresi katlanir (katlama + parantezli ek + ayirici + de/del/la/l/d sozcukleri + sondaki para birimi/'in'), sonra katman listesinde aranir.
const STOP = new Set(["de", "del", "la", "le", "l", "d", "des", "du"]);
const CUR_TAIL = new Set(("usd eur gbp try tl cny rmb chf jpy cad aud mxn sek nok dkk pln czk huf hkd krw inr brl rub euro euros in en").split(" "));
// ReDoS korumasi (denetim bulgusu, 2 Ara 2026): eski /[([][^)\]]*[)\]]/g kapanmayan cok "(" iceren hucrede karesel calisiyordu.
// Hucre once MAX_HEADER_CHARS'a kesilir; parantez silme ic ice olmayan esli cift arar (/\([^()]*\)|\[[^[\]]*\]/g), dogrusal.
export const MAX_HEADER_CHARS = 120;
export function normHeader(cell) {
  let s = foldText(String(cell ?? "").slice(0, MAX_HEADER_CHARS)).replace(/\([^()]*\)|\[[^[\]]*\]/g, " ").replace(/[/\\_:;.,*#"'’`=\-]+/g, " ").replace(/\s+/g, " ").trim();
  if (/\p{Script=Han}/u.test(s)) return s.replace(/\s+/g, "");
  let toks = s.split(" ").filter((t) => t && !STOP.has(t));
  while (toks.length > 1 && CUR_TAIL.has(toks[toks.length - 1])) toks.pop();
  return toks.join(" ");
}
const L = (str) => str.split("|").map(normHeader);
// Her kategori: katman listesi; dusuk katman = tercih. Ayni baslik iki kategoride yoktur.
const HEADS = {
  date: [
    L("date|posted|posted date|post date|posting date|transaction date|trans date|trans.date|booking date|effective date|settlement date|datum|data|fecha|tarih|buchungstag|buchungsdatum|buchung|date operation|date comptabilisation|dateop|fecha operacion|fecha contable|islem tarihi|交易日期|交易日|交易时间|交易创建时间|日期|记账日期"),
    L("value date|valuta|valutadatum|wertstellung|wert|date valeur|dateval|fecha valor|f valor|valor tarihi|起息日"),
  ],
  desc: [
    L("payee|merchant|merchant name|beneficiary|counterparty|beguenstigter zahlungspflichtiger|begünstigter zahlungspflichtiger|beguenstigter|begünstigter|auftraggeber empfaenger|auftraggeber empfänger|empfaenger|empfänger|zahlungsempfaenger|zahlungsempfänger|zahlungsempfaengerin|zahlungsempfängerin|zahlungsempfaenger in|name zahlungsbeteiligter|nom du beneficiaire|beneficiaire|beneficiario|alici|对方户名|交易对方|对方名称|对方账户名|对手信息|收款人"),
    L("description|desc|details|detail|memo|narrative|narration|transaction|transaction description|original description|transaction details|particulars|reference|name|beschreibung|verwendungszweck|concepto|descripcion|libelle|libelle operation|libelle simplifie|detail ecriture|label|detalle|movimiento|aciklama|islem aciklamasi|摘要|交易摘要|交易说明|商品|商品名称|商品说明"),
    L("observaciones|zahlungspflichtiger|zahlungspflichtige|zahlungspflichtigerin|备注|附言|用途"),
    L("buchungstext"),
  ],
  // "valor": PT/ES tutar (1.0.0 davranisi); TR "Valor" (deger tarihi) ile karismasin diye alt katmanda: Tutar/Importe varsa o secilir.
  amount: [L("amount|amt|transaction amount|value|sum|betrag|umsatz|importe|montant|montant operation|monto|tutar|islem tutari|金额|交易金额|发生额|amount"), L("valor")],
  debit: [L("debit|debits|withdrawal|withdrawals|money out|paid out|charge|charges|debit amount|outflow|soll|debito|cargo|cargos|debe|borc|borc tutari|支出|支出金额|借方|借方发生额|付款金额|转出")],
  credit: [L("credit|credits|deposit|deposits|money in|paid in|credit amount|inflow|payments|haben|credito|abono|abonos|haber|alacak|收入|收入金额|贷方|贷方发生额|存入|转入")],
  type: [L("dr cr|debit credit|cr dr|soll haben|收支|收支类型|借贷标志|借贷方向"), L("type|transaction type|umsatzart|tipo|islem turu|交易类型")],
  currency: [L("currency|curr|ccy|waehrung|währung|devise|moneda|divisa|para birimi|doviz|币种|货币|币别")],
  balance: [L("balance|running balance|saldo|solde|bakiye|余额|账户余额|联机余额|kontostand|disponible|saldo despues")],
};
const HEAD_INDEX = new Map(); // normalize baslik -> [kategori, katman]
for (const [cat, tiers] of Object.entries(HEADS)) tiers.forEach((list, tier) => list.forEach((h) => { if (!HEAD_INDEX.has(h)) HEAD_INDEX.set(h, [cat, tier]); }));

// Dil izi: tarih sirasi icin (DE/FR/ES/TR bankalari GG/AA kullanir)
const DMY_HEADS = new Set(L("buchungstag|buchungsdatum|verwendungszweck|wertstellung|valutadatum|beschreibung|betrag|libelle|montant|date operation|date valeur|fecha operacion|fecha valor|fecha|concepto|importe|cargo|abono|tarih|islem tarihi|aciklama|tutar|borc|alacak|bakiye|soll|haben|datum"));

const emptyMap = () => ({ date: -1, desc: -1, desc2: -1, amount: -1, debit: -1, credit: -1, type: -1, currency: -1 });
const isDataLike = (c) => !!(parseDateCell(c, "DMY") || parseDateCell(c, "MDY")) || (parseAmountCell(c) && /\d/.test(c));

/** Satirlardan baslik satirini ve esleme onerisini bulur. -> { headerRow, mapping, found, headerPresent, dmyHint } (found: baslikla taninmis; headerPresent: baslik gibi bir satir var ama taninmadi) */
export function detectColumns(rows) {
  const limit = Math.min(rows.length, 40);
  for (let r = 0; r < limit; r++) {
    const top = {}, descs = [];
    let dmyHint = false;
    rows[r].forEach((cell, i) => {
      const h = normHeader(cell);
      if (DMY_HEADS.has(h)) dmyHint = true;
      const hit = HEAD_INDEX.get(h);
      if (!hit) return;
      const [cat, tier] = hit;
      if (cat === "desc") descs.push({ i, tier });
      if (!top[cat] || tier < top[cat].tier) top[cat] = { i, tier };
    });
    const map = emptyMap();
    for (const k of ["date", "amount", "debit", "credit", "type", "currency"]) if (top[k]) map[k] = top[k].i;
    descs.sort((a, b) => a.tier - b.tier || a.i - b.i);
    if (descs.length) {
      map.desc = descs[0].i;
      const second = descs.slice(1).find((d) => d.tier <= 2 && descs[0].tier < 4 && d.i !== map.desc);
      if (second && descs[0].tier <= 2) map.desc2 = second.i;
    }
    const hasMoney = map.amount >= 0 || map.debit >= 0 || map.credit >= 0;
    if (map.date >= 0 && hasMoney) {
      if (map.desc < 0) {
        const taken = new Set(Object.values(map));
        rows[r].forEach((cell, i) => { if (HEAD_INDEX.get(normHeader(cell))?.[0] === "balance") taken.add(i); });
        const widths = rows[r].map((_, i) => rows.slice(r + 1, r + 40).reduce((n, row) => n + String(row[i] ?? "").length, 0));
        const idx = widths.map((w, i) => [w, i]).filter(([, i]) => !taken.has(i)).sort((a, b) => b[0] - a[0])[0];
        if (idx) map.desc = idx[1];
      }
      if (map.desc >= 0) return { headerRow: r, mapping: map, found: true, headerPresent: true, dmyHint };
    }
  }
  // Taninmadi: baslik gibi gorunen (ne tarih ne tutar iceren, altinda tarihli satir olan) bir satir var mi?
  let hp = -1;
  for (let r = 0; r < Math.min(rows.length - 1, limit); r++) {
    const row = rows[r];
    const texty = row.filter((c) => String(c).trim() && !isDataLike(c)).length;
    if (row.filter((c) => isDataLike(c)).length === 0 && texty >= 2 && rows[r + 1].some((c) => parseDateCell(c, "DMY") || parseDateCell(c, "MDY"))) { hp = r; break; }
  }
  const body = hp >= 0 ? rows.slice(hp + 1) : rows;
  return { headerRow: hp, mapping: guessMapping(body), found: false, headerPresent: hp >= 0, dmyHint: false };
}

/** Basliksiz dosya icin icerikten tahmin (kullanici onaylar). */
export function guessMapping(rows) {
  const sample = rows.slice(0, 40);
  const cols = Math.max(0, ...sample.map((r) => r.length));
  const map = { date: -1, desc: -1, amount: -1, debit: -1, credit: -1, type: -1 };
  const stats = [];
  for (let i = 0; i < cols; i++) {
    const cells = sample.map((r) => String(r[i] ?? "").trim()).filter(Boolean);
    const dates = cells.filter((c) => parseDateCell(c, "MDY") || parseDateCell(c, "DMY")).length;
    const nums = cells.filter((c) => parseAmountCell(c) && /\d/.test(c) && !parseDateCell(c, "MDY") && !parseDateCell(c, "DMY")).length;
    const textLen = cells.reduce((n, c) => n + (/\p{L}{3}|\p{Script=Han}{2}|[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{2}/u.test(c) ? c.length : 0), 0);
    stats.push({ i, n: cells.length, dates, nums, textLen });
  }
  // Tarih: oran >= %60 (en fazla 4 hucreli kucuk orneklerde %50) ve en az 1 tarih; en yuksek oranli sutun, esitlikte en cok tarihli / soldaki.
  const cand = stats.filter((s) => s.n && s.dates >= 1 && s.dates / s.n >= (s.n <= 4 ? 0.5 : 0.6))
    .sort((a, b) => b.dates / b.n - a.dates / a.n || b.dates - a.dates || a.i - b.i);
  if (cand[0]) map.date = cand[0].i;
  const t = stats.filter((s) => s.i !== map.date && s.textLen > 0).sort((a, b) => b.textLen - a.textLen)[0];
  if (t) map.desc = t.i;
  const a = stats.filter((s) => s.i !== map.date && s.i !== map.desc && s.n && s.nums / s.n >= 0.6);
  if (a.length) map.amount = a[a.length - 1].i;
  return map;
}

const INFLOW_TYPE = /^(credit|cr|deposit|payment|return|refund|income|inflow|haben|h|abono|credito|alacak|收入|入账|存入|贷|贷方|不计收支)$/;
// Karsi taraf olarak anlamsiz araci adlari: bu durumda ikinci aciklama sutunu (Verwendungszweck / Description) kullanilir.
const INTERMEDIARY = /^(paypal|klarna|stripe|adyen|sumup|amazon payments|apple pay|google pay|visa|mastercard|girocard|lastschrift|sepa|支付宝|财付通|微信支付)/;

/**
 * Metin -> icerik aktarma sonucu.
 * opts: { mapping?, headerRow?, dateOrder: "auto"|"MDY"|"DMY", dateOrderHint?: "MDY"|"DMY"|"YMD", defaultOrder: "MDY", outflow: "auto"|"negative"|"positive" }
 * dateOrderHint: cagiranin dil/bicim tahmini (ör. de/fr/es/tr -> "DMY", en-US -> "MDY"). Yalniz dosya belirsizse kullanilir; sonuc yine
 * dateAmbiguous=true doner (arayuz soruyu bu sira secili olarak gosterir). "YMD" ya da gecersiz deger yok sayilir (yil basta olan tarih zaten kesin).
 * -> { ok, reason?, needsMapping?, headerPresent?, rows: [{date, desc, amountMinor}], stats, mapping, headerRow, delimiter, dateOrder, dateAmbiguous, outflow, currency, preview }
 * reason: "empty" | "pdf" | "binary" | "no_rows" | "too_many"
 * needsMapping sonucunda headerPresent: dosyada baslik satiri VAR ama taninmadi (form "baslik yok" dememeli; `import.err.mapping` metni uygun).
 */
export function importCsv(text, opts = {}) {
  let raw = stripBom(text);
  if (!raw.trim()) return { ok: false, reason: "empty" };
  if (/^%PDF-/.test(raw.trimStart())) return { ok: false, reason: "pdf" };
  if (/[\u0000-\u0008\u000e-\u001f]/.test(raw.slice(0, 2000))) return { ok: false, reason: "binary" };
  let sepHint = "";
  const sepLine = /^sep=(.)\s*(?:\r\n|\n|\r)/i.exec(raw); // Excel: "sep=;" ilk satiri
  if (sepLine) { sepHint = sepLine[1]; raw = raw.slice(sepLine[0].length); }
  const delimiter = opts.delimiter || sepHint || detectDelimiter(raw);
  const all = parseCsv(raw, delimiter);
  if (!all.length) return { ok: false, reason: "empty" };
  let mapping = opts.mapping, headerRow = opts.headerRow;
  let found = false, dmyHint = false;
  if (!mapping) {
    const d = detectColumns(all);
    mapping = d.mapping; headerRow = d.headerRow; found = d.found; dmyHint = d.dmyHint;
    if (!found) return { ok: false, needsMapping: true, headerPresent: d.headerPresent, mapping, headerRow, delimiter, rawRows: all.slice(0, 8), columns: Math.max(...all.slice(0, 20).map((r) => r.length)) };
  }
  const body = all.slice((headerRow ?? -1) + 1);
  if (body.length > MAX_ROWS) return { ok: false, reason: "too_many" };
  const hasSplit = mapping.debit >= 0 || mapping.credit >= 0;
  // Tarih sirasi: kullanici secimi > dosyadan cikarim (>12 degerleri, nokta ayraci) > baslik dili (DE/FR/ES/TR: GG/AA) > dateOrderHint > varsayilan
  const dateCells = body.map((r) => r[mapping.date]);
  const hint = opts.dateOrderHint === "DMY" || opts.dateOrderHint === "MDY" ? opts.dateOrderHint : "";
  const detected = detectDateOrder(dateCells, hint || opts.defaultOrder || "MDY");
  const userOrder = opts.dateOrder && opts.dateOrder !== "auto";
  let order = userOrder ? opts.dateOrder : detected.order;
  let ambiguous = detected.ambiguous;
  if (!userOrder && ambiguous && dmyHint) { order = "DMY"; ambiguous = false; }
  // Tutar isareti
  const amts = !hasSplit ? body.map((r) => parseAmountCell(r[mapping.amount])) : [];
  const anyNeg = amts.some((a) => a && a.minor < 0);
  const outflow = hasSplit ? "split" : opts.outflow && opts.outflow !== "auto" ? opts.outflow : anyNeg ? "negative" : "positive";
  const desc2 = mapping.desc2 ?? -1;
  const rows = [];
  const curs = new Map();
  const seeCur = (c) => { if (c) curs.set(c, (curs.get(c) ?? 0) + 1); };
  let inflow = 0, skipped = 0;
  for (let n = 0; n < body.length; n++) {
    const r = body[n];
    const d = parseDateCell(r[mapping.date], order);
    let desc = String(r[mapping.desc] ?? "").replace(/\s+/g, " ").trim();
    if (desc2 >= 0) { // karsi taraf bos ya da araci (PayPal ...) ise ikinci sutun (kullanim amaci / aciklama)
      const alt = String(r[desc2] ?? "").replace(/\s+/g, " ").trim();
      if (alt && (!desc || INTERMEDIARY.test(foldText(desc)))) desc = alt;
    }
    if (!d || !desc) { skipped++; continue; }
    let spend = null;
    if (hasSplit) {
      const db = mapping.debit >= 0 ? parseAmountCell(r[mapping.debit]) : null;
      const cr = mapping.credit >= 0 ? parseAmountCell(r[mapping.credit]) : null;
      if (db && db.minor !== 0) { spend = Math.abs(db.minor); seeCur(db.currency); }
      else if (cr && cr.minor !== 0) { inflow++; continue; }
      else if (db && db.minor === 0 && !(cr && cr.minor)) spend = 0;
      else { skipped++; continue; }
    } else {
      const a = amts[n];
      if (!a) { skipped++; continue; }
      const typ = (mapping.type ?? -1) >= 0 ? foldText(String(r[mapping.type] ?? "").trim()) : "";
      if (a.cr || (typ && INFLOW_TYPE.test(typ) && outflow === "positive")) { inflow++; continue; }
      if (outflow === "negative") { if (a.minor < 0) spend = -a.minor; else if (a.minor === 0) spend = 0; else { inflow++; continue; } }
      else spend = Math.abs(a.minor);
      seeCur(a.currency);
    }
    if ((mapping.currency ?? -1) >= 0) seeCur(currencyCode(r[mapping.currency]));
    rows.push({ date: d.iso, desc, amountMinor: spend });
  }
  if (!rows.length && !inflow) return { ok: false, reason: "no_rows", mapping, headerRow, delimiter };
  const dates = rows.map((r) => r.date).sort();
  const curList = [...curs.entries()].sort((a, b) => b[1] - a[1]);
  return {
    ok: true, rows, mapping, headerRow, delimiter, dateOrder: order, dateAmbiguous: ambiguous && !userOrder,
    outflow, headerFound: found || opts.headerRow !== undefined,
    currency: curList[0]?.[0] ?? "", currencyMixed: curList.length > 1,
    stats: { total: body.length, spend: rows.length, inflow, skipped, from: dates[0] ?? "", to: dates[dates.length - 1] ?? "" },
    preview: rows.slice(0, 5),
  };
}

const keyOf = (r) => `${r.date}|${r.amountMinor}|${foldText(r.desc).replace(/\s+/g, " ").trim()}`;

/** Yeni satirlari mevcutlara katar. Ayni tarih+tutar+aciklama (coklu kume): dosyalar arasi kesisen satirlar BIR kez sayilir;
 * ayni dosyada gercekten tekrarlanan satir (gunde iki ayni odeme) korunur. -> { fresh, duplicates } */
export function dedupeRows(existing, incoming) {
  const have = new Map();
  for (const r of existing) { const k = keyOf(r); have.set(k, (have.get(k) ?? 0) + 1); }
  const seen = new Map();
  const fresh = [];
  let duplicates = 0;
  for (const r of incoming) {
    const k = keyOf(r);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    if (n <= (have.get(k) ?? 0)) { duplicates++; continue; }
    fresh.push(r);
  }
  return { fresh, duplicates };
}
