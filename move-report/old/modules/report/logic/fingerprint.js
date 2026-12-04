// Rapor parmak izi: rapor icerigi + fotograf ozetlerinin SHA-256'sinin ilk 16 hanesi. Ayni veri -> ayni parmak izi; tek karakter degisirse farkli.
// Fotograf dosyalari tek tek ozetlenmistir (photoMeta[id].hash); raporun kendisinde yalniz ozetler ve cekim zamanlari yer alir.
import { sha256Hex } from "./sha256.js";
import { DEFAULT_UNITS } from "./constants.js";

/** Anahtarlari sirali, bosluksuz JSON (ayni nesne her zaman ayni metin). */
export function canonicalize(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v);
  if (Array.isArray(v)) return `[${v.map(canonicalize).join(",")}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonicalize(v[k])}`).join(",")}}`;
}

/** Parmak izine girecek icerik. Kimlikler (id), olusturma / guncelleme zamanlari girmez: ayni icerik baska cihazda ayni parmak izini verir. */
export async function fingerprintContent(report, property, photoMeta = {}) {
  const photo = (id) => { const m = photoMeta[id]; return m ? { hash: m.hash, takenAt: m.takenAt } : { hash: "missing", takenAt: 0 }; };
  const sig = async (s) => (s && s.image ? { name: s.name ?? "", date: s.date ?? "", image: await sha256Hex(s.image) } : null);
  return {
    v: 1,
    property: { name: property?.name ?? "", address: property?.address ?? "", unit: property?.unit ?? "" },
    type: report.type, date: report.date, tenant: report.tenant ?? "", landlord: report.landlord ?? "",
    rooms: report.rooms.map((r) => ({ name: r.name, items: r.items.map((i) => ({ name: i.name, status: i.status ?? null, note: i.note ?? "", photos: (i.photos ?? []).map(photo) })) })),
    // birim yalniz ABD varsayilanindan farkliysa girer: surum 1 raporlarinin parmak izi degismez
    meters: (report.meters ?? []).map((m) => ({ id: m.id, reading: m.reading ?? "", ...(m.unit && m.unit !== DEFAULT_UNITS.us[m.id] ? { unit: m.unit } : {}), photo: m.photo ? photo(m.photo) : null })),
    keys: (report.keys ?? []).map((k) => ({ id: k.id, count: k.count ?? 0 })),
    signatures: { tenant: await sig(report.signatures?.tenant), landlord: await sig(report.signatures?.landlord) },
  };
}

export async function reportFingerprint(report, property, photoMeta = {}) {
  return (await sha256Hex(canonicalize(await fingerprintContent(report, property, photoMeta)))).slice(0, 16);
}

/** Karsilastirma raporu parmak izi: iki raporun parmak izi + sonuc sayilari. */
export async function compareFingerprint(fpBefore, fpAfter, counts) {
  return (await sha256Hex(canonicalize({ v: 1, before: fpBefore, after: fpAfter, counts }))).slice(0, 16);
}
