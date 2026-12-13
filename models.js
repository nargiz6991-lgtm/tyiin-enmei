// Аттардын жана чабандестердин процедуралык 3D моделдери + анимациясы
import * as THREE from 'three';
import { coatTexture, fabricTexture, ornamentStrip } from './textures.js';

export const HORSES = [
  { id: 0, name: 'Кара жорго', desc: 'Жумшак жүрүштүү, чыдамкай', coat: '#1d1c22', mane: '#08080a', css: '#1d1c22' },
  { id: 1, name: 'Ак боз ат', desc: 'Ак куудай сулуу, тайманбас', coat: '#dcd8cf', mane: '#f6f4ee', css: '#dcd8cf' },
  { id: 2, name: 'Көк бөрү', desc: 'Бөрүдөй тез, чаар көк', coat: '#6d7d8e', mane: '#2b3540', pattern: 'dapple', css: '#6d7d8e' },
  { id: 3, name: 'Тор кашка', desc: 'Маңдайы ак, бутунда ак байпагы бар', coat: '#6e2c17', mane: '#1a0c06', blaze: true, socks: true, css: '#6e2c17' },
  { id: 4, name: 'Күрөң ат', desc: 'Күчтүү, күлүк', coat: '#8f4c22', mane: '#4a230e', css: '#8f4c22' },
  { id: 5, name: 'Кара кашка', desc: 'Кара, маңдайында ак кашкасы бар', coat: '#141417', mane: '#050506', blaze: true, css: '#141417' },
  { id: 6, name: 'Сары ат', desc: 'Алтындай жаркыраган', coat: '#d7a64e', mane: '#f4e6bd', css: '#d7a64e' },
  { id: 7, name: 'Ала ат', desc: 'Ак-күрөң тактуу, көзгө урунат', coat: '#f1ece2', mane: '#2b1a10', pattern: 'pinto', patch: '#6a3a1a', css: 'linear-gradient(135deg,#f1ece2 50%,#6a3a1a 50%)' },
];

export const OUTFITS = [
  { id: 0, name: 'Ак калпак', desc: 'Ак калпак, ак көйнөк, кара чапан', coat: '#232323', shirt: '#f4f1ea', trim: '#e9b949', hat: 'kalpak', css: '#232323' },
  { id: 1, name: 'Кызыл чепкен', desc: 'Алтын жээктүү кызыл чепкен', coat: '#b3122e', trim: '#f2c14e', hat: 'kalpak', css: '#b3122e' },
  { id: 2, name: 'Көк чапан', desc: 'Көк асман түстүү чапан', coat: '#1f4e9c', trim: '#f2c14e', hat: 'kalpak', css: '#1f4e9c' },
  { id: 3, name: 'Улуттук камзол', desc: 'Ак көйнөк, жашыл камзол', coat: '#f4f1ea', vest: '#2e6b30', trim: '#f2c14e', hat: 'kalpak', css: '#2e6b30' },
  { id: 4, name: 'Оймо-чиймелүү чапан', desc: 'Кочкор мүйүз оймолуу, тебетей', coat: '#5b1a2e', pattern: true, trim: '#f2c14e', hat: 'tebetei', css: '#5b1a2e' },
];

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.0, ...extra });
const cache = new Map();
function mat(key, make) {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
}
function mesh(geo, material, cast = true) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast;
  return m;
}

