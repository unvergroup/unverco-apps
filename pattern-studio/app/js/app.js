import { T, REPEATS, instances, tileSize, wrap, scatter, rng, setDpi, cleanProject, colorsOf, applyColorway, symmetry, PALETTES, applyPalette, zip, MAX_ITEMS, MAX_POINTS, uid, pointCount, place } from './core.js';
import { PRODUCTS, drawMockup } from './mockup.js';
import { LANGS, S, t } from './i18n.js';
import { CATS, MOTIFS, MORE_PALETTES, FONTS } from './lib.js';
import { METALS, motifSrc, hueShift, randomPalette, paletteFrom, template, TEMPLATE_COUNT, search } from './more.js';

const $ = id => document.getElementById(id);
const FEATURES = ['templates', 'text', 'brush', 'symmetry', 'auto', 'palettes', 'colorways', 'mockups', 'preflight', 'pack', 'svg', 'print', 'library', 'fonts', 'metal', 'colortools'];
const FEATURE_LABEL = { templates: 'starters', text: 'text', brush: 'brush', symmetry: 'symmetry', auto: 'auto', palettes: 'palettes', colorways: 'colorways', mockups: 'vProduct', preflight: 'check', pack: 'pack', svg: 'svg', print: 'print', library: 'library', fonts: 'fonts', metal: 'metal', colortools: 'colortools' };

const svgSrc = s => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="-100 -100 200 200">' + s + '</svg>');
const SAMPLES = [
  svgSrc([0, 60, 120, 180, 240, 300].map(a => `<ellipse cy="-48" rx="26" ry="46" fill="#c8506a" transform="rotate(${a})"/>`).join('') + '<circle r="24" fill="#e8b94a"/>'),
  svgSrc('<path d="M0-95C60-50 60 40 0 95C-60 40-60-50 0-95Z" fill="#4f8a5b"/><path d="M0-80V80" stroke="#dcebd9" stroke-width="5"/>'),
  svgSrc('<path d="M0-90L21-29L86-28L34 11L53 73L0 36L-53 73L-34 11L-86-28L-21-29Z" fill="#33518c"/>'),
  svgSrc('<path d="M0 80C-130-10-60-110 0-40C60-110 130-10 0 80Z" fill="#c8506a"/>'),
  svgSrc('<circle r="70" fill="#e8b94a"/>'),
  svgSrc('<circle r="66" fill="none" stroke="#33518c" stroke-width="26"/>'),
  svgSrc('<path d="M30-85A90 90 0 1 0 85 45A70 70 0 0 1 30-85Z" fill="#e8b94a"/>'),
  svgSrc('<path d="M0-92C30-40 62-4 62 30A62 62 0 0 1-62 30C-62-4-30-40 0-92Z" fill="#33518c"/>'),
  svgSrc('<path d="M0 95V-80" stroke="#4f8a5b" stroke-width="10" stroke-linecap="round"/>' + [-55, -10, 35].map(y => `<ellipse cx="-30" cy="${y}" rx="30" ry="14" transform="rotate(35 -30 ${y})" fill="#4f8a5b"/><ellipse cx="30" cy="${y + 14}" rx="30" ry="14" transform="rotate(-35 30 ${y + 14})" fill="#4f8a5b"/>`).join('')),
  svgSrc('<path d="M0-85L80 60H-80Z" fill="#c8506a"/>'),
  svgSrc('<path d="M0-92L62 0L0 92L-62 0Z" fill="#4f8a5b"/>'),
  svgSrc([80, 55, 30].map((r, i) => `<path d="M${-r} 40A${r} ${r} 0 0 1 ${r} 40" fill="none" stroke="${['#c8506a', '#e8b94a', '#4f8a5b'][i]}" stroke-width="18" stroke-linecap="round"/>`).join('')),
  svgSrc('<path d="M-55 45a38 38 0 0 1 2-76a50 50 0 0 1 94-6a42 42 0 0 1 12 82Z" fill="#7f9cbf"/>'),
  svgSrc('<path d="M-40 35Q-20-50 35-85Q20-30 42 20" fill="none" stroke="#4f8a5b" stroke-width="9"/><circle cx="-42" cy="52" r="34" fill="#c8506a"/><circle cx="44" cy="42" r="34" fill="#a23b52"/>'),
  svgSrc([0, 45, 90, 135, 180, 225, 270, 315].map(a => `<rect x="-7" y="-95" width="14" height="34" rx="7" fill="#d07a3c" transform="rotate(${a})"/>`).join('') + '<circle r="45" fill="#e8b94a"/>'),
  svgSrc('<path d="M-90 0Q-45-70 0 0T90 0" fill="none" stroke="#33518c" stroke-width="22" stroke-linecap="round"/>')
];

// [shape, x, y, size, turn]
const STARTERS = [
  ['straight', 0, [[0, 450, 450, 300, 0], [1, 0, 0, 260, 0.7], [1, 450, 0, 160, -0.8], [6, 0, 450, 90, 0]]],
  ['halfdrop', 7, [[3, 225, 225, 220, 0.25], [3, 675, 675, 220, -0.25], [4, 675, 225, 110, 0], [4, 225, 675, 110, 0], [2, 450, 450, 130, 0.3]]],
  ['brick', 2, [[15, 225, 450, 260, 0], [15, 675, 450, 260, Math.PI], [4, 450, 120, 80, 0], [4, 0, 780, 80, 0]]],
  ['straight', 3, [[9, 180, 200, 330, 0.5], [9, 620, 380, 330, -0.6], [1, 380, 700, 240, 2.2], [14, 800, 770, 210, 0.2], [5, 400, 380, 60, 0]]],
  ['mirror', 1, [[13, 450, 450, 380, 0], [7, 130, 130, 180, -0.6], [12, 760, 760, 150, 0], [11, 450, 60, 110, 0]]],
  ['halfdrop', 5, [[8, 300, 300, 340, -0.2], [6, 690, 690, 280, 0], [10, 750, 180, 90, 0.4], [10, 150, 750, 90, -0.4], [4, 500, 520, 50, 0]]]
];
const starter = i => {
  const [repeat, pal, list] = STARTERS[i];
  // Small accents between the main motifs make the starter read as a finished print.
  const rand = rng(100 + i), accents = [[4, 34], [6, 70], [8, 120], [2, 56]];
  const filled = [...list];
  for (let k = 0, tries = 0; k < 14 && tries < 600; tries++) {
    const x = rand() * T, y = rand() * T, [n, size] = accents[k % 4];
    const gap = (u, v) => Math.min(Math.abs(u - v), T - Math.abs(u - v));
    if (filled.every(f => Math.hypot(gap(x, f[1] % T), gap(y, f[2] % T)) > (f[3] + size) * 0.55)) { filled.push([n, x, y, size, rand() * 6.28]); k++; }
  }
  const base = { ...empty(), repeat, items: filled.map(([n, x, y, size, rot]) => ({ id: uid(), src: SAMPLES[n], tint: null, x, y, size, rot, flip: false, a: 1 })) };
  return applyPalette(base, PALETTES[pal]);
};

