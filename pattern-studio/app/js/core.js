// Pure pattern geometry and file helpers. No DOM here, so node --test can check it.
export const T = 900; // tile units

// A repeat = one rectangular period (w × h) holding cells. A cell maps (x,y) -> (ox + sx*x, oy + sy*y).
const cell = (ox, oy, sx = 1, sy = 1) => ({ ox, oy, sx, sy });
export const REPEATS = {
  straight: { w: T, h: T, cells: [cell(0, 0)] },
  halfdrop: { w: 2 * T, h: T, cells: [cell(0, 0), cell(T, T / 2)] },
  brick: { w: T, h: 2 * T, cells: [cell(0, 0), cell(T / 2, T)] },
  mirror: { w: 2 * T, h: 2 * T, cells: [cell(0, 0), cell(2 * T, 0, -1, 1), cell(0, 2 * T, 1, -1), cell(2 * T, 2 * T, -1, -1)] },
  thirddrop: { w: 3 * T, h: T, cells: [cell(0, 0), cell(T, T / 3), cell(2 * T, 2 * T / 3)] },
  thirdrise: { w: 3 * T, h: T, cells: [cell(0, 0), cell(T, 2 * T / 3), cell(2 * T, T / 3)] },
  quarterdrop: { w: 4 * T, h: T, cells: [cell(0, 0), cell(T, T / 4), cell(2 * T, T / 2), cell(3 * T, 3 * T / 4)] },
  thirdbrick: { w: T, h: 3 * T, cells: [cell(0, 0), cell(T / 3, T), cell(2 * T / 3, 2 * T)] },
  quarterbrick: { w: T, h: 4 * T, cells: [cell(0, 0), cell(T / 4, T), cell(T / 2, 2 * T), cell(3 * T / 4, 3 * T)] },
  flipx: { w: 2 * T, h: T, cells: [cell(0, 0), cell(2 * T, 0, -1, 1)] },
  flipy: { w: T, h: 2 * T, cells: [cell(0, 0), cell(0, 2 * T, 1, -1)] },
  turn: { w: 2 * T, h: T, cells: [cell(0, 0), cell(2 * T, T, -1, -1)] },
  glidex: { w: 2 * T, h: T, cells: [cell(0, 0), cell(T, T, 1, -1)] },
  glidey: { w: T, h: 2 * T, cells: [cell(0, 0), cell(T, T, -1, 1)] },
  mirrorstep: { w: 2 * T, h: 2 * T, cells: [cell(0, 0), cell(2 * T, 0, -1, 1), cell(T, T), cell(T, T, -1, 1)] },
  mirrorturn: { w: 2 * T, h: 2 * T, cells: [cell(0, 0), cell(2 * T, 0, -1, 1), cell(T, 2 * T, 1, -1), cell(T, 2 * T, -1, -1)] },
  doubleglide: { w: 2 * T, h: 2 * T, cells: [cell(0, 0), cell(2 * T, 2 * T, -1, -1), cell(T, T, 1, -1), cell(T, T, -1, 1)] },
  mirrordrop: { w: 4 * T, h: 2 * T, cells: [0, 1].flatMap(k => [cell(2 * T * k, T * k), cell(2 * T * k + 2 * T, T * k, -1, 1), cell(2 * T * k, T * k + 2 * T, 1, -1), cell(2 * T * k + 2 * T, T * k + 2 * T, -1, -1)]) },
  mirrorbrick: { w: 2 * T, h: 4 * T, cells: [0, 1].flatMap(k => [cell(T * k, 2 * T * k), cell(T * k + 2 * T, 2 * T * k, -1, 1), cell(T * k, 2 * T * k + 2 * T, 1, -1), cell(T * k + 2 * T, 2 * T * k + 2 * T, -1, -1)]) }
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
  const { w, h } = REPEATS[type], step = 2 * Math.max(w, h) / Math.min(w, h), even = Math.round(long / step) * step;
  return w >= h ? [even, even * h / w] : [even * w / h, even];
}