/* ================================ АТ ================================ */
export function buildHorse(def) {
  const coatMat = mat('coat' + def.id, () => {
    if (def.pattern) {
      return std('#ffffff', { map: coatTexture(def.coat, def.patch || def.coat, def.pattern), roughness: 0.55 });
    }
    return std(def.coat, { roughness: 0.5 });
  });
  const maneMat = mat('mane' + def.id, () => std(def.mane, { roughness: 0.9 }));
  const hoofMat = mat('hoof', () => std('#2a2420', { roughness: 0.8 }));
  const whiteMat = mat('white', () => std('#f4f2ec'));
  const darkMat = mat('dark', () => std('#0c0c0c', { roughness: 0.3 }));
  const leather = mat('leather', () => std('#4a2a14', { roughness: 0.7 }));
  const blanket = mat('blanket', () => std('#ffffff', { map: ornamentStrip('#a3122a', '#f2c14e', 1), roughness: 0.8 }));
  const gold = mat('goldtrim', () => std('#e2b13c', { metalness: 0.6, roughness: 0.35 }));

  const root = new THREE.Group();
  const body = new THREE.Group(); // дене (бут, моюн, куйрук ушуга бекитилет)
  root.add(body);

  const torso = mesh(new THREE.CapsuleGeometry(0.42, 1.2, 8, 18), coatMat);
  torso.rotation.z = Math.PI / 2;
  torso.scale.set(1, 1, 0.86);
  torso.position.set(0, 1.28, 0);
  body.add(torso);
  const chest = mesh(new THREE.SphereGeometry(0.44, 18, 14), coatMat);
  chest.position.set(0.55, 1.32, 0); chest.scale.set(1, 1.05, 0.82);
  body.add(chest);
  const rump = mesh(new THREE.SphereGeometry(0.45, 18, 14), coatMat);
  rump.position.set(-0.6, 1.36, 0); rump.scale.set(1, 1, 0.9);
  body.add(rump);

  // Моюн жана баш
  const neck = new THREE.Group();
  neck.position.set(0.72, 1.48, 0);
  neck.rotation.z = -0.62;
  body.add(neck);
  const neckMesh = mesh(new THREE.CylinderGeometry(0.17, 0.3, 0.95, 14), coatMat);
  neckMesh.position.y = 0.42; neckMesh.scale.z = 0.85;
  neck.add(neckMesh);
  const mane = mesh(new THREE.BoxGeometry(0.1, 0.95, 0.07), maneMat);
  mane.position.set(-0.2, 0.45, 0); mane.rotation.z = 0.12;
  neck.add(mane);
  const forelock = mesh(new THREE.BoxGeometry(0.08, 0.2, 0.1), maneMat);
  forelock.position.set(-0.08, 0.95, 0);
  neck.add(forelock);

  const head = new THREE.Group();
  head.position.y = 0.88;
  head.rotation.z = -1.45;
  neck.add(head);
  const skull = mesh(new THREE.CapsuleGeometry(0.15, 0.36, 6, 12), coatMat);
  skull.position.y = 0.22; skull.scale.set(1.05, 1, 0.85);
  head.add(skull);
  const muzzle = mesh(new THREE.SphereGeometry(0.15, 12, 10), coatMat);
  muzzle.position.set(0.02, 0.5, 0); muzzle.scale.set(1, 0.9, 0.9);
  head.add(muzzle);
  const nose = mesh(new THREE.SphereGeometry(0.12, 10, 8), mat('nose', () => std('#2a2422', { roughness: 0.4 })));
  nose.position.set(0.04, 0.6, 0); nose.scale.set(0.9, 0.6, 0.85);
  head.add(nose);
  for (const s of [-1, 1]) {
    const ear = mesh(new THREE.ConeGeometry(0.05, 0.18, 6), coatMat);
    ear.position.set(-0.05, -0.08, s * 0.08); ear.rotation.z = Math.PI * 0.85; ear.rotation.x = s * 0.2;
    head.add(ear);
    const eye = mesh(new THREE.SphereGeometry(0.035, 8, 6), darkMat, false);
    eye.position.set(-0.07, 0.1, s * 0.13);
    head.add(eye);
  }
  if (def.blaze) {
    const blaze = mesh(new THREE.BoxGeometry(0.02, 0.42, 0.08), whiteMat, false);
    blaze.position.set(-0.155, 0.27, 0); blaze.rotation.z = -0.07;
    head.add(blaze);
  }
  // Жүгөн
  const bridle = mesh(new THREE.TorusGeometry(0.155, 0.018, 6, 16), leather, false);
  bridle.position.set(0, 0.42, 0); bridle.rotation.x = Math.PI / 2;
  head.add(bridle);

  // Куйрук
  const tail = new THREE.Group();
  tail.position.set(-1.02, 1.5, 0);
  tail.rotation.z = 2.55;
  body.add(tail);
  const tailMesh = mesh(new THREE.CylinderGeometry(0.07, 0.15, 0.95, 8), maneMat);
  tailMesh.position.y = 0.45;
  tail.add(tailMesh);

  // Ээр жана тердик
  const cloth = mesh(new THREE.BoxGeometry(0.85, 0.04, 0.98), blanket, false);
  cloth.position.set(0.02, 1.68, 0);
  body.add(cloth);
  const saddle = mesh(new THREE.BoxGeometry(0.62, 0.12, 0.5), leather);
  saddle.position.set(0.02, 1.74, 0);
  body.add(saddle);
  const pommel = mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 8), gold);
  pommel.position.set(0.3, 1.82, 0);
  body.add(pommel);

  // Буттар: [x, z, алдыңкыбы, фаза]
  const legs = [];
  const legDefs = [[0.6, 0.2, true, 0.0], [0.6, -0.2, true, 0.1], [-0.62, 0.2, false, 0.52], [-0.62, -0.2, false, 0.62]];
  for (const [x, z, front, phase] of legDefs) {
    const upper = new THREE.Group();
    upper.position.set(x, 1.15, z);
    body.add(upper);
    const thigh = mesh(new THREE.CylinderGeometry(front ? 0.1 : 0.13, 0.075, 0.56, 8), coatMat);
    thigh.position.y = -0.28;
    upper.add(thigh);
    const knee = new THREE.Group();
    knee.position.y = -0.55;
    upper.add(knee);
    const sockMat = def.socks && !front ? whiteMat : coatMat;
    const shin = mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.5, 8), sockMat);
    shin.position.y = -0.25;
    knee.add(shin);
    const hoof = mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.1, 8), hoofMat);
    hoof.position.y = -0.55;
    knee.add(hoof);
    legs.push({ upper, knee, front, phase });
  }

  root.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  return { root, body, neck, head, tail, legs, phase: Math.random(), run: 0, t: Math.random() * 10 };
}

