#!/usr/bin/env node
// Kaşif 1.2.0 — UNVERCO uygulamaları için model tabanlı keşif testi.
//
// Gerçek bir kullanıcı gibi rastgele ama tohumla TEKRARLANABİLİR hareket dizileri üretir
// (fast-check fc.commands), her adımdan sonra değişmez kuralları denetler, bir kural
// bozulunca diziyi fast-check küçültmesiyle en kısa hâline indirir ve raporlar.
// Araç hiçbir şeyi düzeltmez; yalnız <cikti> altına yazar; yalnız 127.0.0.1'e bağlanır.
//
// Kullanım: node araclar/kasif/kasif.mjs --dist <dist-web> [--diller en,de,fr,es,zh,tr]
//   [--genislikler 360,768,1024,1280] [--temalar light,dark] [--kosu 200] [--adim 25]
//   [--tohum 42] [--sure 9] [--cikti <klasör>] [--yapilandirma <json>]
// Tekrar: --tekrar <cikti>/bulgular.json --bulgu N   (kayıtlı en kısa diziyi aynen oynatır)
//         --tohum S --yol P --komut-yolu R --hedef "imza"   (fast-check yolu ile)
// Lisanslar: fast-check (MIT), Playwright (Apache-2.0).

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { chromium } from "@playwright/test";

// ---------------------------------------------------------------- ayarlar
const VARSAYILAN = {
  diller: ["en", "de", "fr", "es", "zh", "tr"],
  genislikler: [360, 768, 1024, 1280],
  temalar: ["light", "dark"],
  kosu: 200,
  adim: 25,
  tohum: 42,
  paralel: 2, // aynı anda koşan tarayıcı bağlamı (2 çekirdekli makinede 2)
  sure: 9, // dakika; keşif bu süreyi aşmaz (küçültme + rapor dahil hedef ≤ 10 dk)
  yukseklik: 800,
  kucultmeDeneme: 60,
  kucultmeSaniye: 60,
  // Host adı ("cdn.example.com") ya da glob deseni ("https://host/yol/*/version.json"; * bir yol parçasını eşler, sorgu/#
  // yok sayılır). Varsayılan: uygulamanın kendi "Check for updates" düğmesinin okuduğu version.json (CSP connect-src ile izinli).
  izinliDisAdresler: ["https://unvergroup.github.io/unverco-apps/*/version.json"],
  ingilizceSozcukler: ["Save", "Cancel", "Delete", "Edit", "Settings", "Dashboard", "Close", "Add", "Remove", "Back", "Next",
    "Export", "Import", "Print", "Reports", "Help", "Search", "Filter", "Confirm", "Yes", "No", "Done", "Update", "Reset",
    "Download", "Upload", "Share", "Copy", "Undo", "Apply", "Submit", "Continue", "Skip", "Vehicles", "Expenses", "Maintenance",
    "Backup", "Restore", "Clear", "Open", "New", "Today", "Install", "Dismiss", "Refresh", "Later", "Details", "Summary"],
  // de/fr/es'te de kendi karşılığı olan, yerel dilde ödünç kullanılmayan sözcükler
  ingilizceSozcuklerAvrupa: ["Save", "Cancel", "Delete", "Edit", "Settings", "Close", "Add", "Remove", "Back", "Next", "Search",
    "Yes", "Done", "Confirm", "Continue", "Dismiss", "Later", "Refresh", "Clear"],
  haric: [], // değişmez denetiminden çıkarılacak CSS seçicileri
  // Dillerin kendi adları (endonym): dil seçicide / dil listesinde İngilizce arayüzde de doğal olarak görünür
  dilAdlari: ["English", "Deutsch", "Français", "Español", "Türkçe", "中文", "简体中文", "繁體中文", "Português", "Italiano",
    "Nederlands", "Polski", "Svenska", "Dansk", "Norsk", "Suomi", "Čeština", "Magyar", "Română", "Ελληνικά", "Русский",
    "Українська", "日本語", "한국어", "Bahasa Indonesia", "Tiếng Việt"],
  // Açılışta dil seçici ana ekranda yoksa önce bu desene uyan ayar ekranlarında aranır (6 dilde "Ayarlar")
  ayarDeseni: "setting|ayar|einstell|param|r[ée]glage|ajuste|configur|pr[ée]f|option|设置|設定",
};

