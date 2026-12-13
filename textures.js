// Процедуралык текстуралар: бардыгы Canvas'та тартылат (сырткы сүрөт файлдары керек эмес)
import * as THREE from 'three';

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, repeat) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}
const rand = (a, b) => a + Math.random() * (b - a);

/** Кыргыздын «кочкор мүйүз» оймосу */
export function ramHorn(ctx, cx, cy, s, color, lw, flip = false) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, flip ? -s : s);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw / s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 18); ctx.lineTo(0, 2);
  ctx.bezierCurveTo(0, -10, -14, -15, -18, -5);
  ctx.bezierCurveTo(-20, 3, -11, 8, -8, 1);
  ctx.moveTo(0, 2);
  ctx.bezierCurveTo(0, -10, 14, -15, 18, -5);
  ctx.bezierCurveTo(20, 3, 11, 8, 8, 1);
  ctx.moveTo(-10, 18); ctx.lineTo(10, 18);
  ctx.stroke();
  ctx.restore();
}

/** Түндүк белгиси (желектеги) */
export function tunduk(ctx, cx, cy, r, color, lw) {
  ctx.save();
  ctx.strokeStyle = color; ctx.lineWidth = lw;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  for (const d of [-0.42, 0, 0.42]) {
    ctx.beginPath(); ctx.moveTo(cx - r, cy + d * r * 1.3 - r * 0.15); ctx.quadraticCurveTo(cx, cy + d * r * 1.3 + r * 0.2, cx + r, cy + d * r * 1.3 - r * 0.15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + d * r * 1.3 - r * 0.15, cy - r); ctx.quadraticCurveTo(cx + d * r * 1.3 + r * 0.2, cy, cx + d * r * 1.3 - r * 0.15, cy + r); ctx.stroke();
  }
  ctx.restore();
}

export function grassTexture() {
  const [c, x] = mk(256, 256);
  x.fillStyle = '#5f9a3a'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const g = Math.floor(rand(110, 175));
    x.strokeStyle = `rgba(${Math.floor(g * 0.45)},${g},${Math.floor(g * 0.25)},${rand(0.25, 0.7)})`;
    x.lineWidth = rand(0.6, 1.6);
    const px = rand(0, 256), py = rand(0, 256);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + rand(-2, 2), py - rand(2, 6)); x.stroke();
  }
  for (let i = 0; i < 40; i++) { // талаа гүлдөрү
    x.fillStyle = ['#f2d14b', '#ffffff', '#d9534f', '#b48ef0'][i % 4];
    x.beginPath(); x.arc(rand(0, 256), rand(0, 256), rand(0.8, 1.6), 0, 7); x.fill();
  }
  return tex(c, [260, 260]);
}

export function dirtTexture() {
  const [c, x] = mk(256, 256);
  x.fillStyle = '#b98d5c'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3500; i++) {
    const v = rand(-30, 30);
    x.fillStyle = `rgba(${150 + v},${110 + v},${70 + v},${rand(0.2, 0.6)})`;
    x.fillRect(rand(0, 256), rand(0, 256), rand(1, 3), rand(1, 3));
  }
  x.strokeStyle = 'rgba(90,60,35,0.18)';
  for (let i = 0; i < 26; i++) {
    x.lineWidth = rand(1, 3);
    const y = rand(0, 256);
    x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(80, y + rand(-6, 6), 170, y + rand(-6, 6), 256, y); x.stroke();
  }
  return tex(c, [1, 1]);
}

/** Улуттук оймо-чийме тилкеси (жолдун чети, боз үйдүн бооу ж.б.) */
export function ornamentStrip(bg = '#b3122e', fg = '#f2c14e', repeatX = 1) {
  const [c, x] = mk(256, 64);
  x.fillStyle = bg; x.fillRect(0, 0, 256, 64);
  x.fillStyle = fg;
  x.fillRect(0, 3, 256, 4); x.fillRect(0, 57, 256, 4);
  for (let i = 0; i < 4; i++) ramHorn(x, 32 + i * 64, 33, 1.15, fg, 4.5, i % 2 === 1);
  return tex(c, [repeatX, 1]);
}

export function checkerTexture() {
  const [c, x] = mk(64, 64);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    x.fillStyle = (i + j) % 2 ? '#111' : '#fff';
    x.fillRect(i * 8, j * 8, 8, 8);
  }
  const t = tex(c, [1, 6]);
  t.magFilter = THREE.NearestFilter;
  return t;
}

export function bannerTexture(text, bg = '#b3122e') {
  const [c, x] = mk(1024, 200);
  x.fillStyle = bg; x.fillRect(0, 0, 1024, 200);
  x.fillStyle = '#f2c14e';
  x.fillRect(0, 10, 1024, 8); x.fillRect(0, 182, 1024, 8);
  for (let i = 0; i < 2; i++) {
    ramHorn(x, 90 + i * 844, 100, 2.4, '#f2c14e', 9);
  }
  x.fillStyle = '#fff8e6';
  x.font = '900 110px Rubik, "Arial Black", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 8;
  x.fillText(text, 512, 104);
  return tex(c);
}

