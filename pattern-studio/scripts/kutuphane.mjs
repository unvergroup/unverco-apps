// Builds app/js/lib.js, app/fonts and app/licenses from open-source packages.
// Use: npm i @mdi/svg @iconify-json/fluent-emoji-flat nice-color-palettes @fontsource/<font>…  in LIB, then: LIB=/path node scripts/kutuphane.mjs
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const LIB = process.env.LIB, app = new URL('../app/', import.meta.url).pathname;
const req = createRequire(LIB + '/x.js'), nm = LIB + '/node_modules/';

// ---- motifs: colour artwork (Fluent, MIT) and solid silhouettes (Material Design Icons, Apache 2.0)
const CATS = ['nature', 'food', 'travel', 'activity', 'objects', 'holiday', 'shapes'];
const fluent = req('@iconify-json/fluent-emoji-flat/icons.json'), meta = req('@iconify-json/fluent-emoji-flat/metadata.json');
const motifs = [], names = new Set();
for (const [label, cat] of [['Animals & Nature', 'nature'], ['Food & Drink', 'food'], ['Travel & Places', 'travel'], ['Activities', 'activity'], ['Objects', 'objects']])
  for (const name of meta.categories[label]) {
    const ic = fluent.icons[name];
    if (!ic || names.has(name) || /clock|-oclock|thirty|button|keycap/.test(name)) continue;
    names.add(name);
    // ids are made unique per motif so several inline SVGs never collide
    const body = ic.body.replace(/id="([^"]+)"/g, `id="${motifs.length}$1"`).replace(/url\(#/g, `url(#${motifs.length}`).replace(/href="#/g, `href="#${motifs.length}`);
    motifs.push([name.replace(/-/g, ' '), CATS.indexOf(cat), ic.width || fluent.width || 32, body]);
  }
const colour = motifs.length;
const WANT = [['Animal', 'nature'], ['Nature', 'nature'], ['Weather', 'nature'], ['Agriculture', 'nature'], ['Food / Drink', 'food'], ['Transportation + Road', 'travel'], ['Transportation + Flying', 'travel'], ['Transportation + Water', 'travel'], ['Transportation + Other', 'travel'], ['Places', 'travel'], ['Sport', 'activity'], ['Music', 'activity'], ['Gaming / RPG', 'activity'], ['Drawing / Art', 'objects'], ['Science', 'objects'], ['Clothing', 'objects'], ['Hardware / Tools', 'objects'], ['Medical / Hospital', 'objects'], ['Holiday', 'holiday'], ['Shape', 'shapes'], ['Emoji', 'shapes']];
const mdi = req('@mdi/svg/meta.json'), all = new Set(mdi.map(i => i.name));
const VARIANT = /-(outline|off|alert|plus|minus|check|remove|cancel|edit|lock|cog|sync|clock|search|settings|multiple|variant|\d+)(-outline)?$/;
for (const i of mdi) {
  if (i.deprecated || /xbox|nintendo|pac-man|pokeball|space-invaders|playstation/.test(i.name) || i.tags.includes('Brand / Logo') || i.tags.includes('Home Automation')) continue;
  const w = WANT.find(([tag]) => i.tags.includes(tag));
  const base = i.name.replace(VARIANT, '');
  if (!w || (base !== i.name && all.has(base))) continue;
  const d = readFileSync(`${nm}@mdi/svg/svg/${i.name}.svg`, 'utf8').match(/ d="([^"]+)"/)?.[1];
  if (d) motifs.push([i.name.replace(/-/g, ' '), CATS.indexOf(w[1]), 24, `<path d="${d}"/>`]);
}

// ---- palettes: nice-color-palettes (MIT); keep those whose motif colours stand out on the ground
const lum = h => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const palettes = [];
for (const p of req('nice-color-palettes/1000.json')) {
  const hex = p.map(c => c.toLowerCase()).filter(c => /^#[0-9a-f]{6}$/.test(c));
  if (hex.length < 5) continue;
  const bg = [...hex].sort((a, b) => lum(b) - lum(a))[0], rest = hex.filter(c => c !== bg);
  if (rest.filter(c => ratio(bg, c) >= 1.8).length >= 3) palettes.push({ bg, c: rest });
  if (palettes.length === 336) break;
}

// ---- fonts (SIL Open Font License), latin + latin-ext for Turkish and European letters
const FONTS = ['pacifico', 'dancing-script', 'great-vibes', 'caveat', 'satisfy', 'sacramento', 'lobster', 'playfair-display', 'cormorant-garamond', 'cinzel', 'abril-fatface', 'bebas-neue', 'anton', 'oswald', 'montserrat', 'quicksand', 'comfortaa', 'fredoka', 'bungee', 'righteous', 'monoton', 'press-start-2p', 'amatic-sc', 'permanent-marker'];
const fonts = [], lic = [];
for (const f of FONTS) {
  const pkg = req(`@fontsource/${f}/package.json`), files = [];
  for (const sub of ['latin', 'latin-ext']) {
    const name = `${f}-${sub}-400-normal.woff2`;
    if (existsSync(`${nm}@fontsource/${f}/files/${name}`)) { copyFileSync(`${nm}@fontsource/${f}/files/${name}`, app + 'fonts/' + name); files.push(name); }
  }
  const title = f.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  fonts.push([title, files]);
  const l = `${nm}@fontsource/${f}/LICENSE`;
  lic.push(`== ${title} (${pkg.license}) ==\n` + (existsSync(l) ? readFileSync(l, 'utf8') : 'SIL Open Font License 1.1'));
}
writeFileSync(app + 'licenses/fonts.txt', lic.join('\n\n'));
copyFileSync(nm + '@mdi/svg/LICENSE', app + 'licenses/material-design-icons.txt');
writeFileSync(app + 'licenses/other.txt', 'Fluent Emoji (colour motifs) — MIT License, Copyright (c) Microsoft Corporation.\nnice-color-palettes — MIT License, Copyright (c) 2016 Experience-Monks.\n\nPermission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.\nTHE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.\n');

writeFileSync(app + 'js/lib.js', `// Generated by scripts/kutuphane.mjs. Licences: licenses/.\nexport const CATS = ${JSON.stringify(CATS)};\nexport const COLOUR = ${colour};\nexport const MOTIFS = ${JSON.stringify(motifs)};\nexport const MORE_PALETTES = ${JSON.stringify(palettes)};\nexport const FONTS = ${JSON.stringify(fonts)};\n`);
console.log({ motifs: motifs.length, colour, palettes: palettes.length, fonts: fonts.length, byCat: CATS.map((c, i) => [c, motifs.filter(m => m[1] === i).length]) });
