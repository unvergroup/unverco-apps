// Ornek fotograflar: uygulamanin KENDI cizdigi yer tutucu illustrasyonlar (canvas). Gercek fotograf, gercek kisi ya da telif riski yok.
// Ayni hat gercek fotograflarla ayni isleme gider (photo-process.js): kucultme, kucuk resim, ozet.
import { processPhoto, toBlob } from "../photo-process.js";
import { FAMILY } from "../print/doc.js";
import { tEn } from "../logic/default-t.js";

const W = 1200, H = 900;

function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

function room(c, { wall = ["#e7edf8", "#cdd8ec"], floor = ["#d1b088", "#b78f63"], horizon = 560 } = {}) {
  let g = c.createLinearGradient(0, 0, 0, horizon); g.addColorStop(0, wall[0]); g.addColorStop(1, wall[1]);
  c.fillStyle = g; c.fillRect(0, 0, W, horizon);
  g = c.createLinearGradient(0, horizon, 0, H); g.addColorStop(0, floor[0]); g.addColorStop(1, floor[1]);
  c.fillStyle = g; c.fillRect(0, horizon, W, H - horizon);
  c.strokeStyle = "rgba(90,60,30,.18)"; c.lineWidth = 2;
  for (let i = 1; i < 9; i += 1) { const y = horizon + (H - horizon) * (i / 9) ** 1.4; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  c.fillStyle = "#f4f6fb"; c.fillRect(0, horizon - 22, W, 22);
  c.fillStyle = "rgba(0,0,0,.08)"; c.fillRect(0, horizon, W, 8);
}
function windowAt(c, x, y, w, h) {
  c.fillStyle = "#f8fbff"; rr(c, x - 14, y - 14, w + 28, h + 28, 14); c.fill();
  const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, "#9fd1ff"); g.addColorStop(1, "#e8f5ff");
  c.fillStyle = g; c.fillRect(x, y, w, h);
  c.fillStyle = "#f8fbff"; c.fillRect(x + w / 2 - 6, y, 12, h); c.fillRect(x, y + h / 2 - 6, w, 12);
}
function sofa(c, x, y) {
  c.fillStyle = "rgba(0,0,0,.14)"; c.beginPath(); c.ellipse(x + 270, y + 250, 330, 36, 0, 0, 7); c.fill();
  c.fillStyle = "#2c6f8f"; rr(c, x, y + 40, 540, 190, 40); c.fill();
  c.fillStyle = "#37829f"; rr(c, x + 30, y - 40, 480, 130, 36); c.fill();
  c.fillStyle = "#2c6f8f"; rr(c, x - 36, y + 70, 80, 160, 30); c.fill(); rr(c, x + 496, y + 70, 80, 160, 30); c.fill();
  c.fillStyle = "#e8b04a"; rr(c, x + 70, y + 20, 110, 100, 22); c.fill();
}
function scuffs(c, x, y, n, dark = "rgba(70,60,60,.38)") {
  c.lineCap = "round";
  for (let i = 0; i < n; i += 1) {
    c.strokeStyle = dark; c.lineWidth = 5 + (i % 3) * 3;
    c.beginPath(); c.moveTo(x + i * 38, y + (i % 2) * 22); c.quadraticCurveTo(x + i * 38 + 60, y - 30 + i * 6, x + i * 38 + 130, y + 40 - (i % 3) * 14); c.stroke();
  }
}
function kitchen(c, flaw) {
  room(c, { wall: ["#eef2f8", "#d7e0ee"], floor: ["#b9bfc9", "#99a1ae"], horizon: 520 });
  c.strokeStyle = "rgba(255,255,255,.7)"; c.lineWidth = 3;
  for (let x = 0; x < W; x += 100) { c.beginPath(); c.moveTo(x, 300); c.lineTo(x, 520); c.stroke(); }
  for (let y = 300; y < 520; y += 55) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  c.fillStyle = "#2e4a7d"; rr(c, 40, 80, 520, 180, 18); c.fill(); rr(c, 600, 80, 560, 180, 18); c.fill();
  c.fillStyle = "#3b5a94"; for (const x of [60, 320, 620, 890]) { rr(c, x, 100, 240, 140, 12); c.fill(); }
  c.fillStyle = "#d8cbb4"; c.fillRect(0, 500, W, 70);
  c.fillStyle = "#e8dcc4"; c.fillRect(0, 470, W, 60);
  c.fillStyle = "#dfd2b8"; c.fillRect(0, 520, W, 40);
  c.fillStyle = "#274066"; c.fillRect(0, 570, W, 330);
  c.fillStyle = "#2f4c7e"; for (let x = 20; x < W; x += 300) { rr(c, x, 600, 270, 270, 14); c.fill(); }
  c.fillStyle = "#c9d2e0"; for (let x = 20; x < W; x += 300) c.fillRect(x + 118, 650, 34, 12);
  c.fillStyle = "#1f2937"; rr(c, 760, 400, 330, 90, 10); c.fill();
  c.fillStyle = "#4b5563"; for (const [bx, by] of [[810, 440], [900, 440], [990, 440], [1050, 440]]) { c.beginPath(); c.arc(bx, by, 22, 0, 7); c.fill(); }
  c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(0, 470, W, 8);
  if (flaw === "burn") {
    const g = c.createRadialGradient(560, 520, 6, 560, 520, 120);
    g.addColorStop(0, "rgba(20,10,5,.95)"); g.addColorStop(0.45, "rgba(70,38,15,.85)"); g.addColorStop(1, "rgba(120,80,40,0)");
    c.fillStyle = g; c.beginPath(); c.ellipse(560, 515, 128, 52, -0.15, 0, 7); c.fill();
  }
}
function bedroom(c, flaw) {
  room(c, { wall: ["#efe9f6", "#d9cfe8"], floor: ["#cfae86", "#b48d63"], horizon: 600 });
  windowAt(c, 90, 120, 260, 300);
  c.fillStyle = "rgba(0,0,0,.13)"; c.beginPath(); c.ellipse(700, 730, 380, 40, 0, 0, 7); c.fill();
  c.fillStyle = "#7a5a3a"; rr(c, 380, 250, 640, 160, 18); c.fill();
  c.fillStyle = "#f2f2f6"; rr(c, 400, 400, 600, 270, 28); c.fill();
  c.fillStyle = "#3f6fb0"; rr(c, 400, 500, 600, 190, 28); c.fill();
  c.fillStyle = "#fff"; rr(c, 440, 360, 190, 90, 26); c.fill(); rr(c, 770, 360, 190, 90, 26); c.fill();
  if (flaw === "scuff") { scuffs(c, 1030, 360, 4); scuffs(c, 1010, 470, 3, "rgba(60,55,60,.3)"); }
}
function bathroom(c, flaw) {
  room(c, { wall: ["#e8f3f4", "#cfe3e6"], floor: ["#c3cdd6", "#a7b2be"], horizon: 560 });
  c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 3;
  for (let x = 0; x < W; x += 90) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, 560); c.stroke(); }
  for (let y = 0; y < 560; y += 90) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  c.fillStyle = "rgba(0,0,0,.16)"; c.beginPath(); c.ellipse(600, 790, 520, 40, 0, 0, 7); c.fill();
  const g = c.createLinearGradient(0, 380, 0, 760); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#dfe7ee");
  c.fillStyle = g; rr(c, 110, 380, 980, 380, 70); c.fill();
  c.fillStyle = "#c9d6e0"; rr(c, 170, 430, 860, 250, 60); c.fill();
  c.fillStyle = "#eef3f7"; rr(c, 190, 450, 820, 210, 50); c.fill();
  c.fillStyle = "#9aa8b6"; c.beginPath(); c.arc(900, 560, 22, 0, 7); c.fill();
  c.fillStyle = "#b9c4cf"; rr(c, 560, 250, 30, 140, 8); c.fill(); rr(c, 520, 236, 110, 26, 12); c.fill();
  if (flaw === "chip") {
    c.fillStyle = "#4a4038"; c.beginPath(); c.moveTo(860, 520); c.lineTo(905, 505); c.lineTo(935, 535); c.lineTo(918, 575); c.lineTo(872, 568); c.closePath(); c.fill();
    c.strokeStyle = "rgba(60,50,45,.7)"; c.lineWidth = 3; c.beginPath(); c.moveTo(935, 535); c.lineTo(990, 520); c.lineTo(1010, 560); c.moveTo(872, 568); c.lineTo(820, 600); c.stroke();
  }
}
function living(c, flaw) {
  room(c, { wall: ["#f1efe6", "#dcd8c6"], floor: ["#cfaa7c", "#b28a5c"], horizon: 560 });
  windowAt(c, 840, 110, 280, 320);
  c.fillStyle = "#c95b4a"; c.beginPath(); c.ellipse(500, 740, 440, 90, 0, 0, 7); c.fill();
  c.fillStyle = "#d97866"; c.beginPath(); c.ellipse(500, 735, 380, 70, 0, 0, 7); c.fill();
  sofa(c, 150, 400);
  if (flaw === "scuff") { scuffs(c, 760, 690, 5, "rgba(255,255,255,.55)"); scuffs(c, 790, 740, 4, "rgba(60,40,20,.28)"); }
}
function entry(c) {
  room(c, { wall: ["#eaf0f6", "#d2dde9"], floor: ["#b79e86", "#98806a"], horizon: 640 });
  c.fillStyle = "#6b4a2e"; rr(c, 380, 90, 440, 600, 12); c.fill();
  c.fillStyle = "#7d5937"; for (const [x, y] of [[420, 130], [610, 130], [420, 400], [610, 400]]) { rr(c, x, y, 170, 220, 8); c.fill(); }
  c.fillStyle = "#e6c36a"; c.beginPath(); c.arc(780, 400, 22, 0, 7); c.fill();
  c.fillStyle = "#3a3a44"; rr(c, 450, 740, 300, 90, 14); c.fill();
}
function meter(c, _flaw, key, t) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#c8ccd4"); g.addColorStop(1, "#a9afb9");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = "#e9edf2"; rr(c, 330, 120, 540, 660, 40); c.fill();
  c.fillStyle = "#fefefe"; c.beginPath(); c.arc(600, 380, 210, 0, 7); c.fill();
  c.strokeStyle = "#8c96a4"; c.lineWidth = 10; c.stroke();
  c.fillStyle = "#101820"; rr(c, 450, 330, 300, 90, 8); c.fill();
  c.fillStyle = "#9cff9c"; c.font = "700 62px ui-monospace, Menlo, Consolas, monospace"; c.textAlign = "center"; c.fillText(key === "out-meter" ? "50977" : "48213", 600, 396);
  c.fillStyle = "#566070"; c.font = `600 28px ${FAMILY}`; c.fillText(t("unit.kwh"), 600, 470);
  c.fillStyle = "#394150"; rr(c, 480, 620, 240, 60, 12); c.fill();
  c.textAlign = "left";
}

