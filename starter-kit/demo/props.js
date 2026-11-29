// Set dressing for "Sunstone Mesas": structures, vegetation, life and landmarks.
// Static parts go through MergeBuilder (one mesh per material), repeated parts through Instancer,
// animated parts return an update(t) that is a pure function of time.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, flat, mesh, addSway, RAMP_SOFT } from '../engine/toon.js';
import { MergeBuilder, Instancer, mat, mergeParts } from '../engine/build.js';
import { blotch, planks, stripes, weave, plaster, blocks, signBoard, glowSprite, strata } from '../engine/textures.js';
import { LAYER_OVERLAY } from '../engine/ink.js';
import { mulberry32, lerp, clamp } from '../engine/core.js';

const PI = Math.PI;
let _tex = null;
export function TEXTURES() {
  if (_tex) return _tex;
  _tex = {
    plank: planks({ count: 4, base: '#CF9A62', dark: '#97663A', seam: '#4A2E1A', seed: 12 }),
    plankDark: planks({ count: 3, base: '#9E6B42', dark: '#74482A', seam: '#3B2416', seed: 13 }),
    tent: stripes({ colors: ['#3CC8B4', '#FFF1D6', '#3CC8B4', '#FF7A6B', '#FFF1D6'], widths: [3, 2, 3, 1, 2], repeat: [2, 1] }),
    awning: stripes({ colors: ['#FF7A6B', '#FFF1D6'], repeat: [4, 1] }),
    sail: stripes({ colors: ['#FFF6E6', '#FFF6E6', '#FF7A6B'], widths: [3, 3, 1], repeat: [3, 1] }),
    hull: stripes({ colors: ['#FFFFFF', '#2E79C6', '#FFFFFF', '#E8574A'], widths: [6, 1, 1, 2], vertical: false }),
    buoy: stripes({ colors: ['#E8574A', '#FFFFFF'], vertical: false, repeat: [1, 3] }),
    plaster: plaster({ base: '#F4D8B0', spot: '#EBC79A', seed: 41 }),
    plasterLight: plaster({ base: '#FAE6C8', spot: '#F1D6B0', seed: 42 }),
    stone: blocks({ base: '#EADBC2', alt: '#DDC9A8', mortar: '#A48C6C', rows: 6, cols: 2, glyphRow: 2, seed: 23 }),
    stonePlain: blocks({ base: '#E8D7BC', alt: '#D9C3A2', mortar: '#A48C6C', rows: 4, cols: 2, seed: 24 }),
    bark: blotch({ base: '#9A6438', spot: '#7E4F2C', scale: 6, threshold: 0.5, seed: 31 }),
    clay: blotch({ base: '#E0874F', spot: '#CF7442', speckle: '#F4B183', speckleCount: 60, scale: 4, seed: 51 }),
    banner: weave({ base: '#E8574A', w: 256, h: 512, bands: [{ v0: 0.12, v1: 0.22, kind: 'zigzag', bg: '#FFF1D6', fg: '#FFC93C', count: 6 }, { v0: 0.45, v1: 0.6, kind: 'diamond', bg: '#C9463B', fg: '#FFC93C', fg2: '#3CC8B4', count: 3 }, { v0: 0.8, v1: 0.84, kind: 'stripe', fg: '#FFF1D6' }] }),
    banner2: weave({ base: '#3CC8B4', w: 256, h: 512, bands: [{ v0: 0.1, v1: 0.2, kind: 'zigzag', bg: '#FFF1D6', fg: '#6C5CE7', count: 6 }, { v0: 0.42, v1: 0.58, kind: 'diamond', bg: '#2FA89A', fg: '#FFF1D6', fg2: '#FFC93C', count: 3 }] }),
    blanket: stripes({ colors: ['#6C5CE7', '#FFC93C', '#FF7A6B', '#FFF1D6', '#3CC8B4'], vertical: false, repeat: [1, 2] }),
    rock: blotch({ base: '#EFD3B4', spot: '#E1BE98', speckle: '#FAE6CC', speckleCount: 160, scale: 4, seed: 21 }),
  };
  return _tex;
}

let _mat = null;
export function MATERIALS() {
  if (_mat) return _mat;
  const T = TEXTURES();
  _mat = {
    plank: toon('#FFFFFF', { map: T.plank }), plankDark: toon('#FFFFFF', { map: T.plankDark }),
    tent: toon('#FFFFFF', { map: T.tent, side: THREE.DoubleSide }), awning: toon('#FFFFFF', { map: T.awning, side: THREE.DoubleSide }),
    sail: toon('#FFFFFF', { map: T.sail, side: THREE.DoubleSide }), hull: toon('#FFFFFF', { map: T.hull, side: THREE.DoubleSide }),
    buoy: toon('#FFFFFF', { map: T.buoy }),
    plaster: toon('#FFFFFF', { map: T.plaster }), plasterLight: toon('#FFFFFF', { map: T.plasterLight }),
    stone: toon('#FFFFFF', { map: T.stone }), stonePlain: toon('#FFFFFF', { map: T.stonePlain }),
    bark: toon('#FFFFFF', { map: T.bark }), clay: toon('#FFFFFF', { map: T.clay }),
    banner: toon('#FFFFFF', { map: T.banner, side: THREE.DoubleSide }), banner2: toon('#FFFFFF', { map: T.banner2, side: THREE.DoubleSide }),
    blanket: toon('#FFFFFF', { map: T.blanket, side: THREE.DoubleSide }),
    rock: toon('#FFFFFF', { map: T.rock }),
    iron: toon('#4B4560'), gold: toon('#FFC93C', { emissive: '#8A5200', emissiveIntensity: 0.25 }),
    door: toon('#7A4A2A'), dark: toon('#2B2140'), teal: toon('#3CC8B4'), red: toon('#E8574A'), chili: toon('#E63B2E'),
    cream: toon('#FFF1D6'), rope: toon('#D9B77E'), ash: toon('#4A3F3A'), ember: toon('#FF5A1F', { emissive: '#FF3D00', emissiveIntensity: 0.9 }),
    flameA: toon('#FFE27A', { emissive: '#FFB000', emissiveIntensity: 1.8 }), flameB: toon('#FF8A3D', { emissive: '#FF5A00', emissiveIntensity: 1.6 }),
    pebble: toon('#C9BFB4'), wood: toon('#B07A4A'),
  };
  return _mat;
}

