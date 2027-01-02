// Metallic finishes, colour tools, ready templates and motif search words. No DOM here.
import { T, scatter, uid } from './core.js';
import { MOTIFS, COLOUR, MORE_PALETTES } from './lib.js';
import { NAMES } from './arama.js';

export const METALS = {
  gold: ['#8a6a1f', '#f7e08a', '#b8902f', '#fff3bd', '#9c7723'],
  silver: ['#7d828a', '#f4f6f8', '#a9aeb6', '#ffffff', '#858a92'],
  rosegold: ['#9c5a54', '#f6c7bd', '#c7867c', '#ffe3dc', '#a4635c'],
  copper: ['#7a3a18', '#e89a6a', '#b0602f', '#ffc59b', '#84421e'],
  bronze: ['#5c421c', '#c9a062', '#8a6a34', '#e6c58c', '#654a20'],
  holo: ['#9ee7ff', '#f7b8ff', '#fff3a8', '#b6ffd1', '#b9b4ff']
};
export const svgData = (body, box) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 ${box} ${box}">${body}</svg>`);
export const motifSrc = i => svgData(i < COLOUR ? MOTIFS[i][3] : MOTIFS[i][3].replace('<path ', '<path fill="#33518c" '), MOTIFS[i][2]);

const toHsl = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (!d) return [0, 0, l];
  const hue = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [hue * 60, d / (1 - Math.abs(2 * l - 1)), l]; };
export const hsl = (h, s, l) => { const f = n => { const k = (n + ((h % 360) + 360) % 360 / 30) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); };
export const turnHex = (hex, deg) => { const [h, s, l] = toHsl(hex.toLowerCase()); return hsl(h + deg, s, l); };
// Turns the hue of everything that has a colour, including the colours inside vector motifs.
export function hueShift(doc, deg) {
  const hex = c => /^#[0-9a-f]{6}$/i.test(c) ? turnHex(c, deg) : c;
  const svg = src => 'data:image/svg+xml,' + encodeURIComponent(decodeURIComponent(src.slice(src.indexOf(',') + 1)).replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, c => turnHex(c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c, deg)));
  return { ...doc, bg: hex(doc.bg), items: doc.items.map(i => i.pts ? { ...i, color: hex(i.color) } : i.tint ? { ...i, tint: hex(i.tint) } : i.src.startsWith('data:image/svg+xml,') ? { ...i, src: svg(i.src) } : i) };
}
export function randomPalette(rand = Math.random) {
  const h = rand() * 360, dark = rand() < 0.35, steps = [[0, 30, 180, 210], [0, 120, 240, 60], [0, 25, 50, 200]][Math.floor(rand() * 3)];
  return { bg: hsl(h, 0.35, dark ? 0.13 : 0.93), c: steps.map((s, i) => hsl(h + s, 0.45 + rand() * 0.3, dark ? 0.62 + i * 0.05 : 0.32 + i * 0.08)) };
}
// Five main colours of an RGBA pixel array; the lightest becomes the ground.
export function paletteFrom(data) {
  const bins = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const key = (data[i] >> 5) << 6 | (data[i + 1] >> 5) << 3 | data[i + 2] >> 5, b = bins.get(key) || [0, 0, 0, 0];
    b[0]++; b[1] += data[i]; b[2] += data[i + 1]; b[3] += data[i + 2]; bins.set(key, b);
  }
  const picked = [];
  for (const [n, r, g, b] of [...bins.values()].sort((a, c) => c[0] - a[0])) {
    const c = [r / n, g / n, b / n];
    if (picked.every(p => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 48)) picked.push(c);
    if (picked.length === 5) break;
  }
  if (picked.length < 2) return null;
  picked.sort((a, b) => (b[0] * 2 + b[1] * 7 + b[2]) - (a[0] * 2 + a[1] * 7 + a[2]));
  const hex = picked.map(c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''));
  return { bg: hex[0], c: hex.slice(1) };
}

