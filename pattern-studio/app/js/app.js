import { T, REPEATS, instances, tileSize, wrap, scatter, setDpi, cleanProject, colorsOf, applyColorway } from './core.js';
import { LANGS, S, t } from './i18n.js';

const $ = id => document.getElementById(id);
const FEATURES = ['brush', 'auto', 'colorways', 'svg', 'print'];
const FEATURE_LABEL = { brush: 'brush', auto: 'auto', colorways: 'colorways', svg: 'svg', print: 'print' };

const svgSrc = s => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="-100 -100 200 200">' + s + '</svg>');
const SAMPLES = [
  svgSrc([0, 60, 120, 180, 240, 300].map(a => `<ellipse cy="-48" rx="26" ry="46" fill="#c8506a" transform="rotate(${a})"/>`).join('') + '<circle r="24" fill="#e8b94a"/>'),
  svgSrc('<path d="M0-95C60-50 60 40 0 95C-60 40-60-50 0-95Z" fill="#4f8a5b"/><path d="M0-80V80" stroke="#dcebd9" stroke-width="5"/>'),
  svgSrc('<path d="M0-90L21-29L86-28L34 11L53 73L0 36L-53 73L-34 11L-86-28L-21-29Z" fill="#33518c"/>')
];

const empty = () => ({ name: '', repeat: 'straight', bg: '#f6f1e7', clear: false, items: [], colorways: [] });
let doc = empty(), sel = -1, past = [], future = [], mode = 'move', drag = null, seed = 1;
let lang = 'en', off = {};

// ---------- images ----------
const images = new Map(), tinted = new Map();
function image(src) {
  let i = images.get(src);
  if (!i) { i = new Image(); i.onload = () => draw(); i.src = src; images.set(src, i); }
  return i;
}
function source(it) {
  const img = image(it.src);
  if (!img.complete || !img.naturalWidth) return null;
  if (!it.tint) return img;
  const key = it.tint + it.src;
  let c = tinted.get(key);
  if (!c) {
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-in'; x.fillStyle = it.tint; x.fillRect(0, 0, c.width, c.height);
    tinted.set(key, c);
  }
  return c;
}
function box(img, size) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = size / Math.max(w, h);
  return [w * k, h * k];
}
const reach = it => it.pts ? it.size / 2 + it.width : it.size * 0.75;
const scaleOf = it => it.pts ? it.size / it.base : 1;

