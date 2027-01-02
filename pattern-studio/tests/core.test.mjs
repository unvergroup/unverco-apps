import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { T, REPEATS, instances, tileSize, scatter, crc32, setDpi, cleanProject, colorsOf, applyColorway, place, MAX_ITEMS } from '../app/js/core.js';
import { S, LANGS } from '../app/js/i18n.js';

test('every repeat is periodic: shifting by one tile gives the same copies', () => {
  for (const [type, { w, h }] of Object.entries(REPEATS)) {
    const key = list => list.map(a => `${a.x.toFixed(3)},${a.y.toFixed(3)},${a.sx},${a.sy}`);
    const big = instances(type, 137, 611, 100, 3 * w, 3 * h);
    const here = key(big.filter(a => a.x >= 0 && a.x < w && a.y >= 0 && a.y < h)).sort();
    const next = key(big.filter(a => a.x >= w && a.x < 2 * w && a.y >= h && a.y < 2 * h).map(a => ({ ...a, x: a.x - w, y: a.y - h }))).sort();
    assert.ok(here.length >= 1, type);
    assert.deepEqual(next, here, type);
  }
});
test('tile pixel sizes are whole numbers with the right shape', () => {
  assert.deepEqual(tileSize('straight', 3600), [3600, 3600]);
  assert.deepEqual(tileSize('halfdrop', 3600), [3600, 1800]);
  assert.deepEqual(tileSize('brick', 3600), [1800, 3600]);
  assert.deepEqual(tileSize('mirror', 4096), [4096, 4096]);
});
test('auto arrange keeps the count and stays on the tile', () => {
  const out = scatter([{ src: 'a', size: 400, rot: 0 }, { src: 'b', size: 50, rot: 0 }], 12, 7);
  assert.equal(out.length, 12);
  assert.ok(out.every(i => i.x >= 0 && i.x < T && i.y >= 0 && i.y < T && i.size <= 400));
  assert.deepEqual(out, scatter([{ src: 'a', size: 400, rot: 0 }, { src: 'b', size: 50, rot: 0 }], 12, 7));
});
test('DPI is written once with a valid checksum', () => {
  const chunk = (name, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(name, 4); data.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.alloc(13)), chunk('pHYs', Buffer.alloc(9)), chunk('IEND', Buffer.alloc(0))]);
  const out = Buffer.from(setDpi(new Uint8Array(png), 300));
  assert.equal(out.toString('latin1').split('pHYs').length - 1, 1);
  const at = out.indexOf('pHYs');
  assert.equal(out.readUInt32BE(at + 4), 11811);
  assert.equal(out.readUInt32BE(at + 13), zlib.crc32(out.subarray(at, at + 13)));
  assert.equal(crc32(Buffer.from('IEND')), 0xae426082);
});
test('imported files are cleaned', () => {
  assert.throws(() => cleanProject({}));
  const p = cleanProject({ repeat: '__proto__', bg: 'red;x', items: [{ src: 'https://example.com/x.png' }, { src: 'javascript:alert(1)' }, { src: 'data:image/png;base64,AA', tint: '"><script>', x: 1e99 }, { pts: [[1, 2], ['a']], color: 'url(x)' }] });
  assert.equal(p.repeat, 'straight'); assert.equal(p.bg, '#f6f1e7'); assert.equal(p.items.length, 2);
  assert.equal(p.items[0].tint, null); assert.equal(p.items[0].x, 4 * T); assert.equal(p.items[1].color, '#333333');
});
test('a colorway restores colors', () => {
  const items = [{ id: 'a1', src: 'a', tint: '#112233' }, { id: 'b2', pts: [[0, 0]], color: '#445566' }];
  const way = { colors: colorsOf(items) };
  assert.deepEqual(applyColorway([{ id: 'a1', src: 'a', tint: null }, { id: 'b2', pts: [[0, 0]], color: '#000000' }], way), items);
  // order does not matter, and a motif added later keeps its own color
  const later = applyColorway([{ id: 'c3', src: 'z', tint: '#ffffff' }, { id: 'a1', src: 'a', tint: null }], way);
  assert.equal(later[0].tint, '#ffffff'); assert.equal(later[1].tint, '#112233');
});
test('every text exists in all six languages', () => {
  for (const [k, row] of Object.entries(S)) assert.ok(row.length === LANGS.length && row.every(Boolean), k);
});
test('moving an item into the first tile leaves the endless pattern unchanged', () => {
  // The drawn result of one copy is the 2×2 matrix of scale(sx,sy)·rotate·flip plus its centre.
  const drawn = (type, it) => instances(type, it.x, it.y, 100, 4 * T, 4 * T).filter(a => a.x > T && a.x < 3 * T && a.y > T && a.y < 3 * T).map(a => {
    const c = Math.cos(it.rot), s = Math.sin(it.rot), f = it.flip ? -1 : 1;
    return [a.x, a.y, a.sx * c * f, -a.sx * s, a.sy * s * f, a.sy * c].map(v => (Math.round(v * 100) / 100 + 0).toFixed(2)).join();
  }).sort();
  for (const type of Object.keys(REPEATS)) for (const [x, y] of [[-30, 400], [930, 400], [400, -30], [400, 930], [1000, 1900], [2500, -700]]) {
    const it = { x, y, rot: 0.4, flip: false }, moved = place(type, it);
    assert.ok(moved.x >= 0 && moved.x <= T && moved.y >= 0 && moved.y <= T, type);
    assert.deepEqual(drawn(type, moved), drawn(type, it), `${type} ${x},${y}`);
  }
});
test('a design above the limit is refused, never trimmed', () => {
  const items = n => Array.from({ length: n }, () => ({ pts: [[0, 0]] }));
  assert.equal(cleanProject({ items: items(MAX_ITEMS) }).items.length, MAX_ITEMS);
  assert.throws(() => cleanProject({ items: items(MAX_ITEMS + 1) }), /too big/);
});
test('every repeat fills its period exactly once', () => {
  for (const [type, R] of Object.entries(REPEATS)) {
    assert.equal(R.cells.length * T * T, R.w * R.h, type);
    for (let i = 0; i < 400; i++) {
      const x = (i * 131.7) % (R.w - 1) + 0.13, y = (i * 77.3) % (R.h - 1) + 0.29;
      const hits = instances(type, T / 2, T / 2, T / 2, R.w, R.h).filter(a => Math.abs(x - a.x) < T / 2 && Math.abs(y - a.y) < T / 2).length;
      assert.equal(hits, 1, `${type} ${x},${y}`);
    }
  }
});

test('a motif is found by its name in every language', async () => {
  const { search } = await import('../app/js/more.js'); const { MOTIFS } = await import('../app/js/lib.js');
  for (const [q, lang, name] of [['limon', 'tr', 'lemon'], ['kara kedi', 'tr', 'black cat'], ['Zitrone', 'de', 'lemon'], ['citron', 'fr', 'lemon'], ['limón', 'es', 'lemon'], ['柠檬', 'zh', 'lemon']])
    assert.ok(search(q, -1, lang).some(i => MOTIFS[i][0] === name), `${lang} ${q}`);
});
