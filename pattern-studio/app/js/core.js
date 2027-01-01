// Pure pattern geometry and file helpers. No DOM here, so node --test can check it.
export const T = 900; // tile units

// A repeat = one rectangular period (w × h) holding cells. A cell maps (x,y) -> (ox + sx*x, oy + sy*y).
const cell = (ox, oy, sx = 1, sy = 1) => ({ ox, oy, sx, sy });
export const REPEATS = {
  straight: { w: T, h: T, cells: [cell(0, 0)] },
  halfdrop: { w: 2 * T, h: T, cells: [cell(0, 0), cell(T, T / 2)] },
  brick: { w: T, h: 2 * T, cells: [cell(0, 0), cell(T / 2, T)] },
  mirror: { w: 2 * T, h: 2 * T, cells: [cell(0, 0), cell(2 * T, 0, -1, 1), cell(0, 2 * T, 1, -1), cell(2 * T, 2 * T, -1, -1)] }
};

// Every copy of one item (centre x,y, half-extent r) that can touch the rectangle (0,0)-(w,h).
export function instances(type, x, y, r, w, h) {
  const R = REPEATS[type], out = [];
  for (const c of R.cells) {
    const cx = c.ox + c.sx * x, cy = c.oy + c.sy * y;
    for (let i = Math.floor((-r - cx) / R.w); i <= Math.ceil((w + r - cx) / R.w); i++)
      for (let j = Math.floor((-r - cy) / R.h); j <= Math.ceil((h + r - cy) / R.h); j++) {
        const px = cx + i * R.w, py = cy + j * R.h;
        if (px > -r && px < w + r && py > -r && py < h + r) out.push({ x: px, y: py, sx: c.sx, sy: c.sy });
      }
  }
  return out;
}

// Integer pixel size of the repeating tile; `long` is the longer side.
export function tileSize(type, long) {
  const { w, h } = REPEATS[type], even = Math.round(long / 2) * 2;
  return w >= h ? [even, even * h / w] : [even * w / h, even];
}

const mod = (v, m) => ((v % m) + m) % m;
export const wrap = v => mod(v, T);

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Even spread on a wrapping tile: shuffled jittered grid, motifs taken in turn.
export function scatter(motifs, count, seed, randomTurn = true) {
  const rand = rng(seed), n = Math.ceil(Math.sqrt(count)), step = T / n, spots = [];
  for (let i = 0; i < n * n; i++) spots.push(i);
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  return spots.slice(0, count).map((s, k) => {
    const m = motifs[k % motifs.length];
    return { ...m,
      x: wrap((s % n + 0.5 + (rand() - 0.5) * 0.5) * step),
      y: wrap((Math.floor(s / n) + 0.5 + (rand() - 0.5) * 0.5) * step),
      size: Math.min(m.size, step * 0.9),
      rot: randomTurn ? rand() * Math.PI * 2 : m.rot };
  });
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Writes the print resolution into a PNG (pHYs chunk), replacing any existing one.
export function setDpi(png, dpi) {
  const head = png.subarray(0, 33), parts = [head];
  const chunk = new Uint8Array(21), v = new DataView(chunk.buffer), ppm = Math.round(dpi / 0.0254);
  v.setUint32(0, 9); chunk.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1;
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  parts.push(chunk);
  for (let p = 33; p < png.length;) {
    const len = new DataView(png.buffer, png.byteOffset + p).getUint32(0), end = p + 12 + len;
    if (String.fromCharCode(...png.subarray(p + 4, p + 8)) !== 'pHYs') parts.push(png.subarray(p, end));
    p = end;
  }
  const out = new Uint8Array(parts.reduce((s, a) => s + a.length, 0));
  let o = 0; for (const a of parts) { out.set(a, o); o += a.length; }
  return out;
}

const HEX = /^#[0-9a-f]{6}$/i;
const num = (v, lo, hi, d) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
// Accepts only what the app itself writes; anything else in an imported file is dropped.
export function cleanProject(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.items)) throw new Error('not a project');
  const items = p.items.slice(0, 600).flatMap(i => {
    if (!i || typeof i !== 'object') return [];
    const base = { x: num(i.x, -T, 2 * T, T / 2), y: num(i.y, -T, 2 * T, T / 2), size: num(i.size, 1, 2 * T, 240), rot: num(i.rot, -1000, 1000, 0), flip: !!i.flip };
    if (typeof i.src === 'string' && /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(i.src)) return [{ ...base, src: i.src, tint: HEX.test(i.tint) ? i.tint : null }];
    if (Array.isArray(i.pts)) {
      const pts = i.pts.slice(0, 4000).filter(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).map(q => [q[0], q[1]]);
      return pts.length ? [{ ...base, pts, base: num(i.base, 1, 2 * T, base.size), width: num(i.width, 1, 200, 12), color: HEX.test(i.color) ? i.color : '#333333' }] : [];
    }
    return [];
  });
  const colorways = (Array.isArray(p.colorways) ? p.colorways : []).slice(0, 12)
    .filter(c => c && HEX.test(c.bg) && Array.isArray(c.colors))
    .map(c => ({ bg: c.bg, colors: c.colors.slice(0, 600).map(x => HEX.test(x) ? x : null) }));
  return { name: String(p.name ?? '').slice(0, 60), repeat: Object.hasOwn(REPEATS, p.repeat) ? p.repeat : 'straight',
    bg: HEX.test(p.bg) ? p.bg : '#f6f1e7', clear: !!p.clear, items, colorways };
}

export const colorsOf = items => items.map(i => i.pts ? i.color : i.tint ?? null);
export function applyColorway(items, way) {
  return items.map((i, k) => {
    const c = way.colors[k];
    if (i.pts) return c ? { ...i, color: c } : i;
    return { ...i, tint: c ?? null };
  });
}
