// Refund Ready ornek veri (spec §11; KURGUSAL): SF ornek ekstresindeki karari zaten "cancel" olan 3 uydurma saticiya baglanir.
// L = yukleme gunu; SF ekstresi L-1'de biter. Cekim tarihleri ekstreden (sampleRows) gelir. SF'nin ornegi ve kararlari DEGISMEZ.
// Atomik (#25): once bellekte hazirla, dosyalari yaz, kayitlari EN SON ekle; hata olursa eklenenler geri alinir. Cift tiklama tek yukleme yapar.
import { addDays, addMonths } from "../../core/dates.js";
import { loadState } from "../finder/data.js";
import { BILLED_BY, addCharges, deleteCase, recordCancellation } from "./data.js";
import { zlibStore, crc32 } from "./png.js";

// 5x7 nokta yazi: ornek kanit gorselleri icin duz yazi + "SAMPLE" filigrani (gercek logo yok; tuval gerekmez).
const GLYPHS = {
  A: "01110 10001 10001 11111 10001 10001 10001", B: "11110 10001 10001 11110 10001 10001 11110", C: "01110 10001 10000 10000 10000 10001 01110", D: "11110 10001 10001 10001 10001 10001 11110",
  E: "11111 10000 10000 11110 10000 10000 11111", F: "11111 10000 10000 11110 10000 10000 10000", G: "01110 10001 10000 10111 10001 10001 01111", H: "10001 10001 10001 11111 10001 10001 10001",
  I: "01110 00100 00100 00100 00100 00100 01110", K: "10001 10010 10100 11000 10100 10010 10001", L: "10000 10000 10000 10000 10000 10000 11111", M: "10001 11011 10101 10101 10001 10001 10001",
  N: "10001 11001 10101 10011 10001 10001 10001", O: "01110 10001 10001 10001 10001 10001 01110", P: "11110 10001 10001 11110 10000 10000 10000", R: "11110 10001 10001 11110 10100 10010 10001",
  S: "01111 10000 10000 01110 00001 00001 11110", T: "11111 00100 00100 00100 00100 00100 00100", U: "10001 10001 10001 10001 10001 10001 01110", V: "10001 10001 10001 10001 10001 01010 00100",
  W: "10001 10001 10001 10101 10101 10101 01010", Y: "10001 10001 01010 00100 00100 00100 00100", X: "10001 10001 01010 00100 01010 10001 10001", Z: "11111 00001 00010 00100 01000 10000 11111",
  "0": "01110 10001 10011 10101 11001 10001 01110", "1": "00100 01100 00100 00100 00100 00100 01110", "2": "01110 10001 00001 00010 00100 01000 11111", "3": "11110 00001 00001 01110 00001 00001 11110",
  "4": "00010 00110 01010 10010 11111 00010 00010", "5": "11111 10000 11110 00001 00001 10001 01110", "6": "00110 01000 10000 11110 10001 10001 01110", "7": "11111 00001 00010 00100 01000 01000 01000",
  "8": "01110 10001 10001 01110 10001 10001 01110", "9": "01110 10001 10001 01111 00001 00010 01100", "-": "00000 00000 00000 11111 00000 00000 00000", ".": "00000 00000 00000 00000 00000 01100 01100", " ": "00000 00000 00000 00000 00000 00000 00000", "#": "01010 01010 11111 01010 11111 01010 01010", ":": "00000 01100 01100 00000 01100 01100 00000",
};
const W = 480, H = 270;
export function samplePng(lines) {
  const px = new Uint8Array(W * H).fill(255);
  const dot = (x, y, v) => { if (x >= 0 && x < W && y >= 0 && y < H) px[y * W + x] = Math.min(px[y * W + x], v); };
  const draw = (text, ox, oy, scale, v) => {
    let cx = ox;
    for (const ch of text.toUpperCase()) { const g = (GLYPHS[ch] ?? GLYPHS[" "]).split(" "); g.forEach((row, ry) => [...row].forEach((b, rx) => { if (b === "1") for (let a = 0; a < scale; a++) for (let c = 0; c < scale; c++) dot(cx + rx * scale + a, oy + ry * scale + c, v); })); cx += 6 * scale; }
  };
  for (let x = 0; x < W; x++) { dot(x, 0, 0); dot(x, 1, 0); dot(x, H - 1, 0); dot(x, H - 2, 0); }
  for (let y = 0; y < H; y++) { dot(0, y, 0); dot(1, y, 0); dot(W - 1, y, 0); dot(W - 2, y, 0); }
  lines.forEach((l, i) => draw(l, 24, 24 + i * 34, 3, 0));
  draw("SAMPLE", 60, 150, 11, 170);
  const raw = new Uint8Array((W + 1) * H);
  for (let y = 0; y < H; y++) raw.set(px.subarray(y * W, (y + 1) * W), y * (W + 1) + 1);
  const chunk = (type, data) => { const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer); dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(data, 8); dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length))); return out; };
  const ihdr = new Uint8Array(13), idv = new DataView(ihdr.buffer); idv.setUint32(0, W); idv.setUint32(4, H); ihdr[8] = 8; ihdr[9] = 0;
  const parts = [new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlibStore(raw)), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