/** Аттын анимациясы. speed — дүйнөлүк бирдик/сек */
export function animateHorse(h, dt, speed) {
  h.t += dt;
  const target = speed > 0.6 ? 1 : 0;
  h.run += (target - h.run) * Math.min(1, dt * 4);
  const run = h.run;
  const freq = THREE.MathUtils.clamp(speed / 5.5, 1.1, 3.0);
  h.phase += dt * freq * run;
  const P = h.phase * Math.PI * 2;
  for (const L of h.legs) {
    const a = P + L.phase * Math.PI * 2;
    const s = Math.sin(a), c = Math.cos(a);
    if (L.front) {
      L.upper.rotation.z = s * 0.72 * run;
      L.knee.rotation.z = -Math.max(0, c) * 1.25 * run;
    } else {
      L.upper.rotation.z = s * 0.58 * run;
      L.knee.rotation.z = Math.max(0, -c) * 0.95 * run;
    }
  }
  const idle = 1 - run;
  h.body.position.y = (1 - Math.cos(P)) * 0.07 * run + Math.sin(h.t * 1.6) * 0.008 * idle;
  h.body.rotation.z = Math.sin(P) * 0.06 * run;
  h.neck.rotation.z = -0.62 + Math.sin(P + 1.2) * 0.13 * run + (Math.sin(h.t * 0.9) * 0.05 - 0.05) * idle;
  h.head.rotation.z = -1.45 + Math.sin(P) * 0.06 * run;
  h.tail.rotation.z = 2.55 - 0.75 * run + Math.sin(h.t * 3.1) * 0.08;
  h.tail.rotation.x = Math.sin(h.t * 2.3) * (0.12 + 0.2 * idle);
}

