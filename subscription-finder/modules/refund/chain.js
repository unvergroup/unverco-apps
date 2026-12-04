// Refund Ready: SHA-256 ozet zinciri (spec §7.2). Zincir YALNIZ EKLENIR; duzenleme islevi yoktur. Yalniz kayit uygulamaya girdikten SONRA
// degisip degismedigini gosterir; yasal zaman damgasi DEGILDIR (saat cihaz saatidir).
import { sha256Hex } from "../../core/sha256.js";
import { cleanStrings } from "../../core/sanitize.js";

export const GENESIS = "0".repeat(64);
const COMMON = ["caseId", "seq", "kind", "recordedAt", "tz", "prevHash"];
const BY_KIND = {
  cancellation: ["cancelledAt", "channel", "confirmationNumber", "agentName", "accessUntil", "noConfirmation"],
  evidence: ["role", "type", "fileName", "mime", "originalSha256", "storedSha256", "bytes", "text", "capturedOn"],
  charge: ["date", "amountMinor", "currency", "descriptor", "refundOfSeq", "txnId", "source"],
  refund: ["date", "amountMinor", "currency", "descriptor", "refundOfSeq", "txnId", "source"],
  void: ["targetSeq", "reason"],
};

/** Kanonik JSON: yalniz kanonik alanlar, anahtarlar sirali; hash / id / createdAt / updatedAt (store alanlari) OZETE GIRMEZ. */
export function canonicalJson(rec) {
  const keys = [...COMMON, ...(BY_KIND[rec.kind] ?? [])].sort();
  const out = {};
  for (const k of keys) if (rec[k] !== undefined) out[k] = rec[k];
  return JSON.stringify(out);
}
export const hashOf = (rec) => sha256Hex(`${rec.prevHash}\n${canonicalJson(rec)}`);
const normalize = (v) => JSON.parse(JSON.stringify(v));

/** caseChain: dosyanin mevcut kayitlari. Taslak ONCE temizlenir (store'un yazma yoluyla ayni), SONRA ozetlenir (Z2). */
export async function appendRecord(caseChain, draft, { now = () => new Date().toISOString(), id } = {}) {
  const last = [...caseChain].sort((a, b) => a.seq - b.seq).pop();
  const t = now();
  const clean = cleanStrings(normalize({ recordedAt: t, ...draft }));
  const rec = { ...clean, seq: (last?.seq ?? 0) + 1, prevHash: last ? last.hash : GENESIS };
  rec.hash = await hashOf(rec);
  return { ...rec, ...(id ? { id } : {}), createdAt: t, updatedAt: t };
}

/** records: seq sirasinda (verilen sirayla) kayitlar. -> { ok, checked, problems: [{ seq, kind: "changed" | "broken" }] } */
export async function verifyChain(records) {
  const problems = [];
  let prev = GENESIS;
  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (r.prevHash !== prev || r.seq !== i + 1) problems.push({ seq: r.seq, kind: "broken" });
    if ((await hashOf(r)) !== r.hash) problems.push({ seq: r.seq, kind: "changed" });
    prev = r.hash;
  }
  return { ok: problems.length === 0, checked: records.length, problems };
}