// A ready design dropped into a still empty named design keeps its name.
async function pick(design) {
  // a design that is not a saved project is copied to My projects before a template takes its place
  if (!(savedName && doc.name === savedName)) { try { await keep(); } catch { return say('full'); } }
  const name = !doc.items.length && doc.name && doc.name === savedName ? doc.name : '';
  load({ ...design, name });
  if (name) { setSaved(name); autosave(); }
  untouched = look(doc);
}
const empty = () => ({ name: '', repeat: 'straight', bg: '#f6f1e7', clear: false, items: [], colorways: [] });
let doc = empty(), sel = -1, past = [], future = [], mode = 'move', drag = null, seed = 1;
let lang = 'en', off = {};
let view = 'design', tab = 'add', product = 'tote';

// ---------- images ----------
const images = new Map(), tinted = new Map();
function image(src) {
  let i = images.get(src);
  if (!i) { i = new Image(); i.onload = () => draw(); i.src = src; images.set(src, i); }
  return i;
}
// Motifs are drawn from small ready bitmaps: iPhone redraws SVG slowly and closes pages that hold large canvases.
const CACHE_LIMIT = 40e6, SCREEN = 1024, EXPORT = 4096, HD = 1.5; // HD: screen canvas pixels per tile unit
let cached = 0, fullSize = false;
function source(it, need) {
  const img = image(it.src);
  if (!img.complete || !img.naturalWidth) return null;
  const vector = it.src.startsWith('data:image/svg'), long = Math.max(img.naturalWidth, img.naturalHeight);
  const limit = fullSize ? EXPORT : SCREEN, step = Math.min(limit, Math.ceil(need / 256) * 256), want = vector ? step : Math.min(step, long);
  const key = want + (it.tint || '') + it.src;
  let c = tinted.get(key);
  if (c) { tinted.delete(key); tinted.set(key, c); return c; }
  c = document.createElement('canvas');
  const k = want / long; c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
  if (it.tint) { x.globalCompositeOperation = 'source-in'; x.fillStyle = paintStyle(x, it.tint, 0, 0, c.width, c.height); x.fillRect(0, 0, c.width, c.height); }
  tinted.set(key, c); cached += c.width * c.height * 4;
  while (cached > CACHE_LIMIT && tinted.size > 1) {
    const [old, cv] = tinted.entries().next().value;
    tinted.delete(old); cached -= cv.width * cv.height * 4; cv.width = cv.height = 0;
  }
  return c;
}
// Files are painted from full-size bitmaps; the screen goes back to small ones.
function sharp(fn) { const was = fullSize; fullSize = true; try { return fn(); } finally { fullSize = was; } }
function box(img, size) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = size / Math.max(w, h);
  return [w * k, h * k];
}
const reach = it => it.pts ? it.size * 0.71 + it.width * scaleOf(it) : it.size * 0.75;
const scaleOf = it => it.pts ? it.size / it.base : 1;

// ---------- painting ----------
const metalOf = v => typeof v === 'string' && v.startsWith('metal:') ? METALS[v.slice(6)] : null;
// A flat colour stays as it is; a metal becomes a diagonal band of light and shade.
function paintStyle(c, value, x0, y0, x1, y1) {
  const stops = metalOf(value);
  if (!stops) return value?.startsWith('metal:') ? '#b8902f' : value;
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
const DASH = [[], [3, 2.2], [0.01, 2]];
function paintItem(c, it, at) {
  c.save(); c.imageSmoothingQuality = 'high'; c.globalAlpha = it.a ?? 1; c.translate(at.x, at.y); c.scale(at.sx, at.sy); c.rotate(it.rot); c.scale(it.flip ? -1 : 1, 1);
  if (it.pts) {
    const k = scaleOf(it);
    c.scale(k, k); c.strokeStyle = c.fillStyle = paintStyle(c, it.color, -it.base / 2, -it.base / 2, it.base / 2, it.base / 2); c.setLineDash(DASH[it.dash || 0].map(v => v * it.width)); c.lineWidth = it.width; c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    if (it.pts.length === 1) { c.arc(it.pts[0][0], it.pts[0][1], it.width / 2, 0, 7); c.fill(); }
    else { it.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }
  } else {
    const m = c.getTransform(), src = source(it, it.size * Math.hypot(m.a, m.b));
    if (src) { const [w, h] = box(src, it.size); c.drawImage(src, -w / 2, -h / 2, w, h); }
  }
  c.restore();
}
// Paints the endless pattern over (0,0)-(w,h) in tile units.
function paint(c, w, h) {
  if (doc.clear) c.clearRect(0, 0, w, h); else { c.fillStyle = doc.bg; c.fillRect(0, 0, w, h); }
  for (const it of doc.items) for (const at of instances(doc.repeat, it.x, it.y, reach(it), w, h)) paintItem(c, it, at);
}
let queued = false;
function draw() {
  if (queued) return;
  queued = true; requestAnimationFrame(() => { queued = false; drawNow(); });
}
function drawNow() {
  const e = $('edit').getContext('2d');
  e.setTransform(HD, 0, 0, HD, 0, 0);
  paint(e, T, T);
  const it = doc.items[sel];
  if ($('edges').checked) { e.strokeStyle = 'rgba(128,128,128,.7)'; e.lineWidth = 2; e.setLineDash([6, 8]); e.strokeRect(1, 1, T - 2, T - 2); e.setLineDash([]); }
  if (it) { e.strokeStyle = '#d8b45a'; e.lineWidth = 5; e.setLineDash([14, 9]); const [at = it] = instances(doc.repeat, it.x, it.y, 0, T, T); e.strokeRect(at.x - it.size / 2, at.y - it.size / 2, it.size, it.size); e.setLineDash([]); }
  const p = $('preview').getContext('2d'), n = +$('zoom').value;
  if (view === 'repeat') { p.setTransform(HD / n, 0, 0, HD / n, 0, 0); paint(p, T * n, T * n); p.setTransform(1, 0, 0, 1, 0, 0); }
  const m = $('mini').getContext('2d');
  m.setTransform(0.1, 0, 0, 0.1, 0, 0); paint(m, 3 * T, 3 * T); m.setTransform(1, 0, 0, 1, 0, 0);
  if (view === 'product') drawMockup($('mock').getContext('2d'), product, tileCanvas(700), +$('pscale').value);
}
function tileCanvas(long) {
  const { w, h } = REPEATS[doc.repeat], [pw, ph] = tileSize(doc.repeat, long);
  const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
  const c = cv.getContext('2d');
  if (!c) throw new Error('canvas');
  c.setTransform(pw / w, 0, 0, pw / w, 0, 0); paint(c, w, h);
  return cv;
}

// ---------- state ----------
const clone = d => ({ ...d, items: d.items.map(i => ({ ...i })), colorways: [...d.colorways] });
// Every history step remembers which saved project it belonged to, so another design with the same name is never taken for it.
const mark = () => ({ ...clone(doc), _l: savedName });
const take = d => { const link = d._l || ''; delete d._l; return link; };
function snap() { past.push(mark()); if (past.length > 60) past.shift(); future = []; }
function sync() {
  $('docname').textContent = doc.name; $('docname').hidden = !doc.name;
  $('repeat').value = doc.repeat; $('bg').value = doc.bg; $('clear').checked = doc.clear; $('pname').value = doc.name;
  const cur = doc.items[sel];
  document.querySelectorAll('[data-sel]').forEach(b => b.disabled = !cur);
  $('knock').disabled = !cur?.src; $('selhint').hidden = !!cur;
  if (cur) { $('r-size').value = cur.size; $('r-angle').value = Math.round(((cur.rot * 180 / Math.PI) % 360 + 360) % 360); $('r-alpha').value = Math.round((cur.a ?? 1) * 100); }
  if (tab === 'export') preflight();
  $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  $('ways').replaceChildren(...doc.colorways.map((way, i) => {
    const b = document.createElement('button'); b.className = 'way'; b.textContent = i + 1;
    b.setAttribute('aria-label', t(lang, 'colorways') + ' ' + (i + 1));
    b.style.background = way.bg; // CSSOM assignment is allowed by the CSP
    b.onclick = () => commit(() => { doc.bg = way.bg; doc.items = applyColorway(doc.items, way); });
    return b;
  }));
  const [w, h] = tileSize(doc.repeat, +$('size').value), dpi = +$('dpi').value;
  const fmt = v => v.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  $('inches').textContent = `${fmt(w / dpi)} × ${fmt(h / dpi)} ${t(lang, 'inch')} (${fmt(w / dpi * 2.54)} × ${fmt(h / dpi * 2.54)} cm) · ${w} × ${h} px`;
  // A brick sheet only tiles with an even number of repeats.
  const R = REPEATS[doc.repeat];
  for (const o of $('across').options) o.disabled = (+o.value * R.w) % R.h !== 0;
  if ($('across').selectedOptions[0].disabled) $('across').value = [...'43682'].find(v => (v * R.w) % R.h === 0) || '4';
}
function commit(fn) { drag = pinch = null; snap(); const before = boxed(); fn(); sync(); draw(); autosave(); if (boxed() > before) notice('boxed'); }
const corners = new Map(); // picture -> has it a solid background?
function solid(src) {
  if (src.startsWith('data:image/svg')) return false;
  if (!corners.has(src)) {
    const img = image(src);
    if (!img.naturalWidth) return false;
    const cv = document.createElement('canvas'); cv.width = cv.height = 16;
    const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, 16, 16);
    const d = c.getImageData(0, 0, 16, 16).data;
    corners.set(src, [3, 63, 963, 1023].every(i => d[i] > 250));
  }
  return corners.get(src);
}
const boxed = () => doc.items.filter(i => i.src && i.tint && solid(i.src)).length;
function change(fn) { if (doc.items[sel]) commit(() => fn(doc.items[sel])); }
let savedName = '';
const setSaved = n => { savedName = n; pref('ps-saved', n); };
// the link is cleared after the history step is taken, so Undo returns to a design that is still linked to its project
function load(next) { commit(() => { setSaved(''); doc = next; sel = -1; }); }
function travel(from, to) { if (!from.length) return; drag = pinch = null; to.push(mark()); doc = from.pop(); setSaved(take(doc)); sel = -1; sync(); draw(); autosave(); }
const say = key => { $('msg').textContent = key ? t(lang, key) : ''; if (key) notice(key); };