// ---------------------------------------------------------------------------------------------
// Camp: striped tent, campfire with flames and smoke, crates, barrel, signpost, log seats.
// ---------------------------------------------------------------------------------------------
export function buildCamp(scene, { x, y, z, yaw = 0, seed = 3 }) {
  const M = MATERIALS();
  const b = new MergeBuilder();
  const g = new THREE.Group();
  g.position.set(x, y, z); g.rotation.y = yaw;
  scene.add(g);
  // Tent (4-sided) with door, ridge pole and pennant.
  b.add(new THREE.CylinderGeometry(0.03, 1.2, 1.5, 4, 1, true), M.tent, mat([0, 0.75, 0], [0, PI / 4, 0]));
  const door = new THREE.Shape(); door.moveTo(-0.32, 0); door.lineTo(0.32, 0); door.lineTo(0, 0.95); door.closePath();
  b.add(new THREE.ShapeGeometry(door), M.dark, mat([0, 0.02, 0.86], [-0.5, 0, 0]));
  b.add(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), M.wood, mat([0, 1.7, 0]));
  const pen = new THREE.Shape(); pen.moveTo(0, 0); pen.lineTo(0.42, -0.1); pen.lineTo(0, -0.22); pen.closePath();
  b.add(new THREE.ShapeGeometry(pen), M.red, mat([0.02, 1.96, 0]));
  // Tent pegs and guy ropes.
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 4), M.rope, mat([s * 1.15, 0.6, 0.0], [0, 0, s * 0.95]));
    b.add(new THREE.CylinderGeometry(0.03, 0.02, 0.15, 5), M.wood, mat([s * 1.65, 0.05, 0]));
  }
  // Campfire stones, logs, embers.
  const fire = [1.9, 0, 1.6];
  const rand = mulberry32(seed);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * PI * 2;
    b.add(new THREE.DodecahedronGeometry(0.13 + rand() * 0.05, 0), M.pebble, mat([fire[0] + Math.cos(a) * 0.48, 0.07, fire[2] + Math.sin(a) * 0.48], [rand() * 3, rand() * 3, rand() * 3], [1, 0.75, 1]));
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2 + 0.3;
    b.add(new THREE.CylinderGeometry(0.055, 0.06, 0.62, 7), M.bark, mat([fire[0] + Math.cos(a) * 0.12, 0.16, fire[2] + Math.sin(a) * 0.12], [Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1]));
  }
  b.add(new THREE.SphereGeometry(0.2, 10, 6), M.ember, mat([fire[0], 0.05, fire[2]], [0, 0, 0], [1, 0.35, 1]));
  // Log seats.
  b.add(new THREE.CylinderGeometry(0.16, 0.17, 1.1, 10), M.bark, mat([fire[0] + 1.05, 0.16, fire[2] - 0.2], [0, 0.4, PI / 2]));
  b.add(new THREE.CylinderGeometry(0.15, 0.16, 0.9, 10), M.bark, mat([fire[0] - 0.2, 0.15, fire[2] + 1.05], [0, -0.3, PI / 2]));
  // Crates and barrel.
  b.add(new THREE.BoxGeometry(0.62, 0.62, 0.62), M.plank, mat([-1.5, 0.31, 1.0], [0, 0.3, 0]));
  b.add(new THREE.BoxGeometry(0.5, 0.5, 0.5), M.plankDark, mat([-1.45, 0.87, 0.95], [0, 0.85, 0]));
  b.add(new THREE.BoxGeometry(0.55, 0.55, 0.55), M.plank, mat([-2.15, 0.275, 0.55], [0, -0.2, 0]));
  b.add(new THREE.CylinderGeometry(0.27, 0.24, 0.72, 16), M.plankDark, mat([-1.0, 0.36, 1.75]));
  for (const hy of [0.14, 0.58]) b.add(new THREE.TorusGeometry(0.262, 0.018, 6, 24), M.iron, mat([-1.0, hy, 1.75], [PI / 2, 0, 0]));
  // Clay pots.
  const pot = new THREE.LatheGeometry([[0, 0], [0.16, 0.02], [0.22, 0.14], [0.2, 0.3], [0.12, 0.38], [0.14, 0.44], [0.0, 0.44]].map(([a, c]) => new THREE.Vector2(a, c)), 14);
  b.add(pot, M.clay, mat([0.9, 0, 1.25], [0, 0, 0], 0.9));
  b.add(pot, M.clay, mat([1.15, 0, 0.95], [0, 1, 0], 0.65));
  b.build(g);
  // Signpost with painted boards (text drawn again after fonts load).
  const sign1 = signBoard({ text: 'SUNSTONE MESAS', base: '#D9A26A', font: '800 52px Rubik' });
  const sign2 = signBoard({ text: 'COPPERLEAF  ➜', base: '#C98F57', font: '800 54px Rubik' });
  const sg = new THREE.Group(); sg.position.set(-0.4, 0, 2.3); sg.rotation.y = 0.5; g.add(sg);
  sg.add(mesh(new THREE.CylinderGeometry(0.06, 0.075, 2.1, 8).translate(0, 1.05, 0), M.bark));
  const b1 = mesh(new THREE.BoxGeometry(1.25, 0.3, 0.05), toon('#FFFFFF', { map: sign1 })); b1.position.set(0.25, 1.75, 0.05); sg.add(b1);
  const b2 = mesh(new THREE.BoxGeometry(1.05, 0.26, 0.05), toon('#FFFFFF', { map: sign2 })); b2.position.set(-0.15, 1.38, 0.05); b2.rotation.y = -0.35; sg.add(b2);
  // Flames (animated) and smoke.
  const flames = [[M.flameB, 0.2, 0.55, 0], [M.flameA, 0.13, 0.42, 1.7], [M.flameA, 0.09, 0.3, 3.1]].map(([m, r, h, ph]) => {
    const f = mesh(new THREE.ConeGeometry(r, h, 7).translate(0, h / 2, 0), m, { cast: false });
    f.position.set(fire[0], 0.12, fire[2]); f.userData.ph = ph; g.add(f); return f;
  });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: '#FFA03A', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
  glow.scale.setScalar(1.6); glow.position.set(fire[0], 0.45, fire[2]); glow.layers.set(LAYER_OVERLAY); g.add(glow);
  const smoke = smokeColumn({ count: 12, color: '#ECE8F2', rise: 3.0, spread: 0.45, size: 0.19, period: 3.2 });
  smoke.mesh.position.set(fire[0], 0.6, fire[2]); g.add(smoke.mesh);
  const fireWorld = new THREE.Vector3(...fire).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(new THREE.Vector3(x, y, z));
  return {
    fireWorld, signs: [sign1, sign2],
    update(t) {
      flames.forEach((f, i) => {
        const k = 1 + 0.18 * Math.sin(t * 17 + f.userData.ph) + 0.1 * Math.sin(t * 29 + i);
        f.scale.set(1 + 0.08 * Math.sin(t * 13 + i), k, 1 + 0.08 * Math.cos(t * 11 + i));
        f.rotation.y = t * (1 + i * 0.5);
      });
      glow.material.opacity = 0.6 + 0.12 * Math.sin(t * 19);
      smoke.update(t);
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Smoke column: puffs rise, grow and fade on a loop (pure function of t).
// ---------------------------------------------------------------------------------------------
export function smokeColumn({ count = 10, color = '#EEEAF4', rise = 3, spread = 0.4, size = 0.25, period = 3, seed = 7 }) {
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshToonMaterial({ color, gradientMap: RAMP_SOFT, transparent: true, opacity: 0.85 }), count);
  m.layers.set(LAYER_OVERLAY); m.frustumCulled = false;
  const r = mulberry32(seed);
  const seeds = Array.from({ length: count }, () => [r(), r(), r()]);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
  return {
    mesh: m,
    update(t) {
      for (let i = 0; i < count; i++) {
        const [a, b2, c] = seeds[i];
        const k = ((t / period) + i / count + a * 0.1) % 1;
        const sz = size * (0.5 + 1.6 * k) * Math.sin(PI * Math.min(1, k * 1.15));
        V.set(Math.sin(k * 5 + a * 6) * spread * k + (b2 - 0.5) * 0.2, k * rise, Math.cos(k * 4 + c * 6) * spread * k * 0.6 + (c - 0.5) * 0.2);
        M4.compose(V, Q, S.setScalar(Math.max(1e-4, sz)));
        m.setMatrixAt(i, M4);
      }
      m.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Shrine gateway (around the sunstone) and stone arch gate (level goal), with banners.
// ---------------------------------------------------------------------------------------------
function cloth(material, w, h, segsY = 10) {
  const geo = new THREE.PlaneGeometry(w, h, 2, segsY).translate(0, -h / 2, 0);
  const base = geo.attributes.position.array.slice();
  const m = mesh(geo, material);
  m.userData.update = (t, ph = 0, amp = 0.08) => {
    const arr = geo.attributes.position.array;
    for (let i = 0; i < arr.length; i += 3) {
      const yy = -base[i + 1] / h;
      arr[i + 2] = Math.sin(t * 3.2 + yy * 5 + ph) * amp * yy + Math.sin(t * 5.1 + base[i] * 4 + ph) * amp * 0.3 * yy;
    }
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  };
  return m;
}

function sunEmblem(b, M, m4) {
  b.add(new THREE.CylinderGeometry(0.32, 0.32, 0.08, 24), M.gold, m4.clone().multiply(mat([0, 0, 0], [PI / 2, 0, 0])));
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2;
    b.add(new THREE.ConeGeometry(0.07, 0.2, 4), M.gold, m4.clone().multiply(mat([Math.cos(a) * 0.43, Math.sin(a) * 0.43, 0], [0, 0, a - PI / 2])));
  }
}

export function buildShrineGate(scene, { x, y, z, yaw = 0, span = 3.2, height = 2.5 }) {
  const M = MATERIALS();
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; scene.add(g);
  const b = new MergeBuilder();
  for (const s of [-1, 1]) {
    const px = s * span / 2;
    b.add(new THREE.BoxGeometry(0.9, 0.3, 0.9), M.stonePlain, mat([px, 0.15, 0]));
    b.add(new THREE.CylinderGeometry(0.3, 0.35, height, 12), M.stone, mat([px, 0.3 + height / 2, 0]));
    b.add(new THREE.BoxGeometry(0.82, 0.22, 0.82), M.stonePlain, mat([px, 0.3 + height + 0.11, 0]));
  }
  const top = 0.3 + height + 0.22;
  b.add(new THREE.BoxGeometry(span + 1.1, 0.36, 0.62), M.stonePlain, mat([0, top + 0.18, 0]));
  b.add(new THREE.BoxGeometry(span + 0.5, 0.16, 0.5), M.stone, mat([0, top + 0.44, 0]));
  sunEmblem(b, M, mat([0, top + 0.95, 0.05]));
  // Rubble and offerings at the pillar feet.
  const r = mulberry32(5);
  for (let i = 0; i < 8; i++) b.add(new THREE.DodecahedronGeometry(0.12 + r() * 0.12, 0), M.stonePlain, mat([(r() - 0.5) * (span + 1.6), 0.06, (r() - 0.5) * 1.2], [r() * 3, r() * 3, 0], [1, 0.7, 1]));
  b.build(g);
  const banners = [-1, 1].map((s, i) => { const c = cloth(i ? M.banner2 : M.banner, 0.55, 1.5); c.position.set(s * (span / 2 - 0.6), top, 0.33); g.add(c); return c; });
  return { update(t) { banners.forEach((c, i) => c.userData.update(t, i * 1.3, 0.07)); } };
}

// Sun shrine: a low gateway the camera can pass over. Two carved pillars with stone braziers that
// ignite when the sunstone is taken, banners, and a mosaic floor ring around the pickup.
export function buildSunShrine(scene, { x, y, z, yaw = 0, span = 3.3, height = 1.25 }) {
  const M = MATERIALS();
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; scene.add(g);
  const b = new MergeBuilder();
  const bowl = new THREE.LatheGeometry([[0, 0], [0.16, 0.0], [0.2, 0.06], [0.34, 0.2], [0.38, 0.3], [0.33, 0.31], [0.18, 0.18], [0, 0.16]].map(([a, c]) => new THREE.Vector2(a, c)), 16);
  const tops = [];
  for (const s2 of [-1, 1]) {
    const px = s2 * span / 2;
    b.add(new THREE.BoxGeometry(0.85, 0.24, 0.85), M.stonePlain, mat([px, 0.12, 0]));
    b.add(new THREE.CylinderGeometry(0.28, 0.33, height, 12), M.stone, mat([px, 0.24 + height / 2, 0]));
    b.add(new THREE.BoxGeometry(0.72, 0.18, 0.72), M.stonePlain, mat([px, 0.24 + height + 0.09, 0]));
    b.add(bowl, M.stonePlain, mat([px, 0.24 + height + 0.18, 0]));
    b.add(new THREE.TorusGeometry(0.36, 0.035, 6, 24), M.gold, mat([px, 0.24 + height + 0.47, 0], [PI / 2, 0, 0]));
    tops.push([px, 0.24 + height + 0.5, 0]);
  }
  // Mosaic floor ring (sun tiles) and scattered rubble.
  const r = mulberry32(5);
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * PI * 2;
    b.add(new THREE.BoxGeometry(0.42, 0.06, 0.3), i % 2 ? M.stonePlain : M.stone, mat([Math.cos(a) * 1.25, 0.03, Math.sin(a) * 1.25], [0, -a, 0]));
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * PI * 2;
    b.add(new THREE.BoxGeometry(0.2, 0.05, 0.5), M.gold, mat([Math.cos(a) * 0.62, 0.035, Math.sin(a) * 0.62], [0, -a + PI / 2, 0]));
  }
  for (let i = 0; i < 8; i++) b.add(new THREE.DodecahedronGeometry(0.1 + r() * 0.12, 0), M.stonePlain, mat([(r() - 0.5) * (span + 1.8), 0.06, (r() - 0.5) * 1.6], [r() * 3, r() * 3, 0], [1, 0.7, 1]));
  b.build(g);
  const banners = [-1, 1].map((s2, i) => { const c = cloth(i ? M.banner2 : M.banner, 0.42, 1.0); c.position.set(s2 * span / 2, 0.24 + height + 0.05, 0.3); g.add(c); return c; });
  // Flames: dormant embers until the sunstone is collected.
  const glowTex = glowSprite();
  const fires = tops.map(([px, py, pz], i) => {
    const fg = new THREE.Group(); fg.position.set(px, py, pz); g.add(fg);
    const fl = [[M.flameB, 0.22, 0.6, 0], [M.flameA, 0.14, 0.45, 1.7], [M.flameA, 0.1, 0.32, 3.2]].map(([m, rr, hh, ph]) => {
      const f = mesh(new THREE.ConeGeometry(rr, hh, 7).translate(0, hh / 2, 0), m, { cast: false }); f.userData.ph = ph + i; fg.add(f); return f;
    });
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#FFB040', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
    glow.scale.setScalar(1.9); glow.position.y = 0.35; glow.layers.set(LAYER_OVERLAY); fg.add(glow);
    return { fl, glow };
  });
  return {
    update(t, lit = 0) {
      banners.forEach((c, i) => c.userData.update(t, i * 1.3, 0.06));
      fires.forEach(({ fl, glow }, i) => {
        const k = lit > 0 ? Math.min(1, lit) : 0;
        fl.forEach((f, j) => {
          const fl2 = 1 + 0.2 * Math.sin(t * 17 + f.userData.ph) + 0.1 * Math.sin(t * 29 + j);
          const pop = k < 1 ? k * (1 + 0.4 * Math.sin(k * PI)) : 1;
          f.scale.set(Math.max(1e-3, pop * (1 + 0.08 * Math.sin(t * 13 + j))), Math.max(1e-3, pop * fl2), Math.max(1e-3, pop));
          f.visible = k > 0.001;
          f.rotation.y = t * (1 + j * 0.5);
        });
        glow.material.opacity = (0.65 + 0.12 * Math.sin(t * 19 + i)) * k;
      });
    },
  };
}

export function buildArchGate(scene, { x, y, z, yaw = 0, span = 4.0, height = 2.3, poles = 3.0 }) {
  const M = MATERIALS();
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw; scene.add(g);
  const b = new MergeBuilder();
  const R = span / 2;
  for (const s of [-1, 1]) {
    b.add(new THREE.BoxGeometry(1.0, 0.35, 1.0), M.stonePlain, mat([s * R, 0.175, 0]));
    b.add(new THREE.BoxGeometry(0.75, height, 0.75), M.stone, mat([s * R, 0.35 + height / 2, 0]));
  }
  const cy = 0.35 + height;
  const N = 9;
  for (let i = 0; i < N; i++) {
    const a = PI - (i + 0.5) * (PI / N);
    b.add(new THREE.BoxGeometry(0.75, 0.62, 0.8), M.stonePlain, mat([Math.cos(a) * R, cy + Math.sin(a) * R, 0], [0, 0, a - PI / 2]));
  }
  sunEmblem(b, M, mat([0, cy + R + 0.05, 0.42]));
  // Poles for pennant strings.
  const polePos = [-1, 1].map((s) => [s * (R + poles), 0, -0.2]);
  for (const p of polePos) {
    b.add(new THREE.CylinderGeometry(0.06, 0.075, 3.1, 8), M.bark, mat([p[0], 1.55, p[2]]));
    b.add(new THREE.SphereGeometry(0.1, 10, 8), M.gold, mat([p[0], 3.15, p[2]]));
  }
  b.build(g);
  const banners = [-1, 1].map((s, i) => { const c = cloth(i ? M.banner : M.banner2, 0.5, 1.6); c.position.set(s * (R - 0.05), cy + 0.2, 0.42); g.add(c); return c; });
  // Pennant strings: catenary rope + instanced triangle flags (per-instance colour).
  const strings = [];
  const flagShape = new THREE.Shape(); flagShape.moveTo(-0.13, 0); flagShape.lineTo(0.13, 0); flagShape.lineTo(0, -0.3); flagShape.closePath();
  const flagGeo = new THREE.ShapeGeometry(flagShape);
  const cols = ['#FF6F61', '#FFC93C', '#3CC8B4', '#6C5CE7', '#FFF1D6'].map((c) => new THREE.Color(c));
  for (const [k, p] of polePos.entries()) {
    const s = k ? 1 : -1;
    const A = new THREE.Vector3(s * R * 0.7, cy + R * 0.75, 0.1), B = new THREE.Vector3(p[0], 3.0, p[2]);
    const n = 9;
    const pts = Array.from({ length: n + 2 }, (_, i) => { const u = i / (n + 1); const q = A.clone().lerp(B, u); q.y -= Math.sin(PI * u) * 0.45; return q; });
    const ropeGeo = mergeParts(pts.slice(0, -1).map((q, i) => {
      const q2 = pts[i + 1], mid = q.clone().add(q2).multiplyScalar(0.5), len = q.distanceTo(q2);
      const m4 = new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q2.clone().sub(q).normalize()), new THREE.Vector3(1, len, 1));
      return [new THREE.CylinderGeometry(0.015, 0.015, 1, 4), m4];
    }));
    g.add(mesh(ropeGeo, M.rope));
    const im = new THREE.InstancedMesh(flagGeo, toon('#FFFFFF', { side: THREE.DoubleSide }), n);
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    for (let i = 0; i < n; i++) im.setColorAt(i, cols[(i + k) % cols.length]);
    im.castShadow = true; im.frustumCulled = false; g.add(im);
    strings.push({ im, pts: pts.slice(1, -1), dir: B.clone().sub(A).normalize() });
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  return {
    update(t) {
      banners.forEach((c, i) => c.userData.update(t, i * 1.7, 0.08));
      strings.forEach(({ im, pts, dir }, k) => {
        const yaw2 = Math.atan2(-dir.z, dir.x);
        pts.forEach((q, i) => {
          E.set(Math.sin(t * 6 + i * 0.9 + k) * 0.45, yaw2, 0, 'YXZ');
          Q.setFromEuler(E);
          M4.compose(q, Q, new THREE.Vector3(1, 1, 1));
          im.setMatrixAt(i, M4);
        });
        im.instanceMatrix.needsUpdate = true;
      });
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Adobe village house: plaster body, parapet, protruding vigas, door, windows, ladder, pots,
// chili ristras, draped blanket, optional second storey and awning.
// ---------------------------------------------------------------------------------------------
export function buildAdobe(b, { x, y, z, yaw = 0, w = 2.2, h = 1.7, d = 1.9, storey2 = false, seed = 1 }) {
  const M = MATERIALS();
  const base = mat([x, y, z], [0, yaw, 0]);
  const add = (geo, m, pos, rot = [0, 0, 0], sc = 1) => b.add(geo, m, base.clone().multiply(mat(pos, rot, sc)));
  const r = mulberry32(seed);
  add(new RoundedBoxGeometry(w, h, d, 2, 0.1), M.plaster, [0, h / 2, 0]);
  add(new THREE.BoxGeometry(w + 0.08, 0.16, d + 0.08), M.plasterLight, [0, h + 0.02, 0]);
  for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.045, 0.05, 0.42, 6), M.bark, [-w / 2 + 0.25 + i * (w - 0.5) / 4, h - 0.22, d / 2 + 0.12], [PI / 2, 0, 0]);
  add(new THREE.BoxGeometry(0.5, 0.86, 0.06), M.plankDark, [w * 0.15, 0.43, d / 2 + 0.02]);
  add(new THREE.BoxGeometry(0.62, 0.07, 0.08), M.teal, [w * 0.15, 0.9, d / 2 + 0.03]);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.9, 0.08), M.teal, [w * 0.15 + s * 0.29, 0.45, d / 2 + 0.03]);
  const wx = -w * 0.28;
  add(new THREE.BoxGeometry(0.34, 0.34, 0.05), M.dark, [wx, h * 0.55, d / 2 + 0.02]);
  add(new THREE.BoxGeometry(0.44, 0.06, 0.09), M.teal, [wx, h * 0.55 - 0.2, d / 2 + 0.04]);
  add(new THREE.BoxGeometry(0.34, 0.34, 0.05), M.dark, [w / 2 + 0.02, h * 0.55, 0], [0, PI / 2, 0]);
  // Ladder on the side.
  const lx = -w / 2 - 0.25;
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.03, 0.03, h + 0.7, 5), M.wood, [lx, (h + 0.7) / 2 - 0.05, s * 0.22], [0, 0, -0.18]);
  for (let i = 0; i < 6; i++) add(new THREE.CylinderGeometry(0.02, 0.02, 0.46, 4), M.wood, [lx + 0.03 + i * 0.065, 0.25 + i * 0.33, 0], [PI / 2, 0, 0]);
  // Pots and ristras.
  const pot = new THREE.LatheGeometry([[0, 0], [0.14, 0.02], [0.2, 0.13], [0.18, 0.27], [0.1, 0.34], [0.12, 0.39], [0, 0.39]].map(([a, c]) => new THREE.Vector2(a, c)), 12);
  add(pot, M.clay, [w * 0.45, 0, d / 2 + 0.3], [0, r() * 3, 0], 0.9);
  add(pot, M.clay, [w * 0.45 + 0.32, 0, d / 2 + 0.22], [0, r() * 3, 0], 0.7);
  for (const vx of [-w / 2 + 0.25, w / 2 - 0.25]) {
    for (let k = 0; k < 6; k++) add(new THREE.ConeGeometry(0.045, 0.13, 6), M.chili, [vx + Math.sin(k * 2.1) * 0.03, h - 0.38 - k * 0.1, d / 2 + 0.3], [PI, 0, Math.sin(k) * 0.3]);
  }
  // Blanket draped over the parapet (side wall).
  add(new THREE.BoxGeometry(0.03, 0.9, 0.7), M.blanket, [w / 2 + 0.06, h - 0.38, -d * 0.18]);
  add(new THREE.BoxGeometry(0.3, 0.03, 0.7), M.blanket, [w / 2 - 0.08, h + 0.11, -d * 0.18]);
  if (storey2) {
    const w2 = w * 0.62, h2 = h * 0.8, d2 = d * 0.6;
    add(new RoundedBoxGeometry(w2, h2, d2, 2, 0.09), M.plasterLight, [-w * 0.12, h + 0.1 + h2 / 2, -d * 0.15]);
    add(new THREE.BoxGeometry(w2 + 0.08, 0.14, d2 + 0.08), M.plaster, [-w * 0.12, h + 0.1 + h2 + 0.02, -d * 0.15]);
    add(new THREE.BoxGeometry(0.28, 0.28, 0.05), M.dark, [-w * 0.12, h + 0.1 + h2 * 0.55, -d * 0.15 + d2 / 2 + 0.02]);
    for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.04, 0.045, 0.36, 6), M.bark, [-w * 0.12 - w2 / 2 + 0.2 + i * (w2 - 0.4) / 2, h + 0.1 + h2 - 0.18, -d * 0.15 + d2 / 2 + 0.1], [PI / 2, 0, 0]);
  } else {
    // Striped awning on poles over the door side.
    add(new THREE.BoxGeometry(1.3, 0.03, 0.9), M.awning, [w * 0.15, 1.25, d / 2 + 0.45], [0.25, 0, 0]);
    for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 5), M.wood, [w * 0.15 + s * 0.6, 0.6, d / 2 + 0.85]);
  }
}