export function flagTexture() {
  const [c, x] = mk(256, 160);
  x.fillStyle = '#e8112d'; x.fillRect(0, 0, 256, 160);
  const cx = 128, cy = 80;
  x.fillStyle = '#ffd200';
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    x.beginPath();
    x.moveTo(cx + Math.cos(a - 0.05) * 30, cy + Math.sin(a - 0.05) * 30);
    x.lineTo(cx + Math.cos(a) * 54, cy + Math.sin(a) * 54);
    x.lineTo(cx + Math.cos(a + 0.05) * 30, cy + Math.sin(a + 0.05) * 30);
    x.fill();
  }
  x.beginPath(); x.arc(cx, cy, 31, 0, 7); x.fill();
  tunduk(x, cx, cy, 20, '#e8112d', 3.5);
  return tex(c);
}

export function pennantTexture(color) {
  const [c, x] = mk(128, 64);
  x.fillStyle = color; x.fillRect(0, 0, 128, 64);
  ramHorn(x, 40, 34, 0.9, '#f2c14e', 3);
  return tex(c);
}

export function labelTexture(name, highlight) {
  const [c, x] = mk(512, 112);
  const w = 500, h = 92;
  x.fillStyle = highlight ? 'rgba(233,185,73,0.95)' : 'rgba(30,18,8,0.72)';
  x.strokeStyle = highlight ? '#fff4d1' : '#e9b949';
  x.lineWidth = 6;
  x.beginPath(); x.roundRect(6, 6, w, h, 40); x.fill(); x.stroke();
  x.fillStyle = highlight ? '#3a1b05' : '#fff';
  x.font = '800 52px Rubik, Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const t = name.length > 14 ? name.slice(0, 13) + '…' : name;
  x.fillText(t, 256, 54);
  return tex(c);
}

export function coinTexture() {
  const [c, x] = mk(256, 256);
  const g = x.createRadialGradient(110, 100, 10, 128, 128, 128);
  g.addColorStop(0, '#fff6c2'); g.addColorStop(0.45, '#f5c542'); g.addColorStop(1, '#a8740d');
  x.fillStyle = g; x.beginPath(); x.arc(128, 128, 128, 0, 7); x.fill();
  x.strokeStyle = '#8a5a05'; x.lineWidth = 10;
  x.beginPath(); x.arc(128, 128, 112, 0, 7); x.stroke();
  tunduk(x, 128, 128, 60, '#8a5a05', 9);
  return tex(c);
}

export function skyTexture() {
  const [c, x] = mk(8, 512);
  const g = x.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, '#2f6fc0');
  g.addColorStop(0.55, '#86bde8');
  g.addColorStop(1, '#e8f1ea');
  x.fillStyle = g; x.fillRect(0, 0, 8, 512);
  return tex(c);
}

export function glowTexture(inner = 'rgba(255,240,170,1)', outer = 'rgba(255,190,40,0)') {
  const [c, x] = mk(128, 128);
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner); g.addColorStop(0.35, 'rgba(255,210,80,0.55)'); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return tex(c);
}

/** Ала ат (ак-кара тактар) же көк бөрү (чаар) үчүн тери текстурасы */
export function coatTexture(base, patch, kind) {
  const [c, x] = mk(512, 256);
  x.fillStyle = base; x.fillRect(0, 0, 512, 256);
  if (kind === 'pinto') {
    x.fillStyle = patch;
    for (let i = 0; i < 9; i++) {
      const cx = rand(0, 512), cy = rand(30, 226);
      x.beginPath();
      const n = 9, r = rand(35, 75);
      for (let k = 0; k <= n; k++) {
        const a = (k / n) * Math.PI * 2;
        const rr = r * rand(0.65, 1.15);
        const px = cx + Math.cos(a) * rr * 1.3, py = cy + Math.sin(a) * rr;
        k ? x.lineTo(px, py) : x.moveTo(px, py);
      }
      x.closePath(); x.fill();
    }
  } else if (kind === 'dapple') {
    for (let i = 0; i < 160; i++) {
      x.fillStyle = `rgba(230,236,245,${rand(0.15, 0.35)})`;
      x.beginPath(); x.arc(rand(0, 512), rand(0, 256), rand(5, 14), 0, 7); x.fill();
    }
  }
  return tex(c);
}

/** Чапандын оймо-чиймелүү кездемеси */
export function fabricTexture(bg, fg) {
  const [c, x] = mk(256, 256);
  x.fillStyle = bg; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    ramHorn(x, 32 + i * 64, 32 + j * 64, 0.85, fg, 3.2, (i + j) % 2 === 1);
  }
  return tex(c, [2, 2]);
}

export function feltTexture() {
  const [c, x] = mk(256, 128);
  x.fillStyle = '#efe7d6'; x.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(160,140,110,${rand(0.05, 0.15)})`;
    x.fillRect(rand(0, 256), rand(0, 128), rand(1, 4), rand(1, 3));
  }
  // ортосунда кызыл-алтын бооу
  x.fillStyle = '#a3122a'; x.fillRect(0, 44, 256, 40);
  for (let i = 0; i < 4; i++) ramHorn(x, 32 + i * 64, 64, 0.8, '#f2c14e', 3, i % 2 === 1);
  return tex(c, [6, 1]);
}

export function signTexture(text) {
  const [c, x] = mk(256, 128);
  x.fillStyle = '#7a3f12'; x.fillRect(0, 0, 256, 128);
  x.strokeStyle = '#f2c14e'; x.lineWidth = 8; x.strokeRect(8, 8, 240, 112);
  x.fillStyle = '#fff3d6';
  x.font = '900 58px Rubik, Arial, sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 128, 68);
  return tex(c);
}