// ---------- storage ----------
const db = new Promise((ok, no) => {
  const r = indexedDB.open('unverco-pattern', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, fn) {
  const tx = (await db).transaction('p', mode), req = fn(tx.objectStore('p'));
  if (mode === 'readwrite') tx.commit?.();
  return new Promise((ok, no) => { tx.oncomplete = () => ok(req.result); tx.onerror = tx.onabort = () => no(tx.error); });
}
// A tab left behind by another one reloads before it can write old work over newer work.
const TAB = String(Math.random()); let writes = 0;
const stored = () => { try { return localStorage.getItem('ps-rev'); } catch { return null; } };
let rev = stored();
for (const ev of ['focus', 'visibilitychange']) addEventListener(ev, () => { if (!document.hidden && stored() !== rev) location.reload(); });
// Queued at once (IndexedDB keeps the order), so a change made just before closing is not lost.
function autosave() {
  const copy = clone(doc);
  try { localStorage.setItem('ps-rev', rev = TAB + ':' + ++writes); } catch { /* private mode */ }
  store('readwrite', s => s.put(copy, 'current')).catch(() => say('full'));
  if (copy.name && copy.name === savedName) store('readwrite', s => s.put(copy, 'n:' + copy.name)).catch(() => say('full'));
}
async function listProjects() {
  const keys = (await store('readonly', s => s.getAllKeys())).filter(k => k.startsWith('n:'));
  $('plist').replaceChildren(...keys.map(k => {
    const li = document.createElement('li'), name = document.createElement('span'), open = document.createElement('button'), del = document.createElement('button');
    name.textContent = k.slice(2); open.textContent = t(lang, 'open'); del.textContent = t(lang, 'del');
    open.onclick = async () => { try { const next = { ...cleanProject(await store('readonly', s => s.get(k))), name: k.slice(2) }; try { await keep(); } catch { return say('full'); } load(next); setSaved(k.slice(2)); sync(); autosave(); say(); } catch { say('badfile'); } $('dlg-projects').close(); };
    del.onclick = async () => { if (confirm(t(lang, 'del') + '\n' + k.slice(2))) { await store('readwrite', s => s.delete(k)); for (const d of [...past, ...future]) if (d._l === k.slice(2)) d._l = ''; if (k.slice(2) === savedName) { setSaved(''); doc.name = ''; sync(); autosave(); } listProjects(); } };
    li.append(name, open, del); return li;
  }));
}

// ---------- export ----------
function download(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const fileName = ext => (doc.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'pattern') + '-' + doc.repeat + '.' + ext;
const ready = () => Promise.all(doc.items.filter(i => i.src).map(i => image(i.src).decode().catch(() => {})));
export async function exportCanvas(long) {
  await ready();
  return sharp(() => tileCanvas(long));
}
const canvasBytes = async (cv, dpi = +$('dpi').value) => {
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('canvas');
  return setDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
};
// A sheet filled with `across` repeats; the repeat count, not the size, sets the motif scale.
function sheetCanvas(long, across) {
  const cv = document.createElement('canvas'); cv.width = cv.height = long;
  const c = cv.getContext('2d');
  if (!c) throw new Error('canvas');
  const unit = across * REPEATS[doc.repeat].w, k = long / unit;
  c.setTransform(k, 0, 0, k, 0, 0); sharp(() => paint(c, unit, unit));
  return cv;
}
async function packBytes() {
  await ready();
  const start = clone(doc), files = [], long = Math.min(3600, +$('size').value), across = +$('across').value, dpi = +$('dpi').value, name = fileName('png');
  for (let i = 0; i < PALETTES.length; i++) {
    // The variant is painted without pausing, so edits made while the pack is built are never touched.
    const live = doc;
    let cv;
    try { doc = applyPalette(start, PALETTES[i]); cv = sheetCanvas(long, across); } finally { doc = live; }
    files.push([name.replace('.png', `-${i + 1}.png`), await canvasBytes(cv, dpi)]);
  }
  return zip(files);
}
const pngBlob = async cv => new Blob([await canvasBytes(cv)], { type: 'image/png' });
function preflight() {
  const found = [], [pw, ph] = tileSize(doc.repeat, +$('size').value);
  const cv = document.createElement('canvas'); cv.width = cv.height = 90;
  const c = cv.getContext('2d', { willReadFrequently: true }), clear = doc.clear, bg = doc.bg;
  doc.clear = true; c.setTransform(0.1, 0, 0, 0.1, 0, 0); paint(c, T, T); doc.clear = clear; doc.bg = bg;
  const d = c.getImageData(0, 0, 90, 90).data; let used = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 20) used++;
  if (used < 8100 * 0.06) found.push('sparse');
  if (doc.clear) found.push('transparent');
  if (+$('dpi').value < 150 && $('preset').value !== 'web') found.push('lowdpi');
  const score = sharpness();
  $('sharpness').textContent = `${t(lang, 'sharp')}: ${score}%`; $('fixsharp').hidden = score >= 100;
  if (score < 100) found.push('lowres');
  if (boxed()) found.push('boxed');
  if (iOS && pw * ph > 16777216) found.push('toobig');
  $('checks').replaceChildren(...(found.length ? found : ['ok']).map(key => { const li = document.createElement('li'); li.textContent = t(lang, key); li.dataset.code = key; return li; }));
}
export async function svgText() {
  await ready();
  const { w, h } = REPEATS[doc.repeat], [pw, ph] = tileSize(doc.repeat, +$('size').value), dpi = +$('dpi').value;
  const defs = new Map(), grads = new Set(), n = v => +v.toFixed(3);
  let body = doc.clear ? '' : `<rect width="${w}" height="${h}" fill="${doc.bg}"/>`;
  for (const it of doc.items) {
    let inner;
    if (it.pts) {
      const pts = it.pts.length === 1 ? [it.pts[0], it.pts[0]] : it.pts;
      inner = `<polyline transform="scale(${n(scaleOf(it))})" points="${pts.map(p => n(p[0]) + ',' + n(p[1])).join(' ')}" fill="none" stroke="${metalOf(it.color) ? `url(#${it.color.slice(6)})` : it.color}" stroke-width="${it.width}" stroke-dasharray="${DASH[it.dash || 0].map(v => v * it.width).join(' ') || 'none'}" stroke-linecap="round" stroke-linejoin="round"/>`;
      if (metalOf(it.color)) grads.add(it.color.slice(6));
    } else {
      const need = it.size * pw / w; // the largest use of a picture decides its resolution
      const src = sharp(() => source(it, Math.max(need, ...doc.items.filter(o => o.src === it.src && o.tint === it.tint).map(o => o.size * pw / w))));
      if (!src) continue;
      const key = (it.tint || '') + it.src;
      if (!defs.has(key)) {
        const href = it.tint ? src.toDataURL('image/png') : it.src, [bw, bh] = box(src, 1000);
        defs.set(key, { id: 'm' + defs.size, href, w: bw, h: bh });
      }
      const d = defs.get(key);
      inner = `<use href="#${d.id}" transform="scale(${n(it.size / 1000)})"/>`;
    }
    for (const at of instances(doc.repeat, it.x, it.y, reach(it), w, h))
      body += `<g opacity="${it.a ?? 1}" transform="translate(${n(at.x)} ${n(at.y)}) scale(${at.sx} ${at.sy}) rotate(${n(it.rot * 180 / Math.PI)}) scale(${it.flip ? -1 : 1} 1)">${inner}</g>`;
  }
  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const d = [...defs.values()].map(x => `<image id="${x.id}" x="${n(-x.w / 2)}" y="${n(-x.h / 2)}" width="${n(x.w)}" height="${n(x.h)}" href="${esc(x.href)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(pw / dpi)}in" height="${n(ph / dpi)}in" viewBox="0 0 ${w} ${h}" overflow="hidden"><defs>${[...grads].map(g => `<linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1">${METALS[g].map((s, i, a) => `<stop offset="${i / (a.length - 1)}" stop-color="${s}"/>`).join('')}</linearGradient>`).join('')}${d}</defs>${body}</svg>`;
}
let busy = false;
async function once(fn) {
  if (busy) return;
  busy = true; say('working');
  await new Promise(r => setTimeout(r, 30));
  try { await fn(); say('done'); } catch (e) { console.warn(e); say('failed'); } finally { busy = false; }
}

// ---------- editing ----------
const room = (k = 1) => { if (doc.items.length + k <= MAX_ITEMS) return true; say('limit'); return false; };
function add(src, extra) {
  if (!room()) return;
  commit(() => {
    const n = doc.items.length;
    doc.items.push({ id: uid(), src, tint: null, x: wrap(T / 2 + (n % 5) * 130), y: wrap(T / 2 + (n % 7) * 90), size: 240, rot: 0, flip: false, a: 1, ...extra });
    sel = doc.items.length - 1;
  });
}
const pos = e => { const r = $('edit').getBoundingClientRect(); return [(e.clientX - r.left) * T / r.width, (e.clientY - r.top) * T / r.height]; };
function hit(x, y) {
  for (let k = doc.items.length - 1; k >= 0; k--) {
    const it = doc.items[k];
    for (const at of instances(doc.repeat, it.x, it.y, reach(it), T, T))
      if (Math.abs(x - at.x) < it.size / 2 && Math.abs(y - at.y) < it.size / 2) return { k, at };
  }
  return null;
}
function finishStroke(pts) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 30);
  return { id: uid(), pts: pts.map(p => [p[0] - cx, p[1] - cy]), size, base: size, width: +$('width').value, color: strokeInk, dash: +$('dash').value, a: 1, ...place(doc.repeat, { x: cx, y: cy }) };
}
let strokeInk = '#33518c';
const fingers = new Map();
let pinch = null;
const spread = () => { const [p, q] = [...fingers.values()]; return { d: Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, a: Math.atan2(q[1] - p[1], q[0] - p[0]) }; };
const strokes = () => {
  const { n, mirror } = drag;
  doc.items.splice(drag.from, doc.items.length - drag.from, ...symmetry(drag.pts, n, mirror).map(finishStroke));
};
$('edit').onpointerdown = e => {
  const [x, y] = pos(e);
  fingers.set(e.pointerId, [x, y]);
  $('edit').setPointerCapture(e.pointerId);
  if (fingers.size === 2) {
    if (drag?.pts) { doc = past.pop(); take(doc); future = drag.redo; sel = -1; }
    drag = null;
    const it = doc.items[sel];
    if (it) pinch = { ...spread(), size: it.size, rot: it.rot, moved: false };
    sync(); draw();
    return;
  }
  if (!e.isPrimary) return;
  if (mode === 'brush') {
    const n = off.symmetry ? 1 : +$('sym').value, mirror = !off.symmetry && $('symmirror').checked, copies = n * (mirror ? 2 : 1);
    if (!room(copies) || pointCount(doc.items) + copies > MAX_POINTS) return say('limit');
    const redo = future;
    snap(); drag = { pts: [[x, y]], from: doc.items.length, n, mirror, redo, left: Math.floor((MAX_POINTS - pointCount(doc.items)) / copies) }; strokes(); sel = -1;
  } else {
    const h = hit(x, y); sel = h ? h.k : -1;
    if (h) { const it = doc.items[sel]; drag = { x, y, ix: it.x, iy: it.y, rot: it.rot, flip: it.flip, sx: h.at.sx, sy: h.at.sy, moved: false }; showTab('edit'); }
  }
  sync(); draw();
};
$('edit').addEventListener('touchstart', e => {
  if (mode === 'brush' || e.touches.length > 1 || hit(...pos(e.touches[0]))) e.preventDefault();
}, { passive: false });
$('edit').onpointermove = e => {
  if (!fingers.has(e.pointerId)) return;
  const [x, y] = pos(e);
  fingers.set(e.pointerId, [x, y]);
  if (pinch && fingers.size === 2) {
    const now = spread(), it = doc.items[sel];
    if (!it) return;
    if (!pinch.moved) { snap(); pinch.moved = true; }
    it.size = Math.min(2 * T, Math.max(30, pinch.size * now.d / pinch.d)); it.rot = pinch.rot + now.a - pinch.a;
    return draw();
  }
  if (!drag || !e.isPrimary) return;
  if (drag.pts) {
    const l = drag.pts[drag.pts.length - 1];
    if (Math.hypot(x - l[0], y - l[1]) < 3 || drag.pts.length >= Math.min(4000, drag.left)) return;
    drag.pts.push([x, y]); strokes();
  } else {
    if (!drag.moved) { if (Math.hypot(x - drag.x, y - drag.y) < 4) return; snap(); drag.moved = true; }
    const it = doc.items[sel];
    if (!it) return;
    Object.assign(it, place(doc.repeat, { x: drag.ix + (x - drag.x) * drag.sx, y: drag.iy + (y - drag.y) * drag.sy, rot: drag.rot, flip: drag.flip }));
  }
  draw();
};
$('edit').onpointerup = $('edit').onpointercancel = e => {
  fingers.delete(e.pointerId);
  if (drag || pinch) { drag = pinch = null; sync(); draw(); autosave(); }
};
document.addEventListener('keydown', e => {
  const key = e.key.toLowerCase(), typing = e.target.matches('input:not([type=range]):not([type=checkbox]):not([type=color]),select');
  if (typing || document.querySelector('dialog[open]')) return;
  if (e.target.matches('input') && !(e.ctrlKey || e.metaKey)) return;
  if ((e.ctrlKey || e.metaKey) && (key === 'z' || key === 'y')) { e.preventDefault(); return key === 'y' || e.shiftKey ? travel(future, past) : travel(past, future); }
  if (!doc.items[sel]) return;
  const step = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
  if (step) { e.preventDefault(); const k = e.shiftKey ? 20 : 2; change(i => Object.assign(i, place(doc.repeat, { x: i.x + step[0] * k, y: i.y + step[1] * k, rot: i.rot, flip: i.flip }))); }
  if (key === 'delete' || key === 'backspace') { e.preventDefault(); $('del').click(); }
});

// ---------- new tools ----------
function thumb(design, px) {
  const cv = document.createElement('canvas'); cv.width = cv.height = px;
  const keep = doc; doc = design;
  const c = cv.getContext('2d'), k = px / (2 * T);
  c.setTransform(k, 0, 0, k, 0, 0); paint(c, 2 * T, 2 * T); doc = keep;
  return cv;
}
const button = (label, child, onclick) => { const b = document.createElement('button'); b.setAttribute('aria-label', label); b.title = label; b.append(child); b.onclick = onclick; return b; };
async function buildGalleries() {
  await Promise.all(SAMPLES.map(s => image(s).decode().catch(() => {})));
  $('shapes').replaceChildren(...SAMPLES.map((src, i) => { const m = document.createElement('img'); m.src = src; m.alt = ''; m.width = m.height = 44; const b = button(`${t(lang, 'shape')} ${i + 1}`, m, () => add(src)); b.dataset.add = i; return b; }));
  $('starters').replaceChildren(...STARTERS.map((_, i) => { const b = button(`${t(lang, 'starters')} ${i + 1}`, thumb(starter(i), 160), () => pick(starter(i))); b.dataset.starter = i; return b; }));
  const ALL = [...PALETTES, ...MORE_PALETTES];
  const swatch = (pal, i) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 80;
    const c = cv.getContext('2d'); c.fillStyle = pal.bg; c.fillRect(0, 0, 80, 80);
    pal.c.forEach((col, k) => { c.fillStyle = col; c.beginPath(); c.arc(22 + (k % 2) * 36, 22 + (k >> 1) * 36, 14, 0, 7); c.fill(); });
    const b = button(`${t(lang, 'palette')} ${i + 1}`, cv, () => commit(() => { doc = applyPalette(doc, pal); })); b.dataset.palette = i; return b;
  };
  $('palettes').replaceChildren(...ALL.slice(0, shownPals).map(swatch));
  $('morepals').hidden = shownPals >= ALL.length; $('palcount').textContent = ALL.length;
  $('morepals').onclick = () => { const from = shownPals; shownPals += 48; $('palettes').append(...ALL.slice(from, shownPals).map((p, k) => swatch(p, from + k))); $('morepals').hidden = shownPals >= ALL.length; };
  $('products').replaceChildren(...PRODUCTS.map(p => { const b = document.createElement('button'); b.textContent = t(lang, p); b.dataset.product = p; b.setAttribute('aria-pressed', p === product); b.onclick = () => { product = p; document.querySelectorAll('[data-product]').forEach(x => x.setAttribute('aria-pressed', x.dataset.product === p)); draw(); }; return b; }));
}
function showView(v) {
  view = v;
  $('edit').hidden = v !== 'design'; $('mini').hidden = v !== 'design'; $('preview').hidden = v !== 'repeat'; $('mock').hidden = v !== 'product';
  document.querySelectorAll('[data-v]').forEach(e => e.hidden = e.dataset.v !== v);
  document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === v));
  draw();
}
function showTab(name) {
  tab = name;
  document.querySelectorAll('[data-panel]').forEach(e => e.hidden = e.dataset.panel !== name);
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === name));
  if (name === 'export') preflight();
}
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => showView(b.dataset.view));
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
$('edges').onchange = $('pscale').oninput = draw;