// Dış isteğin izin listesinde olup olmadığı: girdi "/" ya da "*" içeriyorsa glob deseni (tam URL), değilse host adı.
export function izinliMi(url, liste) {
  let u;
  try { u = new URL(url); } catch { return false; }
  const tam = u.origin + u.pathname;
  return liste.some((g) => {
    if (!/[/*]/.test(g)) return u.host === g;
    const re = new RegExp("^" + g.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*") + "$");
    return re.test(tam);
  });
}

export const SURUM = "1.2.0";
const LOCALE = { en: "en-US", de: "de-DE", fr: "fr-FR", es: "es-ES", zh: "zh-CN", tr: "tr-TR" };

const DEGISMEZLER = {
  1: "Pencere (dialog) düzeni",
  2: "Sayfa hatası / console.error",
  3: "Yatay taşma",
  4: "Kesik / kap dışına taşan / kaydırma arkasında kalan denetim",
  5: "Tek satırlık düğme (yükseklik ≤ 48 px, satır kırılmaz)",
  6: "Bozuk değer metni (NaN, undefined, null, Invalid Date, [object Object])",
  7: "Dil sızıntısı",
  8: "Yenilemeden sonra veri ve dil korunur",
  9: "Metin kontrastı",
  10: "Dışarıya istek",
};

function argOku(argv) {
  const a = {};
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (!k.startsWith("--")) continue;
    const ad = k.slice(2);
    const v = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "1";
    a[ad] = v;
  }
  return a;
}

function ayarKur(argv) {
  const a = argOku(argv);
  if (a.yardim || a.help) {
    console.log(fs.readFileSync(new URL(import.meta.url)).toString().split("\n").slice(1, 15).join("\n"));
    process.exit(0);
  }
  let dosya = {};
  if (a.yapilandirma) dosya = JSON.parse(fs.readFileSync(a.yapilandirma, "utf8"));
  const ay = { ...VARSAYILAN, ...dosya };
  ay.izinliDisAdresler = [...new Set([...VARSAYILAN.izinliDisAdresler, ...(dosya.izinliDisAdresler || [])])];
  const liste = (v) => v.split(",").map((s) => s.trim()).filter(Boolean);
  if (a.dist) ay.dist = a.dist;
  if (a.diller) ay.diller = liste(a.diller);
  if (a.genislikler) ay.genislikler = liste(a.genislikler).map(Number);
  if (a.temalar) ay.temalar = liste(a.temalar);
  for (const k of ["kosu", "adim", "tohum", "sure", "paralel", "kucultmeDeneme", "kucultmeSaniye"]) {
    const argAd = { kucultmeDeneme: "kucultme-deneme", kucultmeSaniye: "kucultme-saniye" }[k] || k;
    if (a[argAd] !== undefined) ay[k] = Number(a[argAd]);
  }
  ay.cikti = path.resolve(a.cikti || dosya.cikti || "kasif-cikti");
  ay.tekrar = a.tekrar;
  ay.bulgu = a.bulgu ? Number(a.bulgu) : 1;
  ay.yol = a.yol;
  ay.komutYolu = a["komut-yolu"];
  ay.hedef = a.hedef;
  if (!ay.dist && ay.tekrar) {
    const b = JSON.parse(fs.readFileSync(ay.tekrar, "utf8"));
    ay.dist = b.dist;
  }
  if (!ay.dist) {
    console.error("hata: --dist <dist-web klasörü> gerekli (yardım: --yardim)");
    process.exit(2);
  }
  ay.dist = path.resolve(ay.dist);
  if (!fs.existsSync(path.join(ay.dist, "index.html"))) {
    console.error(`hata: ${ay.dist}/index.html yok`);
    process.exit(2);
  }
  ay.yerelDegerler = yerelDegerleriOku(ay.dist);
  return ay;
}

// dist/locales/<dil>.js (en ve zh dışındaki) dosyalarından ü/ö/ç içeren çeviri değerlerini okur.
// Dosya çalıştırılmaz; yalnız "anahtar": "değer" satırları metin olarak ayrıştırılır. Dosya yoksa boş liste.
// Bu değerler "ingilizcede-turkce-harf" denetiminde Türkçeye özgü olmayan harfleri (ü ö ç) gerçek sızıntı
// sayabilmek için kullanılır (ör. "Keine Einträge für diesen Zeitraum.").
export function yerelDegerleriOku(dist) {
  const klasor = path.join(dist, "locales");
  const degerler = new Set();
  let dosyalar = [];
  try { dosyalar = fs.readdirSync(klasor).filter((f) => /^[a-z]{2}(-[A-Za-z]+)?\.(m?js|json)$/.test(f) && !/^(en|zh)\b/.test(f)); } catch { return []; }
  const desen = /"(?:[^"\\\n]|\\.)*"\s*:\s*("(?:[^"\\\n]|\\.)*")/g;
  for (const f of dosyalar) {
    let metin = "";
    try { metin = fs.readFileSync(path.join(klasor, f), "utf8"); } catch { continue; }
    for (const m of metin.matchAll(desen)) {
      let v;
      try { v = JSON.parse(m[1]); } catch { continue; }
      v = v.trim().replace(/\s+/g, " ");
      if (v && /[üöçÜÖÇ]/.test(v)) degerler.add(v);
    }
  }
  return [...degerler];
}

// Dil seçicideki değerlerden hedef dile uyanı seçer: "de" → "de" | "de-DE" | ilk "de-…"
export function dilSecenegi(secenekler, dil) {
  if (!secenekler?.length) return null;
  if (secenekler.includes(dil)) return dil;
  if (LOCALE[dil] && secenekler.includes(LOCALE[dil])) return LOCALE[dil];
  return secenekler.find((v) => v.toLowerCase().startsWith(dil + "-")) || null;
}
const ayniDil = (a, b) => !!a && !!b && (a.toLowerCase() === b.toLowerCase() || a.toLowerCase().startsWith(b.toLowerCase() + "-"));

// ---------------------------------------------------------------- yerel sunucu (yalnız 127.0.0.1)
const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".ico": "image/x-icon", ".woff2": "font/woff2", ".woff": "font/woff", ".txt": "text/plain; charset=utf-8", ".pdf": "application/pdf",
};

function sunucuBaslat(kok) {
  const onbellek = new Map();
  const srv = http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname); } catch { res.writeHead(400).end(); return; }
    if (p.endsWith("/")) p += "index.html";
    const tam = path.resolve(kok, "." + p);
    if (tam !== kok && !tam.startsWith(kok + path.sep)) { res.writeHead(403).end(); return; }
    let veri = onbellek.get(tam);
    if (!veri) {
      try { veri = fs.readFileSync(tam); } catch { res.writeHead(404).end(); return; }
      onbellek.set(tam, veri);
    }
    res.writeHead(200, { "content-type": MIME[path.extname(tam).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(veri);
  });
  return new Promise((ok) => srv.listen(0, "127.0.0.1", () => ok({ srv, taban: `http://127.0.0.1:${srv.address().port}` })));
}

// ---------------------------------------------------------------- tarayıcı
function chromiumYolu() {
  if (process.env.KASIF_CHROMIUM) return process.env.KASIF_CHROMIUM;
  const kok = process.env.PLAYWRIGHT_BROWSERS_PATH || "/opt/pw-browsers";
  if (!fs.existsSync(kok)) return undefined;
  const adaylar = [];
  for (const d of fs.readdirSync(kok)) {
    const m = d.match(/^chromium(_headless_shell)?-(\d+)$/);
    if (!m) continue;
    const yol = m[1] ? path.join(kok, d, "chrome-headless-shell-linux64", "chrome-headless-shell") : path.join(kok, d, "chrome-linux64", "chrome");
    if (fs.existsSync(yol)) adaylar.push({ yol, rev: Number(m[2]), kabuk: !!m[1] });
  }
  adaylar.sort((a, b) => b.rev - a.rev || Number(b.kabuk) - Number(a.kabuk));
  return adaylar[0]?.yol;
}

// ---------------------------------------------------------------- sayfa içi yardımcılar (tarayıcıda çalışır)
// Not: bu fonksiyonlar Playwright ile sayfaya gönderilir; dış değişken kullanamaz.

function sayfaAdaySec({ tur, i, haric }) {
  for (const e of document.querySelectorAll("[data-kasif-hedef]")) e.removeAttribute("data-kasif-hedef");
  const gorunur = (el) => {
    if (!el.isConnected) return false;
    if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && r.right > 0 && r.left < document.documentElement.clientWidth;
  };
  const modal = [...document.querySelectorAll("dialog[open]")].filter((d) => d.matches(":modal")).pop();
  const kapsam = modal || document;
  const icinde = (el) => (!modal || modal.contains(el)) && !el.closest("[inert]") && !(haric.length && el.closest(haric.join(",")));
  const etkin = (el) => !el.disabled && el.getAttribute("aria-disabled") !== "true";
  const ayniKaynak = (a) => {
    const h = a.getAttribute("href");
    if (!h) return true;
    if (a.target === "_blank" || a.hasAttribute("download")) return false;
    try { return new URL(h, location.href).origin === location.origin; } catch { return false; }
  };
  const dilSecici = (s) => s.tagName === "SELECT" && (s.id === "lang-select" || /lang/i.test(s.name || "") ||
    ["en", "tr"].every((v) => [...s.options].some((o) => o.value === v || o.value.startsWith(v + "-"))));
  let liste = [];
  if (tur === "nav") {
    liste = [...kapsam.querySelectorAll("nav a[href], [role=navigation] a[href], [role=tablist] [role=tab]")];
    liste = liste.filter((a) => ayniKaynak(a));
  } else if (tur === "birincil") {
    // Ekranın birincil eylem düğmeleri (ör. "+ Araç ekle"): menü/kenar çubuğu dışındaki birincil görünümlü düğmeler
    liste = [...kapsam.querySelectorAll("button, a.btn, [role=button]")]
      .filter((b) => !b.closest("nav, [role=navigation], aside, .sidebar") && /primary|cta|add|new/i.test(b.className + " " + (b.id || "")) && (b.tagName !== "A" || ayniKaynak(b)));
  } else if (tur === "dugme") {
    liste = [...kapsam.querySelectorAll("button, [role=button], a.btn, input[type=submit], input[type=button], summary")]
      .filter((b) => !b.closest("nav, [role=navigation]") && (b.tagName !== "A" || ayniKaynak(b)));
  } else if (tur === "girdi") {
    liste = [...kapsam.querySelectorAll("input, textarea")].filter((x) => x.tagName === "TEXTAREA" ||
      !["hidden", "file", "checkbox", "radio", "color", "range", "submit", "button", "reset", "image"].includes(x.type))
      .filter((x) => !x.readOnly);
  } else if (tur === "secim") {
    liste = [...kapsam.querySelectorAll("select")].filter((s) => !dilSecici(s) && s.options.length > 1);
  } else if (tur === "dil") {
    liste = [...document.querySelectorAll("select")].filter(dilSecici);
  } else if (tur === "form") {
    liste = modal ? [modal] : [...document.querySelectorAll("form")];
  }
  liste = liste.filter((el) => gorunur(el) && etkin(el) && (tur === "form" || tur === "dil" || icinde(el)));
  if (!liste.length) return { n: 0 };
  const el = liste[i % liste.length];
  el.setAttribute("data-kasif-hedef", "");
  const metin = (el.innerText || el.value || el.getAttribute("aria-label") || el.getAttribute("title") || "").trim().replace(/\s+/g, " ").slice(0, 50);
  const anahtar = el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + [...el.classList].slice(0, 3).map((c) => "." + c).join("");
  const r = el.getBoundingClientRect();
  return {
    n: liste.length, metin, anahtar, tip: el.type || "", href: el.getAttribute("href") || "",
    secenekler: el.tagName === "SELECT" ? [...el.options].map((o) => o.value) : undefined,
    secili: el.tagName === "SELECT" ? el.value : undefined,
    modalArkada: !!modal && !modal.contains(el),
    min: el.min || "", max: el.max || "", merkez: { x: r.left + r.width / 2, y: r.top + r.height / 2 },
  };
}

// Açılışta dil seçici aranırken: hash olmayan, adı/kimliği ayar ekranına benzeyen menü öğeleri (ör. wedding'in
// "Settings" sekmesi). i ≥ 0 ise i'nci öğe data-kasif-hedef ile işaretlenir.
function sayfaAyarAday({ kaynak, i }) {
  for (const e of document.querySelectorAll("[data-kasif-hedef]")) e.removeAttribute("data-kasif-hedef");
  const d = new RegExp(kaynak, "i");
  const l = [...document.querySelectorAll("nav a, nav button, [role=navigation] a, [role=navigation] button, [role=tab], header a, header button")].filter((el) => {
    if (el.getAttribute("href")?.startsWith("#")) return false; // hash rotaları ayrıca denenir
    const r = el.getBoundingClientRect();
    const iz = [el.id, el.getAttribute("aria-controls"), el.getAttribute("aria-label"), el.getAttribute("title"), el.innerText].join(" ");
    return r.width > 2 && r.height > 2 && d.test(iz);
  });
  if (i >= 0 && l[i]) l[i].setAttribute("data-kasif-hedef", "");
  return { n: l.length, isaretli: i >= 0 && !!l[i] };
}

function sayfaFormDoldur({ deger }) {
  const kapsam = document.querySelector("[data-kasif-hedef]");
  if (!kapsam) return { dolduruldu: 0 };
  kapsam.removeAttribute("data-kasif-hedef");
  const bugun = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const yaz = (el, v) => {
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const gorunur = (el) => el.checkVisibility ? el.checkVisibility({ visibilityProperty: true }) : el.offsetParent !== null;
  let n = 0;
  const yazilan = [];
  // Kullanıcı tipleri: (0) yalnız zorunlu alanları doldurur, (1-2) her alanı doldurur
  const yalnizZorunlu = deger % 3 === 0;
  const sayi = [2019, 2021, 2015][deger % 3];
  const tarih = [bugun, "2025-01-15", "2027-06-30"][Math.floor(deger / 3) % 3];
  let metinNo = 0;
  for (const el of kapsam.querySelectorAll("input, textarea, select")) {
    if (el.disabled || el.readOnly || !gorunur(el)) continue;
    const t = el.tagName === "SELECT" ? "select" : el.tagName === "TEXTAREA" ? "textarea" : el.type;
    if (["hidden", "file", "checkbox", "radio", "color", "range", "submit", "button", "reset", "image", "search"].includes(t)) continue;
    if (yalnizZorunlu && !el.required && !el.hasAttribute("aria-required")) continue;
    if (el.value && !el.required) continue; // dolu isteğe bağlı alan olduğu gibi kalır
    let v;
    const sayisal = t === "number" || ["numeric", "decimal"].includes(el.inputMode);
    if (t === "select") {
      const s = [...el.options].filter((o) => o.value && !o.disabled);
      if (!s.length || el.value) continue;
      v = s[deger % s.length].value;
    } else if (sayisal) {
      const min = el.min !== "" ? Number(el.min) : 0;
      const max = el.max !== "" ? Number(el.max) : min + 1e9;
      v = String(Math.min(max, Math.max(min, sayi)));
    } else if (t === "date") v = el.max && el.max < tarih ? el.max : el.min && el.min > tarih ? el.min : tarih;
    else if (t === "month") v = bugun.slice(0, 7);
    else if (t === "time") v = "09:30";
    else if (t === "email") v = "owner@example.com";
    else if (t === "tel") v = "+15551234567";
    else if (t === "url") v = "https://example.com";
    else if (el.value) continue;
    else {
      // İlk metin alanı (genelde ad) bazen uzun; diğerleri kısa — gerçek kullanıcı her alana aynı uzun metni yazmaz
      v = metinNo++ === 0 ? ["Family sedan", "Family sedan with a rather long display name", "Main garage", "Oil change"][deger % 4] : ["Main garage", "AB12", "Blue"][metinNo % 3];
    }
    if (el.maxLength > 0 && v.length > el.maxLength) v = v.slice(0, el.maxLength);
    yaz(el, v);
    yazilan.push(v);
    n++;
  }
  const gonder = kapsam.querySelector("button[type=submit][value=ok], button[value=ok], .btn-primary[type=submit], button[type=submit], .btn-primary, input[type=submit]");
  if (gonder && !gonder.disabled) gonder.setAttribute("data-kasif-hedef", "");
  return { dolduruldu: n, yazilan, gonder: gonder ? (gonder.innerText || gonder.value || "").trim().slice(0, 40) : "" };
}

function sayfaDurumOzeti() {
  return (async () => {
    const idb = {};
    try {
      const dbs = indexedDB.databases ? await indexedDB.databases() : [];
      for (const { name } of dbs) {
        if (!name) continue;
        const db = await new Promise((ok, red) => { const r = indexedDB.open(name); r.onsuccess = () => ok(r.result); r.onerror = () => red(r.error); });
        for (const s of db.objectStoreNames) {
          idb[`${name}/${s}`] = await new Promise((ok) => {
            try { const q = db.transaction(s, "readonly").objectStore(s).count(); q.onsuccess = () => ok(q.result); q.onerror = () => ok(-1); } catch { ok(-1); }
          });
        }
        db.close();
      }
    } catch (e) { idb.__hata = String(e); }
    let ls = [];
    try { ls = Object.keys(localStorage).sort(); } catch {}
    return { idb, ls, dil: document.documentElement.lang || "" };
  })();
}

async function sayfaDenetle(o) {
  // Geçişler (opacity, renk …) bitmeden ölçülmez: ara değerde kontrast ve konum yanlış çıkar. En çok 1 sn beklenir;
  // sonsuz animasyonlar beklenmez.
  try {
    const bitecek = document.getAnimations().filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity);
    if (bitecek.length) await Promise.race([Promise.allSettled(bitecek.map((a) => a.finished)), new Promise((ok) => setTimeout(ok, 1000))]);
  } catch {}
  const V = [];
  const sayac = {};
  const say = (k) => { sayac[k] = (sayac[k] || 0) + 1; };
  const vw = document.documentElement.clientWidth;
  const rota = (location.hash || "#").replace(/^(#\/?[^/?&]*).*$/, "$1") || "#";
  const haric = o.haric.length ? o.haric.join(",") : null;
  const anahtar = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id.replace(/[-_]?\d+/g, "") : "") +
    [...el.classList].filter((c) => !/\d{3,}/.test(c)).sort().slice(0, 4).map((c) => "." + c).join("");
  const kutu = (r) => ({ sol: Math.round(r.left), ust: Math.round(r.top), en: Math.round(r.width), boy: Math.round(r.height), sag: Math.round(r.right) });
  const metinOf = (el) => (el.innerText || el.value || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 60);
  const gcache = new Map();
  const gorunur = (el) => {
    if (gcache.has(el)) return gcache.get(el);
    let s = el.isConnected;
    if (s && el.checkVisibility) s = el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    if (s) {
      const r = el.getBoundingClientRect();
      s = r.width > 2 && r.height > 2;
      if (s) { const cs = getComputedStyle(el); s = !(cs.clip && cs.clip !== "auto") && !/inset\(50%|rect\(0/.test(cs.clipPath); }
    }
    if (s && haric && el.closest(haric)) s = false;
    gcache.set(el, s);
    return s;
  };
  const ekle = (v) => { if (V.filter((x) => x.inv === v.inv).length < 12) V.push(v); };

  // 1. Pencereler
  say(1);
  const acik = [...document.querySelectorAll("dialog[open]")];
  const pBaslik = (d) => metinOf(d.querySelector("h1,h2,h3,[id$=title]") || d).slice(0, 50);
  if (acik.length > 1) ekle({ inv: 1, tur: "coklu-acik-pencere", ek: "", mesaj: `${acik.length} pencere aynı anda açık`, olcum: { pencereler: acik.map(pBaslik) } });
  if (o.rotaDegisti && acik.length) ekle({ inv: 1, tur: "rota-sonrasi-acik-pencere", ek: "", mesaj: `rota ${o.oncekiRota || "(boş)"} → ${location.hash || "(boş)"} değişti, ${acik.length} pencere hâlâ açık`, olcum: { pencereler: acik.map(pBaslik), rota: location.hash } });
  const yetim = [...document.querySelectorAll("dialog:not([open])")].filter((d) => !d.hasAttribute("data-kasif-statik"));
  if (yetim.length) ekle({ inv: 1, tur: "yetim-pencere", ek: "", mesaj: `${yetim.length} kapalı pencere DOM'da kaldırılmadan duruyor`, olcum: { pencereler: yetim.map(pBaslik) } });

  // 3. Yatay taşma
  say(3);
  const se = document.scrollingElement || document.documentElement;
  if (se.scrollWidth > se.clientWidth + 1) {
    const suclu = [];
    for (const el of document.body.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.right > se.clientWidth + 1 && r.width > 0 && gorunur(el) && ![...el.children].some((c) => c.getBoundingClientRect().right > se.clientWidth + 1)) {
        suclu.push({ oge: anahtar(el), metin: metinOf(el).slice(0, 30), kutu: kutu(r) });
        if (suclu.length >= 3) break;
      }
    }
    ekle({ inv: 3, tur: "yatay-tasma", ek: rota, mesaj: `sayfa genişliği ${se.scrollWidth} px > görünür ${se.clientWidth} px`, olcum: { scrollWidth: se.scrollWidth, clientWidth: se.clientWidth, suclu } });
  }

  // 4. Kesik / kap dışına taşan / kaydırma arkasında kalan denetimler
  const KAP = "section, article, dialog, .card, [class*=card], .panel, [class*=panel], .sheet";
  const denetimler = [...document.body.querySelectorAll("button, a.btn, input:not([type=hidden]), select, [role=button]")].filter(gorunur);
  for (const el of denetimler) {
    say(4);
    const r = el.getBoundingClientRect();
    if (r.right <= 0 || r.left >= vw) continue; // ekran dışı (çekmece) öğe: yatay taşma değişmezi kapsar
    let sol = r.left, sag = r.right, kirpan = null, kaydirmali = false;
    // position: fixed öğeyi ataları kırpmaz (kap bloğu görüntü alanıdır): öğenin kendisi ya da bir atası fixed ise
    // o noktadan yukarıdaki atalar kırpma sayılmaz. sticky öğeyi overflow'lu ata GERÇEKTEN kırpar; o yüzden sticky muaf değil.
    // Ekran dışına taşma aşağıda yine ölçülür.
    const sabit = (x) => getComputedStyle(x).position === "fixed";
    for (let a = sabit(el) ? null : el.parentElement; a && a !== document.documentElement; a = sabit(a) ? null : a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX === "visible") continue;
      const ar = a.getBoundingClientRect();
      const kSol = ar.left + a.clientLeft, kSag = kSol + a.clientWidth;
      if (kSol > sol + 0.5 || kSag < sag - 0.5) {
        if (!kirpan) { kirpan = a; kaydirmali = (cs.overflowX === "auto" || cs.overflowX === "scroll") && a.scrollWidth > a.clientWidth + 1; }
        sol = Math.max(sol, kSol); sag = Math.min(sag, kSag);
      }
    }
    sol = Math.max(sol, 0); sag = Math.min(sag, vw);
    const oran = Math.max(0, sag - sol) / r.width;
    const metin = metinOf(el);
    if (oran < 0.9) {
      ekle({ inv: 4, tur: kaydirmali ? "kaydirma-arkasinda" : "kesik-denetim", ek: rota + "|" + (kirpan ? anahtar(kirpan) : "ekran"),
        mesaj: `"${metin}" denetiminin yalnız %${Math.round(oran * 100)}'i görünüyor${kaydirmali ? " (yatay kaydırma arkasında)" : " (kırpılmış)"}`,
        olcum: { oge: anahtar(el), metin, kutu: kutu(r), gorunenOran: Math.round(oran * 100) / 100, kirpan: kirpan ? anahtar(kirpan) : "ekran", kirpanKutu: kirpan ? kutu(kirpan.getBoundingClientRect()) : null,
          kirpanScrollWidth: kirpan?.scrollWidth, kirpanClientWidth: kirpan?.clientWidth } });
      continue;
    }
    if (kaydirmali) continue;
    const kap = el.parentElement?.closest(KAP);
    let sabitZincir = false;
    for (let a = el; a && a !== document.documentElement; a = a.parentElement) if (sabit(a)) { sabitZincir = true; break; }
    if (kap && !sabitZincir) {
      const cr = kap.getBoundingClientRect();
      if (r.left < cr.left - 1 || r.right > cr.right + 1) {
        ekle({ inv: 4, tur: "kap-disina-tasma", ek: rota + "|" + anahtar(kap), mesaj: `"${metin}" denetimi kabının (${anahtar(kap)}) ${r.right > cr.right + 1 ? "sağ" : "sol"} sınırını ${Math.round(Math.max(r.right - cr.right, cr.left - r.left))} px aşıyor`,
          olcum: { oge: anahtar(el), metin, kutu: kutu(r), kap: anahtar(kap), kapKutu: kutu(cr) } });
      }
    }
  }

  // 5. Tek satırlık düğmeler
  // Çok satırlı kart / liste satırı düğmeleri (ad + tarih + tutar, simge üstte etiket altta, büyük kutucuk) tasarım gereği
  // birden çok satırdır: tek satır kuralı onlara uygulanmaz. Tek metinli normal düğme kuralda kalır.
  const gorunurCocuklar = (el) => [...el.children].filter((c) => {
    const ds = getComputedStyle(c).display;
    if (ds === "none" || ds === "contents") return false;
    const q = c.getBoundingClientRect();
    return q.width > 1 && q.height > 1;
  });
  const dogrudanMetin = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
  const kartDugme = (b, metin, r, cs, lh, metinBoy) => {
    // (a) innerText'te harf/rakam içeren ≥ 2 satır: blok alt öğeler (ad / tarih / tutar)
    if (metin.split("\n").filter((s) => /[\p{L}\p{N}]/u.test(s)).length >= 2) return "cok-satirli-metin";
    // (b) dikey dizilmiş ≥ 2 görünür blok alt öğe (tek sarmalayıcı varsa içine inilir)
    let kap = b;
    for (let d = 0; d < 3; d++) {
      const c = gorunurCocuklar(kap);
      if (c.length === 1 && !dogrudanMetin(kap)) kap = c[0]; else break;
    }
    const bloklar = gorunurCocuklar(kap).filter((c) => !getComputedStyle(c).display.startsWith("inline")).map((c) => c.getBoundingClientRect());
    for (let x = 0; x < bloklar.length; x++) for (let y = x + 1; y < bloklar.length; y++) {
      if (bloklar[x].bottom <= bloklar[y].top + 1 || bloklar[y].bottom <= bloklar[x].top + 1) return "dikey-bloklar";
    }
    // (c) alt öğeli büyük kutucuk: yükseklik ≥ 2 × tek satır (satır + dolgu + kenar) ve metin yüksekliğin yarısından azını kaplıyor
    const dikeyEk = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
    if (b.children.length && r.height >= 2 * (lh + dikeyEk) && metinBoy > 0 && metinBoy <= r.height / 2) return "kutucuk";
    // (d) bağlantı görünümlü düğme (zemin yok, kenar yok, yatay dolgu yok): metin bağlantısı gibi sarılabilir
    const saydam = /rgba\([^)]*,\s*0\)|transparent/.test(cs.backgroundColor) && cs.backgroundImage === "none";
    const kenarsiz = ["Top", "Right", "Bottom", "Left"].every((k) => parseFloat(cs["border" + k + "Width"]) === 0);
    if (saydam && kenarsiz && parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) <= 4) return "baglanti-gorunumlu";
    return "";
  };
  for (const b of document.body.querySelectorAll("button, a.btn, [role=button], input[type=submit], input[type=button]")) {
    if (!gorunur(b)) continue;
    const metin = (b.tagName === "INPUT" ? b.value : b.innerText || "").trim();
    if (!metin || metin.length > 40 || !/\p{L}{2}/u.test(metin)) continue;
    if (b.querySelector("div, p, h1, h2, h3, h4, small, br, ul, img, svg[width='0']")) continue;
    say(5);
    const r = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    let satir = 1, metinBoy = 0;
    const lh = cs.lineHeight === "normal" ? parseFloat(cs.fontSize) * 1.2 : parseFloat(cs.lineHeight);
    if (b.tagName !== "INPUT") {
      const rg = document.createRange();
      rg.selectNodeContents(b);
      const ustler = [];
      let ust = Infinity, alt = -Infinity;
      for (const q of rg.getClientRects()) {
        if (q.width < 1 || q.height < 1) continue;
        if (!ustler.some((u) => Math.abs(u - q.top) < lh * 0.5)) ustler.push(q.top);
        ust = Math.min(ust, q.top); alt = Math.max(alt, q.bottom);
      }
      satir = Math.max(1, ustler.length);
      metinBoy = alt > ust ? alt - ust : 0;
    }
    if ((satir > 1 || r.height > 48.5) && b.tagName !== "INPUT") {
      const neden = kartDugme(b, metin, r, cs, lh, metinBoy);
      if (neden) { say("5-kart-atlandi"); continue; }
    }
    if (satir > 1) {
      ekle({ inv: 5, tur: cs.hyphens === "auto" ? "hecelenmis-dugme" : "iki-satirli-dugme", ek: rota,
        mesaj: `"${metin.replace(/\s+/g, " ")}" düğmesi ${satir} satıra kırılıyor (yükseklik ${Math.round(r.height)} px, hyphens: ${cs.hyphens})`,
        olcum: { oge: anahtar(b), metin, kutu: kutu(r), satir, hyphens: cs.hyphens } });
    } else if (r.height > 48.5) {
      ekle({ inv: 5, tur: "yuksek-dugme", ek: rota, mesaj: `"${metin}" düğmesi ${Math.round(r.height)} px yüksek (> 48)`, olcum: { oge: anahtar(b), metin, kutu: kutu(r) } });
    }
  }

  // 6-7. Görünür metin
  const yazilan = o.yazilan.filter((v) => v && v.length >= 3).sort((a, b) => b.length - a.length);
  const temizle = (t) => { for (const v of yazilan) t = t.split(v).join(" "); return t; };
  const metinler = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => {
      const p = n.parentElement;
      if (!p || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      if (p.closest("script, style, noscript, template, select, option, textarea, [data-kasif-yoksay]")) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let n; (n = w.nextNode());) {
    const p = n.parentElement;
    if (!gorunur(p)) continue;
    const lp = p.closest("[lang]");
    metinler.push({ t: temizle(n.nodeValue), dil: (lp ? lp.getAttribute("lang") : "").toLowerCase(), p });
  }
  // 6. Bozuk değer. "null" yalnız kısa metinde (≤ 120 karakter) ve lisans / kod bölümü dışında aranır:
  // uzun düz yazıda (ör. font lisansı "null and void") İngilizce sözcüktür. NaN / undefined / Invalid Date / [object Object] her yerde.
  const KOTU = /\b(NaN|undefined|Invalid Date)\b|\[object Object\]/;
  const LISANS = "pre, code, [class*=licen], [id*=licen], [class*=Licen], [id*=Licen]";
  for (const { t, p } of metinler) {
    say(6);
    let m = t.match(KOTU);
    if (!m && o.dil !== "de" && t.trim().length <= 120 && !p.closest(LISANS)) m = t.match(/\bnull\b/);
    if (m) ekle({ inv: 6, tur: "bozuk-deger", ek: rota + "|" + m[0], mesaj: `görünür metinde "${m[0]}": "${t.trim().slice(0, 80)}"`, olcum: { oge: anahtar(p), metin: t.trim().slice(0, 120) } });
  }
  // 7. Dil sızıntısı — yalnız sayfa gerçekten hedef dildeyse (<html lang> hedefle uyuşuyorsa). Uyuşmuyorsa dil
  // ayarlanamamıştır: dile bağlı denetimler bu adımda atlanır, Node tarafı tek bir "dil-ayarlanamadi" uyarısı yazar.
  const sayfaDili = (document.documentElement.lang || "").toLowerCase();
  const dilUyumsuz = !!sayfaDili && !(sayfaDili === o.dil || sayfaDili.startsWith(o.dil + "-"));
  // Dil değiştirildiyse ve pencere açık kaldıysa: içeriği değişmemişse pencere eski dilde kalmıştır (yeniden çizilmemiş)
  if (o.dilDegisti && !dilUyumsuz) {
    const onceki = window.__kasifPencereMetni || [];
    acik.forEach((d, i) => {
      const m = (d.innerText || "").trim().replace(/\s+/g, " ");
      say("7-pencere");
      if (onceki[i] !== undefined && onceki[i].trim().replace(/\s+/g, " ") === m && /\p{L}{3}/u.test(m)) {
        ekle({ inv: 7, tur: "acik-pencere-eski-dilde", ek: o.dil + "|" + pBaslik(d), mesaj: `dil ${o.dil} olarak değişti ama açık pencere (${pBaslik(d)}) yeniden çizilmedi, eski dilde kaldı`,
          olcum: { pencere: pBaslik(d), metin: m.slice(0, 120), sayfaDili } });
      }
    });
  }
  if (dilUyumsuz) {
    say("7-dil-uyumsuz-atlandi");
  } else if (o.dil === "en") {
    const kac = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const dilAdi = new RegExp(`(?<![\\p{L}])(?:${o.dilAdlari.map(kac).join("|")})(?![\\p{L}])`, "gu");
    const yerel = new Set(o.yerelDegerler);
    // {param} içeren değerler kalıp olarak eşleşir ("Keine Einträge für {x}.")
    const kaliplar = o.yerelDegerler.filter((v) => /\{[^}]+\}/.test(v)).map((v) => {
      const parca = v.split(/\{[^}]+\}/);
      if (parca.join("").replace(/[^\p{L}]/gu, "").length < 6) return null;
      return new RegExp("^" + parca.map(kac).join(".+?") + "$", "u");
    }).filter(Boolean);
    const sade = (s) => s.trim().replace(/\s+/g, " ");
    const yereldeVar = (s) => { const x = sade(s); return x && (yerel.has(x) || kaliplar.some((k) => k.test(x))); };
    for (const { t, dil, p } of metinler) {
      if (dil && !dil.startsWith("en")) continue;
      say(7);
      const tt = t.replace(dilAdi, " ");
      // Türkçeye özgü harf (ı İ ş ğ) her zaman sızıntıdır; ü ö ç Almanca/Fransızca kullanıcı verisinde de olur:
      // yalnız aynı metinde Türkçeye özgü harf varsa ya da metin uygulamanın tr/de/fr/es çeviri değerlerinden biriyse
      let m = tt.match(/[ğşıĞŞİ]/);
      if (!m) {
        const m2 = tt.match(/[üöçÜÖÇ]/);
        if (m2 && (yereldeVar(t) || yereldeVar(p.textContent || ""))) m = m2;
      }
      if (m) ekle({ inv: 7, tur: "ingilizcede-turkce-harf", ek: "en|" + t.trim().replace(/\d+/g, "#").slice(0, 24), mesaj: `İngilizce arayüzde "${m[0]}" harfi: "${t.trim().slice(0, 80)}"`, olcum: { oge: anahtar(p), metin: t.trim().slice(0, 120), sayfaDili } });
    }
  } else {
    const liste = ["tr", "zh"].includes(o.dil) ? o.ingilizce : o.ingilizceAvrupa;
    const kume = new Set(liste.map((s) => s.toLowerCase()));
    for (const b of document.body.querySelectorAll("button, a.btn, [role=button], [role=tab], input[type=submit], input[type=button], a.nav-link")) {
      if (!gorunur(b)) continue;
      const lp = b.closest("[lang]");
      if (lp && lp !== document.documentElement && !lp.getAttribute("lang").toLowerCase().startsWith(o.dil)) continue;
      say(7);
      const metin = (b.tagName === "INPUT" ? b.value : b.innerText || b.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ");
      const sade = metin.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      if (kume.has(sade.toLowerCase()) && !yazilan.includes(metin)) ekle({ inv: 7, tur: "cevrilmemis-dugme", ek: o.dil + "|" + sade, mesaj: `${o.dil} arayüzünde İngilizce düğme metni "${sade}"`, olcum: { oge: anahtar(b), metin, sayfaDili } });
    }
  }

  // 9. Kontrast (örneklem: her adımda en çok o.kontrastOrnek öğe)
  const renk = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
  const karis = (u, a) => ({ r: u.r * u.a + a.r * (1 - u.a), g: u.g * u.a + a.g * (1 - u.a), b: u.b * u.a + a.b * (1 - u.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const kokZemin = () => {
    const h = renk(getComputedStyle(document.documentElement).backgroundColor);
    if (h && h.a > 0) return h;
    const koyu = matchMedia("(prefers-color-scheme: dark)").matches && /dark/.test(getComputedStyle(document.documentElement).colorScheme);
    return koyu ? { r: 18, g: 18, b: 18, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  };
  const zemin = (el) => {
    const katman = [];
    for (let a = el; a; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.backgroundImage && cs.backgroundImage !== "none") return null; // degrade/görsel: ölçülemez
      const c = renk(cs.backgroundColor);
      if (c && c.a > 0) { katman.push(c); if (c.a >= 1) break; }
    }
    let z = katman.length && katman[katman.length - 1].a >= 1 ? katman.pop() : kokZemin();
    while (katman.length) z = karis(katman.pop(), z);
    return z;
  };
  // Yalnız emojiden oluşan metin renkli çizilir, yazı rengi kontrastı anlamsız: atlanır
  const yalnizEmoji = (t) => /\p{Extended_Pictographic}/u.test(t) && !/[\p{L}\p{N}]/u.test(t);
  const adaylar = [...document.body.querySelectorAll("button, a, label, td, th, p, span, li, h1, h2, h3, legend, dt, dd")].filter((el) => {
    const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join("").trim();
    return t && !yalnizEmoji(t) && gorunur(el) && !el.disabled && !el.closest("[disabled], [aria-disabled=true]");
  });
  if (adaylar.length) {
    const bas = (o.adimNo * o.kontrastOrnek) % adaylar.length;
    const ornek = [];
    for (let k = 0; k < Math.min(o.kontrastOrnek, adaylar.length); k++) ornek.push(adaylar[(bas + k) % adaylar.length]);
    for (const el of ornek) {
      const cs = getComputedStyle(el);
      let op = 1;
      for (let a = el; a; a = a.parentElement) op *= Number(getComputedStyle(a).opacity);
      const on = renk(cs.color);
      const z = zemin(el);
      if (!on || !z) continue;
      say(9);
      const onR = karis({ ...on, a: on.a * op }, z);
      const l1 = lum(onR), l2 = lum(z);
      const oran = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const px = parseFloat(cs.fontSize), kalin = Number(cs.fontWeight) >= 700;
      const esik = px >= 24 || (px >= 18.66 && kalin) ? 3 : 4.5;
      if (oran < esik) ekle({ inv: 9, tur: "dusuk-kontrast", ek: anahtar(el), mesaj: `"${metinOf(el).slice(0, 40)}" kontrastı ${oran.toFixed(2)}:1 < ${esik}:1`,
        olcum: { oge: anahtar(el), metin: metinOf(el).slice(0, 40), kutu: kutu(el.getBoundingClientRect()), on: cs.color, zemin: `rgb(${Math.round(z.r)}, ${Math.round(z.g)}, ${Math.round(z.b)})`, oran: Math.round(oran * 100) / 100, esik, yaziPx: px } });
    }
  }
  return { V, sayac, rota, acikPencere: acik.length, dilUyumsuz: dilUyumsuz ? { hedef: o.dil, sayfaDili } : null };
}

// ---------------------------------------------------------------- komutlar
const KOMUT_ADLARI = {
  nav: "Menü bağlantısına tıkla", ekle: "Yeni kayıt ekle (birincil düğme → formu doldur → kaydet)", dugme: "Düğmeye tıkla", yaz: "Alana yaz", secim: "Listeden seç", form: "Formu doldur ve kaydet",
  escape: "Escape'e bas", geri: "Tarayıcıda geri", ileri: "Tarayıcıda ileri", hash: "Adres çubuğunda rotayı değiştir",
  yenile: "Sayfayı yenile", genislik: "Pencere genişliğini değiştir", dil: "Dili değiştir",
};
const GEZINME = new Set(["nav", "geri", "ileri", "hash"]);

const DEGERLER = {
  metin: ["", "a", "Family sedan with a rather long display name", "-5", "0.5", "99999999999", "Main St 12"],
  sayi: ["", "-5", "0.5", "12.75", "99999999999", "0", "1200"],
  tarih: ["2019-01-15", "2031-06-30", "2000-02-29", "@bugun"],
};

class Komut {
  constructor(tur, a = 0, b = 0) { this.tur = tur; this.a = a; this.b = b; }
  check() { return true; }
  async run(_model, oturum) { await oturum.calistir(this); }
  toString() { return `${this.tur}(${this.a},${this.b})`; }
  json() { return { tur: this.tur, a: this.a, b: this.b }; }
}

function komutArb(ay) {
  const n = fc.nat({ max: 999 });
  const k = (tur) => fc.tuple(n, n).map(([a, b]) => new Komut(tur, a, b));
  return fc.oneof(
    { arbitrary: k("dugme"), weight: 6 },
    { arbitrary: k("nav"), weight: 5 },
    { arbitrary: k("ekle"), weight: 4 },
    { arbitrary: k("form"), weight: 2 },
    { arbitrary: k("yaz"), weight: 3 },
    { arbitrary: k("secim"), weight: 1 },
    { arbitrary: k("escape"), weight: 1 },
    { arbitrary: k("geri"), weight: 2 },
    { arbitrary: k("ileri"), weight: 1 },
    { arbitrary: k("hash"), weight: 2 },
    { arbitrary: k("yenile"), weight: 1 },
    { arbitrary: k("genislik"), weight: 1 },
    { arbitrary: k("dil"), weight: 1 },
  );
}

function ortamArb(ay) {
  return fc.record({ dil: fc.constantFrom(...ay.diller), genislik: fc.constantFrom(...ay.genislikler), tema: fc.constantFrom(...ay.temalar) });
}

class KasifHata extends Error {
  constructor(ihlal, oturum) {
    super(`[${ihlal.imza}] ${ihlal.mesaj}`);
    this.ihlal = ihlal;
    this.ortam = { ...oturum.ortam };
    this.adimlar = oturum.gunluk.map((g) => ({ ...g }));
    this.komutlar = oturum.yapilan.map((k) => k.json());
  }
}

// ---------------------------------------------------------------- oturum (gerçek sistem)
class Oturum {
  constructor(g, ortam, onemli, secenek = {}) {
    this.g = g; // genel: tarayici, taban, ay, istatistik
    this.ortam = { ...ortam };
    this.onemli = onemli; // (imza) => bu ihlal koşuyu durdurur mu
    this.secenek = secenek;
    this.gunluk = [];
    this.yapilan = [];
    this.yazilan = [];
    this.hatalar = [];
    this.disIstek = [];
    this.engellenen = new Set();
    this.rotalar = [];
    this.adimNo = 0;
    this.sonTik = null;
  }

  async baslat() {
    const { tarayici, taban, ay } = this.g;
    const t0 = Date.now();
    this.ctx = await tarayici.newContext({
      viewport: { width: this.ortam.genislik, height: ay.yukseklik }, colorScheme: this.ortam.tema, reducedMotion: "reduce",
      serviceWorkers: "block", acceptDownloads: false, locale: LOCALE[this.ortam.dil] || "en-US",
    });
    await this.ctx.route("**/*", (rt) => {
      const u = rt.request().url();
      if (u.startsWith(taban + "/") || u === taban) return rt.continue();
      let host = "";
      try { host = new URL(u).host; } catch {}
      this.engellenen.add(u);
      if (!izinliMi(u, ay.izinliDisAdresler)) this.disIstek.push({ url: u.slice(0, 200), host, adim: this.adimNo });
      return rt.abort("blockedbyclient");
    });
    this.ctx.on("page", (p) => { if (!this.sayfaAciliyor && p !== this.page) p.close().catch(() => {}); });
    await this.ctx.addInitScript(() => {
      window.print = () => {};
      // Bekleyen IndexedDB işlemlerini say: "sakin" beklemesi kayıt bitmeden ölçüm yapmasın
      window.__kasifBekleyen = 0;
      const izle = (hedef, olaylar) => {
        let bitti = false;
        window.__kasifBekleyen++;
        const kapat = () => { if (!bitti) { bitti = true; window.__kasifBekleyen--; } };
        for (const o of olaylar) hedef.addEventListener(o, kapat);
        setTimeout(kapat, 5000);
      };
      try {
        const tx = IDBDatabase.prototype.transaction;
        IDBDatabase.prototype.transaction = function (...a) { const t = tx.apply(this, a); izle(t, ["complete", "abort", "error"]); return t; };
        const ac = IDBFactory.prototype.open;
        IDBFactory.prototype.open = function (...a) { const q = ac.apply(this, a); izle(q, ["success", "error", "blocked"]); return q; };
      } catch {}
    });
    await this.sayfaAc();
    // Başlangıç dili (komut sayılmaz)
    this.dilBilgisi = { dil: this.ortam.dil, ...(await this.dilKur()) };
    await this.rotaTopla();
    this.g.ist.sure.baslat += Date.now() - t0;
    this.gunluk.push({ no: 0, ne: "Uygulamayı aç", ayrinti: `dil ${this.ortam.dil}, genişlik ${this.ortam.genislik} px, tema ${this.ortam.tema === "dark" ? "koyu" : "açık"}${this.dilBilgisi.yeniden ? ` (dil seçici ${this.dilBilgisi.yer} ekranında bulundu, "${this.dilBilgisi.deger}" seçildi, uygulama yeniden açıldı)` : ""}`, rota: await this.hash() });
    await this.denetle({ rotaDegisti: false, oncekiRota: "" });
  }

  // Uygulamayı yeni bir sekmede açar (aynı bağlam: depolama korunur). Önceki sekme varsa kapatılır.
  async sayfaAc() {
    const eski = this.page;
    this.sayfaAciliyor = true;
    try { this.page = await this.ctx.newPage(); } finally { this.sayfaAciliyor = false; }
    if (eski) await eski.close().catch(() => {});
    const p = this.page;
    p.on("pageerror", (e) => this.hatalar.push({ tur: "pageerror", metin: String(e.message || e).slice(0, 300), adim: this.adimNo }));
    p.on("console", (m) => {
      if (m.type() !== "error") return;
      const yer = m.location()?.url || "";
      if (this.engellenen.has(yer) || /ERR_BLOCKED_BY_CLIENT/.test(m.text())) return;
      this.hatalar.push({ tur: "console.error", metin: m.text().slice(0, 300), adim: this.adimNo });
    });
    p.on("dialog", (d) => d.dismiss().catch(() => {}));
    p.setDefaultTimeout(4000);
    this.tiklar = [];
    await p.goto(this.g.taban + "/", { waitUntil: "load" });
    await this.sakin(60, 1500);
    await this.statikIsaretle();
  }

  // Açılış dili: önce ekrandaki dil seçici. Yoksa ve <html lang> hedef dil değilse, dil seçici ayar ekranlarında
  // (menüdeki #/settings benzeri rotalar ve "Settings/Ayarlar/…" sekmeleri), sonra diğer menü rotalarında aranır.
  // Bulunursa hedef dil seçilir ve uygulama temiz bir sekmede yeniden açılır (kullanıcı dili önceden seçmiş gibi).
  async dilKur() {
    const dil = this.ortam.dil;
    const sec = async () => {
      const d = await this.page.evaluate(sayfaAdaySec, { tur: "dil", i: 0, haric: [] }).catch(() => ({ n: 0 }));
      if (!d.n) return null;
      const v = dilSecenegi(d.secenekler, dil);
      if (!v) return { secildi: false };
      if (d.secili !== v) {
        await this.page.locator("[data-kasif-hedef]").first().selectOption(v, { timeout: 1500 }).catch(() => {});
        await this.sakin(40, 1000);
      }
      return { secildi: true, deger: v };
    };
    const ilk = await sec();
    if (ilk) return { yer: "ana", ...ilk };
    if (await this.dilBekle(800)) return { yer: "gerek-yok" }; // uygulama dili kendisi (tarayıcı dilinden) kuruyor olabilir
    await this.rotaTopla();
    const desen = new RegExp(this.g.ay.ayarDeseni, "i");
    const ayarHash = this.rotalar.filter((r) => desen.test(r));
    const digerHash = this.rotalar.filter((r) => !desen.test(r)).slice(0, 4);
    const tiklanir = (await this.page.evaluate(sayfaAyarAday, { kaynak: this.g.ay.ayarDeseni, i: -1 }).catch(() => ({ n: 0 }))).n;
    const denemeler = [...ayarHash.map((h) => ({ h })), ...Array.from({ length: Math.min(tiklanir, 3) }, (_, i) => ({ i })), ...digerHash.map((h) => ({ h }))];
    for (const d of denemeler) {
      try {
        if (d.h) await this.page.evaluate((r) => { location.hash = r; }, d.h);
        else {
          const ok = (await this.page.evaluate(sayfaAyarAday, { kaynak: this.g.ay.ayarDeseni, i: d.i })).isaretli;
          if (!ok) continue;
          await this.page.locator("[data-kasif-hedef]").first().click({ timeout: 1500 });
        }
        await this.sakin(40, 1200);
        const s = await sec();
        if (!s?.secildi) continue;
        const yer = d.h || "ayar sekmesi";
        await this.sayfaAc();
        return { yer, ...s, yeniden: true };
      } catch { /* bu aday olmadı: sıradaki */ }
    }
    // Bulunamadı: uygulama ana ekranla yeniden açılır ki keşif her koşuda aynı yerden başlasın
    if (denemeler.length) await this.sayfaAc();
    return { yer: "yok", secildi: false };
  }

  async kapat() { await this.ctx?.close().catch(() => {}); }

  // DOM sakinleşene kadar bekle: bir kare + `sessiz` ms boyunca hiç değişiklik yok (en çok `azami` ms)
  async sakin(sessiz = 30, azami = 600) {
    await this.page.evaluate(([sessiz, azami]) => new Promise((ok) => {
      const bas = performance.now();
      let son = bas, zam = null;
      const gozcu = new MutationObserver(() => { son = performance.now(); });
      gozcu.observe(document, { subtree: true, childList: true, attributes: true, characterData: true });
      const bitir = () => { gozcu.disconnect(); clearTimeout(zam); ok(); };
      const yokla = () => {
        const simdi = performance.now();
        if (simdi - bas > azami || (simdi - son >= sessiz && !(window.__kasifBekleyen > 0))) return bitir();
        zam = setTimeout(yokla, Math.max(5, sessiz - (simdi - son)));
      };
      requestAnimationFrame(() => { zam = setTimeout(yokla, sessiz); });
    }), [sessiz, azami]).catch(() => {});
  }
  async hash() { return this.page.evaluate(() => location.hash).catch(() => ""); }
  // Ekran kimliği: boş adres ("", "#", "#/") uygulamanın varsayılan ekranıdır; o zaman etkin menü bağlantısı kullanılır
  async ekran() {
    return this.page.evaluate(() => {
      const h = location.hash.replace(/^#\/?$/, "");
      if (h) return h;
      const a = document.querySelector("nav [aria-current=page], [role=navigation] [aria-current=page], nav [aria-current=true]");
      return a ? a.getAttribute("href") || "" : "";
    }).catch(() => "");
  }
  async statikIsaretle() {
    await this.page.evaluate(() => { for (const d of document.querySelectorAll("dialog")) d.setAttribute("data-kasif-statik", ""); }).catch(() => {});
  }
  async rotaTopla() {
    const r = await this.page.evaluate(() => [...document.querySelectorAll("nav a[href^='#'], [role=navigation] a[href^='#']")].map((a) => a.getAttribute("href"))).catch(() => []);
    for (const h of r) if (!this.rotalar.includes(h)) this.rotalar.push(h);
  }

  // İnsan gibi tıklama temposu: son 850 ms içinde 30 px'ten yakın bir yere tıklandıysa süre dolana kadar bekle.
  // (UNVERCO uygulamalarının çift tıklama koruması bu aralıktaki ikinci tıklamayı bilerek yutar.)
  async tikla() {
    const loc = this.page.locator("[data-kasif-hedef]").first();
    await loc.scrollIntoViewIfNeeded({ timeout: 1200 });
    const bb = await loc.boundingBox();
    if (bb) {
      const m = { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 };
      const simdi = Date.now();
      this.tiklar = (this.tiklar || []).filter((t) => simdi - t.t < 900);
      const yakin = this.tiklar.filter((t) => Math.hypot(m.x - t.x, m.y - t.y) <= 30);
      if (yakin.length) await new Promise((ok) => setTimeout(ok, Math.max(...yakin.map((t) => 850 - (simdi - t.t)))));
    }
    await loc.click({ timeout: 1200 });
    if (bb) this.tiklar.push({ x: bb.x + bb.width / 2, y: bb.y + bb.height / 2, t: Date.now() });
  }

  async calistir(k) {
    this.adimNo++;
    this.g.ist.adim++;
    this.yapilan.push(k);
    const oncekiRota = await this.hash();
    const oncekiEkran = await this.ekran();
    const kayit = { no: this.adimNo, ne: KOMUT_ADLARI[k.tur], ayrinti: "", rota: oncekiRota };
    this.gunluk.push(kayit);
    const p = this.page;
    const haric = this.g.ay.haric;
    let onceOzet = null;
    let dilDegisti = false;
    const t0 = Date.now();
    try {
      switch (k.tur) {
        case "nav": case "dugme": {
          const s = await p.evaluate(sayfaAdaySec, { tur: k.tur, i: k.a, haric });
          if (!s.n) { kayit.ayrinti = "aday yok, atlandı"; break; }
          kayit.ayrinti = `"${s.metin}" (${s.anahtar}${s.href ? " → " + s.href : ""})`;
          await this.tikla();
          break;
        }
        case "yaz": {
          const s = await p.evaluate(sayfaAdaySec, { tur: "girdi", i: k.a, haric });
          if (!s.n) { kayit.ayrinti = "alan yok, atlandı"; break; }
          const havuz = s.tip === "number" ? DEGERLER.sayi : s.tip === "date" ? DEGERLER.tarih : ["month", "time", "week", "datetime-local"].includes(s.tip) ? [""] : DEGERLER.metin;
          let v = havuz[k.b % havuz.length];
          if (v === "@bugun") v = new Date().toISOString().slice(0, 10);
          kayit.ayrinti = `"${s.metin || s.anahtar}" alanına (${s.tip || "metin"}) "${v}"`;
          this.yazilan.push(v);
          await p.locator("[data-kasif-hedef]").first().fill(v, { timeout: 1200 });
          break;
        }
        case "secim": {
          const s = await p.evaluate(sayfaAdaySec, { tur: "secim", i: k.a, haric });
          if (!s.n) { kayit.ayrinti = "liste yok, atlandı"; break; }
          const v = s.secenekler[k.b % s.secenekler.length];
          kayit.ayrinti = `${s.anahtar}: "${v}"`;
          await p.locator("[data-kasif-hedef]").first().selectOption(v, { timeout: 1200 });
          break;
        }
        case "form": {
          const s = await p.evaluate(sayfaAdaySec, { tur: "form", i: k.a, haric });
          if (!s.n) { kayit.ayrinti = "açık form yok, atlandı"; break; }
          const f = await p.evaluate(sayfaFormDoldur, { deger: k.b });
          this.yazilan.push(...(f.yazilan || []));
          kayit.ayrinti = `${s.anahtar}: ${f.dolduruldu} alan dolduruldu (${(f.yazilan || []).map((v) => `"${v}"`).join(", ")})${f.gonder ? `, "${f.gonder}" tıklandı` : ", gönder düğmesi yok"}`;
          if (f.gonder) await this.tikla();
          break;
        }
        case "ekle": {
          // Bileşik kullanıcı hareketi: birincil düğmeye bas, açılan formu doldur ve kaydet
          const s = await p.evaluate(sayfaAdaySec, { tur: "birincil", i: k.a, haric });
          if (!s.n) { kayit.ayrinti = "birincil düğme yok, atlandı"; break; }
          kayit.ayrinti = `"${s.metin}" (${s.anahtar})`;
          await this.tikla();
          await this.sakin(25, 1500);
          const f0 = await p.evaluate(sayfaAdaySec, { tur: "form", i: 0, haric });
          if (!f0.n) { kayit.ayrinti += ", form açılmadı"; break; }
          const f = await p.evaluate(sayfaFormDoldur, { deger: k.b });
          this.yazilan.push(...(f.yazilan || []));
          kayit.ayrinti += ` → ${f.dolduruldu} alan dolduruldu (${(f.yazilan || []).map((v) => `"${v}"`).join(", ")})${f.gonder ? `, "${f.gonder}" tıklandı` : ", gönder düğmesi yok"}`;
          if (f.gonder) await this.tikla();
          break;
        }
        case "escape": await p.keyboard.press("Escape"); break;
        case "geri": case "ileri": {
          // Yalnız uygulamanın kendi geçmişinde gezin: ilk sayfadan geri gidip about:blank'e çıkmak kullanıcı hatası değil
          const yapildi = await p.evaluate((ileri) => {
            const n = window.navigation;
            if (n && n.currentEntry) {
              if (ileri ? !n.canGoForward : n.currentEntry.index <= 0) return false;
            }
            ileri ? history.forward() : history.back();
            return true;
          }, k.tur === "ileri");
          if (!yapildi) { kayit.ayrinti = "uygulama geçmişinde gidilecek yer yok, atlandı"; break; }
          break;
        }
        case "hash": {
          await this.rotaTopla();
          const adaylar = this.rotalar.filter((r) => r !== oncekiRota);
          if (!adaylar.length) { kayit.ayrinti = "rota yok, atlandı"; break; }
          const r = adaylar[k.a % adaylar.length];
          kayit.ayrinti = `location.hash = "${r}"`;
          await p.evaluate((r) => { location.hash = r; }, r);
          break;
        }
        case "yenile": {
          onceOzet = await p.evaluate(sayfaDurumOzeti);
          await p.reload({ waitUntil: "load" });
          await this.sakin(60, 1500);
          await this.statikIsaretle();
          break;
        }
        case "genislik": {
          const g = this.g.ay.genislikler.filter((x) => x !== this.ortam.genislik);
          if (!g.length) { kayit.ayrinti = "tek genişlik, atlandı"; break; }
          const w = g[k.a % g.length];
          kayit.ayrinti = `${this.ortam.genislik} → ${w} px`;
          this.ortam.genislik = w;
          await p.setViewportSize({ width: w, height: this.g.ay.yukseklik });
          break;
        }
        case "dil": {
          const s = await p.evaluate(sayfaAdaySec, { tur: "dil", i: 0, haric: [] });
          const d = this.g.ay.diller.filter((x) => x !== this.ortam.dil && dilSecenegi(s.secenekler, x));
          if (!s.n || !d.length) { kayit.ayrinti = "dil seçici yok, atlandı"; break; }
          const v = d[k.a % d.length];
          kayit.ayrinti = `${this.ortam.dil} → ${v}`;
          this.ortam.dil = v;
          // Dil değişmeden önce açık pencerelerin metni kaydedilir: değişmez 7 "pencere eski dilde kaldı" denetimi için
          await p.evaluate(() => { window.__kasifPencereMetni = [...document.querySelectorAll("dialog[open]")].map((d) => d.innerText || ""); });
          if (s.modalArkada) {
            // Modal pencere seçiciyi örtüyor (kullanıcı tıklayamaz); uygulamanın kendi change dinleyicisi çalışsın diye değer programla atanır
            kayit.ayrinti += " (seçici modal pencerenin arkasında; değer programla atandı)";
            await p.evaluate((d) => {
              const el = document.querySelector("[data-kasif-hedef]");
              Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, d);
              el.dispatchEvent(new Event("input", { bubbles: true }));
              el.dispatchEvent(new Event("change", { bubbles: true }));
            }, dilSecenegi(s.secenekler, v));
          } else {
            await p.locator("[data-kasif-hedef]").first().selectOption(dilSecenegi(s.secenekler, v), { timeout: 1200 });
          }
          dilDegisti = true;
          break;
        }
      }
    } catch (e) {
      kayit.ayrinti += ` — yapılamadı (${String(e.message || e).split("\n")[0].slice(0, 90)})`;
      this.g.ist.atlanan++;
    }
    await this.sakin(k.tur === "yenile" ? 40 : 25, 1500);
    this.g.ist.sure.eylem += Date.now() - t0;
    const sonrakiRota = await this.hash();
    kayit.sonRota = sonrakiRota;
    const rotaDegisti = GEZINME.has(k.tur) && sonrakiRota !== oncekiRota && (await this.ekran()) !== oncekiEkran;
    await this.denetle({ rotaDegisti, oncekiRota, onceOzet, dilDegisti });
  }

  async denetle({ rotaDegisti, oncekiRota, onceOzet, dilDegisti = false }) {
    const ay = this.g.ay;
    const ist = this.g.ist;
    let sonuc;
    const t1 = Date.now();
    try {
      const arg = {
        rotaDegisti, oncekiRota, dilDegisti, dil: this.ortam.dil, yazilan: this.yazilan, haric: ay.haric, adimNo: this.adimNo,
        kontrastOrnek: 40, ingilizce: ay.ingilizceSozcukler, ingilizceAvrupa: ay.ingilizceSozcuklerAvrupa,
        dilAdlari: ay.dilAdlari, yerelDegerler: ay.yerelDegerler || [],
      };
      sonuc = await this.page.evaluate(sayfaDenetle, arg);
      // Uygulama dili eşzamansız (çeviri dosyası yüklenince) değiştiriyor olabilir: kısa bekle, dil oturduysa yeniden denetle
      if (sonuc.dilUyumsuz && (await this.dilBekle(1000))) sonuc = await this.page.evaluate(sayfaDenetle, arg);
      if (sonuc.dilUyumsuz) this.dilUyarisi(sonuc.dilUyumsuz, sonuc.rota);
    } catch (e) {
      sonuc = { V: [], sayac: {}, rota: "" };
      this.hatalar.push({ tur: "denetim", metin: "sayfa denetlenemedi: " + String(e.message || e).split("\n")[0], adim: this.adimNo });
    }
    ist.sure.denetim += Date.now() - t1;
    const V = sonuc.V;
    // 2. Sayfa hataları
    ist.denetim[2] = (ist.denetim[2] || 0) + 1;
    for (const h of this.hatalar.splice(0)) {
      const ozet = h.metin.replace(/\d+/g, "#").replace(/https?:\/\/[^\s)]+/g, "<url>").slice(0, 80);
      V.push({ inv: 2, tur: h.tur === "pageerror" ? "sayfa-hatasi" : h.tur === "denetim" ? "denetim-hatasi" : "console-error", ek: ozet, mesaj: `${h.tur}: ${h.metin}`, olcum: { metin: h.metin } });
    }
    // 8. Yenileme
    if (onceOzet) {
      ist.denetim[8] = (ist.denetim[8] || 0) + 1;
      const sonra = await this.page.evaluate(sayfaDurumOzeti).catch(() => null);
      if (sonra) {
        const kayip = Object.entries(onceOzet.idb).filter(([k, v]) => k !== "__hata" && sonra.idb[k] !== v).map(([k, v]) => `${k}: ${v} → ${sonra.idb[k] ?? "yok"}`);
        if (kayip.length) V.push({ inv: 8, tur: "yenilemede-kayit-degisti", ek: "", mesaj: `yenileme sonrası kayıt sayısı değişti: ${kayip.join("; ")}`, olcum: { once: onceOzet, sonra } });
        if (onceOzet.dil && sonra.dil !== onceOzet.dil) V.push({ inv: 8, tur: "yenilemede-dil-kayboldu", ek: "", mesaj: `dil ${onceOzet.dil} → ${sonra.dil}`, olcum: { once: onceOzet.dil, sonra: sonra.dil } });
        const eksik = onceOzet.ls.filter((k) => !sonra.ls.includes(k));
        if (eksik.length) V.push({ inv: 8, tur: "yenilemede-ayar-kayboldu", ek: "", mesaj: `localStorage anahtarları kayboldu: ${eksik.join(", ")}`, olcum: { eksik } });
      }
    }
    // 10. Dış istek
    ist.denetim[10] = (ist.denetim[10] || 0) + 1;
    for (const d of this.disIstek.splice(0)) V.push({ inv: 10, tur: "dis-istek", ek: d.host, mesaj: `uygulama dışarıya istek attı (engellendi): ${d.url}`, olcum: d });

    for (const [k, v] of Object.entries(sonuc.sayac)) ist.denetim[k] = (ist.denetim[k] || 0) + v;
    for (const v of V) {
      v.imza = `${v.inv}|${v.tur}${v.inv === 9 ? "|" + this.ortam.tema : ""}${v.ek ? "|" + v.ek : ""}`;
      ist.ihlal[v.inv] = (ist.ihlal[v.inv] || 0) + 1;
    }
    const son = this.gunluk[this.gunluk.length - 1];
    if (son && V.length) son.ihlaller = [...new Set(V.map((v) => v.imza))].slice(0, 8);
    const durdur = V.find((v) => this.onemli(v.imza));
    if (durdur) {
      if (this.secenek.kanit) await this.kanitTopla(durdur);
      throw new KasifHata(durdur, this);
    }
  }

  // <html lang> hedef dile gelene kadar (en çok ms) bekler; geldiyse true
  async dilBekle(ms) {
    const son = Date.now() + ms;
    for (;;) {
      const l = await this.page.evaluate(() => document.documentElement.lang || "").catch(() => "");
      if (!l || ayniDil(l, this.ortam.dil)) return true;
      if (Date.now() > son) return false;
      await new Promise((ok) => setTimeout(ok, 100));
    }
  }

  // Ürün hatası değil, Kaşif'in sınırı: hedef dil ayarlanamadı, dile bağlı denetimler bu adımda atlandı.
  // Hedef dil başına tek uyarı; kaç koşuda / adımda görüldüğü sayılır.
  dilUyarisi({ hedef, sayfaDili }, rota) {
    const u = this.g.ist.uyari;
    const imza = `dil-ayarlanamadi|${hedef}`;
    if (!u.has(imza)) {
      const b = this.dilBilgisi || {};
      const acilis = b.dil && b.dil !== hedef ? `koşu "${b.dil}" diliyle açıldı, "${hedef}" diline koşu içinde "Dili değiştir" ile geçildi; sayfa dili "${sayfaDili}" kaldı`
        : b.yer === "ana" ? (b.secildi ? `ana ekrandaki dil seçicide "${b.deger}" seçildi` : "ana ekrandaki dil seçicide bu dil yok")
        : b.yer === "yok" ? "dil seçici ana ekranda ve ayar ekranlarında bulunamadı"
        : b.yeniden ? `dil seçici ${b.yer} ekranında bulundu, "${b.deger}" seçildi, uygulama yeniden açıldı`
        : "açılışta sayfa dili hedefle uyuşuyordu (sonradan değişti)";
      u.set(imza, { imza, tur: "dil-ayarlanamadi", hedef, sayfaDili, rota, acilis, ortam: { ...this.ortam }, kosu: 0, adim: 0,
        mesaj: `hedef dil "${hedef}", sayfa <html lang="${sayfaDili}">: dil ayarlanamadı; dile bağlı denetimler (çevrilmemiş düğme, İngilizcede Türkçe harf) bu adımlarda atlandı. Açılış: ${acilis}` });
    }
    const k = u.get(imza);
    k.adim++;
    if (!this.uyariGorulen) this.uyariGorulen = new Set();
    if (!this.uyariGorulen.has(imza)) { this.uyariGorulen.add(imza); k.kosu++; }
  }

  async kanitTopla(v) {
    const { dosya } = this.secenek.kanit;
    // ölçülen öğeyi işaretle (yalnız ekran görüntüsü için, ölçüm alındıktan sonra)
    if (v.olcum?.kutu) {
      await this.page.evaluate((k) => {
        const d = document.createElement("div");
        Object.assign(d.style, { position: "fixed", left: k.sol - 3 + "px", top: k.ust - 3 + "px", width: k.en + 6 + "px", height: k.boy + 6 + "px", outline: "3px solid #ff00aa", zIndex: 2147483647, pointerEvents: "none" });
        (document.querySelector("dialog[open]:modal") || document.body).append(d);
      }, v.olcum.kutu).catch(() => {});
    }
    await this.page.screenshot({ path: dosya, fullPage: false }).catch(() => {});
    v.olcum = { ...v.olcum, ekranGenisligi: this.ortam.genislik };
  }
}