/* ============================= ЧАБАНДЕС ============================= */
export function buildRider(def) {
  const coatMat = mat('rcoat' + def.id, () => (def.pattern
    ? std('#ffffff', { map: fabricTexture(def.coat, def.trim), roughness: 0.75 })
    : std(def.coat, { roughness: 0.75 })));
  const sleeveMat = def.shirt ? mat('shirt' + def.id, () => std(def.shirt, { roughness: 0.8 })) : coatMat;
  const trimMat = mat('trim' + def.trim, () => std(def.trim, { metalness: 0.5, roughness: 0.35 }));
  const skin = mat('skin', () => std('#d9a47a', { roughness: 0.7 }));
  const pants = mat('pants', () => std('#2b2724', { roughness: 0.85 }));
  const boots = mat('boots', () => std('#2a160b', { roughness: 0.5 }));
  const felt = mat('kalpak', () => std('#f6f2e8', { roughness: 0.95 }));
  const black = mat('kblack', () => std('#151515', { roughness: 0.8 }));
  const fur = mat('fur', () => std('#5a3a22', { roughness: 1 }));
  const red = mat('hatred', () => std('#b3122e', { roughness: 0.7 }));
  const whip = mat('whip', () => std('#6b3c16'));

  const root = new THREE.Group(); // жамбаш (ээрдин үстү)

  // Буттар — аттын эки капталын кучактап турат
  const thighs = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group();
    hip.position.set(0, 0.02, s * 0.14);
    hip.rotation.set(s * -0.55, 0, 0.95);
    root.add(hip);
    const th = mesh(new THREE.CapsuleGeometry(0.085, 0.32, 4, 8), pants);
    th.position.y = -0.2;
    hip.add(th);
    const knee = new THREE.Group();
    knee.position.y = -0.4;
    knee.rotation.z = -1.55;
    hip.add(knee);
    const shin = mesh(new THREE.CapsuleGeometry(0.075, 0.3, 4, 8), boots);
    shin.position.y = -0.18;
    knee.add(shin);
    const foot = mesh(new THREE.BoxGeometry(0.2, 0.07, 0.1), boots);
    foot.position.set(0.06, -0.38, 0);
    knee.add(foot);
    thighs.push({ hip, knee, s });
  }

  // Дене
  const torso = new THREE.Group();
  torso.position.y = 0.04;
  root.add(torso);
  const chest = mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 14), def.vest ? sleeveMat : coatMat);
  chest.position.y = 0.34; chest.scale.z = 0.8;
  torso.add(chest);
  if (def.vest) {
    const vest = mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.42, 14), mat('vest' + def.id, () => std(def.vest, { roughness: 0.7 })));
    vest.position.y = 0.32; vest.scale.z = 0.84;
    torso.add(vest);
  }
  const skirt = mesh(new THREE.CylinderGeometry(0.21, 0.36, 0.38, 14, 1, true), def.vest ? mat('vest' + def.id) : coatMat);
  skirt.material.side = THREE.DoubleSide;
  skirt.position.y = 0.05; skirt.scale.z = 0.9;
  torso.add(skirt);
  const belt = mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.06, 14), trimMat);
  belt.position.y = 0.2; belt.scale.z = 0.82;
  torso.add(belt);
  const collar = mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 14), trimMat);
  collar.position.y = 0.58; collar.rotation.x = Math.PI / 2;
  torso.add(collar);

  // Баш
  const headG = new THREE.Group();
  headG.position.y = 0.74;
  torso.add(headG);
  const headM = mesh(new THREE.SphereGeometry(0.135, 16, 12), skin);
  headG.add(headM);
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.018, 6, 5), black, false);
    eye.position.set(0.12, 0.02, s * 0.05);
    headG.add(eye);
  }
  const brow = mesh(new THREE.BoxGeometry(0.02, 0.015, 0.12), black, false);
  brow.position.set(0.128, 0.06, 0);
  headG.add(brow);

  if (def.hat === 'kalpak') {
    const pts = [[0.16, 0], [0.158, 0.06], [0.135, 0.18], [0.1, 0.3], [0.055, 0.37], [0.0, 0.385]].map(([x, y]) => new THREE.Vector2(x, y));
    const kalpak = mesh(new THREE.LatheGeometry(pts, 20), felt);
    kalpak.position.y = 0.05;
    headG.add(kalpak);
    const brim = mesh(new THREE.CylinderGeometry(0.165, 0.168, 0.07, 20, 1, true), black);
    brim.material.side = THREE.DoubleSide;
    brim.position.y = 0.075;
    headG.add(brim);
    // калпактын алдыңкы кайрылган жээги
    const flap = mesh(new THREE.BoxGeometry(0.012, 0.1, 0.16), black);
    flap.position.set(0.165, 0.1, 0); flap.rotation.z = -0.25;
    headG.add(flap);
    const tassel = mesh(new THREE.SphereGeometry(0.025, 6, 5), black);
    tassel.position.y = 0.44;
    headG.add(tassel);
  } else {
    const band = mesh(new THREE.CylinderGeometry(0.18, 0.17, 0.14, 18), fur);
    band.position.y = 0.11;
    headG.add(band);
    const top = mesh(new THREE.SphereGeometry(0.15, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), red);
    top.position.y = 0.17;
    headG.add(top);
    const knob = mesh(new THREE.SphereGeometry(0.03, 6, 5), trimMat);
    knob.position.y = 0.32;
    headG.add(knob);
  }

  // Колдор
  const arms = {};
  for (const s of [-1, 1]) {
    const shoulder = new THREE.Group();
    shoulder.position.set(0, 0.52, s * 0.22);
    torso.add(shoulder);
    const up = mesh(new THREE.CapsuleGeometry(0.06, 0.22, 4, 8), sleeveMat);
    up.position.y = -0.15;
    shoulder.add(up);
    const elbow = new THREE.Group();
    elbow.position.y = -0.3;
    shoulder.add(elbow);
    const fore = mesh(new THREE.CapsuleGeometry(0.052, 0.22, 4, 8), sleeveMat);
    fore.position.y = -0.13;
    elbow.add(fore);
    const cuff = mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.04, 8), trimMat);
    cuff.position.y = -0.25;
    elbow.add(cuff);
    const hand = new THREE.Group();
    hand.position.y = -0.31;
    elbow.add(hand);
    const palm = mesh(new THREE.SphereGeometry(0.05, 8, 6), skin);
    hand.add(palm);
    arms[s > 0 ? 'right' : 'left'] = { shoulder, elbow, hand };
  }
  // Камчы сол колдо
  const kamchy = mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.34, 5), whip);
  kamchy.position.set(-0.04, -0.17, 0); kamchy.rotation.z = -0.25;
  arms.left.hand.add(kamchy);

  return { root, torso, head: headG, arms, thighs, lean: 0, raise: 0, wave: 0, t: Math.random() * 10 };
}