// ---------------------------------------------------------------------------------------------
// Wooden watchtower with striped roof and flag.
// ---------------------------------------------------------------------------------------------
export function buildWatchtower(b, { x, y, z, yaw = 0, h = 3.0 }) {
  const M = MATERIALS();
  const base = mat([x, y, z], [0, yaw, 0]);
  const add = (geo, m, pos, rot = [0, 0, 0], sc = 1) => b.add(geo, m, base.clone().multiply(mat(pos, rot, sc)));
  const s2 = 0.75;
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.CylinderGeometry(0.07, 0.09, h, 7), M.bark, [sx * s2, h / 2, sz * s2]);
  for (const sz of [-1, 1]) add(new THREE.BoxGeometry(0.06, 2.1, 0.06), M.wood, [0, h * 0.45, sz * s2], [0, 0, 0.62]);
  add(new THREE.BoxGeometry(2.0, 0.14, 2.0), M.plank, [0, h, 0]);
  for (const [rx, rz, ry] of [[0, -0.95, 0], [0, 0.95, 0], [-0.95, 0, PI / 2], [0.95, 0, PI / 2]]) add(new THREE.BoxGeometry(1.9, 0.06, 0.06), M.wood, [rx, h + 0.55, rz], [0, ry, 0]);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) add(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), M.wood, [sx * 0.92, h + 0.7, sz * 0.92]);
  add(new THREE.CylinderGeometry(0.04, 1.55, 1.0, 4, 1), M.awning, [0, h + 1.9, 0], [0, PI / 4, 0]);
  add(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 5), M.wood, [0, h + 2.75, 0]);
  const fl = new THREE.Shape(); fl.moveTo(0, 0); fl.lineTo(0.6, -0.13); fl.lineTo(0, -0.3); fl.closePath();
  add(new THREE.ShapeGeometry(fl), M.teal, [0.02, h + 3.18, 0]);
}