const ANCHOR = { pixelpassgames: "PixelPass Games", focusflowapp: "FocusFlow App", safenetvpn: "SafeNet VPN" };
let running = null;

// Yarida kalan ornek yukleme (5 Ara, Kasif 47471951040): dosyalar tek islemde, kayitlar ardindan yazilir; yavas cihazda arada
// yenileme yarim ornek + yetim dosya birakiyordu. Is basinda meta'ya "rrSampleJob" yazilir, bitince silinir; acilista isaret
// duruyorsa app.js isi TAMAMLAR (yalniz eksik ornek dosyalari olusturulur). Isaret yokken kullanicinin sildigi ornek dosya geri gelmez.
const SAMPLE_SUBS = ["pixelpassgames", "focusflowapp", "safenetvpn"];
export async function markRrSampleWanted(store, at) { await store.setExtra({ rrSampleJob: at }); }
export async function rrSamplePending(store) { try { return Boolean((await store.getExtra())?.rrSampleJob); } catch { return false; } }

export function loadRrSample(store, todayIso, { proofStore }) {
  const run = async () => {
    const have = new Set((await store.list("rrCases")).filter((c) => c.source === "sample").map((c) => c.subKey));
    const job = await rrSamplePending(store);
    if (!job && have.size) return { added: 0 };
    if (SAMPLE_SUBS.every((k) => have.has(k))) { if (job) await store.setExtra({ rrSampleJob: null }); return { added: 0 }; }
    if (!job) await markRrSampleWanted(store, `${todayIso}T12:00:00.000Z`);
    const L = todayIso, now = () => `${L}T12:00:00.000Z`;
    const st = await loadState(store, L);
    const sub = (k) => st.subs.find((s) => s.key === k);
    const X = addDays(L, -24), B = addMonths(addDays(L, -21), -1), A = addMonths(X, -1), S = addDays(L, -27);
    const stored = [], pending = [];
    // Dosyalar once BELLEKTE hazirlanir (defer), sonra TEK islemde yazilir, kayitlar hemen ardindan (O2; Kasif #7: yarim yukleme yenilemede yetim birakmasin).
    const keep = async (lines, name, role) => {
      const r = await proofStore.putImage(samplePng(lines), "image/png", name, { sample: true, defer: true });
      if (r.pending) pending.push(r.pending);
      if (!r.existed) stored.push(r.storedSha256);
      return { role, type: "image", fileName: name, mime: r.mime, originalSha256: r.originalSha256, storedSha256: r.storedSha256, bytes: r.bytes };
    };
    const made = [];
    let committed = false;
    try {
      const needPP = !have.has("pixelpassgames"), needFF = !have.has("focusflowapp"), needSV = !have.has("safenetvpn");
      const policy = needPP ? await keep(["CANCELLATION POLICY", "CANCEL ANY TIME", "BEFORE RENEWAL"], "sample-policy.png", "policy") : null;
      const line = needPP ? await keep(["STATEMENT LINE", "PIXELPASS GAMES", "14.99"], "sample-line.png", "statement") : null;
      const conf = needSV ? await keep(["CANCELLED IN THE APP", "SAFENET VPN", "ACCESS ENDS SOON"], "sample-confirmation.png", "confirmation") : null;
      if (pending.length) await proofStore.commit(pending);
      committed = true;
      const tz = "America/New_York", at = (d) => `${d}T14:00:00Z`;
      const base = { currency: "USD", tz };
      if (needPP) {
      const pp = await recordCancellation(store, { ...base, subKey: "pixelpassgames", name: ANCHOR.pixelpassgames, amountMinor: 1499, interval: "monthly", lastChargeDate: A, cancelledAt: at(addDays(A, 10)), channel: "website", confirmationNumber: "PP-20481", billedBy: "direct", source: "sample",
        evidence: [{ role: "confirmation", type: "text", text: "Your PixelPass Games membership was cancelled. Confirmation PP-20481." }, policy, line] }, { now });
      made.push(pp.caseId);
      const hit = sub("pixelpassgames")?.charges.find((c) => c.date === X);
      if (hit) await addCharges(store, pp.caseId, { date: X, amountMinor: hit.amountMinor, currency: "USD", txnId: hit.id, source: "statement" }, { now });
      }
      if (needFF) made.push((await recordCancellation(store, { ...base, subKey: "focusflowapp", name: ANCHOR.focusflowapp, amountMinor: 899, interval: "monthly", lastChargeDate: B, cancelledAt: at(addDays(B, 14)), channel: "phone", noConfirmation: true, billedBy: "direct", source: "sample", evidence: [] }, { now })).caseId);
      if (needSV) made.push((await recordCancellation(store, { ...base, subKey: "safenetvpn", name: ANCHOR.safenetvpn, amountMinor: 499, interval: "monthly", lastChargeDate: S, cancelledAt: at(addDays(L, -2)), channel: "app", billedBy: BILLED_BY[2], source: "sample", evidence: [conf] }, { now })).caseId);
    } catch (e) {
      for (const id of made) { try { await deleteCase(store, id); } catch { /* geri alma en iyi cabayla */ } }
      if (committed) for (const sha of stored) { try { await proofStore.remove(sha); } catch { /* yetim supurme alir */ } }
      try { await store.setExtra({ rrSampleJob: null }); } catch { /* sonraki acilis yeniden dener */ }
      throw e;
    }
    await store.setExtra({ rrSampleJob: null });
    return { added: made.length };
  };
  running = (running ?? Promise.resolve()).then(run, run); // kilit: es zamanli iki cagri sirayla calisir, ikincisi "zaten var" der
  const mine = running;
  mine.catch(() => {});
  return mine;
}

/** Yalniz source="sample" dosyalarini ve zincirlerini siler; kullanici dosyalari kalir (O3). Dosya BAYTLARI burada silinmez: islem geri
 *  alinabilir (Undo); baytlar Geri al suresi bitince / sonraki acilista yetim supurmesiyle gider (karar 14f). proofStore yalniz uyumluluk icin. */
export async function removeRrSample(store, { proofStore } = {}) {
  void proofStore;
  if (await rrSamplePending(store)) await store.setExtra({ rrSampleJob: null }); // yarim yukleme acilista tamamlanmasin
  const cases = (await store.list("rrCases")).filter((c) => c.source === "sample");
  if (!cases.length) return { removed: 0 };
  const ids = new Set(cases.map((c) => c.id));
  for (const id of ids) await deleteCase(store, id);
  return { removed: ids.size };
}
