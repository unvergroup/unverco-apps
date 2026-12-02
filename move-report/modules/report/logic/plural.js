// Tekil / cogul: anahtar.one ya da anahtar.other; secim DILIN cogul kuralina gore (Intl.PluralRules, CLDR).
// fr: 0 ve 1 tekil ("0 photo"); en / de / es / tr: yalniz 1 tekil; zh: hep other. "photo(s)" gibi yazimlar kullanilmaz.
// .one metinleri sayiyi "1" diye degil {n} ile yazar (fr'de 0 da .one'a duser).
// Ilk arguman i18n nesnesi ({ t, lang }, ctx.i18n) olmalidir; yalniz t verilirse dil bilinmez ve Ingilizce kurali kullanilir.
const RULES = new Map();

export function pluralCategory(lang, n) {
  const x = Number(n);
  try {
    let r = RULES.get(lang);
    if (!r) { r = new Intl.PluralRules(lang); RULES.set(lang, r); }
    return r.select(x) === "one" ? "one" : "other";
  } catch {
    return x === 1 ? "one" : "other"; // Intl.PluralRules yoksa (cok eski tarayici)
  }
}

// Sayi ile sozcugu ayni satirda tutar (gorsel denetim 1.1.0: "3 worse, 1 / better", fr "améliorés : / 1)", zh "2 / 个问题").
// Locale metnine dokunmaz; BIRLESTIREN kod cagirir: sayinin iki yanindaki bosluk U+00A0 olur (yalniz "sayi sozcuk" ve "isaret: sayi"),
// Cince karakterle sayi arasina U+2060 (sozcuk birlestirici; gorunmez, PDF satir kirici da tanir) girer.
const HAN = "\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF";
const GLUE = [
  [/(\d)[ \t]+(?=[^\s\d])/gu, "$1\u00a0"], // "3 worse" -> "3 worse"
  [/([:：])[ \t]+(?=\d)/gu, "$1\u00a0"], // fr "améliorés : 1" -> ": 1" (dar bosluk zaten bolunmez)
  [/(^|[\s(])(\p{L}{1,3})[ \t]+(?=\d)/gu, "$1$2\u00a0"], // kisa baglac + sayi: fr "60 sur 60", en "of 60", de "von 60"
  [new RegExp(`(\\d)(?=[${HAN}])`, "gu"), "$1\u2060"], // zh "2个问题"
  [new RegExp(`([${HAN}])(?=\\d)`, "gu"), "$1\u2060"], // zh "已评定2"
];
export const glueNum = (s) => GLUE.reduce((acc, [re, to]) => acc.replace(re, to), String(s ?? ""));
// Kisa etiket tek parca kalir (zh "房号：402" "房 / 号" diye bolunmez): bosluklar U+00A0, Han karakterleri arasi U+2060.
export const keepTogether = (s) => glueNum(String(s ?? "").replace(/[ \t]/g, "\u00a0")).replace(new RegExp(`([${HAN}])(?=[${HAN}])`, "gu"), "$1\u2060");

// Iki ayri anahtarli eski cift (print.issue1 / print.issuesN): tekil anahtar dilin cogul kurali "one" derse secilir (fr'de 0 da tekil).
// Tekil metin sayiyi {n} ile yazar ("{n} problème"); Ingilizcede "1 issue" yalniz n = 1'de secildigi icin dogrudur.
export function tpair(i18n, oneKey, otherKey, n, vars = {}) {
  const bare = typeof i18n === "function";
  const t = bare ? i18n : i18n.t;
  const lang = bare ? "en" : (i18n.lang || "en");
  return glueNum(t(pluralCategory(lang, n) === "one" ? oneKey : otherKey, { ...vars, n }));
}

export function tn(i18n, key, n, vars = {}) {
  const bare = typeof i18n === "function";
  const t = bare ? i18n : i18n.t;
  const lang = bare ? "en" : (i18n.lang || "en");
  return glueNum(t(`${key}.${pluralCategory(lang, n)}`, { ...vars, n }));
}

// Yuzde: Intl "percent" bicimi, arayuzun BICIM ayariyla (en "54%", de / es "54 %", fr "54 %" dar bosluk, zh "54%", tr "%54").
// Kod "%" isaretini sayinin onune / arkasina elle eklemez (ekran halkasi, aria-label, PDF kapagi ve oda tablosu bunu kullanir).
export const pctText = (i18n, n) => i18n.formatPercent(n, { maximumFractionDigits: 0 });