// ---------------------------------------------------------------------------------------------
// Boats and buoys (animated bobbing).
// ---------------------------------------------------------------------------------------------
export function buildSailboat(scene, { x, z, yaw = 0, seed = 2 }) {
  const M = MATERIALS();
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; scene.add(g);
  const inner = new THREE.Group(); g.add(inner);
  const b = new MergeBuilder();
  b.add(new THREE.SphereGeometry(1, 24, 12, 0, PI * 2, PI / 2, PI / 2), M.hull, mat([0, 0.25, 0], [0, 0, 0], [0.85, 0.6, 2.3]));
  b.add(new THREE.BoxGeometry(1.45, 0.07, 3.8), M.plank, mat([0, 0.26, 0]));
  b.add(new THREE.BoxGeometry(0.7, 0.35, 0.9), M.plankDark, mat([0, 0.45, -0.9]));
  b.add(new THREE.CylinderGeometry(0.05, 0.065, 3.7, 8), M.wood, mat([0, 2.1, 0.4]));
  b.add(new THREE.CylinderGeometry(0.035, 0.035, 1.9, 6), M.wood, mat([0, 0.95, -0.5], [PI / 2, 0, 0]));
  const sail = new THREE.BufferGeometry();
  sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.95, 0.35, 0, 3.75, 0.38, 0, 0.95, -1.4], 3));
  sail.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0], 2));
  sail.computeVertexNormals();
  b.add(sail, M.sail, mat([0.02, 0, 0]));
  b.add(new THREE.TorusGeometry(0.25, 0.05, 6, 14), M.cream, mat([0.86, 0.4, 0.6], [0, PI / 2, 0]));
  b.build(inner);
  const flagShape = new THREE.Shape(); flagShape.moveTo(0, 0); flagShape.lineTo(0.55, -0.1); flagShape.lineTo(0, -0.24); flagShape.closePath();
  const flagPivot = new THREE.Group(); flagPivot.position.set(0, 3.95, 0.4); inner.add(flagPivot);
  flagPivot.add(mesh(new THREE.ShapeGeometry(flagShape), toon('#FFC93C', { side: THREE.DoubleSide })));
  return {
    update(t) {
      inner.position.y = Math.sin(t * 1.3 + seed) * 0.06;
      inner.rotation.z = Math.sin(t * 1.1 + seed) * 0.05;
      inner.rotation.x = Math.sin(t * 0.8 + seed) * 0.02;
      flagPivot.rotation.y = 1.2 + Math.sin(t * 5 + seed) * 0.35;
    },
  };
}