// Sliders preview while dragging and record one undo step.
let sliding = false;
const slider = (id, fn) => {
  $(id).oninput = e => { const it = doc.items[sel]; if (!it) return; if (!sliding) { snap(); sliding = true; } fn(it, +e.target.value); draw(); };
  $(id).onchange = () => { sliding = false; sync(); autosave(); };
  // Released on the starting value, a slider sends no change event.
  for (const ev of ['pointerup', 'pointercancel', 'blur']) $(id).addEventListener(ev, () => { if (sliding) { sliding = false; sync(); autosave(); } });
};
slider('r-size', (i, v) => i.size = v);
slider('r-angle', (i, v) => i.rot = v * Math.PI / 180);
slider('r-alpha', (i, v) => i.a = v / 100);

let font = '', textPaint = '';
async function loadFont(title) {
  const f = FONTS.find(x => x[0] === title);
  if (!f || f.loaded) return;
  f.loaded = Promise.all(f[1].map(file => new FontFace(title, `url("${file.startsWith('data:') ? file : 'fonts/' + file}")`, { unicodeRange: file.includes('latin-ext') ? 'U+0100-02BA,U+02BD-02C5,U+1E00-1E9F' : 'U+0000-00FF,U+0131,U+0152-0153,U+2000-206F' }).load().then(face => document.fonts.add(face)))).catch(() => { f.loaded = null; });
  await f.loaded;
}
$('addtext').onclick = async () => {
  const word = $('word').value.trim();
  if (!word) return;
  await loadFont(font);
  const cv = document.createElement('canvas'), c = cv.getContext('2d'), face = font ? `660px "${font}", Georgia, serif` : '700 660px Georgia, serif';
  c.font = face;
  const wide = c.measureText(word).width + 360, k = Math.min(2.5, Math.max(1, 3600 / wide)); // a short word gets more pixels
  cv.width = Math.min(5000, Math.ceil(wide * k)); cv.height = Math.ceil(1080 * k);
  c.font = face.replace('660px', Math.round(660 * k) + 'px'); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = $('ink').value; c.fillText(word, cv.width / 2, cv.height / 2, cv.width - 240 * k);
  add(cv.toDataURL('image/png'), { size: 520, tint: textPaint && !off.metal ? textPaint : null });
  $('word').blur();
};
function buildFonts() {
  $('fontlist').replaceChildren(...['', ...FONTS.map(f => f[0])].map(name => {
    const b = document.createElement('button'); b.textContent = name || 'Georgia'; b.dataset.font = name; b.setAttribute('aria-pressed', name === font);
    b.style.fontFamily = name ? `"${name}"` : 'Georgia';
    b.onclick = () => { font = name; document.querySelectorAll('[data-font]').forEach(x => x.setAttribute('aria-pressed', x.dataset.font === name)); };
    loadFont(name); return b;
  }));
}
// Metal swatches: the text box gets the finish for the next word, the others paint the selection (or every motif).
function buildMetals() {
  for (const host of document.querySelectorAll('[data-metals]')) {
    const forText = host.dataset.metals === 'text';
    host.replaceChildren(...['', ...Object.keys(METALS)].map(key => {
      const value = key ? 'metal:' + key : '';
      const b = document.createElement('button'); b.className = 'metalbtn'; b.title = t(lang, key || 'plain'); b.setAttribute('aria-label', b.title); b.dataset.metal = key;
      if (key) b.style.background = `linear-gradient(135deg, ${METALS[key].join(',')})`; else b.textContent = '⊘';
      b.onclick = () => {
        if (forText) { textPaint = value; host.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
        const paintIt = i => i.pts ? { ...i, color: value || $('ink').value } : { ...i, tint: value || null };
        commit(() => { doc.items = doc.items.map((i, k) => sel < 0 || k === sel ? paintIt(i) : i); });
        strokeInk = value || $('ink').value;
      };
      return b;
    }));
  }
}

// ---------- motif library ----------
let found = [], shown = 0, cat = -1;
function moreMotifs() {
  const next = found.slice(shown, shown + (matchMedia('(max-width:600px)').matches ? 30 : 60)); shown += next.length;
  $('libgrid').append(...next.map(i => { const m = document.createElement('img'); m.src = motifSrc(i); m.alt = ''; m.width = m.height = 44; m.loading = 'lazy'; const b = button(MOTIFS[i][0], m, () => add(motifSrc(i))); if (lang !== 'en') { b.title = ''; b.setAttribute('aria-label', t(lang, 'library') + ' ' + (i + 1)); } b.dataset.lib = i; return b; }));
  $('moremotifs').hidden = shown >= found.length;
}
function runSearch() {
  found = search($('libq').value, cat, lang); shown = 0; $('libgrid').replaceChildren(); $('libcount').textContent = found.length; moreMotifs();
}
function buildLibrary() {
  $('cats').replaceChildren(...['all', ...CATS].map((c, k) => {
    const b = document.createElement('button'); b.textContent = t(lang, 'cat_' + c); b.setAttribute('aria-pressed', cat === k - 1);
    b.onclick = () => { cat = k - 1; $('cats').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); runSearch(); };
    return b;
  }));
  $('libq').placeholder = t(lang, 'search'); runSearch();
}
$('libq').oninput = runSearch;
$('moremotifs').onclick = moreMotifs;