/** spec: { key, room, flaw } -> canvas (1200x900) */
export function drawScene(canvas, spec, t = tEn) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d");
  ({ kitchen, bedroom, bathroom, living, entry, meter })[spec.room]?.(c, spec.flaw, spec.key, t);
  const v = c.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 760); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,.22)");
  c.fillStyle = v; c.fillRect(0, 0, W, H);
  const cap = t("photo.sampleCaption");
  c.font = `600 22px ${FAMILY}`;
  c.fillStyle = "rgba(0,0,0,.5)"; rr(c, 24, H - 66, Math.min(W - 48, Math.ceil(c.measureText(cap).width) + 40), 42, 21); c.fill();
  c.fillStyle = "#fff"; c.textAlign = "left"; c.fillText(cap, 44, H - 37);
  return canvas;
}

/** Ornek fotografi gercek fotograf gibi isler (lastModified = ornek cekim zamani). */
export async function renderSamplePhoto(spec, { stamp = false, t = tEn } = {}) {
  const canvas = document.createElement("canvas");
  drawScene(canvas, spec, t);
  const blob = await toBlob(canvas, 0.9);
  const [y, mo, d, h, mi] = spec.when;
  const file = new File([blob], `${spec.key}.jpg`, { type: "image/jpeg", lastModified: new Date(y, mo - 1, d, h, mi).getTime() });
  return processPhoto(file, { stamp });
}

/** Ornek imza (elle cizilmis gibi): PNG veri adresi. */
export function drawSignature(who) {
  const canvas = document.createElement("canvas");
  canvas.width = 600; canvas.height = 220;
  const c = canvas.getContext("2d");
  c.lineCap = "round"; c.lineJoin = "round"; c.strokeStyle = "#102a6b"; c.lineWidth = 5;
  const seed = [...who].reduce((n, ch) => n + ch.charCodeAt(0), 0);
  c.beginPath(); c.moveTo(40, 150);
  for (let i = 0; i < 9; i += 1) {
    const x = 40 + i * 58, up = 40 + ((seed * (i + 3)) % 70), down = 120 + ((seed * (i + 5)) % 60);
    c.bezierCurveTo(x + 10, up, x + 30, down, x + 58, 100 + ((seed + i * 17) % 50));
  }
  c.stroke();
  c.lineWidth = 3; c.beginPath(); c.moveTo(60, 178); c.bezierCurveTo(200, 160, 380, 196, 560, 168); c.stroke();
  return canvas.toDataURL("image/png");
}