/**
 * Чабандестин анимациясы.
 *  run   — 0..1 (чуркап жатабы)
 *  phase — аттын кадам фазасы
 *  lean  — 0..1 тыйын эңүү үчүн оң жакка эңкейүү
 *  raise — 0..1 тыйынды өйдө көтөрүү
 */
export function animateRider(r, dt, run, phase, lean = 0, raise = 0, cheer = 0) {
  r.t += dt;
  const P = phase * Math.PI * 2;
  const bounce = Math.sin(P * 2) * 0.025 * run;
  const L = THREE.MathUtils.smootherstep(lean, 0, 1);

  // Жамбаш оң капталга сыйгаланып түшөт
  r.root.position.y = (r.baseY || 0) + bounce - L * 0.42;
  r.root.position.z = L * 0.46;
  r.root.rotation.x = L * 0.35;

  // Дене алдыга (чуркаганда) жана капталга (эңкейгенде)
  r.torso.rotation.z = -0.32 * run * (1 - L) - 0.2 * L + Math.sin(P * 2 + 0.6) * 0.04 * run + Math.sin(r.t * 1.4) * 0.02 * (1 - run);
  r.torso.rotation.x = L * 1.6;
  r.head.rotation.z = 0.25 * run * (1 - L) - 0.3 * L;
  r.head.rotation.x = -L * 0.5;

  // Буттар: эңкейгенде сол бут ээрге илинет
  for (const th of r.thighs) {
    if (th.s < 0) { th.hip.rotation.x = -0.55 * th.s * (1 - L) + L * 0.9; th.knee.rotation.z = -1.55 - L * 0.5; } else { th.hip.rotation.x = -0.55 + L * -0.3; th.knee.rotation.z = -1.55 + L * 0.9; }
  }

  // Колдор: тизгин кармап турат
  const R = r.arms.right, Lf = r.arms.left;
  const rein = 0.95 * (0.6 + 0.4 * run);
  // Оң кол: эңкейгенде жерге сунулат, кийин тыйынды өйдө көтөрөт
  const reachX = -L * 1.45;
  const raiseA = raise;
  R.shoulder.rotation.x = reachX * (1 - raiseA) + raiseA * -2.7;
  R.shoulder.rotation.z = rein * (1 - L) * (1 - raiseA) + raiseA * 0.25 + L * (1 - raiseA) * 0.15;
  R.elbow.rotation.z = 0.7 * (1 - L) * (1 - raiseA) + raiseA * 0.1;
  R.elbow.rotation.x = 0;
  // Сол кол: тизгинде же ээрдин кашында
  Lf.shoulder.rotation.z = rein + L * 0.3 + Math.sin(r.t * 9) * 0.05 * cheer;
  Lf.shoulder.rotation.x = L * -0.2 - cheer * 1.8;
  Lf.elbow.rotation.z = 0.75 - cheer * 0.5;
}