// ---------- ready templates ----------
let tplShown = 0;
async function moreTemplates() {
  const from = tplShown; tplShown = Math.min(TEMPLATE_COUNT, tplShown + 12);
  $('moretpl').hidden = tplShown >= TEMPLATE_COUNT;
  for (let i = from; i < tplShown; i++) {
    const design = template(i), holder = document.createElement('span');
    const b = button(`${t(lang, 'starters')} ${i + 7}`, holder, () => pick(template(i))); b.dataset.template = i; $('templates').append(b);
    Promise.all(design.items.map(x => image(x.src).decode().catch(() => {}))).then(() => holder.replaceWith(thumb(design, 160)));
  }
}
$('moretpl').onclick = moreTemplates;

// ---------- colour tools ----------
let shownPals = 48;
$('hue').onchange = e => { const deg = +e.target.value; e.target.value = 0; if (deg) commit(() => { doc = hueShift(doc, deg); }); };
$('lucky').onclick = () => commit(() => { doc = applyPalette(doc, randomPalette()); });
$('photopal').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const bmp = await createImageBitmap(f), cv = document.createElement('canvas'); cv.width = cv.height = 80;
    const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(bmp, 0, 0, 80, 80);
    const pal = paletteFrom(c.getImageData(0, 0, 80, 80).data);
    if (pal) commit(() => { doc = applyPalette(doc, pal); });
  } catch { say('badimage'); }
};