// ---------------------------------------------------------------- koşturucu
async function kosuYap(g, ortam, komutlar, onemli, secenek) {
  const o = new Oturum(g, ortam, onemli, secenek);
  try {
    await o.baslat();
    await fc.asyncModelRun(() => ({ model: {}, real: o }), komutlar);
    return null;
  } catch (e) {
    if (e instanceof KasifHata) return e;
    g.ist.aracHatasi.push(String(e.message || e).split("\n")[0].slice(0, 200));
    return null;
  } finally {
    await o.kapat();
  }
}

function zamanVar(g) { return Date.now() - g.basla < g.ay.sure * 60000; }

// Keşif: `paralel` işçi aynı tarayıcıda ayrı bağlamlarla koşar. Her işçinin tohum dizisi sabittir
// (işçi w, tur t: tohum + w*1000003 + t*7919); bulunan/küçültülen imzalar işçiler arasında paylaşılır.
async function kesfet(g) {
  const { ay } = g;
  const bulgular = [];
  const bilinen = new Set();
  const suruyor = new Set();
  await Promise.all(Array.from({ length: Math.max(1, ay.paralel) }, (_, w) => isci(g, w, bulgular, bilinen, suruyor)));
  return bulgular;
}

async function isci(g, w, bulgular, bilinen, suruyor) {
  const { ay } = g;
  let tur = 0;
  while (g.ist.kosu < ay.kosu && zamanVar(g)) {
    const turTohum = ay.tohum + w * 1000003 + tur * 7919;
    tur++;
    let hedef = null, kucultme = 0, kucultmeBasla = 0, son = null;
    const onemli = (imza) => (hedef ? imza === hedef : !bilinen.has(imza) && !suruyor.has(imza));
    const prop = fc.asyncProperty(ortamArb(ay), fc.commands([komutArb(ay)], { maxCommands: ay.adim, size: "max" }), async (ortam, komutlar) => {
      if (!zamanVar(g)) return true;
      if (hedef === null) {
        if (g.ist.kosu >= ay.kosu) return true;
        g.ist.kosu++;
        if (g.ist.kosu % 10 === 0) ilerleme(g, bulgular.length);
      } else {
        if (kucultme >= ay.kucultmeDeneme || Date.now() - kucultmeBasla > ay.kucultmeSaniye * 1000) return true;
        kucultme++;
        g.ist.kucultmeKosusu++;
      }
      const h = await kosuYap(g, ortam, komutlar, onemli);
      if (!h) return true;
      if (hedef === null && (bilinen.has(h.ihlal.imza) || suruyor.has(h.ihlal.imza))) return true; // öbür işçi bu arada buldu
      if (hedef === null) { hedef = h.ihlal.imza; suruyor.add(hedef); kucultmeBasla = Date.now(); console.error(`[kaşif] bulgu adayı: ${h.message.slice(0, 160)} — küçültülüyor`); }
      if (h.ihlal.imza !== hedef) return true;
      son = { h, ortam };
      throw h;
    });
    const det = await fc.check(prop, { seed: turTohum, numRuns: Math.max(1, ay.kosu - g.ist.kosu), endOnFailure: false });
    if (hedef) suruyor.delete(hedef);
    if (!det.failed || !son) break;
    bilinen.add(hedef);
    const komutYolu = (String(det.counterexample?.[1] ?? "").match(/replayPath="([^"]*)"/) || [])[1] || "";
    bulgular.push({ imza: hedef, h: son.h, baslangicOrtami: son.ortam, tohum: turTohum, isci: w + 1, yol: det.counterexamplePath, komutYolu, kucultmeDenemesi: kucultme });
    console.error(`[kaşif] bulgu ${bulgular.length} (işçi ${w + 1}): ${hedef} — ${son.h.komutlar.length} adıma indi (${kucultme} küçültme denemesi)`);
  }
  return bulgular;
}