const mod = (v, m) => ((v % m) + m) % m;
export const wrap = v => mod(v, T);

export const MAX_ITEMS = 1500, MAX_POINTS = 120000;
export const uid = () => Math.random().toString(36).slice(2, 10) || 'a';
export const pointCount = items => items.reduce((n, i) => n + (i.pts ? i.pts.length : 0), 0);
// Moves an item to the equivalent spot inside the first tile of its repeat, so the endless pattern does not change.
export function place(type, it) {
  const { x, y, rot = 0, flip = false } = it, R = REPEATS[type];
  // Undo each cell's move; the one that lands on the first tile is the answer.
  for (const c of R.cells) {
    let u = mod(c.sx * (x - c.ox), R.w), v = mod(c.sy * (y - c.oy), R.h);
    if (u > R.w - 1e-6) u = 0;
    if (v > R.h - 1e-6) v = 0;
    if (u > T + 1e-6 || v > T + 1e-6) continue;
    const turned = c.sx < 0 && c.sy < 0 ? rot + Math.PI : c.sx < 0 ? -rot : c.sy < 0 ? Math.PI - rot : rot;
    return { x: Math.min(u, T), y: Math.min(v, T), rot: turned, flip: c.sx * c.sy < 0 ? !flip : flip };
  }
  return { x: wrap(x), y: wrap(y), rot, flip };
}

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
const PAINT = /^(#[0-9a-f]{6}|metal:[a-z]{1,12})$/i;
const num = (v, lo, hi, d) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;
// Accepts only what the app itself writes; anything else in an imported file is dropped.
export function cleanProject(p) {
  if (!p || typeof p !== 'object' || !Array.isArray(p.items)) throw new Error('not a project');
  // Never trim silently: a design above the limits is refused as a whole.
  if (p.items.length > MAX_ITEMS || pointCount(p.items.filter(i => Array.isArray(i?.pts))) > MAX_POINTS) throw new Error('too big');
  const seen = new Set();
  const items = p.items.flatMap(i => {
    if (!i || typeof i !== 'object') return [];
    let id = typeof i.id === 'string' && /^[a-z0-9]{1,12}$/.test(i.id) && !seen.has(i.id) ? i.id : uid();
    seen.add(id);
    const base = { id, x: num(i.x, -T, 4 * T, T / 2), y: num(i.y, -T, 4 * T, T / 2), size: num(i.size, 1, 2 * T, 240), rot: num(i.rot, -1000, 1000, 0), flip: !!i.flip, a: num(i.a, 0.05, 1, 1) };
    if (typeof i.src === 'string' && /^data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/.test(i.src)) return [{ ...base, src: i.src, tint: PAINT.test(i.tint) ? i.tint : null }];
    if (Array.isArray(i.pts)) {
      const pts = i.pts.filter(q => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).map(q => [q[0], q[1]]);
      return pts.length ? [{ ...base, pts, base: num(i.base, 1, 2 * T, base.size), width: num(i.width, 1, 200, 12), color: PAINT.test(i.color) ? i.color : '#333333', dash: num(i.dash, 0, 2, 0) }] : [];
    }
    return [];
  });
  const colorways = (Array.isArray(p.colorways) ? p.colorways : []).slice(0, 12)
    .filter(c => c && HEX.test(c.bg) && c.colors && typeof c.colors === 'object')
    .map(c => ({ bg: c.bg, colors: Object.fromEntries(Object.entries(c.colors).filter(([k]) => /^[a-z0-9]{1,12}$/.test(k)).slice(0, MAX_ITEMS).map(([k, v]) => [k, PAINT.test(v) ? v : null])) }));
  return { name: String(p.name ?? '').slice(0, 60), repeat: Object.hasOwn(REPEATS, p.repeat) ? p.repeat : 'straight',
    bg: HEX.test(p.bg) ? p.bg : '#f6f1e7', clear: !!p.clear, items, colorways };
}

// Colors are remembered per motif id, so reordering or deleting motifs does not mix them up.
export const colorsOf = items => Object.fromEntries(items.map(i => [i.id, i.pts ? i.color : i.tint ?? null]));
export function applyColorway(items, way) {
  return items.map(i => {
    if (!Object.hasOwn(way.colors, i.id)) return i;
    const c = way.colors[i.id];
    if (i.pts) return c ? { ...i, color: c } : i;
    return { ...i, tint: c };
  });
}

// Copies of a stroke turned around the tile centre (optionally mirrored), for symmetry drawing.
export function symmetry(pts, n, mirror) {
  const out = [], c = T / 2;
  for (let k = 0; k < n; k++) {
    const a = k * 2 * Math.PI / n, cos = Math.cos(a), sin = Math.sin(a);
    for (const m of mirror ? [1, -1] : [1]) out.push(pts.map(([x, y]) => { const dx = (x - c) * m, dy = y - c; return [c + dx * cos - dy * sin, c + dx * sin + dy * cos]; }));
  }
  return out;
}

export const PALETTES = [
  { bg: '#f6f1e7', c: ['#c8506a', '#e8b94a', '#4f8a5b', '#33518c'] },
  { bg: '#0f1b2d', c: ['#d8b45a', '#f4e9cd', '#7f9cbf', '#c96f4a'] },
  { bg: '#fbe9e4', c: ['#d96c75', '#f2a48d', '#8fae9b', '#7a5c7e'] },
  { bg: '#eef3ea', c: ['#2f5d50', '#87a878', '#d9a441', '#b85c38'] },
  { bg: '#1d1d1f', c: ['#f5f5f0', '#b9b9b4', '#e0524f', '#e3b23c'] },
  { bg: '#e8f1f8', c: ['#1f4e79', '#4f9bd9', '#f29f67', '#d64f73'] },
  { bg: '#f7ecd9', c: ['#a4452c', '#d07a3c', '#6b7f4e', '#3f4a5a'] },
  { bg: '#2b2140', c: ['#f2c1d1', '#9fd8cb', '#f6d365', '#b69cf0'] }
];
// Recolors a design: motifs that looked alike keep looking alike.
export function applyPalette(doc, pal) {
  const groups = new Map();
  const items = doc.items.map(i => {
    const key = i.pts ? 'pts' + i.color : (i.tint || '') + i.src;
    if (!groups.has(key)) groups.set(key, pal.c[groups.size % pal.c.length]);
    return i.pts ? { ...i, color: groups.get(key) } : { ...i, tint: groups.get(key) };
  });
  return { ...doc, bg: pal.bg, clear: false, items };
}

// ZIP without compression (PNG is already compressed). files: [[name, Uint8Array]]
export function zip(files) {
  const enc = new TextEncoder(), parts = [], dir = [];
  let at = 0;
  const rec = (len, fill) => { const b = new Uint8Array(len); fill(new DataView(b.buffer), b); return b; };
  for (const [name, data] of files) {
    const n = enc.encode(name), crc = crc32(data);
    const head = rec(30 + n.length, (v, b) => { v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(12, 33, true); v.setUint32(14, crc, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, n.length, true); b.set(n, 30); });
    dir.push(rec(46 + n.length, (v, b) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x800, true); v.setUint16(14, 33, true); v.setUint32(16, crc, true); v.setUint32(20, data.length, true); v.setUint32(24, data.length, true); v.setUint16(28, n.length, true); v.setUint32(42, at, true); b.set(n, 46); }));
    parts.push(head, data); at += head.length + data.length;
  }
  const size = dir.reduce((s, a) => s + a.length, 0);
  const end = rec(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, size, true); v.setUint32(16, at, true); });
  const all = [...parts, ...dir, end], out = new Uint8Array(all.reduce((s, a) => s + a.length, 0));
  let o = 0; for (const a of all) { out.set(a, o); o += a.length; }
  return out;
}