$('ink').oninput = $('ink2').oninput = e => { $('ink').value = $('ink2').value = e.target.value; };
$('knock').onclick = async () => {
  const it = doc.items[sel];
  if (!it?.src) return;
  const img = image(it.src); await img.decode().catch(() => {});
  const k = Math.min(1, 3600 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
  cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, cv.width, cv.height);
  const data = c.getImageData(0, 0, cv.width, cv.height), d = data.data;
  for (let i = 0; i < d.length; i += 4) { const low = Math.min(d[i], d[i + 1], d[i + 2]); if (low > 225) d[i + 3] = Math.min(d[i + 3], (245 - low) * 12.75); }
  c.putImageData(data, 0, 0);
  const src = cv.toDataURL('image/png');
  await image(src).decode();
  commit(() => { it.src = src; });
};
const PRESETS = { paper: [3600, 300], fabric: [3600, 150], wallroll: [3600, 150], web: [2048, 72] };
$('preset').onchange = e => { const p = PRESETS[e.target.value]; if (p) { $('size').value = p[0]; $('dpi').value = p[1]; } sync(); };
$('sheetpng').onclick = () => once(async () => { await ready(); download(await pngBlob(sheetCanvas(+$('size').value, +$('across').value)), fileName('png').replace('.png', '-sheet.png')); });
$('pack').onclick = () => once(async () => download(new Blob([await packBytes()], { type: 'application/zip' }), fileName('zip')));