export function buildBuoys(scene, list) {
  const M = MATERIALS();
  const items = list.map(([x, z], i) => {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    const b = new MergeBuilder();
    b.add(new THREE.SphereGeometry(0.34, 16, 10), M.buoy, mat([0, 0.12, 0]));
    b.add(new THREE.CylinderGeometry(0.05, 0.07, 0.5, 6), M.iron, mat([0, 0.6, 0]));
    b.add(new THREE.SphereGeometry(0.07, 8, 6), M.gold, mat([0, 0.88, 0]));
    b.build(g);
    return { g, ph: i * 1.9 };
  });
  return { update(t) { items.forEach(({ g, ph }) => { g.position.y = Math.sin(t * 1.6 + ph) * 0.07; g.rotation.z = Math.sin(t * 1.3 + ph) * 0.12; g.rotation.x = Math.cos(t * 1.1 + ph) * 0.08; }); } };
}

// ---------------------------------------------------------------------------------------------
// Vegetation geometries (merged once, instanced everywhere).
// ---------------------------------------------------------------------------------------------
export function tuftGeometry(seed = 1) {
  const r = mulberry32(seed);
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const h = 0.2 + r() * 0.18, w = 0.035;
    const g = new THREE.BufferGeometry();
    const bend = (r() - 0.5) * 0.12;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, bend * 0.5, h * 0.55, 0.02, bend, h, 0.05], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 0.5, 0.5, 1], 2));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    g.computeVertexNormals();
    parts.push([g, mat([(r() - 0.5) * 0.12, 0, (r() - 0.5) * 0.12], [(r() - 0.5) * 0.4, r() * PI * 2, (r() - 0.5) * 0.4])]);
  }
  return mergeParts(parts);
}

