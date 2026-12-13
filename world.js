// 3D дүйнө: жайлоо, тоолор, боз үйлөр, жарыш жолу, көрүүчүлөр, аттар жана тыйын эңүү финалы
import * as THREE from 'three';
import { HORSES, OUTFITS, buildHorse, buildRider, animateHorse, animateRider } from './models.js';
import * as T from './textures.js';

export const TRACK_LEN = 1000;
export const LANES = 8;
const LANE_W = 3.4;
const TRACK_W = LANES * LANE_W + 2;
const COIN_AHEAD = 32; // тыйын финиш сызыгынан канча алдыда жатат
const HERO_POS = new THREE.Vector3(-70, 0, -34);
const IS_MOBILE = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 600;

const laneZ = (lane) => (lane - (LANES - 1) / 2) * LANE_W;
const rnd = (a, b) => a + Math.random() * (b - a);

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: !IS_MOBILE, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, IS_MOBILE ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.scene.background = T.skyTexture();
    this.scene.fog = new THREE.Fog('#cfe3ee', 160, 900);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.3, 2500);
    this.camera.position.set(-60, 4, -20);
    this.camTarget = new THREE.Vector3();
    this.clock = new THREE.Clock();
    this.time = 0;
    this.timeScale = 1;
    this.timeScaleTarget = 1;
    this.mode = 'home';
    this.viewShift = { x: 0, y: 0 };
    this.racers = new Map();
    this.myId = null;
    this.focusId = null;
    this.camStyle = 'behind';
    this.cheer = 0;
    this.finish = null;
    this.snapCam = true;

    this.buildLights();
    this.buildEnvironment();
    this.buildTrack();
    this.buildCrowd();
    this.buildCoins();
    this.buildHero();

    this.resize();
    addEventListener('resize', () => this.resize());
    renderer.setAnimationLoop(() => this.frame());
  }

  /* ============================ ЖАРЫК ============================ */
  buildLights() {
    const hemi = new THREE.HemisphereLight('#dcefff', '#6b8a3a', 1.1);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fff1d6', 2.2);
    sun.castShadow = true;
    const S = IS_MOBILE ? 1024 : 2048;
    sun.shadow.mapSize.set(S, S);
    const cam = sun.shadow.camera;
    cam.left = -32; cam.right = 32; cam.top = 32; cam.bottom = -32; cam.near = 1; cam.far = 220;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target);
    this.sun = sun;
  }

  /* ========================== ЖАЙЛОО ========================== */
  buildEnvironment() {
    const scene = this.scene;
    // Жер
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshStandardMaterial({ map: T.grassTexture(), roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Ала-Тоо: алыскы кар баскан тоолор
    const rockMat = new THREE.MeshStandardMaterial({ color: '#6f7d93', roughness: 1, flatShading: true });
    const rock2 = new THREE.MeshStandardMaterial({ color: '#58667c', roughness: 1, flatShading: true });
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f7fbff', roughness: 0.9, flatShading: true });
    const hillMat = new THREE.MeshStandardMaterial({ color: '#6e9a46', roughness: 1, flatShading: true });
    const cx = TRACK_LEN / 2;
    const mountains = new THREE.Group();
    const addPeak = (x, z, r, h, m) => {
      const geo = new THREE.ConeGeometry(r, h, 7, 3);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) < h / 2 - 1) {
          pos.setX(i, pos.getX(i) * rnd(0.85, 1.15));
          pos.setZ(i, pos.getZ(i) * rnd(0.85, 1.15));
        }
      }
      geo.computeVertexNormals();
      const peak = new THREE.Mesh(geo, m);
      peak.position.set(x, h / 2 - 2, z);
      peak.rotation.y = rnd(0, 6);
      mountains.add(peak);
      const snowH = h * 0.36;
      const snow = new THREE.Mesh(new THREE.ConeGeometry(r * 0.37, snowH, 7, 1), snowMat);
      snow.position.set(x, h - 2 - snowH / 2 + 0.5, z);
      snow.rotation.y = peak.rotation.y;
      mountains.add(snow);
    };
    // Түндүк тарап (жолдун артында) — Ала-Тоо кыркалары
    for (let i = 0; i < 26; i++) {
      addPeak(cx - 1300 + i * 105 + rnd(-30, 30), -620 - rnd(0, 180), rnd(110, 190), rnd(170, 320), i % 2 ? rockMat : rock2);
    }
    for (let i = 0; i < 18; i++) {
      addPeak(cx - 1100 + i * 130 + rnd(-30, 30), 700 + rnd(0, 200), rnd(110, 180), rnd(140, 260), i % 2 ? rockMat : rock2);
    }
    for (let i = 0; i < 8; i++) {
      addPeak(-700 - rnd(0, 150), -500 + i * 140, rnd(110, 170), rnd(150, 260), rock2);
      addPeak(TRACK_LEN + 700 + rnd(0, 150), -500 + i * 140, rnd(110, 170), rnd(150, 260), rockMat);
    }
    scene.add(mountains);

    // Жашыл адырлар
    for (let i = 0; i < 30; i++) {
      const r = rnd(50, 110);
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), hillMat);
      const side = i % 2 ? 1 : -1;
      hill.position.set(cx - 1000 + i * 75 + rnd(-30, 30), -2, side * (260 + rnd(0, 150)));
      hill.scale.y = rnd(0.18, 0.32);
      scene.add(hill);
    }

    // Булуттар
    this.clouds = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#ffffff', emissiveIntensity: 0.35, flatShading: true });
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      for (let k = 0; k < 5; k++) {
        const s = new THREE.Mesh(new THREE.IcosahedronGeometry(rnd(10, 18), 1), cloudMat);
        s.position.set(k * 13 + rnd(-4, 4), rnd(-3, 4), rnd(-6, 6));
        s.scale.y = 0.6;
        c.add(s);
      }
      c.position.set(rnd(-600, TRACK_LEN + 600), rnd(150, 230), rnd(-550, 450));
      this.clouds.add(c);
    }
    scene.add(this.clouds);

    // Боз үйлөр
    this.yurtMats = {
      felt: new THREE.MeshStandardMaterial({ map: T.feltTexture(), roughness: 0.95 }),
      roof: new THREE.MeshStandardMaterial({ color: '#efe7d6', roughness: 0.95 }),
      ring: new THREE.MeshStandardMaterial({ color: '#7a4a1c', roughness: 0.8 }),
      door: new THREE.MeshStandardMaterial({ color: '#c0392b', roughness: 0.6 }),
      doorTrim: new THREE.MeshStandardMaterial({ color: '#f2c14e', roughness: 0.4, metalness: 0.4 }),
    };
    const yurtSpots = [
      // Башкы беттеги лагерь
      [HERO_POS.x - 14, HERO_POS.z - 16, 0.4], [HERO_POS.x + 4, HERO_POS.z - 22, -0.2], [HERO_POS.x + 20, HERO_POS.z - 14, -0.6],
      [HERO_POS.x - 26, HERO_POS.z - 2, 1.2],
      // Жолдун боюнда
      [60, -42, 0.3], [85, -50, 0], [180, 40, 3.1], [320, -46, 0.2], [470, 44, 3.3], [520, 52, 2.9],
      [690, -48, 0.1], [760, -56, -0.3], [880, 46, 3.0], [930, -48, 0.4], [1010, -55, 0.2], [1040, 50, 3.4], [1090, -44, 0.6],
    ];
    for (const [x, z, ry] of yurtSpots) this.addYurt(x, z, ry, rnd(0.9, 1.15));

    // Терек дарактары
    const trunk = new THREE.MeshStandardMaterial({ color: '#6b4a2b' });
    const leaf = new THREE.MeshStandardMaterial({ color: '#3f7a2c', roughness: 1, flatShading: true });
    for (let i = 0; i < 70; i++) {
      const x = rnd(-160, TRACK_LEN + 160);
      const side = Math.random() < 0.5 ? -1 : 1;
      const z = side * rnd(70, 160);
      const h = rnd(7, 12);
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 2, 5), trunk);
      tr.position.set(x, 1, z);
      const cr = new THREE.Mesh(new THREE.ConeGeometry(1.4, h, 6), leaf);
      cr.position.set(x, 1.6 + h / 2, z);
      cr.castShadow = true;
      scene.add(tr, cr);
    }
  }

  addYurt(x, z, ry, s = 1) {
    const M = this.yurtMats;
    const g = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 2.2, 28, 1, true), M.felt);
    wall.position.y = 1.1;
    wall.material.side = THREE.DoubleSide;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.25, 1.9, 28, 1, true), M.roof);
    roof.position.y = 2.2 + 0.95;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.12, 6, 18), M.ring);
    ring.rotation.x = Math.PI / 2; ring.position.y = 3.75;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.6, 1.1), M.door);
    door.position.set(2.98, 0.8, 0);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.75, 1.25), M.doorTrim);
    trim.position.set(2.96, 0.85, 0);
    g.add(wall, roof, ring, trim, door);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    g.scale.setScalar(s);
    this.scene.add(g);
    return g;
  }

  /* ========================== ЖАРЫШ ЖОЛУ ========================== */
  buildTrack() {
    const scene = this.scene;
    const x0 = -80, x1 = TRACK_LEN + 160;
    const len = x1 - x0;
    const mid = (x0 + x1) / 2;
    const dirt = T.dirtTexture();
    dirt.repeat.set(len / 12, TRACK_W / 12);
    const po = (f) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f });
    const track = new THREE.Mesh(new THREE.PlaneGeometry(len, TRACK_W), new THREE.MeshStandardMaterial({ map: dirt, roughness: 1, ...po(-2) }));
    track.rotation.x = -Math.PI / 2;
    track.position.set(mid, 0.02, 0);
    track.receiveShadow = true;
    scene.add(track);

    // Чектеги оймо-чийме тилкелери
    for (const s of [-1, 1]) {
      const orn = T.ornamentStrip('#a3122a', '#f2c14e', len / 4);
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.3), new THREE.MeshStandardMaterial({ map: orn, roughness: 0.8, ...po(-4) }));
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(mid, 0.04, s * (TRACK_W / 2 + 0.65));
      strip.receiveShadow = true;
      scene.add(strip);
    }
    // Тилке сызыктары
    const lineMat = new THREE.MeshBasicMaterial({ color: '#fff8e8', transparent: true, opacity: 0.35, ...po(-4) });
    for (let i = 1; i < LANES; i++) {
      const l = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_LEN + 40, 0.08), lineMat);
      l.rotation.x = -Math.PI / 2;
      l.position.set(TRACK_LEN / 2 + 10, 0.03, laneZ(i) - LANE_W / 2);
      scene.add(l);
    }

    // Тосмо (мамылар — instanced)
    const postGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.2, 6);
    const postMat = new THREE.MeshStandardMaterial({ color: '#f4efe2' });
    const n = Math.floor(len / 4);
    const posts = new THREE.InstancedMesh(postGeo, postMat, n * 2);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (const s of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        m4.makeTranslation(x0 + i * 4, 0.6, s * (TRACK_W / 2 + 1.45));
        posts.setMatrixAt(k++, m4);
      }
    }
    posts.castShadow = true;
    scene.add(posts);
    const railMat = new THREE.MeshStandardMaterial({ color: '#b3122e', roughness: 0.6 });
    for (const s of [-1, 1]) {
      for (const y of [0.55, 1.1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.06), railMat);
        rail.position.set(mid, y, s * (TRACK_W / 2 + 1.45));
        scene.add(rail);
      }
    }

    // Старт жана финиш
    const startLine = new THREE.Mesh(new THREE.PlaneGeometry(0.7, TRACK_W), new THREE.MeshBasicMaterial({ color: '#ffffff', ...po(-6) }));
    startLine.rotation.x = -Math.PI / 2; startLine.position.set(0, 0.05, 0);
    const finishLine = new THREE.Mesh(new THREE.PlaneGeometry(1.6, TRACK_W), new THREE.MeshBasicMaterial({ map: T.checkerTexture(), ...po(-6) }));
    finishLine.rotation.x = -Math.PI / 2; finishLine.position.set(TRACK_LEN, 0.05, 0);
    scene.add(startLine, finishLine);
    this.addArch(0, 'СТАРТ', '#1f4e9c');
    this.addArch(TRACK_LEN, 'МАРА · ФИНИШ', '#b3122e');

    // Аралык белгилери
    for (const d of [250, 500, 750]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshStandardMaterial({ map: T.signTexture(`${d} м`), side: THREE.DoubleSide }));
      sign.position.set(d, 2.2, -(TRACK_W / 2 + 2.4));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.6), new THREE.MeshStandardMaterial({ color: '#6b4a2b' }));
      pole.position.set(d, 0.8, -(TRACK_W / 2 + 2.4));
      this.scene.add(sign, pole);
    }

    // Желектер (бир геометрия — бардыгы бирге желбирейт)
    this.flagGeo = new THREE.PlaneGeometry(2.4, 1.5, 12, 6);
    this.flagGeo.translate(1.2, 0, 0);
    this.flagBase = Float32Array.from(this.flagGeo.attributes.position.array);
    const flagMat = new THREE.MeshStandardMaterial({ map: T.flagTexture(), side: THREE.DoubleSide, roughness: 0.8 });
    const pennants = ['#1f4e9c', '#2e7d32', '#e9b949', '#b3122e'].map((c) => new THREE.MeshStandardMaterial({ map: T.pennantTexture(c), side: THREE.DoubleSide, roughness: 0.8 }));
    const poleMat = new THREE.MeshStandardMaterial({ color: '#d9d4c7', metalness: 0.3, roughness: 0.4 });
    let fi = 0;
    for (let x = -40; x <= TRACK_LEN + 120; x += 40) {
      for (const s of [-1, 1]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 7.5, 6), poleMat);
        pole.position.set(x, 3.75, s * (TRACK_W / 2 + 3.2));
        const flag = new THREE.Mesh(this.flagGeo, fi % 3 === 0 ? flagMat : pennants[fi % 4]);
        flag.position.set(x, 6.6, s * (TRACK_W / 2 + 3.2));
        flag.castShadow = true;
        this.scene.add(pole, flag);
        fi++;
      }
    }
  }

  addArch(x, text, color) {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: '#f2c14e', metalness: 0.5, roughness: 0.4 });
    const half = TRACK_W / 2 + 1.6;
    for (const s of [-1, 1]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 8.5, 10), poleMat);
      pole.position.set(0, 4.25, s * half);
      pole.castShadow = true;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1, 10), new THREE.MeshStandardMaterial({ color }));
      cap.position.set(0, 9, s * half);
      g.add(pole, cap);
    }
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 0.6, 2.6), new THREE.MeshStandardMaterial({ map: T.bannerTexture(text, color), side: THREE.DoubleSide, roughness: 0.7 }));
    banner.position.set(0, 7.3, 0);
    banner.rotation.y = Math.PI / 2;
    g.add(banner);
    g.position.x = x;
    this.scene.add(g);
  }

  /* ========================== КӨРҮҮЧҮЛӨР ========================== */
  buildCrowd() {
    const clusters = [[-30, 70], [440, 560], [TRACK_LEN - 110, TRACK_LEN + 70]];
    const rows = IS_MOBILE ? 2 : 3;
    const spacing = IS_MOBILE ? 1.5 : 1.1;
    const bodyGeo = new THREE.CapsuleGeometry(0.26, 0.55, 3, 8);
    const headGeo = new THREE.SphereGeometry(0.2, 8, 6);
    const hatGeo = new THREE.ConeGeometry(0.2, 0.32, 8);
    const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d4a078', roughness: 0.8 });
    const hatMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
    const standMat = new THREE.MeshStandardMaterial({ color: '#8a5a2b', roughness: 0.9 });
    const colors = ['#b3122e', '#1f4e9c', '#2e7d32', '#e9b949', '#5b1a2e', '#f4f1ea', '#222', '#7a3f12', '#0e7490'].map((c) => new THREE.Color(c));
    const hatColors = ['#f6f2e8', '#f6f2e8', '#f6f2e8', '#b3122e', '#2b2b2b', '#e9b949'].map((c) => new THREE.Color(c));

    this.crowd = [];
    for (const [a, b] of clusters) {
      const people = [];
      for (const s of [-1, 1]) {
        const standW = rows * 1.3 + 1;
        const zBase = s * (TRACK_W / 2 + 4.4);
        const stand = new THREE.Mesh(new THREE.BoxGeometry(b - a, 0.3, standW), standMat);
        stand.position.set((a + b) / 2, 0.15, zBase + s * (standW / 2 - 0.6));
        stand.receiveShadow = true;
        this.scene.add(stand);
        for (let r = 0; r < rows; r++) {
          const stepH = 0.3 + r * 0.5;
          if (r > 0) {
            const step = new THREE.Mesh(new THREE.BoxGeometry(b - a, stepH, 1.3), standMat);
            step.position.set((a + b) / 2, stepH / 2, zBase + s * r * 1.3);
            this.scene.add(step);
          }
          for (let x = a; x < b; x += spacing + rnd(-0.15, 0.3)) {
            people.push({ x: x + rnd(-0.2, 0.2), y: stepH, z: zBase + s * r * 1.3 + rnd(-0.15, 0.15), face: -s, ph: rnd(0, 6.28), amp: rnd(0.5, 1.2) });
          }
        }
      }
      const n = people.length;
      const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, n);
      const heads = new THREE.InstancedMesh(headGeo, skinMat, n);
      const hats = new THREE.InstancedMesh(hatGeo, hatMat, n);
      people.forEach((p, i) => {
        bodies.setColorAt(i, colors[i % colors.length]);
        hats.setColorAt(i, hatColors[(i * 7) % hatColors.length]);
      });
      bodies.castShadow = true;
      this.scene.add(bodies, heads, hats);
      const cl = { a, b, people, bodies, heads, hats };
      this.updateCrowdCluster(cl, 0, 0);
      this.crowd.push(cl);
    }
  }

  updateCrowdCluster(cl, t, cheer) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const v = new THREE.Vector3();
    cl.people.forEach((p, i) => {
      const jump = Math.max(0, Math.sin(t * (4 + cheer * 5) + p.ph)) * (0.06 + cheer * 0.45) * p.amp;
      const sway = Math.sin(t * 1.5 + p.ph) * 0.05;
      q.setFromAxisAngle(v.set(1, 0, 0), sway);
      m.compose(v.set(p.x, p.y + 0.55 + jump, p.z), q, one);
      cl.bodies.setMatrixAt(i, m);
      m.compose(v.set(p.x, p.y + 1.25 + jump, p.z + sway * 0.3), q, one);
      cl.heads.setMatrixAt(i, m);
      m.compose(v.set(p.x, p.y + 1.48 + jump, p.z + sway * 0.3), q, one);
      cl.hats.setMatrixAt(i, m);
    });
    cl.bodies.instanceMatrix.needsUpdate = true;
    cl.heads.instanceMatrix.needsUpdate = true;
    cl.hats.instanceMatrix.needsUpdate = true;
  }

  /* ============================ ТЫЙЫНДАР ============================ */
  buildCoins() {
    const coinMats = [
      new THREE.MeshStandardMaterial({ color: '#d9a520', metalness: 1, roughness: 0.25, emissive: '#5a3a00', emissiveIntensity: 0.4 }),
      new THREE.MeshStandardMaterial({ map: T.coinTexture(), metalness: 0.9, roughness: 0.3, emissive: '#7a5200', emissiveIntensity: 0.35 }),
    ];
    this.coinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.05, 32);
    this.coinMats = [coinMats[0], coinMats[1], coinMats[1]];
    this.glowTex = T.glowTexture();
    this.coins = [];
    for (let lane = 0; lane < LANES; lane++) {
      const coin = new THREE.Mesh(this.coinGeo, this.coinMats);
      coin.castShadow = true;
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }));
      glow.scale.set(1.3, 1.3, 1);
      coin.add(glow);
      coin.userData = { lane, glow, home: new THREE.Vector3(TRACK_LEN + COIN_AHEAD, 0.05, laneZ(lane) + 1.0) };
      coin.position.copy(coin.userData.home);
      this.scene.add(coin);
      this.coins.push(coin);
    }
    // Учкундар
    const N = 80;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffd76a', size: 0.12, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.sparks.userData.vel = new Float32Array(N * 3);
    this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);
    this.coinLight = new THREE.PointLight('#ffcf4a', 0, 6);
    this.scene.add(this.coinLight);
  }

  resetCoins() {
    for (const c of this.coins) {
      if (c.parent !== this.scene) this.scene.attach(c);
      c.position.copy(c.userData.home);
      c.rotation.set(0, 0, 0);
      c.scale.setScalar(1);
      c.visible = true;
    }
    this.coinLight.intensity = 0;
    this.sparks.material.opacity = 0;
  }

  /* ============================= БАШКЫ КАХАРМАН ============================= */
  buildHero() {
    this.hero = this.makeRacerModel(0, 1);
    this.hero.group.position.copy(HERO_POS);
    this.hero.group.rotation.y = 0.5;
    this.scene.add(this.hero.group);
    // Кичине тегерек «сахна»
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.16, 40), new THREE.MeshStandardMaterial({ map: T.ornamentStrip('#a3122a', '#f2c14e', 6), roughness: 0.8 }));
    disc.position.copy(HERO_POS).add(new THREE.Vector3(0, 0.08, 0));
    disc.receiveShadow = true;
    this.scene.add(disc);
    this.hero.group.position.y = 0.16;
  }

  setHero(horseId, outfitId) {
    if (this.hero && this.hero.horseId === horseId && this.hero.outfitId === outfitId) return;
    const rot = this.hero.group.rotation.y;
    this.scene.remove(this.hero.group);
    this.hero = this.makeRacerModel(horseId, outfitId);
    this.hero.group.position.copy(HERO_POS).add(new THREE.Vector3(0, 0.16, 0));
    this.hero.group.rotation.y = rot;
    this.scene.add(this.hero.group);
  }

  makeRacerModel(horseId, outfitId) {
    const horse = buildHorse(HORSES[horseId] || HORSES[0]);
    const rider = buildRider(OUTFITS[outfitId] || OUTFITS[0]);
    rider.root.position.set(0.02, 1.8, 0);
    rider.baseY = 1.8;
    horse.body.add(rider.root);
    const group = new THREE.Group();
    group.add(horse.root);
    return { group, horse, rider, horseId, outfitId };
  }

  /* ============================== ЖАРЫШЧЫЛАР ============================== */
  setRacers(players, myId) {
    this.myId = myId;
    const seen = new Set();
    for (const p of players) {
      seen.add(p.id);
      let r = this.racers.get(p.id);
      if (r && (r.horseId !== p.horse || r.outfitId !== p.outfit || r.name !== p.name)) {
        this.scene.remove(r.group);
        this.racers.delete(p.id);
        r = null;
      }
      if (!r) {
        const m = this.makeRacerModel(p.horse, p.outfit);
        r = { ...m, id: p.id, name: p.name, dist: 0, display: 0, serverDist: 0, speed: 0, lastT: performance.now(), x: -4, wspeed: 0, lean: 0, raise: 0 };
        const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.labelTexture(p.name, p.id === myId), depthWrite: false }));
        label.scale.set(2.3, 0.5, 1);
        label.position.set(0, 3.35, 0);
        label.renderOrder = 5;
        r.group.add(label);
        r.label = label;
        this.scene.add(r.group);
        this.racers.set(p.id, r);
      }
      r.lane = p.lane;
      r.z = laneZ(p.lane);
      r.group.position.z = r.z;
      r.online = p.online;
      r.group.visible = true;
    }
    for (const [id, r] of this.racers) {
      if (!seen.has(id)) { this.scene.remove(r.group); this.racers.delete(id); }
    }
  }

  resetRace() {
    this.finish = null;
    this.timeScale = this.timeScaleTarget = 1;
    this.cheer = 0;
    this.resetCoins();
    for (const r of this.racers.values()) {
      Object.assign(r, { dist: 0, display: 0, serverDist: 0, speed: 0, x: -4, wspeed: 0, lean: 0, raise: 0, lastT: performance.now() });
      r.group.position.x = -4;
      if (r.label) r.label.visible = true;
    }
  }

  updateState(list) {
    const now = performance.now();
    for (const [id, dist, speed] of list) {
      const r = this.racers.get(id);
      if (!r) continue;
      r.serverDist = dist;
      r.speed = speed;
      r.lastT = now;
    }
  }

  /** Кайра кошулганда — дароо орунга коюу */
  snapState(list) {
    this.updateState(list);
    for (const [id, dist] of list) {
      const r = this.racers.get(id);
      if (r) { r.display = dist; r.x = dist * TRACK_LEN; r.group.position.x = r.x; }
    }
  }

  leader() {
    let best = null;
    for (const r of this.racers.values()) if (!best || r.display > best.display) best = r;
    return best;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.snapCam = true;
    if (mode === 'lobby') this.resetRace();
    if (mode === 'home' || mode === 'preview') {
      this.timeScale = this.timeScaleTarget = 1;
    }
  }

  setFocus(id) { this.focusId = id; }
  toggleCam() { this.camStyle = this.camStyle === 'behind' ? 'side' : this.camStyle === 'side' ? 'wide' : 'behind'; return this.camStyle; }
  setViewShift(x, y) { this.viewShift = { x, y }; this.applyView(); }

  /* ========================= ТЫЙЫН ЭҢҮҮ ФИНАЛЫ ========================= */
  startFinish(winnerId, finalList, callbacks = {}) {
    if (finalList) this.updateState(finalList);
    const r = this.racers.get(winnerId);
    if (!r) { callbacks.onShow && callbacks.onShow(); return; }
    this.mode = 'finish';
    const coin = this.coins[r.lane];
    // Колдун толук эңкейгендеги абалын өлчөп, тыйынды дал ошол жерге коёбуз
    const saved = { lean: r.lean, raise: r.raise };
    animateRider(r.rider, 0, 0, 0, 1, 0);
    r.group.updateMatrixWorld(true);
    const hand = new THREE.Vector3();
    r.rider.arms.right.hand.getWorldPosition(hand);
    const off = hand.sub(r.group.position);
    animateRider(r.rider, 0, 0, 0, saved.lean, saved.raise);
    coin.position.set(TRACK_LEN + COIN_AHEAD, 0.05, r.z + off.z);
    this.finish = {
      r, coin, off, t: 0, real: 0, grabbed: false, grabT: 0, shown: false, cb: callbacks,
      speed: THREE.MathUtils.clamp(r.wspeed || 14, 12, 24),
    };
    r.label.visible = false;
    this.timeScaleTarget = 0.85;
    for (const o of this.racers.values()) {
      if (o !== r) { o.cineSpeed = Math.max(6, o.wspeed || 8); }
    }
  }

  updateFinish(dt, sdt) {
    const F = this.finish;
    if (!F) return;
    const { r, coin } = F;
    F.real += dt;
    const handX = r.x + F.off.x;
    const toCoin = coin.position.x - handX;

    if (!F.grabbed) {
      // Жакындаганда — жай кыймыл
      if (toCoin < 26) this.timeScaleTarget = 0.22;
      r.lean = 1 - THREE.MathUtils.smoothstep(toCoin, 3, 22);
      r.x += F.speed * sdt;
      if (toCoin <= 0.05 && r.lean > 0.9) {
        F.grabbed = true;
        F.grabT = F.real;
        r.rider.arms.right.hand.attach(coin);
        coin.userData.grabFrom = coin.position.clone();
        this.cheer = 1;
        this.burstSparks(coin);
        F.cb.onGrab && F.cb.onGrab();
      }
    } else {
      const k = F.real - F.grabT;
      F.speed = Math.max(3.5, F.speed - sdt * 4);
      r.x += F.speed * sdt;
      r.lean = Math.max(0, r.lean - sdt * 1.1);
      r.raise = Math.min(1, r.raise + sdt * (r.lean < 0.5 ? 1.4 : 0.3));
      if (k > 0.6) this.timeScaleTarget = 0.6;
      if (k > 2.2) this.timeScaleTarget = 1;
      // Тыйын колго жабышып, жаркырайт
      coin.position.lerp(new THREE.Vector3(0.0, -0.05, 0), Math.min(1, dt * 6));
      coin.rotation.x += dt * 2;
      coin.rotation.z += dt * 3;
      coin.scale.setScalar(THREE.MathUtils.lerp(coin.scale.x, 1.5, Math.min(1, dt * 3)));
      const wp = new THREE.Vector3();
      coin.getWorldPosition(wp);
      this.coinLight.position.copy(wp);
      this.coinLight.intensity = 6 + Math.sin(F.real * 10) * 2;
      coin.userData.glow.material.opacity = 0.8 + Math.sin(F.real * 12) * 0.2;
      coin.userData.glow.scale.setScalar(1.8 + Math.sin(F.real * 6) * 0.3);
      if (!F.shown && k > 2.4) {
        F.shown = true;
        F.cb.onShow && F.cb.onShow();
      }
    }
    r.display = r.x / TRACK_LEN;
    r.group.position.x = r.x;
    // Калган аттар акырындап токтойт
    for (const o of this.racers.values()) {
      if (o === r) continue;
      o.cineSpeed = Math.max(0, (o.cineSpeed || 0) - sdt * 2.5);
      o.x += o.cineSpeed * sdt;
      o.group.position.x = o.x;
      o.wspeed = o.cineSpeed;
    }
    r.wspeed = F.speed;
  }

  burstSparks(coin) {
    const wp = new THREE.Vector3();
    coin.getWorldPosition(wp);
    const pos = this.sparks.geometry.attributes.position;
    const vel = this.sparks.userData.vel;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, wp.x, wp.y, wp.z);
      const a = Math.random() * Math.PI * 2, u = Math.random();
      vel[i * 3] = Math.cos(a) * u * 3;
      vel[i * 3 + 1] = rnd(1.5, 5);
      vel[i * 3 + 2] = Math.sin(a) * u * 3;
    }
    pos.needsUpdate = true;
    this.sparks.material.opacity = 1;
  }

  updateSparks(dt) {
    const m = this.sparks.material;
    if (m.opacity <= 0) return;
    const pos = this.sparks.geometry.attributes.position;
    const vel = this.sparks.userData.vel;
    for (let i = 0; i < pos.count; i++) {
      vel[i * 3 + 1] -= 6 * dt;
      pos.setXYZ(i, pos.getX(i) + vel[i * 3] * dt, pos.getY(i) + vel[i * 3 + 1] * dt, pos.getZ(i) + vel[i * 3 + 2] * dt);
    }
    pos.needsUpdate = true;
    m.opacity = Math.max(0, m.opacity - dt * 0.35);
  }

  /* ============================== ЦИКЛ ============================== */
  frame() {
    const dt = Math.min(0.05, this.clock.getDelta());
    this.timeScale += (this.timeScaleTarget - this.timeScale) * Math.min(1, dt * 3);
    const sdt = dt * this.timeScale;
    this.time += dt;

    // Желектер
    const fp = this.flagGeo.attributes.position;
    const base = this.flagBase;
    for (let i = 0; i < fp.count; i++) {
      const x = base[i * 3];
      fp.setZ(i, Math.sin(x * 2.2 - this.time * 5) * 0.18 * (x / 2.4));
    }
    fp.needsUpdate = true;
    this.clouds.children.forEach((c, i) => { c.position.x += dt * (2 + (i % 3)); if (c.position.x > TRACK_LEN + 700) c.position.x = -700; });

    // Тыйындар жылтылдайт
    for (const c of this.coins) {
      if (c.parent === this.scene) {
        c.rotation.y += dt * 0.8;
        c.userData.glow.material.opacity = 0.45 + Math.sin(this.time * 3 + c.userData.lane) * 0.2;
      }
    }
    this.updateSparks(sdt);

    // Аттар
    if (this.mode === 'home' || this.mode === 'preview') {
      animateHorse(this.hero.horse, dt, 0);
      animateRider(this.hero.rider, dt, 0, this.hero.horse.phase, 0, 0, 0);
      if (this.mode === 'preview') this.hero.group.rotation.y += dt * 0.45;
    }
    if (this.mode === 'lobby' || this.mode === 'race' || this.mode === 'finish') {
      const now = performance.now();
      if (this.mode === 'finish') this.updateFinish(dt, sdt);
      for (const r of this.racers.values()) {
        if (this.mode === 'lobby') {
          r.x += (-4 - r.x) * Math.min(1, dt * 5);
          r.wspeed = 0;
        } else if (this.mode === 'race') {
          const pred = r.serverDist + r.speed * Math.min(1.5, (now - r.lastT) / 1000);
          r.display += (pred - r.display) * Math.min(1, dt * 5);
          const nx = r.display * TRACK_LEN;
          const v = (nx - r.x) / Math.max(dt, 1e-3);
          r.wspeed += (v - r.wspeed) * Math.min(1, dt * 4);
          r.x = nx;
        }
        r.group.position.x = r.x;
        if (r.label && this.mode !== 'finish') {
          const d = Math.hypot(this.camera.position.x - r.x, this.camera.position.z - r.z);
          r.label.visible = d > 6.5;
        }
        animateHorse(r.horse, sdt, r.wspeed);
        animateRider(r.rider, sdt, r.horse.run, r.horse.phase, r.lean, r.raise, 0);
      }
    }

    // Көрүүчүлөр (камерага жакын топтор гана жандырылат)
    this.cheer = Math.max(0, this.cheer - dt * 0.05);
    const near = (this.mode === 'race' || this.mode === 'finish') ? 0.35 : 0;
    for (const cl of this.crowd) {
      const cx = this.camera.position.x;
      if (cx > cl.a - 220 && cx < cl.b + 220) this.updateCrowdCluster(cl, this.time, Math.max(this.cheer, near));
    }

    this.updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  updateCamera(dt) {
    const cam = this.camera;
    const want = new THREE.Vector3();
    const look = new THREE.Vector3();
    let k = 1 - Math.exp(-dt * 3);
    let followAnchor = null;
    const portrait = innerHeight > innerWidth;

    if (this.mode === 'home') {
      const a = this.time * 0.12 + 0.6;
      const R = portrait ? 11 : 8.5;
      want.set(HERO_POS.x + Math.cos(a) * R, 2.6 + Math.sin(this.time * 0.3) * 0.3, HERO_POS.z + Math.sin(a) * R);
      look.copy(HERO_POS).add(new THREE.Vector3(0, 1.5, 0));
      k = 1 - Math.exp(-dt * 1.5);
    } else if (this.mode === 'preview') {
      want.copy(HERO_POS).add(new THREE.Vector3(portrait ? 6.2 : 5.2, 2.4, portrait ? 6.2 : 5.2));
      look.copy(HERO_POS).add(new THREE.Vector3(0, 1.45, 0));
    } else if (this.mode === 'lobby') {
      const sway = Math.sin(this.time * 0.25) * 4;
      want.set(16, portrait ? 9 : 6.5, (portrait ? 30 : 22) + sway);
      look.set(-4, 1.2, 0);
      k = 1 - Math.exp(-dt * 1.5);
    } else if (this.mode === 'race') {
      const r = (this.focusId && this.racers.get(this.focusId)) || this.leader();
      if (r) {
        const x = r.x, z = r.z;
        followAnchor = new THREE.Vector3(x, 0, 0);
        if (this.lastFollow !== r) { this.lastFollow = r; this.hadAnchor = false; }
        const far = portrait ? 1.35 : 1;
        if (this.camStyle === 'behind') {
          want.set(x - 9 * far, 3.8 * far, z * 0.6 + 4.5 * far);
          look.set(x + 7, 1.3, z * 0.5);
        } else if (this.camStyle === 'side') {
          want.set(x + 1, 2.6, z + 12 * far);
          look.set(x + 2, 1.4, z);
        } else {
          want.set(x - 18 * far, 11 * far, 22 * far);
          look.set(x + 6, 0, 0);
        }
        k = 1 - Math.exp(-dt * 4);
      }
    } else if (this.mode === 'finish' && this.finish) {
      const F = this.finish;
      const r = F.r;
      const x = r.x, z = r.z;
      followAnchor = new THREE.Vector3(x, 0, 0);
      if (this.lastFollow !== r) { this.lastFollow = r; this.hadAnchor = false; }
      if (!F.grabbed) {
        // Капталдан, тыйын тараптан, төмөнүрөөк
        want.set(x + 3.2, 1.35 + (portrait ? 0.6 : 0), z + 6.5 * (portrait ? 1.65 : 1));
        look.set(x + (portrait ? 0.3 : 1.2), 0.85, z + 0.6);
        k = 1 - Math.exp(-dt * 5);
      } else {
        const t = Math.min(1, (F.real - F.grabT) / 3);
        const ang = THREE.MathUtils.lerp(Math.PI / 2, 0.35, t);
        const R = THREE.MathUtils.lerp(6.5, 7.5, t) * (portrait ? 1.6 : 1);
        want.set(x + Math.cos(ang) * R + 1.5, THREE.MathUtils.lerp(1.4, 2.6, t), z + Math.sin(ang) * R);
        look.set(x + 0.6, THREE.MathUtils.lerp(1.0, 2.4, t), z + 0.3);
        k = 1 - Math.exp(-dt * 3);
      }
    }
    if (want.lengthSq() > 0) {
      if (this.snapCam) { k = 1; this.snapCam = false; }
      // Камера аттын абалына салыштырмалуу жылмакай ээрчийт (FPS аз болсо да артта калбайт)
      const anchor = this.camAnchor || (this.camAnchor = new THREE.Vector3());
      const prev = anchor.clone();
      anchor.copy(followAnchor || look);
      if (followAnchor && this.hadAnchor) {
        const d = anchor.clone().sub(prev);
        cam.position.add(d);
        this.camTarget.add(d);
      }
      this.hadAnchor = !!followAnchor;
      cam.position.lerp(want, k);
      this.camTarget.lerp(look, k);
      cam.lookAt(this.camTarget);
    }
    // Көлөкө камерага ээрчийт
    const f = this.camTarget;
    this.sun.position.set(f.x + 40, 70, f.z + 30);
    this.sun.target.position.copy(f);
  }

  applyView() {
    const w = innerWidth, h = innerHeight;
    const { x, y } = this.viewShift;
    if (x || y) this.camera.setViewOffset(w, h, x * w, y * h, w, h);
    else this.camera.clearViewOffset();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = h > w ? 68 : 55;
    this.camera.updateProjectionMatrix();
    this.applyView();
  }
}

export { laneZ, IS_MOBILE };