function addFiles(files) {
  for (const f of files) {
    const r = new FileReader();
    r.onload = async () => {
      // Large photos are reduced once, so saving and undo stay light.
      const img = new Image(); img.src = r.result;
      try { await img.decode(); } catch { return say('badimage'); }
      const long = Math.max(img.naturalWidth, img.naturalHeight);
      if (f.type === 'image/svg+xml') return add(r.result);
      // Only formats a saved project accepts are kept as they are; others (BMP, AVIF…) become PNG.
      if (long <= 3600 && /^data:image\/(png|jpeg|webp|gif)[;,]/.test(r.result)) return add(r.result);
      const c = document.createElement('canvas'), k = Math.min(1, 3600 / long);
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const url = f.type === 'image/jpeg' ? c.toDataURL('image/jpeg', 0.95) : c.toDataURL('image/png');
      if (/^data:image\/(png|jpeg)/.test(url)) add(url); else say('badimage');
    };
    r.readAsDataURL(f);
  }
}
$('file').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
// Print sharpness = the pixels a picture or text really has / the pixels it covers in the export (its effective resolution).
const iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
function pixels() {
  const [pw] = tileSize(doc.repeat, +$('size').value), perUnit = pw / REPEATS[doc.repeat].w;
  return doc.items.flatMap(it => {
    if (!it.src) return [];
    const img = image(it.src);
    if (!img.naturalWidth) { img.decode().then(() => { if (tab === 'export') preflight(); }, () => {}); return []; }
    const vector = it.src.startsWith('data:image/svg');
    const have = vector ? (it.tint ? EXPORT : Infinity) : Math.max(img.naturalWidth, img.naturalHeight);
    return [{ it, have, need: it.size * perUnit, perUnit }];
  });
}
const sharpness = () => Math.floor(Math.min(100, ...pixels().map(p => p.have / p.need * 100)));
$('fixsharp').onclick = () => commit(() => { for (const p of pixels()) if (p.need > p.have) p.it.size = Math.floor(p.have / p.perUnit); });
const LICENCES = ['other', 'material-design-icons', 'fonts', 'unicode'];
$('lic').ontoggle = async () => {
  if (!$('lic').open || $('lictext').textContent) return;
  const parts = await Promise.all(LICENCES.map(n => fetch(`licenses/${n}.txt`).then(r => r.ok ? r.text() : '').catch(() => '')));
  $('lictext').textContent = parts.join('\n\n');
};
const setMode = m => { mode = m; $('m-move').setAttribute('aria-pressed', m === 'move'); $('m-brush').setAttribute('aria-pressed', m === 'brush'); };
$('m-move').onclick = () => setMode('move');
$('m-brush').onclick = () => setMode('brush');
$('bigger').onclick = () => change(i => i.size = Math.min(2 * T, i.size * 1.15));
$('smaller').onclick = () => change(i => i.size = Math.max(30, i.size / 1.15));
$('rotate').onclick = () => change(i => i.rot += Math.PI / 12);
$('flip').onclick = () => change(i => i.flip = !i.flip);
$('recolor').onclick = () => change(i => i.pts ? i.color = $('ink').value : i.tint = $('ink').value);
$('original').onclick = () => change(i => { if (!i.pts) i.tint = null; });
$('copy').onclick = () => {
  const i = doc.items[sel];
  if (i && room() && pointCount(doc.items) + (i.pts?.length || 0) <= MAX_POINTS) change(() => { doc.items.push({ ...i, id: uid(), ...place(doc.repeat, { x: i.x + 130, y: i.y + 130, rot: i.rot, flip: i.flip }) }); sel = doc.items.length - 1; });
};
$('front').onclick = () => change(() => { doc.items.push(...doc.items.splice(sel, 1)); sel = doc.items.length - 1; });
$('back').onclick = () => change(() => { doc.items.unshift(...doc.items.splice(sel, 1)); sel = 0; });
$('del').onclick = () => change(() => { doc.items.splice(sel, 1); sel = -1; });
$('undo').onclick = () => travel(past, future);
$('redo').onclick = () => travel(future, past);
$('auto').onclick = () => {
  // One of each different motif already on the tile; strokes stay where they are.
  const motifs = [...new Map(doc.items.filter(i => i.src).map(i => [(i.tint || '') + i.src, i])).values()];
  if (!motifs.length) return;
  const count = Math.min(100, Math.max(2, Math.round(+$('count').value) || 12));
  const lines = doc.items.filter(i => i.pts);
  if (lines.length + count > MAX_ITEMS) return say('limit');
  commit(() => { doc.items = [...lines, ...scatter(motifs, count, seed++).map(m => ({ ...m, id: uid() }))]; sel = -1; });
};
$('repeat').onchange = e => commit(() => doc.repeat = e.target.value);
$('bg').onchange = e => commit(() => doc.bg = e.target.value);
$('clear').onchange = e => commit(() => doc.clear = e.target.checked);
$('zoom').onchange = draw;
$('size').onchange = $('dpi').onchange = () => { $('preset').value = 'custom'; sync(); };
$('savecw').onclick = () => { if (doc.colorways.length < 12) commit(() => doc.colorways = [...doc.colorways, { bg: doc.bg, colors: colorsOf(doc.items) }]); };
$('png').onclick = () => once(async () => download(await pngBlob(await exportCanvas(+$('size').value)), fileName('png')));
$('svg').onclick = () => once(async () => download(new Blob([await svgText()], { type: 'image/svg+xml' }), fileName('svg')));
$('print').onclick = () => once(async () => {
  const sheet = document.createElement('canvas'); sheet.width = 2400; sheet.height = 3000;
  await ready();
  const c = sheet.getContext('2d'), k = 2400 / (3 * T);
  c.setTransform(k, 0, 0, k, 0, 0); sharp(() => paint(c, 3 * T, 3000 / k));
  $('sheet').src = sheet.toDataURL('image/png'); await $('sheet').decode(); window.print();
});

// ---------- projects ----------
document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { if (b.dataset.open === 'dlg-projects') listProjects(); $(b.dataset.open).showModal(); });
$('pname').onchange = e => { doc.name = e.target.value.slice(0, 60); autosave(); };
$('psave').onclick = async () => {
  const name = $('pname').value.trim().slice(0, 60) || new Date().toISOString().slice(0, 16).replace('T', ' ');
  try { if (name !== savedName && await store('readonly', s => s.count('n:' + name)) && !confirm(t(lang, 'overwrite') + '\n' + name)) return; } catch { return say('full'); }
  doc.name = name; setSaved(name);
  sync(); autosave();
  try { await store('readwrite', s => s.put(clone(doc), 'n:' + doc.name)); listProjects(); } catch { say('full'); }
};
$('pnew').onclick = async () => { if (doc.items.length && !confirm(t(lang, 'replace'))) return; try { await keep(); } catch { return say('full'); } load(empty()); $('dlg-projects').close(); };
// The backup holds the design on screen and every project in My projects, so a new device gets all of it.
async function backupText() {
  const keys = (await store('readonly', s => s.getAllKeys())).filter(k => k.startsWith('n:')), projects = [];
  for (const k of keys) projects.push({ ...await store('readonly', s => s.get(k)), name: k.slice(2) });
  return JSON.stringify({ ...doc, projects });
}
$('backup').onclick = () => once(async () => download(new Blob([await backupText()], { type: 'application/json' }), fileName('json')));
$('restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text()), p = cleanProject(data);
    // a broken project inside a backup is skipped; none ever replaces a different project of the same name
    const others = (Array.isArray(data.projects) ? data.projects.slice(0, 500) : []).flatMap(d => { try { return [cleanProject(d)]; } catch { return []; } });
    try { await keep(); for (const d of others) await keep(d); } catch { return say('full'); }
    load(p); say();
  }
  catch (err) { say(err.message === 'too big' ? 'limit' : 'badfile'); }
  $('dlg-projects').close();
};