// ---- 216 ready templates: 36 themes × 6 layouts
const THEMES = ['rose tulip hibiscus blossom', 'leaf herb seedling clover', 'palm cactus evergreen deciduous', 'cat dog paw rabbit', 'fox bear panda koala', 'lion tiger elephant giraffe', 'whale dolphin fish octopus', 'butterfly bee lady beetle bug', 'bird owl flamingo parrot', 'dinosaur sauropod t-rex turtle', 'unicorn rainbow star cloud', 'strawberry cherries lemon watermelon', 'banana pineapple mango kiwi', 'carrot tomato avocado pepper', 'bread croissant pretzel waffle', 'cupcake cake doughnut cookie', 'coffee teacup bubble wine', 'pizza hamburger taco fries', 'rocket saucer planet comet', 'sun moon cloud umbrella', 'snowflake snowman christmas gift', 'pumpkin ghost spider bat', 'heart ribbon bouquet ring', 'balloon party confetti wrapped', 'soccer basketball tennis volleyball', 'guitar violin trumpet musical', 'artist paintbrush crayon palette', 'book pencil scissors ruler', 'car bus bicycle scooter', 'airplane helicopter sailboat ship', 'house castle tent mountain', 'gem crown crystal trophy', 'camera television radio telephone', 'mushroom shell coral rock', 'candle teddy yarn thread', 'dress handbag shoe hat'];
const pickTheme = (theme, n) => {
  const out = [];
  for (const w of THEMES[theme].split(' ')) {
    const i = MOTIFS.findIndex((m, k) => k < COLOUR && !out.includes(k) && m[0].split(' ').includes(w));
    if (i >= 0) out.push(i);
  }
  for (let k = theme * 7; out.length < n; k++) if (!out.includes(k % COLOUR)) out.push(k % COLOUR);
  return out.slice(0, n);
};
export const TEMPLATE_COUNT = THEMES.length * 6;
export function template(index) {
  const theme = Math.floor(index / 6), style = index % 6, motifs = pickTheme(theme, 4), pal = MORE_PALETTES[(index * 7) % MORE_PALETTES.length];
  const m = (k, x, y, size, rot = 0, tint = null) => ({ id: uid(), src: motifSrc(motifs[k % motifs.length]), tint, x, y, size, rot, flip: false, a: 1 });
  const light = hsl(theme * 47, 0.45, 0.94), deep = hsl(theme * 47 + 200, 0.4, 0.17);
  let repeat = 'straight', bg = light, items;
  if (style === 0) items = scatter(motifs.map((_, k) => m(k, 0, 0, 190)), 16, index + 1, false).map((it, k) => ({ ...it, id: uid(), rot: ((k * 37) % 11 - 5) / 12 }));
  if (style === 1) { repeat = 'halfdrop'; items = [m(0, 230, 230, 330, -0.15), m(1, 680, 680, 330, 0.15), m(2, 680, 220, 170), m(3, 230, 680, 170)]; }
  if (style === 2) { repeat = 'brick'; items = [0, 1, 2, 3].flatMap(r => [0, 1, 2, 3].map(c => m(r + c, 112 + c * 225, 112 + r * 225, 150))); }
  if (style === 3) { repeat = 'mirror'; bg = pal.bg; items = [m(0, 450, 450, 380), m(1, 140, 140, 220, -0.6), m(2, 760, 160, 160, 0.4), m(3, 170, 750, 180)]; }
  if (style === 4) { repeat = 'thirddrop'; bg = deep; const metal = 'metal:' + ['gold', 'silver', 'rosegold', 'copper'][theme % 4]; items = [m(0, 220, 220, 300, -0.2, metal), m(1, 660, 420, 260, 0.2, metal), m(2, 300, 690, 230, 0, metal), m(3, 760, 780, 150, 0.3, metal)]; }
  if (style === 5) { repeat = 'turn'; bg = pal.bg; items = [m(0, 240, 250, 320, -0.3, pal.c[0]), m(1, 650, 600, 300, 0.3, pal.c[1]), m(2, 700, 160, 170, 0, pal.c[2 % pal.c.length]), m(3, 210, 720, 190, 0.2, pal.c[0])]; }
  return { name: '', repeat, bg, clear: false, items, colorways: [] };
}