function ilerleme(g, n) {
  const sn = Math.round((Date.now() - g.basla) / 1000);
  const s = g.ist.sure;
  console.error(`[kaşif] ${g.ist.kosu}/${g.ay.kosu} koşu, ${g.ist.adim} adım, ${sn} sn, ${n} bulgu (açılış ${Math.round(s.baslat / 1000)} sn, eylem ${Math.round(s.eylem / 1000)} sn, denetim ${Math.round(s.denetim / 1000)} sn)`);
}

// Kayıtlı en kısa diziyi aynen oynatır; kanıt (ekran görüntüsü) toplar.
async function oynat(g, ortam, komutJson, hedef, dosya) {
  const komutlar = komutJson.map((k) => new Komut(k.tur, k.a, k.b));
  const o = new Oturum(g, ortam, (imza) => imza === hedef, { kanit: { dosya } });
  try {
    await o.baslat();
    for (const k of komutlar) await o.calistir(k);
    await o.page.screenshot({ path: dosya }).catch(() => {});
    return { tekrarlandi: false, adimlar: o.gunluk };
  } catch (e) {
    if (e instanceof KasifHata) return { tekrarlandi: true, h: e };
    return { tekrarlandi: false, hata: String(e.message || e).split("\n")[0] };
  } finally {
    await o.kapat();
  }
}