// ---------- painting ----------
function paintItem(c, it, at) {
  c.save(); c.translate(at.x, at.y); c.scale(at.sx, at.sy); c.rotate(it.rot); c.scale(it.flip ? -1 : 1, 1);
  if (it.pts) {
    const k = scaleOf(it);
    c.scale(k, k); c.strokeStyle = c.fillStyle = it.color; c.lineWidth = it.width; c.lineCap = c.lineJoin = 'round';
    c.beginPath();
    if (it.pts.length === 1) { c.arc(it.pts[0][0], it.pts[0][1], it.width / 2, 0, 7); c.fill(); }
    else { it.pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke(); }
  } else {
    const src = source(it);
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
  paint(e, T, T);
  const it = doc.items[sel];
  if (it) { e.strokeStyle = '#d8b45a'; e.lineWidth = 5; e.setLineDash([14, 9]); e.strokeRect(it.x - it.size / 2, it.y - it.size / 2, it.size, it.size); e.setLineDash([]); }
  const p = $('preview').getContext('2d'), n = +$('zoom').value;
  p.setTransform(1 / n, 0, 0, 1 / n, 0, 0); paint(p, T * n, T * n); p.setTransform(1, 0, 0, 1, 0, 0);
}

// ---------- state ----------
const clone = d => ({ ...d, items: d.items.map(i => ({ ...i })), colorways: [...d.colorways] });
function snap() { past.push(clone(doc)); if (past.length > 60) past.shift(); future = []; }
function sync() {
  $('repeat').value = doc.repeat; $('bg').value = doc.bg; $('clear').checked = doc.clear; $('pname').value = doc.name;
  document.querySelectorAll('[data-sel]').forEach(b => b.disabled = !doc.items[sel]);
  $('undo').disabled = !past.length; $('redo').disabled = !future.length;
  $('ways').replaceChildren(...doc.colorways.map((way, i) => {
    const b = document.createElement('button'); b.className = 'way'; b.textContent = i + 1;
    b.setAttribute('aria-label', t(lang, 'colorways') + ' ' + (i + 1));
    b.style.background = way.bg; // CSSOM assignment is allowed by the CSP
    b.onclick = () => commit(() => { doc.bg = way.bg; doc.items = applyColorway(doc.items, way); });
    return b;
  }));
  const [w, h] = tileSize(doc.repeat, +$('size').value), dpi = +$('dpi').value;
  $('inches').textContent = `${(w / dpi).toFixed(1)} × ${(h / dpi).toFixed(1)} in (${(w / dpi * 2.54).toFixed(1)} × ${(h / dpi * 2.54).toFixed(1)} cm) · ${w} × ${h} px`;
}
function commit(fn) { snap(); fn(); sync(); draw(); autosave(); }
function change(fn) { if (doc.items[sel]) commit(() => fn(doc.items[sel])); }
function load(next) { commit(() => { doc = next; sel = -1; }); }
function travel(from, to) { if (!from.length) return; to.push(clone(doc)); doc = from.pop(); sel = -1; sync(); draw(); autosave(); }
const say = key => $('msg').textContent = key ? t(lang, key) : '';

// ---------- storage ----------
const db = new Promise((ok, no) => {
  const r = indexedDB.open('unverco-pattern', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('p');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, fn) {
  const tx = (await db).transaction('p', mode), req = fn(tx.objectStore('p'));
  return new Promise((ok, no) => { tx.oncomplete = () => ok(req.result); tx.onerror = tx.onabort = () => no(tx.error); });
}
let timer = 0;
function autosave() {
  clearTimeout(timer);
  timer = setTimeout(() => store('readwrite', s => s.put(clone(doc), 'current')).catch(() => say('full')), 250);
}
async function listProjects() {
  const keys = (await store('readonly', s => s.getAllKeys())).filter(k => k.startsWith('n:'));
  $('plist').replaceChildren(...keys.map(k => {
    const li = document.createElement('li'), name = document.createElement('span'), open = document.createElement('button'), del = document.createElement('button');
    name.textContent = k.slice(2); open.textContent = t(lang, 'open'); del.textContent = t(lang, 'del');
    open.onclick = async () => { load(cleanProject(await store('readonly', s => s.get(k)))); $('dlg-projects').close(); };
    del.onclick = async () => { if (confirm(t(lang, 'del') + ': ' + k.slice(2))) { await store('readwrite', s => s.delete(k)); listProjects(); } };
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
  const { w } = REPEATS[doc.repeat], [pw, ph] = tileSize(doc.repeat, long);
  const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
  const c = cv.getContext('2d');
  if (!c) throw new Error('canvas');
  c.setTransform(pw / w, 0, 0, pw / w, 0, 0); paint(c, w, REPEATS[doc.repeat].h);
  return cv;
}
async function pngBlob() {
  const cv = await exportCanvas(+$('size').value);
  const blob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('canvas');
  return new Blob([setDpi(new Uint8Array(await blob.arrayBuffer()), +$('dpi').value)], { type: 'image/png' });
}
export async function svgText() {
  await ready();
  const { w, h } = REPEATS[doc.repeat], [pw, ph] = tileSize(doc.repeat, +$('size').value), dpi = +$('dpi').value;
  const defs = new Map(), n = v => +v.toFixed(3);
  let body = doc.clear ? '' : `<rect width="${w}" height="${h}" fill="${doc.bg}"/>`;
  for (const it of doc.items) {
    let inner;
    if (it.pts) {
      const pts = it.pts.length === 1 ? [it.pts[0], it.pts[0]] : it.pts;
      inner = `<polyline transform="scale(${n(scaleOf(it))})" points="${pts.map(p => n(p[0]) + ',' + n(p[1])).join(' ')}" fill="none" stroke="${it.color}" stroke-width="${it.width}" stroke-linecap="round" stroke-linejoin="round"/>`;
    } else {
      const src = source(it);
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
      body += `<g transform="translate(${n(at.x)} ${n(at.y)}) scale(${at.sx} ${at.sy}) rotate(${n(it.rot * 180 / Math.PI)}) scale(${it.flip ? -1 : 1} 1)">${inner}</g>`;
  }
  const esc = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const d = [...defs.values()].map(x => `<image id="${x.id}" x="${n(-x.w / 2)}" y="${n(-x.h / 2)}" width="${n(x.w)}" height="${n(x.h)}" href="${esc(x.href)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(pw / dpi)}in" height="${n(ph / dpi)}in" viewBox="0 0 ${w} ${h}" overflow="hidden"><defs>${d}</defs>${body}</svg>`;
}
let busy = false;
async function once(fn) {
  if (busy) return;
  busy = true; say();
  try { await fn(); } catch { say('toobig'); } finally { busy = false; }
}

// ---------- editing ----------
function add(src) {
  commit(() => {
    const n = doc.items.length;
    doc.items.push({ src, tint: null, x: wrap(T / 2 + (n % 5) * 130), y: wrap(T / 2 + (n % 7) * 90), size: 240, rot: 0, flip: false });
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
  return { pts: pts.map(p => [p[0] - cx, p[1] - cy]), x: cx, y: cy, size, base: size, width: +$('width').value, color: $('ink').value, rot: 0, flip: false };
}
$('edit').onpointerdown = e => {
  if (!e.isPrimary) return;
  const [x, y] = pos(e);
  $('edit').setPointerCapture(e.pointerId);
  if (mode === 'brush') {
    snap(); drag = { pts: [[x, y]] }; doc.items.push(finishStroke(drag.pts)); sel = -1;
  } else {
    const h = hit(x, y); sel = h ? h.k : -1;
    if (h) { const it = doc.items[sel]; drag = { x, y, ix: it.x, iy: it.y, sx: h.at.sx, sy: h.at.sy, moved: false }; }
  }
  sync(); draw();
};
$('edit').onpointermove = e => {
  if (!drag || !e.isPrimary) return;
  const [x, y] = pos(e);
  if (drag.pts) {
    const l = drag.pts[drag.pts.length - 1];
    if (Math.hypot(x - l[0], y - l[1]) < 3 || drag.pts.length >= 4000) return;
    drag.pts.push([x, y]); doc.items[doc.items.length - 1] = finishStroke(drag.pts);
  } else {
    if (!drag.moved) { if (Math.hypot(x - drag.x, y - drag.y) < 4) return; snap(); drag.moved = true; }
    const it = doc.items[sel];
    it.x = wrap(drag.ix + (x - drag.x) * drag.sx); it.y = wrap(drag.iy + (y - drag.y) * drag.sy);
  }
  draw();
};
$('edit').onpointerup = $('edit').onpointercancel = () => { if (drag) { drag = null; sync(); autosave(); } };

document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => add(SAMPLES[+b.dataset.add]));
$('file').onchange = e => {
  for (const f of e.target.files) {
    const r = new FileReader();
    r.onload = async () => {
      // Large photos are reduced once, so saving and undo stay light.
      const img = new Image(); img.src = r.result;
      try { await img.decode(); } catch { return; }
      const long = Math.max(img.naturalWidth, img.naturalHeight);
      if (long <= 2000 || f.type === 'image/svg+xml') return add(r.result);
      const c = document.createElement('canvas'), k = 2000 / long;
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); add(c.toDataURL('image/png'));
    };
    r.readAsDataURL(f);
  }
  e.target.value = '';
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
$('copy').onclick = () => change(i => { doc.items.push({ ...i, x: wrap(i.x + 130), y: wrap(i.y + 130) }); sel = doc.items.length - 1; });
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
  commit(() => { doc.items = [...doc.items.filter(i => i.pts), ...scatter(motifs, count, seed++)]; sel = -1; });
};
$('repeat').onchange = e => commit(() => doc.repeat = e.target.value);
$('bg').onchange = e => commit(() => doc.bg = e.target.value);
$('clear').onchange = e => commit(() => doc.clear = e.target.checked);
$('zoom').onchange = draw;
$('size').onchange = $('dpi').onchange = sync;
$('savecw').onclick = () => { if (doc.colorways.length < 12) commit(() => doc.colorways = [...doc.colorways, { bg: doc.bg, colors: colorsOf(doc.items) }]); };
$('png').onclick = () => once(async () => download(await pngBlob(), fileName('png')));
$('svg').onclick = () => once(async () => download(new Blob([await svgText()], { type: 'image/svg+xml' }), fileName('svg')));
$('print').onclick = () => once(async () => {
  const sheet = document.createElement('canvas'); sheet.width = 2400; sheet.height = 3000;
  await ready();
  const c = sheet.getContext('2d'), k = 2400 / (3 * T);
  c.setTransform(k, 0, 0, k, 0, 0); paint(c, 3 * T, 3000 / k);
  $('sheet').src = sheet.toDataURL('image/png'); await $('sheet').decode(); window.print();
});

// ---------- projects ----------
document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => { if (b.dataset.open === 'dlg-projects') listProjects(); $(b.dataset.open).showModal(); });
$('pname').onchange = e => commit(() => doc.name = e.target.value.slice(0, 60));
$('psave').onclick = async () => {
  doc.name = $('pname').value.trim().slice(0, 60) || new Date().toISOString().slice(0, 16).replace('T', ' ');
  sync(); autosave();
  try { await store('readwrite', s => s.put(clone(doc), 'n:' + doc.name)); listProjects(); } catch { say('full'); }
};
$('pnew').onclick = () => { if (!doc.items.length || confirm(t(lang, 'replace'))) { load(empty()); $('dlg-projects').close(); } };
$('backup').onclick = () => download(new Blob([JSON.stringify(doc)], { type: 'application/json' }), fileName('json'));
$('restore').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { const p = cleanProject(JSON.parse(await f.text())); load(p); say(); }
  catch { say('badfile'); }
  $('dlg-projects').close();
};

// ---------- language and features ----------
function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(lang, e.dataset.t));
  document.querySelectorAll('[data-a]').forEach(e => e.setAttribute('aria-label', t(lang, e.dataset.a)));
  say(); sync();
}
function applyFeatures() {
  document.querySelectorAll('[data-f]').forEach(e => e.hidden = !!off[e.dataset.f]);
  if (off.brush) setMode('move');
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
  if (last) { try { doc = cleanProject(last); } catch { doc = empty(); } }
  else doc.items = [
    { src: SAMPLES[0], tint: null, x: 450, y: 450, size: 260, rot: 0, flip: false },
    { src: SAMPLES[1], tint: null, x: 40, y: 40, size: 240, rot: 0.7, flip: false },
    { src: SAMPLES[2], tint: null, x: 880, y: 450, size: 150, rot: 0, flip: false }];
  applyFeatures(); applyLang(); renderFeatures();
  await ready(); drawNow();
  document.body.dataset.ready = '1';
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js');
}
// Read-only hooks for the automated seam check.
window.__studio = { get doc() { return doc; }, exportCanvas, paint, svgText, setRepeat: r => { doc.repeat = r; sync(); drawNow(); }, strings: S };
start();