// ---- search in six languages: "english|deutsch,français,español,中文,türkçe"
const WORDS = `flower blossom rose tulip hibiscus|blume,fleur,flor,花,çiçek
leaf herb|blatt,feuille,hoja,叶,yaprak
tree palm evergreen|baum,arbre,árbol,树,ağaç
cat|katze,chat,gato,猫,kedi
dog|hund,chien,perro,狗,köpek
bird owl|vogel,oiseau,pájaro,鸟,kuş
fish whale dolphin|fisch,poisson,pez,鱼,balık
butterfly|schmetterling,papillon,mariposa,蝴蝶,kelebek
bee bug beetle|biene,abeille,abeja,蜜蜂,arı
bear|bär,ours,oso,熊,ayı
rabbit|hase,lapin,conejo,兔,tavşan
horse unicorn|pferd,cheval,caballo,马,at
fruit apple strawberry cherries lemon banana|obst,fruit,fruta,水果,meyve
vegetable carrot tomato|gemüse,légume,verdura,蔬菜,sebze
food bread pizza|essen,nourriture,comida,食物,yemek
cake cupcake doughnut cookie|kuchen,gâteau,pastel,蛋糕,pasta
coffee teacup tea|kaffee,café,café,咖啡,kahve
heart|herz,cœur,corazón,心,kalp
star|stern,étoile,estrella,星,yıldız
moon|mond,lune,luna,月亮,ay
sun|sonne,soleil,sol,太阳,güneş
cloud rain weather|wolke,nuage,nube,云,bulut
snow snowflake snowman|schnee,neige,nieve,雪,kar
christmas gift|weihnachten,noël,navidad,圣诞,yılbaşı
halloween pumpkin ghost|halloween,halloween,halloween,万圣节,cadılar
car bus|auto,voiture,coche,汽车,araba
airplane|flugzeug,avion,avión,飞机,uçak
ship boat sailboat|schiff,bateau,barco,船,gemi
rocket planet|rakete,fusée,cohete,火箭,roket
house castle|haus,maison,casa,房子,ev
music guitar|musik,musique,música,音乐,müzik
sport ball soccer|sport,sport,deporte,运动,spor
book pencil|buch,livre,libro,书,kitap
crown gem|krone,couronne,corona,皇冠,taç
balloon party|ballon,ballon,globo,气球,balon
shoe dress hat|kleidung,vêtement,ropa,衣服,giysi
mushroom|pilz,champignon,seta,蘑菇,mantar
shell|muschel,coquillage,concha,贝壳,deniz kabuğu`.split('\n').map(l => { const [en, other] = l.split('|'); return [en.split(' '), other.split(',')]; });
// accents are ignored ("coeur", "arbol"), and a plural finds its word ("flores", "Blumen")
const plain = s => s.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/œ/g, 'oe').normalize('NFD').replace(/\p{M}/gu, '');
const isHan = s => /[\u4e00-\u9fff]/.test(s);
const wordHit = (w, q) => isHan(q) ? w.includes(q) : q.length > 2 ? w.startsWith(q) || (w.length > 2 && q.startsWith(w) && q.length - w.length <= 3) : w === q;
const wordIndexes = {};
// every motif's words: its English name, its name in the interface language and that language's whole names
function wordIndex(lang) {
  return wordIndexes[lang] ||= MOTIFS.map((m, i) => {
    const names = (NAMES[lang]?.[i] || '').split(';').map(plain);
    return { en: plain(m[0]).split(' '), own: names.flatMap(n => [n, ...n.split(/[\s'’-]+/)]) };
  });
}
export function search(query, cat = -1, lang = 'en') {
  const q = plain(query.trim()), list = wordIndex(lang);
  // each word typed must be found; the whole phrase may also be a name of its own ("deniz kabuğu")
  const terms = (q ? [q, ...q.split(/\s+/)] : []).map(t => ({ t, cat: WORDS.filter(([, o]) => o.some(w => wordHit(plain(w), t))).flatMap(([en]) => en) }));
  const found = (m, { t, cat: words }) => m.en.some(w => w.startsWith(t) || words.some(x => w.startsWith(x))) || m.own.some(w => wordHit(w, t));
  return MOTIFS.flatMap((m, i) => (cat < 0 || m[1] === cat) && (!q || found(list[i], terms[0]) || terms.length > 2 && terms.slice(1).every(t => found(list[i], t))) ? [i] : []);
}