export function flowerGeometry() {
  const s = new THREE.Shape();
  for (let i = 0; i <= 60; i++) {
    const a = (i / 60) * PI * 2, rr = 0.07 * (0.55 + 0.45 * Math.abs(Math.cos(2.5 * a)));
    if (i === 0) s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return new THREE.ShapeGeometry(s).rotateX(-PI / 2);
}

export function agaveGeometry(seed = 1) {
  const r = mulberry32(seed);
  const parts = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * PI * 2 + r() * 0.3, tilt = 0.45 + r() * 0.55, len = 0.45 + r() * 0.3;
    parts.push([new THREE.ConeGeometry(0.075, len, 4).translate(0, len / 2, 0).scale(1, 1, 0.4), mat([0, 0, 0], [tilt, a, 0])]);
  }
  return mergeParts(parts);
}

export function acaciaParts(seed = 1) {
  const r = mulberry32(seed);
  const trunk = [
    [new THREE.CylinderGeometry(0.1, 0.15, 1.3, 7).translate(0, 0.65, 0), mat([0, 0, 0], [0, 0, 0.12])],
    [new THREE.CylinderGeometry(0.06, 0.09, 1.0, 6).translate(0, 0.5, 0), mat([-0.15, 1.2, 0], [0.15, 0, 0.75])],
    [new THREE.CylinderGeometry(0.06, 0.09, 1.1, 6).translate(0, 0.55, 0), mat([-0.12, 1.2, 0], [-0.2, 0, -0.55])],
  ];
  const canopy = [
    [new THREE.IcosahedronGeometry(1, 1), mat([-0.85, 1.95, 0.1], [0, r() * 3, 0], [1.25, 0.32, 1.1])],
    [new THREE.IcosahedronGeometry(1, 1), mat([0.55, 2.1, -0.15], [0, r() * 3, 0], [1.1, 0.3, 1.0])],
    [new THREE.IcosahedronGeometry(1, 1), mat([-0.1, 2.35, 0.0], [0, r() * 3, 0], [0.9, 0.26, 0.85])],
  ];
  return { trunk: mergeParts(trunk), canopy: mergeParts(canopy) };
}

