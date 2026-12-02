// Tasinma girisi ve cikisi karsilastirmasi: saf mantik, DILDEN BAGIMSIZ. Eslesme anahtari: once sablon anahtari (roomKey + oda numarasi / itemKey),
// anahtar yoksa normalize ad (buyuk/kucuk harf ve bosluk yok sayilir). Ayni anahtarli birden cok oda / kalem varsa gorulme sirasina gore eslesir.
// Surum 1 (anahtarsiz) kayitlar once migrateReport'tan gecer: adi Ingilizce sablon adina esit olan oda / kalem anahtar alir.
import { RANK } from "./constants.js";
import { migrateReport } from "./migrate.js";
import { glueNum } from "./plural.js";

const norm = (s) => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();
// "Bedroom 2" / "Schlafzimmer 2" -> 2 ; numarasiz -> 1 (numara dilden bagimsizdir)
const roomNo = (name) => { const m = /\s(\d+)$/.exec(String(name ?? "").trim()); return m ? Number(m[1]) : 1; };
const roomId = (r) => (r.roomKey ? `k:${r.roomKey}:${roomNo(r.name)}` : `n:${norm(r.name)}`);
const itemId = (i) => (i.itemKey ? `k:${i.itemKey}` : `n:${norm(i.name)}`);

/** Iki durumu karsilastirir. before = tasinma girisi, after = tasinma cikisi.
 *  "worse" | "better" | "same" | "na" (biri N/A) | "unrated" (biri puansiz). */
export function compareStatus(before, after) {
  if (before == null || after == null) return "unrated";
  if (before === "na" || after === "na") return "na";
  const a = RANK[before], b = RANK[after];
  if (a === undefined || b === undefined) return "unrated";
  return b < a ? "worse" : b > a ? "better" : "same";
}

function keyed(list, idOf) {
  const seen = new Map();
  return list.map((x) => {
    const base = idOf(x);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return { key: `${base}#${n}`, value: x };
  });
}

const side = (item) => (item ? { status: item.status ?? null, note: item.note ?? "", photos: [...(item.photos ?? [])], name: item.name, ...(item.itemKey ? { itemKey: item.itemKey } : {}) } : null);
const rowOf = (item, extra) => ({ name: item.name, ...(item.itemKey ? { itemKey: item.itemKey } : {}), ...extra });
const roomOf = (r, extra) => ({ name: r.name, ...(r.roomKey ? { roomKey: r.roomKey } : {}), ...extra });

/** Iki rapor -> { rooms: [{ name, rows: [{ name, before, after, result }] }], counts }.
 *  result: worse | better | same | na | unrated | added (yalniz cikista var) | removed (yalniz giriste var). */
export function compareReports(beforeRaw, afterRaw) {
  const before = migrateReport(beforeRaw), after = migrateReport(afterRaw);
  const counts = { worse: 0, better: 0, same: 0, na: 0, unrated: 0, added: 0, removed: 0 };
  const rooms = [];
  const bRooms = keyed(before.rooms, roomId);
  const aRooms = keyed(after.rooms, roomId);
  const aMap = new Map(aRooms.map((e) => [e.key, e.value]));
  const used = new Set();
  const addRow = (rows, row) => { rows.push(row); counts[row.result] += 1; };
  for (const { key, value: br } of bRooms) {
    const ar = aMap.get(key);
    if (ar) used.add(key);
    const rows = [];
    const bItems = keyed(br.items, itemId);
    const aItems = keyed(ar ? ar.items : [], itemId);
    const aiMap = new Map(aItems.map((e) => [e.key, e.value]));
    const usedItems = new Set();
    for (const { key: ik, value: bi } of bItems) {
      const ai = aiMap.get(ik);
      if (ai) { usedItems.add(ik); addRow(rows, rowOf(bi, { before: side(bi), after: side(ai), result: compareStatus(bi.status, ai.status) })); }
      else addRow(rows, rowOf(bi, { before: side(bi), after: null, result: "removed" }));
    }
    for (const { key: ik, value: ai } of aItems) if (!usedItems.has(ik)) addRow(rows, rowOf(ai, { before: null, after: side(ai), result: "added" }));
    rooms.push(roomOf(br, { inBefore: true, inAfter: Boolean(ar), rows }));
  }
  for (const { key, value: ar } of aRooms) {
    if (used.has(key)) continue;
    const rows = [];
    for (const ai of ar.items) addRow(rows, rowOf(ai, { before: null, after: side(ai), result: "added" }));
    rooms.push(roomOf(ar, { inBefore: false, inAfter: true, rows }));
  }
  return { rooms, counts, changes: counts.worse + counts.better };
}

/** "Changes found: 3 worse, 1 better" / "No changes found". t: i18n.t */
export function summarize(counts, t) {
  const parts = [];
  if (counts.worse) parts.push(glueNum(t("compare.nWorse", { n: counts.worse })));
  if (counts.better) parts.push(glueNum(t("compare.nBetter", { n: counts.better })));
  return parts.length ? t("compare.changes", { text: parts.join(t("clause.sep")) }) : t("compare.none");
}

/** Ayni mulkun raporlarindan karsilastirilabilir cift: en yeni tasinma girisi + en yeni tasinma cikisi. */
export function pickPair(reports) {
  const latest = (type) => [...reports.filter((r) => r.type === type)].sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.createdAt).localeCompare(String(a.createdAt)))[0] ?? null;
  const moveIn = latest("move-in"), moveOut = latest("move-out");
  return moveIn && moveOut ? { moveIn, moveOut } : null;
}