// ---------------------------------------------------------------- rapor
function kabukTirnak(s) { return `'${String(s).replace(/'/g, "'\\''")}'`; }

function raporYaz(g, bulgular, sureSn) {
  const { ay } = g;
  const cik = ay.cikti;
  const urun = path.basename(path.dirname(ay.dist)) === "urunler" ? path.basename(ay.dist) : path.basename(ay.dist) === "dist-web" ? path.basename(path.dirname(ay.dist)) : path.basename(ay.dist);
  let surum = "";
  try { surum = JSON.parse(fs.readFileSync(path.join(ay.dist, "version.json"), "utf8")).version || ""; } catch {}
  const betik = path.resolve(new URL(import.meta.url).pathname);
  const json = {
    arac: "kasif", surum: SURUM, urun, urunSurumu: surum, dist: ay.dist, tarih: new Date().toISOString(),
    ayarlar: { diller: ay.diller, genislikler: ay.genislikler, temalar: ay.temalar, kosu: ay.kosu, adim: ay.adim, tohum: ay.tohum, sure: ay.sure, paralel: ay.paralel },
    ozet: { kosu: g.ist.kosu, kucultmeKosusu: g.ist.kucultmeKosusu, adim: g.ist.adim, atlananAdim: g.ist.atlanan, sureSn, bulgu: bulgular.length, uyari: g.ist.uyari.size, denetim: g.ist.denetim, ihlal: g.ist.ihlal, aracHatasi: g.ist.aracHatasi.slice(0, 20) },
    // Uyarılar ürün hatası değildir (Kaşif'in o koşuda ölçemediği şey); bulgu sayısına ve çıkış koduna girmez
    uyarilar: [...g.ist.uyari.values()],
    bulgular: bulgular.map((b, i) => ({
      no: i + 1, imza: b.imza, degismez: b.h.ihlal.inv, degismezAdi: DEGISMEZLER[b.h.ihlal.inv], tur: b.h.ihlal.tur, mesaj: b.h.ihlal.mesaj,
      baslangicOrtami: b.baslangicOrtami, hataAnindakiOrtam: b.h.ortam, adimSayisi: b.h.komutlar.length, adimlar: b.h.adimlar, komutlar: b.h.komutlar,
      olcum: b.kanit?.h?.ihlal?.olcum || b.h.ihlal.olcum, ekranGoruntusu: b.ekran ? path.relative(cik, b.ekran) : null, tekrarlandi: b.kanit?.tekrarlandi ?? null,
      tohum: b.tohum, yol: b.yol, komutYolu: b.komutYolu,
      tekrarKomutu: `node ${betik} --tekrar ${kabukTirnak(path.join(cik, "bulgular.json"))} --bulgu ${i + 1} --cikti ${kabukTirnak(path.join(cik, "tekrar"))}`,
      fcKomutu: `node ${betik} --dist ${kabukTirnak(ay.dist)} --diller ${ay.diller.join(",")} --genislikler ${ay.genislikler.join(",")} --temalar ${ay.temalar.join(",")} --adim ${ay.adim} --tohum ${b.tohum} --yol ${kabukTirnak(b.yol)} --komut-yolu ${kabukTirnak(b.komutYolu)} --hedef ${kabukTirnak(b.imza)} --cikti ${kabukTirnak(path.join(cik, "tekrar"))}`,
    })),
  };
  fs.writeFileSync(path.join(cik, "bulgular.json"), JSON.stringify(json, null, 2));

  const tema = (t) => (t === "dark" ? "koyu" : "açık");
  const L = [];
  L.push(`# Kaşif bulguları — ${urun} ${surum}`, "");
  L.push(`Tarih: ${json.tarih.slice(0, 16).replace("T", " ")} UTC · Klasör: \`${ay.dist}\``, "");
  L.push(`Ayar: diller ${ay.diller.join(",")} · genişlikler ${ay.genislikler.join(",")} · temalar ${ay.temalar.map(tema).join(",")} · ${ay.kosu} koşu × en çok ${ay.adim} adım · tohum ${ay.tohum} · ${ay.paralel} paralel işçi`, "");
  if (g.ist.kosu < ay.kosu) L.push(`> **Uyarı:** süre sınırı (${ay.sure} dk) doldu; ${ay.kosu} koşunun yalnız ${g.ist.kosu} tanesi yapıldı.`, "");
  if (!bulgular.length) L.push("**Bulgu yok.** Hiçbir değişmez bozulmadı.", "");
  if (g.ist.uyari.size) {
    L.push(`## Uyarılar (ürün hatası değil — ${g.ist.uyari.size})`, "");
    for (const u of g.ist.uyari.values()) L.push(`- **${u.tur}** (${u.hedef}): ${u.mesaj} — ${u.kosu} koşu, ${u.adim} adım; ilk görülen: ${u.ortam.genislik} px, ${tema(u.ortam.tema)} tema, rota \`${u.rota || "#"}\``);
    L.push("", "_Dil ayarlanamayan adımlarda dil sızıntısı (7) denetlenmedi; o dildeki çeviri hataları bu taramada görünmez. Ürün ilk açılışta dil seçtirmiyor ya da tarayıcı dilini algılamıyorsa bunu ayrıca değerlendirin._", "");
  }
  bulgular.forEach((b, i) => {
    const j = json.bulgular[i];
    L.push(`## Bulgu ${i + 1}: ${j.degismezAdi} — ${j.tur}`, "");
    L.push(`- **Ne oldu:** ${j.mesaj}`);
    L.push(`- **Ortam (başlangıç):** dil ${j.baslangicOrtami.dil}, ${j.baslangicOrtami.genislik} px, ${tema(j.baslangicOrtami.tema)} tema; hata anında: dil ${j.hataAnindakiOrtam.dil}, ${j.hataAnindakiOrtam.genislik} px`);
    L.push(`- **En kısa dizi:** ${j.adimSayisi} adım${bulgular[i].ayiklandi ? " (etkisiz adımlar ayıklandı)" : ""} · yeniden oynatıldı: ${j.tekrarlandi === true ? "evet, aynı hata çıktı" : j.tekrarlandi === false ? "HAYIR (kararsız olabilir)" : "-"}`);
    if (j.ekranGoruntusu) L.push(`- **Ekran görüntüsü:** \`${j.ekranGoruntusu}\``);
    L.push("", "Yeniden üretme tarifi:", "");
    for (const a of j.adimlar) L.push(`${a.no}. ${a.ne}${a.ayrinti ? ": " + a.ayrinti : ""}${a.rota ? ` _(${a.rota}${a.sonRota && a.sonRota !== a.rota ? " → " + a.sonRota : ""})_` : ""}`);
    L.push("", "Ölçüm:", "", "```json", JSON.stringify(j.olcum, null, 1).slice(0, 1500), "```", "");
    L.push("Tekrar komutu:", "", "```", j.tekrarKomutu, "```", "");
  });
  L.push("## Özet", "");
  L.push(`- Koşu: ${json.ozet.kosu} keşif + ${json.ozet.kucultmeKosusu} küçültme · adım: ${json.ozet.adim} (yapılamayan ${json.ozet.atlananAdim}) · süre: ${Math.floor(sureSn / 60)} dk ${sureSn % 60} sn · bulgu: ${bulgular.length} · uyarı: ${g.ist.uyari.size}`);
  if (g.ist.aracHatasi.length) L.push(`- Araç hatası (koşu yarıda kaldı): ${g.ist.aracHatasi.length} — ilk: ${g.ist.aracHatasi[0]}`);
  L.push("", "| # | Değişmez | Denetim | İhlal (adım) | Bulgu |", "|---|---|---|---|---|");
  for (const [k, ad] of Object.entries(DEGISMEZLER)) {
    L.push(`| ${k} | ${ad} | ${g.ist.denetim[k] || 0} | ${g.ist.ihlal[k] || 0} | ${bulgular.filter((b) => b.h.ihlal.inv === Number(k)).length} |`);
  }
  L.push("", "_İhlal sayısı, bilinen bir bulgu tekrar görüldüğünde de artar; bulgu sayısı benzersiz imzalardır._", "");
  fs.writeFileSync(path.join(cik, "bulgular.md"), L.join("\n"));
}