export function cypressGeometry() {
  return mergeParts([
    [new THREE.ConeGeometry(0.42, 1.2, 8).translate(0, 0.9, 0)],
    [new THREE.ConeGeometry(0.34, 1.0, 8).translate(0, 1.5, 0)],
    [new THREE.ConeGeometry(0.24, 0.8, 8).translate(0, 2.05, 0)],
  ]);
}

export function pricklyGeometry(seed = 1) {
  const r = mulberry32(seed);
  const parts = [[new THREE.SphereGeometry(0.2, 10, 8), mat([0, 0.22, 0], [0, 0, 0], [1, 1.25, 0.32])]];
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.7;
    parts.push([new THREE.SphereGeometry(0.16, 10, 8), mat([Math.sin(a) * 0.22, 0.5 + r() * 0.12, 0], [0, r() * 0.6 - 0.3, a * 0.6], [1, 1.25, 0.32])]);
  }
  return mergeParts(parts);
}

// ---------------------------------------------------------------------------------------------
// Waterfall: curved sheet with scrolling streaks + splash puffs.
// ---------------------------------------------------------------------------------------------
export function buildWaterfall(scene, { x, y, z, yaw = 0, width = 1.3, height = 5.4, fog }) {
  const geo = new THREE.PlaneGeometry(width, height, 4, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const yy = pos.getY(i), u = (height / 2 - yy) / height; // 0 at top, 1 at bottom
    pos.setZ(i, 0.35 * Math.sqrt(Math.max(0, u)) + 0.1 * u);
    pos.setX(i, pos.getX(i) * (1 + 0.25 * u));
  }
  geo.translate(0, -height / 2, 0);
  geo.computeVertexNormals();
  const uniforms = {
    time: { value: 0 }, fogColor: { value: new THREE.Color(fog.color) }, fogNear: { value: fog.near }, fogFar: { value: fog.far },
    cA: { value: new THREE.Color('#BFF3F0') }, cB: { value: new THREE.Color('#5FD3DA') }, cFoam: { value: new THREE.Color('#FFFFFF') },
  };
  const material = new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying float vDist; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float time, fogNear, fogFar; uniform vec3 cA, cB, cFoam, fogColor; varying vec2 vUv; varying float vDist;
      float h(float n){ return fract(sin(n) * 43758.5453); }
      void main(){
        float col = floor(vUv.x * 9.0);
        float sp = 0.9 + h(col) * 0.6;
        float s = fract(vUv.y * 2.2 + time * sp + h(col + 7.0));
        float streak = smoothstep(0.55, 0.62, s) * (1.0 - smoothstep(0.85, 0.95, s));
        vec3 c = mix(cB, cA, 0.35 + 0.65 * vUv.y);
        c = mix(c, cFoam, streak * 0.75);
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        c = mix(cFoam, c, edge);
        c = mix(c, cFoam, smoothstep(0.12, 0.0, vUv.y) * 0.85);
        c = mix(c, fogColor, smoothstep(fogNear, fogFar, vDist));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sheet = new THREE.Mesh(geo, material);
  sheet.position.set(x, y, z); sheet.rotation.y = yaw;
  scene.add(sheet);
  const splash = smokeColumn({ count: 14, color: '#FFFFFF', rise: 1.1, spread: 0.9, size: 0.32, period: 1.6, seed: 13 });
  const off = new THREE.Vector3(0, 0, 0.45 * (1 + 0.1)).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  splash.mesh.position.set(x + off.x, 0.05, z + off.z);
  scene.add(splash.mesh);
  return { update(t) { uniforms.time.value = t; splash.update(t); } };
}

// ---------------------------------------------------------------------------------------------
// Life: gull flocks and butterflies (instanced, pure functions of t).
// ---------------------------------------------------------------------------------------------
export function buildBirds(scene, { flocks = [{ cx: 0, cz: -22, r: 24, y: 17, n: 6, speed: 0.22 }, { cx: -25, cz: -55, r: 18, y: 22, n: 5, speed: -0.18 }] } = {}) {
  const total = flocks.reduce((s, f) => s + f.n, 0);
  const body = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 8, 6).scale(0.8, 0.7, 2.0), toon('#FFFFFF'), total);
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.12, 0.75, 0.02, -0.18, 0.75, 0.02, -0.18, 0.95, 0.0, -0.32, 0, 0, -0.12], 3));
  wingGeo.computeVertexNormals();
  const wingL = new THREE.InstancedMesh(wingGeo, toon('#F4F6FA', { side: THREE.DoubleSide }), total);
  const wingR = new THREE.InstancedMesh(wingGeo, toon('#F4F6FA', { side: THREE.DoubleSide }), total);
  for (const m of [body, wingL, wingR]) { m.frustumCulled = false; scene.add(m); }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), SM = new THREE.Vector3(-1, 1, 1);
  const r = mulberry32(19);
  const birds = [];
  flocks.forEach((f) => { for (let i = 0; i < f.n; i++) birds.push({ f, ph: (i / f.n) * PI * 2 * 0.35 + r() * 0.2, dr: (r() - 0.5) * 4, dy: (r() - 0.5) * 2.5, fl: r() * 6 }); });
  return {
    update(t) {
      birds.forEach((b, i) => {
        const a = b.ph + t * b.f.speed;
        const rr = b.f.r + b.dr;
        V.set(b.f.cx + Math.cos(a) * rr, b.f.y + b.dy + Math.sin(t * 0.7 + i) * 0.5, b.f.cz + Math.sin(a) * rr);
        const heading = Math.atan2(-Math.sin(a) * Math.sign(b.f.speed), Math.cos(a) * Math.sign(b.f.speed));
        E.set(0, heading, -Math.sign(b.f.speed) * 0.25); Q.setFromEuler(E);
        M4.compose(V, Q, S1); body.setMatrixAt(i, M4);
        const flap = Math.sin(t * 9 + b.fl) * 0.6 + 0.1;
        E.set(0, heading, -Math.sign(b.f.speed) * 0.25 + flap); Q.setFromEuler(E); M4.compose(V, Q, S1); wingL.setMatrixAt(i, M4);
        E.set(0, heading, -Math.sign(b.f.speed) * 0.25 - flap); Q.setFromEuler(E); M4.compose(V, Q, SM); wingR.setMatrixAt(i, M4);
      });
      for (const m of [body, wingL, wingR]) m.instanceMatrix.needsUpdate = true;
    },
  };
}

