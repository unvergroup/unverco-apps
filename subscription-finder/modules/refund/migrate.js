// Sema 1 -> 2 gocu (spec §7.4). SF koleksiyonlarina (txns, decisions, manual, ignored, prefs) DOKUNMAZ; yalniz Refund Ready koleksiyonlarini ekler.
// Idempotent: koleksiyon VARSA aynen birakir, YOKSA bos ekler (rrPrefs yoksa varsayilanla). Store'un journal duzeniyle (pending) calisir.
export const RR_DEFAULT_PREFS = Object.freeze({ id: "rrPrefs", checkGraceDays: 3 });
const EMPTY_OK = ["rrCases", "rrChain", "rrDisputes", "rrNotes"];

export function migrateToV2(data) {
  const out = { ...data };
  for (const n of EMPTY_OK) if (!Array.isArray(out[n])) out[n] = [];
  if (!Array.isArray(out.rrPrefs) || out.rrPrefs.length === 0) out.rrPrefs = [{ ...RR_DEFAULT_PREFS }];
  return out;
}