// ---------------------------------------------------------------- ana akış
async function main() {
  const ay = ayarKur(process.argv.slice(2));
  fs.mkdirSync(path.join(ay.cikti, "ekran"), { recursive: true });
  const { srv, taban } = await sunucuBaslat(ay.dist);
  // Kaydırma çubukları gizlenmez: Windows/Linux masaüstündeki gibi ~15 px yer kaplarlar (dar kenar payı hatalarını gösterir)
  const tarayici = await chromium.launch({ executablePath: chromiumYolu(), args: ["--disable-gpu", "--no-first-run"], ignoreDefaultArgs: ["--hide-scrollbars"] });
  const g = { tarayici, taban, ay, basla: Date.now(), ist: { kosu: 0, kucultmeKosusu: 0, adim: 0, atlanan: 0, sure: { baslat: 0, eylem: 0, denetim: 0 }, denetim: {}, ihlal: {}, aracHatasi: [], uyari: new Map() } };
  let kod = 0;
  try {
    if (ay.tekrar) {
      const b = JSON.parse(fs.readFileSync(ay.tekrar, "utf8")).bulgular[ay.bulgu - 1];
      if (!b) throw new Error(`bulgu ${ay.bulgu} yok`);
      const dosya = path.join(ay.cikti, "ekran", `tekrar-${ay.bulgu}.png`);
      const r = await oynat(g, b.baslangicOrtami, b.komutlar, b.imza, dosya);
      const adimlar = r.tekrarlandi ? r.h.adimlar : r.adimlar || [];
      console.log(adimlar.map((a) => `  ${a.no}. ${a.ne}${a.ayrinti ? ": " + a.ayrinti : ""} (${a.rota}${a.sonRota && a.sonRota !== a.rota ? " → " + a.sonRota : ""})${a.ihlaller ? "\n       ihlaller: " + a.ihlaller.join(" · ") : ""}`).join("\n"));
      for (const u of g.ist.uyari.values()) console.log(`UYARI (ürün hatası değil): ${u.tur} — ${u.mesaj}`);
      console.log(r.tekrarlandi ? `TEKRARLANDI: ${r.h.message}\nekran: ${dosya}` : `TEKRARLANMADI${r.hata ? ": " + r.hata : ""}\nson ekran: ${dosya}`);
      kod = r.tekrarlandi ? 1 : 0;
    } else if (ay.yol) {
      let son = null;
      const prop = fc.asyncProperty(ortamArb(ay), fc.commands([komutArb(ay)], { maxCommands: ay.adim, size: "max", replayPath: ay.komutYolu }), async (ortam, komutlar) => {
        const h = await kosuYap(g, ortam, komutlar, (imza) => !ay.hedef || imza === ay.hedef, { kanit: { dosya: path.join(ay.cikti, "ekran", "fc-tekrar.png") } });
        if (h) { son = h; throw h; }
        return true;
      });
      await fc.check(prop, { seed: ay.tohum, path: ay.yol, numRuns: 1, endOnFailure: true });
      console.log(son ? `TEKRARLANDI: ${son.message}\nadımlar:\n${son.adimlar.map((a) => `  ${a.no}. ${a.ne}: ${a.ayrinti}`).join("\n")}` : "TEKRARLANMADI");
      kod = son ? 1 : 0;
    } else {
      console.error(`[kaşif] ${taban} ← ${ay.dist} · ${ay.kosu} koşu × ${ay.adim} adım · tohum ${ay.tohum} · ${ay.paralel} işçi · süre sınırı ${ay.sure} dk`);
      const bulgular = await kesfet(g);
      // Her bulguyu bir kez daha aynen oynat: tekrarlanabilirlik kanıtı + ekran görüntüsü + ölçüm
      for (const [i, b] of bulgular.entries()) {
        const dosya = path.join(ay.cikti, "ekran", `bulgu-${i + 1}.png`);
        // Etkisiz ("atlandı") adımları çıkarıp dene; aynı hata yine çıkarsa kısa diziyi kullan
        const etkili = b.h.komutlar.filter((_, j) => !/atlandı$/.test(b.h.adimlar[j + 1]?.ayrinti || ""));
        if (etkili.length < b.h.komutlar.length) {
          const k = await oynat(g, b.baslangicOrtami, etkili, b.imza, dosya);
          if (k.tekrarlandi) { b.h = k.h; b.kanit = k; b.ayiklandi = true; }
        }
        if (!b.kanit) b.kanit = await oynat(g, b.baslangicOrtami, b.h.komutlar, b.imza, dosya);
        if (fs.existsSync(dosya)) b.ekran = dosya;
      }
      const sureSn = Math.round((Date.now() - g.basla) / 1000);
      raporYaz(g, bulgular, sureSn);
      console.error(`[kaşif] bitti: ${g.ist.kosu} koşu, ${g.ist.adim} adım, ${sureSn} sn, ${bulgular.length} bulgu, ${g.ist.uyari.size} uyarı → ${path.join(ay.cikti, "bulgular.md")}`);
      kod = bulgular.length ? 1 : 0;
    }
  } finally {
    await tarayici.close().catch(() => {});
    srv.close();
  }
  process.exit(kod);
}

// Öz-testler (test/) sayfa içi denetimleri ve oturumu doğrudan kullanır; komut satırından çağrılınca ana akış koşar.
export { sayfaDenetle, sayfaAdaySec, sayfaAyarAday, Komut, Oturum, sunucuBaslat, chromiumYolu, VARSAYILAN };
const gercekYol = (y) => { try { return fs.realpathSync(y); } catch { return path.resolve(y); } };
if (process.argv[1] && gercekYol(process.argv[1]) === gercekYol(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error("[kaşif] araç hatası:", e); process.exit(3); });
}