export function buildButterflies(scene, spots) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#FFFFFF';
  x.beginPath(); x.ellipse(36, 20, 24, 17, -0.3, 0, PI * 2); x.fill();
  x.beginPath(); x.ellipse(30, 46, 15, 13, 0.4, 0, PI * 2); x.fill();
  x.fillStyle = 'rgba(0,0,0,0.25)'; x.beginPath(); x.arc(40, 20, 6, 0, PI * 2); x.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const wing = new THREE.PlaneGeometry(0.22, 0.22).translate(0.11, 0, 0).rotateX(-PI / 2);
  const matW = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, fog: true });
  const n = spots.length;
  const L = new THREE.InstancedMesh(wing, matW, n), R = new THREE.InstancedMesh(wing, matW, n);
  const cols = ['#FFC93C', '#FF8FB1', '#FFFFFF', '#7FD6FF', '#FF9F43'].map((h) => new THREE.Color(h));
  for (const m of [L, R]) { m.layers.set(LAYER_OVERLAY); m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); scene.add(m); }
  spots.forEach((_, i) => { L.setColorAt(i, cols[i % cols.length]); R.setColorAt(i, cols[i % cols.length]); });
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), SM = new THREE.Vector3(-1, 1, 1);
  return {
    update(t) {
      spots.forEach(([sx, sy, sz], i) => {
        const a = t * (0.9 + (i % 3) * 0.25) + i * 2.1;
        V.set(sx + Math.sin(a) * 0.9 + Math.sin(a * 2.3) * 0.25, sy + 0.6 + Math.sin(a * 1.7) * 0.35, sz + Math.cos(a * 0.8) * 0.9);
        const heading = a + PI / 2;
        const flap = Math.sin(t * 22 + i * 3) * 0.9;
        E.set(0, heading, flap); Q.setFromEuler(E); M4.compose(V, Q, S1); L.setMatrixAt(i, M4);
        E.set(0, heading, -flap); Q.setFromEuler(E); M4.compose(V, Q, SM); R.setMatrixAt(i, M4);
      });
      L.instanceMatrix.needsUpdate = true; R.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Landmarks: natural stone arch and a hazy mountain ring beyond the fog.
// ---------------------------------------------------------------------------------------------
export function buildStoneArch(scene, { x, z, yaw = 0, scale = 1, texture }) {
  const m = toon('#FFFFFF', { map: texture });
  const b = new MergeBuilder();
  for (const s of [-1, 1]) b.add(new THREE.CylinderGeometry(3.2, 5.2, 22, 10, 3), m, mat([s * 15, 9, 0], [0, s * 0.4, s * -0.08]));
  b.add(new THREE.TorusGeometry(15, 3.6, 7, 22, PI), m, mat([0, 19, 0], [0, 0, 0], [1, 0.55, 1]));
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = yaw; g.scale.setScalar(scale);
  b.build(g, { cast: false });
  scene.add(g);
  return g;
}

export function buildMountains(scene, { count = 30, radius = 620, seed = 9, color = '#C7C0EA', haze = '#DDF2FC', hazeMix = 0.68 } = {}) {
  const r = mulberry32(seed);
  const c = new THREE.Color(color).lerp(new THREE.Color(haze), hazeMix);
  const parts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * PI * 2 + r() * 0.15;
    const rr = radius + r() * 160, h = 22 + r() * 46, w = 110 + r() * 130;
    const geo = new THREE.ConeGeometry(w, h, 9, 2);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const yy = p.getY(k);
      if (yy > h / 2 - 1e-3) continue;
      const j = 0.8 + 0.4 * Math.sin(k * 12.9898 + i * 4.1);
      p.setXYZ(k, p.getX(k) * j, yy + (yy > -h / 2 + 1e-3 ? (r() - 0.5) * h * 0.25 : 0), p.getZ(k) * j);
    }
    parts.push([geo, mat([Math.cos(a) * rr, h / 2 - 6, Math.sin(a) * rr], [0, r() * 3, 0], [1, 1, 0.6 + r() * 0.5])]);
  }
  const mtn = new THREE.Mesh(mergeParts(parts), new THREE.MeshBasicMaterial({ color: c, fog: false }));
  mtn.layers.set(2); // sky layer: never inked, drawn behind the world
  mtn.renderOrder = -8;
  scene.add(mtn);
  return mtn;
}