// ---------- home, new project, update ----------
const VERSION = '3.4.3';
// The current design is kept under My projects before a new one starts, so nothing is lost.
const stamp = () => new Date().toLocaleString('sv').slice(0, 19);
// Before the design on screen is replaced: make sure it is in My projects, never on top of a different one.
let untouched = '';
const look = d => JSON.stringify([d.repeat, d.bg, d.items.map(({ id, ...rest }) => rest)]);
async function keep(design = doc) {
  if (!design.items.length || look(design) === untouched) return;
  const copy = clone(design), base = copy.name || stamp(), same = d => JSON.stringify({ ...cleanProject(d), name: '' }) === JSON.stringify({ ...cleanProject(clone(copy)), name: '' });
  let name = base;
  for (let k = 2; design !== doc || name !== savedName || copy.name !== savedName; k++) {
    const old = await store('readonly', s => s.get('n:' + name));
    if (!old) break;
    if (same(old)) return;
    name = base + ' ' + k;
  }
  await store('readwrite', s => s.put({ ...copy, name }, 'n:' + name));
}
async function freshProject(wanted = '') {
  let name = '';
  try {
    await keep();
    const base = wanted.trim().slice(0, 56) || stamp();
    name = base;
    for (let k = 2; await store('readonly', s => s.count('n:' + name)); k++) name = base + ' ' + k;
  } catch { say('full'); return false; }
  load({ ...empty(), name }); setSaved(name); autosave(); $('dlg-home').close(); $('dlg-new').close(); showView('design'); showTab('add');
  return true;
}
function askNew() { $('dlg-home').close(); $('newname').value = ''; $('dlg-new').showModal(); }
$('n-blank').onclick = () => freshProject($('newname').value);
$('n-file').onchange = async e => { const files = [...e.target.files]; if (!files.length) return; if (await freshProject($('newname').value)) addFiles(files); e.target.value = ''; };
function openHome() {
  $('h-starters').replaceChildren(...(off.templates ? [] : STARTERS.map((_, i) => button(`${t(lang, 'starters')} ${i + 1}`, thumb(starter(i), 160), async () => { if (await freshProject()) pick(starter(i)); }))));
  $('version').textContent = 'v' + VERSION;
  $('dlg-home').showModal();
}
$('home').onclick = openHome;
$('new').onclick = $('h-new').onclick = askNew;
$('h-continue').onclick = () => $('dlg-home').close();
$('h-projects').onclick = () => { $('dlg-home').close(); listProjects(); $('dlg-projects').showModal(); };
$('update').onclick = async () => {
  const reg = location.protocol.startsWith('http') && 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
  if (!reg) return notice('fileupdate');
  notice('updating');
  try {
    await reg.update();
    const next = reg.installing || reg.waiting;
    if (!next) {
      const sw = await (await fetch('sw.js', { cache: 'no-store' })).text();
      return sw.includes(`'pattern-studio-${VERSION}'`) ? notice('latest', ' (v' + VERSION + ')') : location.reload();
    }
    const done = () => { if (next.state === 'activated') location.reload(); };
    next.addEventListener('statechange', done); done();
  } catch { notice('noupdate'); }
};
let noticeTimer;
function notice(key, extra = '') {
  const n = $('notice'); n.textContent = t(lang, key) + extra; n.hidden = false;
  clearTimeout(noticeTimer); noticeTimer = setTimeout(() => n.hidden = true, 5000);
}

// ---------- language and features ----------
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(lang, e.dataset.t));
  document.querySelectorAll('[data-a]').forEach(e => e.setAttribute('aria-label', t(lang, e.dataset.a)));
  for (const o of $('repeat').options) o.textContent = t(lang, o.value);
  buildMetals(); buildLibrary(); buildFonts();
  for (const id of ['undo', 'redo']) { $(id).setAttribute('aria-label', t(lang, id)); $(id).title = t(lang, id); }
  $('notice').hidden = true; say(); sync(); buildGalleries();
}
function applyFeatures() {
  document.querySelectorAll('[data-f]').forEach(e => e.hidden = !!off[e.dataset.f]);
  if (off.brush) setMode('move');
  if (off.mockups && view === 'product') showView('design');
}
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch { return null; } };
$('lang').append(...LANGS.map(([v, n]) => new Option(n, v)));
$('lang').onchange = e => { lang = e.target.value; pref('ps-lang', lang); applyLang(); renderFeatures(); };
function renderFeatures() {
  $('features').replaceChildren(...FEATURES.map(f => {
    const l = document.createElement('label'), c = document.createElement('input'), s = document.createElement('span');
    l.className = 'check'; c.type = 'checkbox'; c.checked = !off[f]; c.dataset.feature = f; s.textContent = t(lang, FEATURE_LABEL[f]);
    c.onchange = () => { off[f] = !c.checked; pref('ps-off', JSON.stringify(off)); applyFeatures(); };
    l.append(c, s); return l;
  }));
}

async function start() {
  const saved = pref('ps-lang'), nav = navigator.language.slice(0, 2);
  lang = LANGS.some(l => l[0] === saved) ? saved : LANGS.some(l => l[0] === nav) ? nav : 'en';
  try { off = JSON.parse(pref('ps-off')) || {}; } catch { off = {}; }
  $('lang').value = lang;
  let last = null;
  try { last = await store('readonly', s => s.get('current')); } catch { /* private mode: start fresh */ }
  if (last) { try { doc = cleanProject(last); savedName = doc.name && pref('ps-saved') === doc.name ? doc.name : ''; } catch { doc = empty(); } }
  else doc = starter(0);
  applyFeatures(); applyLang(); renderFeatures();
  new IntersectionObserver((seen, watch) => { if (seen[0].isIntersecting) { watch.disconnect(); if (!tplShown) moreTemplates(); } }).observe($('moretpl'));
  await ready(); drawNow();
  document.body.dataset.ready = '1';
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
}
// Read-only hooks for the automated seam check.
window.__studio = { cacheMB: () => Math.round(cached / 1e6), get doc() { return doc; }, exportCanvas, paint: (c, w, h) => sharp(() => paint(c, w, h)), screenPaint: paint, svgText, setRepeat: r => { doc.repeat = r; sync(); drawNow(); }, strings: S, showTab, showView, packBytes };
start();

// Telefonda geri/ileri üst kenardan alınır, tuvalin hemen üstüne konur.
const phone = matchMedia('(max-width:600px)');
const placeHist = () => {
  const u = document.getElementById('undo'), r = document.getElementById('redo');
  if (phone.matches) document.getElementById('hist').append(u, r);
  else document.querySelector('header .grow').after(u, r);
};
phone.addEventListener('change', placeHist); placeHist();
