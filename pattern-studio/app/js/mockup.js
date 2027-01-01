// Original, code-drawn product shapes filled with the pattern. Canvas is 900 × 900.
export const PRODUCTS = ['tote', 'cushion', 'mug', 'phone', 'wall', 'shirt'];

const path = d => new Path2D(d);
const SHAPE = {
  tote: path('M180 330H720L690 800Q688 830 655 830H245Q212 830 210 800Z'),
  cushion: path('M170 190Q450 240 730 170Q690 450 740 730Q450 690 160 740Q210 460 170 190Z'),
  mug: path('M250 250H610V660Q610 730 540 730H320Q250 730 250 660Z'),
  phone: path('M300 110H600Q650 110 650 160V740Q650 790 600 790H300Q250 790 250 740V160Q250 110 300 110Z'),
  wall: path('M0 0H900V680H0Z'),
  shirt: path('M330 150Q450 230 570 150L760 240L700 380L620 345V790H280V345L200 380L140 240Z')
};
function shade(c, x0, x1, strength) {
  const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, `rgba(0,0,0,${strength})`); g.addColorStop(0.3, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(255,255,255,.10)'); g.addColorStop(0.78, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${strength})`);
  c.fillStyle = g; c.fillRect(0, 0, 900, 900);
}
export function drawMockup(c, product, tile, repeatsWide) {
  const bg = c.createLinearGradient(0, 0, 0, 900); bg.addColorStop(0, '#ece8e1'); bg.addColorStop(1, '#cfc9bf');
  c.fillStyle = bg; c.fillRect(0, 0, 900, 900);
  if (product === 'wall') { c.fillStyle = '#8a6a4b'; c.fillRect(0, 680, 900, 220); }
  else { c.save(); c.fillStyle = 'rgba(0,0,0,.18)'; c.filter = 'blur(18px)'; c.beginPath(); c.ellipse(450, 830, 260, 26, 0, 0, 7); c.fill(); c.restore(); }
  c.lineCap = 'round';
  if (product === 'tote') { c.strokeStyle = '#b9a684'; c.lineWidth = 30; c.stroke(path('M320 340C310 90 590 90 580 340')); }
  if (product === 'mug') { c.strokeStyle = '#f4f2ee'; c.lineWidth = 46; c.stroke(path('M610 330C760 320 760 600 610 590')); }
  c.save(); c.clip(SHAPE[product]);
  const pattern = c.createPattern(tile, 'repeat'), k = (product === 'wall' ? 900 : 540) / repeatsWide / tile.width;
  pattern.setTransform(new DOMMatrix().translate(180, 150).scale(k));
  c.fillStyle = '#fff'; c.fillRect(0, 0, 900, 900); c.fillStyle = pattern; c.fillRect(0, 0, 900, 900);
  const box = { tote: [180, 720], cushion: [160, 740], mug: [250, 610], phone: [250, 650], wall: [0, 900], shirt: [260, 640] }[product];
  shade(c, box[0], box[1], product === 'mug' ? 0.45 : product === 'wall' ? 0.12 : 0.24);
  c.restore();
  c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2; c.stroke(SHAPE[product]);
  if (product === 'mug') { c.fillStyle = '#f4f2ee'; c.beginPath(); c.ellipse(430, 250, 180, 30, 0, 0, 7); c.fill(); c.fillStyle = '#6b4a35'; c.beginPath(); c.ellipse(430, 252, 156, 20, 0, 0, 7); c.fill(); }
  if (product === 'phone') { c.fillStyle = '#15161a'; c.beginPath(); c.roundRect(285, 145, 150, 160, 40); c.fill(); c.fillStyle = '#3a4050'; for (const [x, y] of [[325, 188], [392, 188], [325, 258]]) { c.beginPath(); c.arc(x, y, 27, 0, 7); c.fill(); } }
  if (product === 'shirt') { c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 12; c.stroke(path('M330 150Q450 230 570 150')); }
  if (product === 'wall') {
    c.fillStyle = '#f3efe8'; c.fillRect(0, 668, 900, 14);
    c.fillStyle = '#28354a'; c.beginPath(); c.roundRect(170, 540, 560, 190, 60); c.fill(); c.beginPath(); c.roundRect(210, 470, 480, 140, 50); c.fill();
    c.fillStyle = '#d8b45a'; c.beginPath(); c.roundRect(250, 545, 120, 90, 24); c.fill();
    c.fillStyle = '#3b2c20'; c.fillRect(205, 725, 18, 50); c.fillRect(677, 725, 18, 50);
  }
}
