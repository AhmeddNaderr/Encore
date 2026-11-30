// Calibration level: "Sunstone Mesas". An original scene used to prove that the kit meets the
// Encore video and art standard: cel-shaded low-poly world, ink lines, stylised water, a readable
// hero, a mechanic with a visible payoff (collect the last sunstone -> the bridge rebuilds itself),
// clean HUD, a level-complete end card, and deterministic 1080p60 capture.
//
// Live:     node capture/serve.mjs  ->  http://localhost:8080/demo/   (WASD/arrows + Space take over from the autopilot)
// Capture:  node capture/capture.mjs --page demo/index.html --out out/calibration.mp4
// Presets:  ?preset=sunny | golden | night      Vertical: ?vertical=1      Key art: ?keyart=1 (capture frame 73)
import * as THREE from 'three';
import {
  CAPTURE, params, FPS, WIDTH, HEIGHT, VERTICAL, createStage, createRenderer, createKeyboard, run, mulberry32,
  clamp, lerp, smoothstep, easeOutBack, easeOutCubic, easeInOutCubic, envelope,
} from '../engine/core.js';
import { LAYER_OVERLAY } from '../engine/ink.js';
import { toon, flat, mesh, fixSeams, addSway } from '../engine/toon.js';
import { Instancer } from '../engine/build.js';
import { createHero } from './hero.js';
import { createHeroGLB } from './hero-glb.js';
import {
  buildCamp, buildSunShrine, buildArchGate, buildAdobe, buildWatchtower, buildSailboat, buildBuoys, buildWaterfall,
  buildBirds, buildButterflies, buildStoneArch, buildMountains, tuftGeometry, flowerGeometry, agaveGeometry, acaciaParts,
  cypressGeometry, pricklyGeometry,
} from './props.js';
import { MergeBuilder } from '../engine/build.js';
import { loadGLB, toonify } from '../engine/gltf.js';
import { blotch, strata, planks, rope, glowSprite } from '../engine/textures.js';
import { createWater } from '../engine/water.js';
import { createSky, createClouds } from '../engine/sky.js';
import { Particles } from '../engine/particles.js';
import { createHUD, createLockup, ICONS, HUD_FONTS } from '../engine/hud.js';
import { ChaseCamera } from '../engine/camera.js';
import { createPost } from '../engine/post.js';

// ---------------------------------------------------------------------------------------------
// Art direction presets. One world = one preset; the grade, ink and water all follow it.
// ---------------------------------------------------------------------------------------------
const PRESETS = {
  sunny: {
    sky: { zenith: '#4CA6EE', horizon: '#D8F3FF', ground: '#C6EEF8' },
    fog: { color: '#D3F0FC', near: 55, far: 390 },
    sun: { color: '#FFF4DA', intensity: 2.0, dir: [0.55, 0.8, 0.4] },
    hemi: { sky: '#C4E6FF', ground: '#F3D6B0', intensity: 1.45 },
    water: { shallow: '#5ED8D2', deep: '#3A86CF', lineShallow: '#A3F1E8', lineDeep: '#73B2EA', foam: '#F2FFFC', sky: '#D8F3FF' },
    clouds: { top: '#FFFFFF', bottom: '#D8E8F8', opacity: 0.97 },
    ink: { ink: '#1E1A33', inkMix: 0.74 },
    bloom: { strength: 0.45, radius: 0.5, threshold: 1.0 },
    grade: { saturation: 1.06, contrast: 1.03, vignette: 0.07 },
    lamps: false, motes: 0,
  },
  golden: {
    sky: { zenith: '#6C8DDA', horizon: '#FFD3A0', ground: '#F6C79A', sunSize: 0.012, sunColor: '#FFE8B8' },
    fog: { color: '#F2C9A2', near: 60, far: 430 },
    sun: { color: '#FFC88E', intensity: 2.3, dir: [0.82, 0.3, -0.48] },
    hemi: { sky: '#A9B9EE', ground: '#E9A97C', intensity: 1.15 },
    water: { shallow: '#5CC7C2', deep: '#3C5FA8', lineShallow: '#A9EDE0', lineDeep: '#6E8FD6', foam: '#FFF4E6', sky: '#FFD3A0' },
    clouds: { top: '#FFE7C9', bottom: '#E8A7A1', opacity: 0.95 },
    ink: { ink: '#2A1B2E', inkMix: 0.72 },
    bloom: { strength: 0.6, radius: 0.55, threshold: 1.0 },
    grade: { saturation: 1.1, contrast: 1.04, vignette: 0.12, lift: '#0A0402' },
    lamps: false, motes: 36,
  },
  night: {
    sky: { zenith: '#0C1747', horizon: '#33468E', ground: '#24336F' },
    fog: { color: '#1F2C69', near: 50, far: 360 },
    sun: { color: '#A9BCFF', intensity: 0.85, dir: [-0.35, 0.72, 0.45] },
    hemi: { sky: '#4A5FB8', ground: '#1D1B3D', intensity: 1.05 },
    water: { shallow: '#2E62AA', deep: '#16275E', lineShallow: '#5E92DC', lineDeep: '#2B4C9C', foam: '#C6D8FF', sky: '#33468E' },
    clouds: { top: '#3E4F95', bottom: '#27346F', opacity: 0.9 },
    ink: { ink: '#0D0B22', inkMix: 0.7 },
    bloom: { strength: 0.8, radius: 0.55, threshold: 1.0 },
    grade: { saturation: 1.05, contrast: 1.06, vignette: 0.16 },
    lamps: true, motes: 60,
  },
};
const PRESET_NAME = params.get('preset') in PRESETS ? params.get('preset') : 'sunny';
const P = PRESETS[PRESET_NAME];
const DURATION = 8.5;
const TOTAL_FRAMES = Math.round(DURATION * FPS);

// ---------------------------------------------------------------------------------------------
// Renderer, scene, lights
// ---------------------------------------------------------------------------------------------
const stage = createStage();
const renderer = createRenderer(stage);
const scene = new THREE.Scene();
scene.fog = new THREE.Fog(P.fog.color, P.fog.near, P.fog.far);
renderer.setClearColor(P.sky.horizon);
const KEYART = params.has('keyart');
const camera = new THREE.PerspectiveCamera(VERTICAL ? 66 : 50, WIDTH / HEIGHT, 0.1, 2000);

const hemi = new THREE.HemisphereLight(P.hemi.sky, P.hemi.ground, P.hemi.intensity);
const sun = new THREE.DirectionalLight(P.sun.color, P.sun.intensity);
const SUN_DIR = new THREE.Vector3(...P.sun.dir).normalize();
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 180 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = 2;
hemi.layers.enableAll();
sun.layers.enableAll(); // lights must reach the overlay layer too (toon particles)
scene.add(hemi, sun, sun.target);

const sky = createSky({ ...P.sky, sunDir: SUN_DIR });
const clouds = createClouds({ ...P.clouds, seed: 11, count: 24, minR: 220, maxR: 600, minY: 45, maxY: 200 });
scene.add(sky, clouds);

// ---------------------------------------------------------------------------------------------
// Procedural textures
// ---------------------------------------------------------------------------------------------
const TEX = {
  strata: strata({
    bands: [
      { color: '#F7D6B2', h: 1.3 }, { color: '#EEBF98', h: 1.0 }, { color: '#FAE3C8', h: 0.9 },
      { color: '#E8B18C', h: 0.7 }, { color: '#F4CFA8', h: 1.1 }, { color: '#ECBA94', h: 0.6 },
      { color: '#F9DDBE', h: 0.8 }, { color: '#E4A983', h: 0.5 },
    ],
    seed: 3, crack: 'rgba(120,60,40,0.22)', blotchColor: 'rgba(150,80,50,0.08)',
  }),
  moss: blotch({ base: '#9CD97C', spot: '#88CB6B', speckle: '#CBF1A6', speckleCount: 420, speckleSize: [1.0, 2.2], scale: 5, threshold: 0.5, seed: 8 }),
  rock: blotch({ base: '#F0D6B8', spot: '#E2C09C', speckle: '#FBE9D2', speckleCount: 180, scale: 4, seed: 21 }),
  plank: planks({ count: 1, base: '#C58C52', dark: '#8A5A31', seam: '#3B2416', seed: 4 }),
  rope: rope({}),
  bark: blotch({ base: '#9A6438', spot: '#7E4F2C', scale: 6, threshold: 0.5, seed: 31 }),
};
const texFor = (base, repeat) => { const t = base.clone(); t.repeat.set(...repeat); t.needsUpdate = true; return t; };

// ---------------------------------------------------------------------------------------------
// Shared temporaries + prop instancers (engine/build.js Instancer: thousands of props, few draw calls).
// ---------------------------------------------------------------------------------------------
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();

const greenA = toon('#88D06C'), greenB = toon('#6DC072'), greenC = toon('#AADF7C');
const P_BUSH = new Instancer(new THREE.IcosahedronGeometry(0.42, 1), toon('#82CC68'));
const P_BUSH2 = new Instancer(new THREE.IcosahedronGeometry(0.32, 1), toon('#A4DC78'));
const P_FRUIT = new Instancer(new THREE.IcosahedronGeometry(0.075, 1), toon('#FF9F43', { emissive: '#B34700', emissiveIntensity: 0.1 }));
const P_BOULDER = new Instancer(new THREE.DodecahedronGeometry(0.5, 0), toon('#FFFFFF', { map: texFor(TEX.rock, [1, 1]) }));
const P_SEAROCK = new Instancer(new THREE.DodecahedronGeometry(1, 0), toon('#FFFFFF', { map: texFor(TEX.rock, [1.5, 1.5]) }));
const P_LILY = new Instancer(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 12, 1, false, 0.5, Math.PI * 1.8), toon('#74CF6E'));
const P_LILYFLOWER = new Instancer(new THREE.IcosahedronGeometry(0.13, 0), toon('#FFB3CF', { emissive: '#FF6FA5', emissiveIntensity: 0.12 }));
const P_TRUNK = new Instancer(new THREE.CylinderGeometry(0.11, 0.17, 1.6, 7).translate(0, 0.8, 0), toon('#FFFFFF', { map: TEX.bark }));
const P_CANOPY_A = new Instancer(new THREE.IcosahedronGeometry(1, 1), greenA);
const P_CANOPY_B = new Instancer(new THREE.IcosahedronGeometry(1, 1), greenB);
const P_CANOPY_C = new Instancer(new THREE.IcosahedronGeometry(1, 1), greenC);
const P_CACTUS = new Instancer(new THREE.CapsuleGeometry(0.17, 0.8, 4, 10).translate(0, 0.57, 0), toon('#58B36A'));
const P_CACTUS_ARM = new Instancer(new THREE.CapsuleGeometry(0.11, 0.32, 4, 8), toon('#58B36A'));
const P_FLOWER = new Instancer(new THREE.IcosahedronGeometry(0.09, 0), toon('#FF8FB1', { emissive: '#FF4F8B', emissiveIntensity: 0.15 }));
const P_FLOWER2 = new Instancer(new THREE.IcosahedronGeometry(0.09, 0), toon('#FFE066'));

// ---------------------------------------------------------------------------------------------
// World layout: mesas rising from a lagoon. A, B, C carry the gameplay path.
// ---------------------------------------------------------------------------------------------
const MESAS = [
  { id: 'A', x: 0, z: 4, r: 7, h: 3.2, seed: 1 },
  { id: 'B', x: 2.5, z: -10.5, r: 6, h: 4.4, seed: 2 },
  { id: 'C', x: 1.0, z: -36, r: 8, h: 4.4, seed: 3 },
  // Near set dressing (kept low so the horizon stays in frame).
  { x: -16, z: -7, r: 4, h: 5.5, seed: 4 }, { x: 18, z: -19, r: 4.5, h: 4.0, seed: 5 },
  { x: -20, z: -33, r: 5, h: 7.0, seed: 6 }, { x: 21, z: -44, r: 5.5, h: 5.5, seed: 7 },
  { x: 13, z: 17, r: 3.5, h: 3.0, seed: 9 }, { x: -15, z: 17, r: 4, h: 4.5, seed: 10 },
  // Mid distance.
  { x: -46, z: -72, r: 10, h: 9, seed: 11 }, { x: 42, z: -82, r: 9, h: 7, seed: 12 },
  { x: 6, z: -112, r: 14, h: 11, seed: 13 }, { x: -82, z: -22, r: 9, h: 9, seed: 14 },
  { x: 80, z: -30, r: 10, h: 12, seed: 15 }, { x: -62, z: 38, r: 8, h: 6, seed: 16 },
  { x: 66, z: 34, r: 7, h: 6, seed: 17 }, { x: -30, z: -55, r: 5, h: 6, seed: 18 },
  // Horizon: tall far mesas and long low islands, softened by fog.
  { x: -150, z: -210, r: 34, h: 28, seed: 19 }, { x: 160, z: -230, r: 30, h: 22, seed: 20 },
  { x: 20, z: -300, r: 46, h: 16, seed: 21 }, { x: -260, z: -60, r: 40, h: 12, seed: 22 },
  { x: 250, z: -90, r: 36, h: 18, seed: 23 }, { x: -210, z: 160, r: 30, h: 10, seed: 24 },
  { x: 230, z: 170, r: 34, h: 14, seed: 25 },
];
const BY_ID = Object.fromEntries(MESAS.filter((m) => m.id).map((m) => [m.id, m]));

// Bridge between B and C.
const BRIDGE = (() => {
  const B = BY_ID.B, C = BY_ID.C;
  const dir = new THREE.Vector3(C.x - B.x, 0, C.z - B.z).normalize();
  const p0 = new THREE.Vector3(B.x, B.h, B.z).addScaledVector(dir, B.r - 0.6);
  const p1 = new THREE.Vector3(C.x, C.h, C.z).addScaledVector(dir, -(C.r - 0.6));
  const len = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  const side = new THREE.Vector3(dir.z, 0, -dir.x);
  return { p0, p1, dir, side, len, n: 18, sag: 0.55, width: 1.75 };
})();
const FLAG_POS = new THREE.Vector3(0.9, BY_ID.C.h, -37.6);
const GEM_POS = new THREE.Vector3(2.6, BY_ID.B.h + 1.15, -9.0);
const KEEP_OUT = [ // hero path corridors and camera clearance kept free of props: [x0,z0,x1,z1,radius]
  [0.5, 8, 1.2, -3, 2.2], [1.6, -4, 2.3, -16, 3.2], [1.4, -28, 0.9, -38.5, 2.6],
  [0.9, -37.6, 6.5, -32, 3.6], [0.9, -37.6, -6.5, -32.5, 3.8], [-1, -36, -5, -40, 2.5],
  [0.6, 14, 0.9, 3, 4.6], // camera corridor over the start mesa (keeps foreground canopies out of the lens)
];
const segDist = (px, pz, [x0, z0, x1, z1]) => {
  const dx = x1 - x0, dz = z1 - z0;
  const t = clamp(((px - x0) * dx + (pz - z0) * dz) / (dx * dx + dz * dz));
  return Math.hypot(px - (x0 + dx * t), pz - (z0 + dz * t));
};
const RESERVED = [ // structure footprints: [x, z, radius]
  [-3.4, 3.4, 3.1],   // camp on A
  [2.6, -9.0, 2.9],   // sun shrine on B
  [1.3, -30.3, 3.2], [6.3, -30.1, 0.9], [-3.7, -30.5, 0.9], // arch gate + pennant poles on C
  [18, -19, 4.2],     // adobe village on E
  [-20, -33, 2.0],    // watchtower on F
];
const blocked = (x, z) => KEEP_OUT.some((s) => segDist(x, z, s) < s[4]) || RESERVED.some(([rx, rz, rr]) => Math.hypot(x - rx, z - rz) < rr);

const mesaJitter = (seed, segs) => { const rand = mulberry32(seed * 977); return Array.from({ length: segs }, () => 0.9 + rand() * 0.2); };
function mesaGeometry(r, h, seed, segs = 14) {
  const depth = 3;
  const geo = new THREE.CylinderGeometry(r * 0.97, r * 1.13, h + depth, segs, 4, true);
  geo.translate(0, (h + depth) / 2 - depth, 0);
  const jit = mesaJitter(seed, segs);
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const a = Math.atan2(v.x, v.z);
    const k = ((Math.round(((a + Math.PI) / (Math.PI * 2)) * segs) % segs) + segs) % segs;
    const s = lerp(jit[k], 1, smoothstep(0.78, 1.0, (v.y + depth) / (h + depth)));
    pos.setXYZ(i, v.x * s, v.y, v.z * s);
  }
  return fixSeams(geo, 40);
}

const world = new THREE.Group();
scene.add(world);
// Foam skirt hugging the waterline of a mesa: a thin ring that follows the jittered outline.
const foamMat = flat('#F4FFFD', { transparent: true, opacity: 0.95 });
const foamSkirts = [];
function foamSkirt(m, segs = 14) {
  const jit = mesaJitter(m.seed, segs);
  const depth = 3, f = depth / (m.h + depth);
  const r0 = m.r * lerp(1.13, 0.97, f);
  const n = segs * 4;
  const inner = [], pos = new Float32Array((n + 1) * 2 * 3), idx = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = u * Math.PI * 2;
    const k0 = Math.floor(u * segs) % segs, k1 = (k0 + 1) % segs, fr = u * segs - Math.floor(u * segs);
    const rr = r0 * lerp(jit[k0], jit[k1], fr) - 0.08;
    inner.push([Math.sin(a), Math.cos(a), rr]);
  }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const ring = new THREE.Mesh(geo, foamMat);
  ring.position.set(m.x, 0.07, m.z);
  ring.layers.set(LAYER_OVERLAY);
  ring.frustumCulled = false;
  ring.userData = { inner, n };
  foamSkirts.push(ring);
  return ring;
}
function updateFoam(t) {
  for (const ring of foamSkirts) {
    const { inner, n } = ring.userData;
    const arr = ring.geometry.attributes.position.array;
    for (let i = 0; i <= n; i++) {
      const [sx, cz, rr] = inner[i];
      const w = 0.28 + 0.14 * Math.sin(t * 2.1 + i * 0.9) + 0.07 * Math.sin(t * 3.3 - i * 1.7);
      arr.set([sx * rr, 0, cz * rr, sx * (rr + w), 0, cz * (rr + w)], i * 6);
    }
    ring.geometry.attributes.position.needsUpdate = true;
  }
}
for (const m of MESAS) {
  const g = new THREE.Group();
  g.position.set(m.x, 0, m.z);
  const body = mesh(mesaGeometry(m.r, m.h, m.seed), toon('#FFFFFF', { map: texFor(TEX.strata, [Math.max(2, Math.round(m.r / 2.4)), (m.h + 3) / 7]) }));
  g.add(body);
  const cap = mesh(fixSeams(new THREE.CylinderGeometry(m.r * 0.995, m.r * 1.0, 0.5, 14, 1), 40), toon('#FFFFFF', { map: texFor(TEX.moss, [m.r / 3, m.r / 3]) }));
  cap.position.y = m.h - 0.25;
  g.add(cap);
  world.add(g);
  if (Math.hypot(m.x, m.z + 15) < 90) scene.add(foamSkirt(m));
  // Props on top (seeded, kept off the hero's path).
  const rand = mulberry32(m.seed * 131);
  const dist = Math.hypot(m.x, m.z + 15);
  const near = dist < 40;
  const density = dist > 150 ? 0.08 : dist > 60 ? 0.35 : 1;
  const scatter = (n, fn) => {
    for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
      const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * m.r * 0.86;
      const x = m.x + Math.cos(a) * rr, z = m.z + Math.sin(a) * rr;
      if (blocked(x, z)) continue;
      fn(x, m.h, z, rand);
      i++;
    }
  };
  const area = m.r * m.r * density;
  scatter(Math.round(area * (near ? 0.09 : 0.05)), (x, y, z, r) => {
    const s = 0.8 + r() * 0.6;
    P_BUSH.add([x, y + 0.2 * s, z], r() * 6.3, [s, s * 0.8, s]);
    if (r() < 0.7) P_BUSH2.add([x + (r() - 0.5) * 0.7, y + 0.15 * s, z + (r() - 0.5) * 0.7], r() * 6.3, [s, s * 0.8, s]);
  });
  scatter(Math.round(area * (near ? 0.07 : 0.03)), (x, y, z, r) => { const s = 0.5 + r() * 0.9; P_BOULDER.add([x, y + 0.1 * s, z], r() * 6.3, [s, s * (0.6 + r() * 0.4), s * (0.8 + r() * 0.4)]); });
  scatter(Math.round(area * 0.022) + (near ? 1 : 0), (x, y, z, r) => {
    const s = 0.8 + r() * 0.6;
    P_TRUNK.add([x, y, z], r() * 6.3, [s, s, s]);
    const canopies = [P_CANOPY_A, P_CANOPY_B, P_CANOPY_C];
    const blobs = 2 + Math.floor(r() * 3);
    for (let b = 0; b < blobs; b++) {
      const cs = (0.75 + r() * 0.45) * s;
      const cx = x + (r() - 0.5) * 0.9 * s, cy = y + (1.75 + r() * 0.6) * s, cz = z + (r() - 0.5) * 0.9 * s;
      canopies[Math.floor(r() * 3)].add([cx, cy, cz], r() * 6.3, [cs, cs * 0.85, cs]);
      for (let f = 0; f < 3; f++) {
        const fa = r() * Math.PI * 2, fe = (r() - 0.3) * 1.2;
        P_FRUIT.add([cx + Math.cos(fa) * Math.cos(fe) * cs * 0.98, cy + Math.sin(fe) * cs * 0.85 * 0.98, cz + Math.sin(fa) * Math.cos(fe) * cs * 0.98], 0, [1, 1, 1]);
      }
    }
  });
  scatter(Math.round(area * 0.012) + (near ? 1 : 0), (x, y, z, r) => {
    const s = 0.8 + r() * 0.7, ry = r() * 6.3;
    P_CACTUS.add([x, y, z], ry, [s, s, s]);
    const side = r() < 0.5 ? 1 : -1;
    P_CACTUS_ARM.add([x + Math.cos(ry) * 0.24 * s * side, y + 0.75 * s, z - Math.sin(ry) * 0.24 * s * side], ry, [s, s, s], [0, side * 0.5]);
  });
  scatter(Math.round(area * (near ? 0.12 : 0.03)), (x, y, z, r) => (r() < 0.5 ? P_FLOWER : P_FLOWER2).add([x, y + 0.08, z], 0, [1, 1, 1]));
  // Lily pads and sea rocks around the base.
  const ring = dist > 150 ? 0 : Math.round(m.r * 1.4);
  for (let i = 0; i < ring; i++) {
    const a = rand() * Math.PI * 2, rr = m.r * (1.2 + rand() * 0.6);
    const x = m.x + Math.cos(a) * rr, z = m.z + Math.sin(a) * rr;
    if (rand() < 0.5) {
      const s = 0.7 + rand() * 0.8;
      P_LILY.add([x, 0.06, z], rand() * 6.3, [s, 1, s]);
      if (rand() < 0.4) P_LILYFLOWER.add([x + 0.1, 0.16, z], rand() * 6.3, [1, 0.8, 1]);
    } else { const s = 0.5 + rand() * 1.1; P_SEAROCK.add([x, s * 0.2, z], rand() * 6.3, [s, s * (0.6 + rand() * 0.6), s]); }
  }
}
// Extra sea stacks and stepping rocks in open water.
{
  const rand = mulberry32(4242);
  for (let i = 0; i < 70; i++) {
    const x = (rand() - 0.5) * 160, z = 30 - rand() * 170;
    if (MESAS.some((m) => Math.hypot(x - m.x, z - m.z) < m.r * 1.6) || blocked(x, z) || Math.abs(x) < 5) continue;
    const s = 0.6 + rand() * 1.8;
    P_SEAROCK.add([x, s * 0.25, z], rand() * 6.3, [s, s * (0.7 + rand() * 0.9), s]);
  }
}
// A little dock and rowboat: story props that make the world feel lived in.
const dockMat = toon('#FFFFFF', { map: planks({ count: 4, base: '#C99158', dark: '#8E5E33', seam: '#3B2416', seed: 12 }) });
const dock = new THREE.Group();
dock.position.set(-9.6, 0.62, 1.4);
dock.rotation.y = 0.12;
dock.add(mesh(new THREE.BoxGeometry(4.6, 0.16, 1.7), dockMat));
for (const [dx, dz] of [[-2, -0.7], [-2, 0.7], [0, -0.7], [0, 0.7], [2.1, -0.7], [2.1, 0.7]]) {
  const post = mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.5, 7), toon('#FFFFFF', { map: TEX.bark }));
  post.position.set(dx, -0.45, dz);
  dock.add(post);
}
world.add(dock);
const boat = new THREE.Group();
const hullGeo = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
const hull = mesh(hullGeo, toon('#E8574A', { side: THREE.DoubleSide }));
hull.scale.set(0.75, 0.42, 1.65);
const rim = mesh(new THREE.TorusGeometry(1, 0.06, 6, 24), toon('#FFF3DF'));
rim.rotation.x = Math.PI / 2; rim.scale.set(0.75, 1.65, 1);
const seat = mesh(new THREE.BoxGeometry(1.25, 0.08, 0.3), dockMat);
seat.position.y = -0.12;
boat.add(hull, rim, seat);
boat.position.set(-11.4, 0.28, 3.4);
boat.rotation.y = 0.5;
world.add(boat);
const LILY_EXTRA = mulberry32(99);
for (let i = 0; i < 26; i++) {
  const x = -14 + LILY_EXTRA() * 30, z = 12 - LILY_EXTRA() * 58;
  if (MESAS.some((m) => Math.hypot(x - m.x, z - m.z) < m.r * 1.25)) continue;
  const sc = 0.7 + LILY_EXTRA() * 0.7;
  P_LILY.add([x, 0.06, z], LILY_EXTRA() * 6.3, [sc, 1, sc]);
  if (LILY_EXTRA() < 0.35) P_LILYFLOWER.add([x, 0.16, z], 0, [1, 0.8, 1]);
}
for (const p of [P_BUSH, P_BUSH2, P_BOULDER, P_SEAROCK, P_TRUNK, P_CANOPY_A, P_CANOPY_B, P_CANOPY_C, P_CACTUS, P_CACTUS_ARM, P_LILY, P_LILYFLOWER, P_FLOWER, P_FLOWER2]) {
  p.build(world, { cast: !(p === P_FLOWER || p === P_FLOWER2 || p === P_LILY || p === P_LILYFLOWER) });
}


// ---------------------------------------------------------------------------------------------
// Detail pass: sculpted mesa walls, layered vegetation, structures, life and landmarks.
// ---------------------------------------------------------------------------------------------
const SEGS = 14;
const jitterAt = (jit, a) => { // a in atan2(x, z) convention, matches mesaGeometry
  const u = (((a + Math.PI) / (Math.PI * 2)) % 1) * SEGS;
  const k0 = Math.floor(u) % SEGS, k1 = (k0 + 1) % SEGS;
  return lerp(jit[k0], jit[k1], u - Math.floor(u));
};
const wallRadius = (m, jit, a, y) => {
  const f = (y + 3) / (m.h + 3);
  return m.r * lerp(1.13, 0.97, f) * lerp(jitterAt(jit, a), 1, smoothstep(0.78, 1.0, f));
};
const P_OUTCROP = new Instancer(new THREE.DodecahedronGeometry(1, 0), toon('#FFFFFF', { map: texFor(TEX.rock, [1, 1]) }));
const P_DRIP = new Instancer(new THREE.IcosahedronGeometry(0.17, 1), toon('#93D372'));
const P_LEAF = new Instancer(new THREE.IcosahedronGeometry(0.1, 0), toon('#6DBE5C'));
const P_LEAF2 = new Instancer(new THREE.IcosahedronGeometry(0.085, 0), toon('#9AD870'));
const tuftMatA = addSway(toon('#86C96A', { side: THREE.DoubleSide }), { amp: 0.09, speed: 2.1 });
const tuftMatB = addSway(toon('#A8DC80', { side: THREE.DoubleSide }), { amp: 0.09, speed: 1.8 });
const P_TUFT_A = new Instancer(tuftGeometry(1), tuftMatA);
const P_TUFT_B = new Instancer(tuftGeometry(2), tuftMatB);
const flowerGeo = flowerGeometry();
const FLOWER_COLS = ['#FF8FB1', '#FFE066', '#FFFFFF', '#B9A7FF', '#FF9F6B'];
const flowerMats = FLOWER_COLS.map((c) => addSway(toon(c, { side: THREE.DoubleSide }), { amp: 0.05, speed: 2.4 }));
const P_FLOWERS = flowerMats.map((m) => new Instancer(flowerGeo, m));
const P_FLOWER_C = new Instancer(new THREE.IcosahedronGeometry(0.025, 0), toon('#FFD23F'));
const P_AGAVE = new Instancer(agaveGeometry(3), toon('#7FB79C'));
const P_PRICKLY = new Instancer(pricklyGeometry(4), toon('#86BE62'));
const P_PRICKLY_FRUIT = new Instancer(new THREE.SphereGeometry(0.045, 8, 6), toon('#FF6FA5'));
const acacia = acaciaParts(5);
const P_ACACIA_T = new Instancer(acacia.trunk, toon('#FFFFFF', { map: TEX.bark }));
const P_ACACIA_C = new Instancer(acacia.canopy, toon('#93C466'));
const P_CYPRESS = new Instancer(cypressGeometry(), toon('#5FA266'));
const ledgeMat = toon('#FFFFFF', { map: texFor(TEX.rock, [6, 0.6]) });

for (const m of MESAS) {
  const dist = Math.hypot(m.x, m.z + 15);
  if (dist > 95) continue;
  const near = dist < 45;
  const jit = mesaJitter(m.seed, SEGS);
  const rand = mulberry32(m.seed * 7919);
  // Ledges that follow the jittered wall.
  const ledgeYs = m.h > 7 ? [m.h * 0.42, m.h * 0.72] : m.h > 3.5 ? [m.h * 0.48] : [];
  for (const ly of ledgeYs) {
    const geo = new THREE.CylinderGeometry(1, 1, 0.3, SEGS * 2, 1, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      if (Math.hypot(x, z) < 1e-4) continue;
      const a = Math.atan2(x, z), R = wallRadius(m, jit, a, ly) + 0.16 + 0.05 * Math.sin(a * 7 + m.seed);
      pos.setXYZ(i, Math.sin(a) * R, pos.getY(i), Math.cos(a) * R);
    }
    const ledge = mesh(fixSeams(geo, 40), ledgeMat);
    ledge.position.set(m.x, ly, m.z);
    world.add(ledge);
  }
  // Rock outcrops embedded in the walls.
  const nOut = Math.round(m.r * (near ? 1.6 : 0.8));
  for (let i = 0; i < nOut; i++) {
    const a = rand() * Math.PI * 2, y = 0.5 + rand() * Math.max(0.5, m.h - 1.6), R = wallRadius(m, jit, a, y);
    const sc = 0.3 + rand() * 0.5;
    P_OUTCROP.add([m.x + Math.sin(a) * R, y, m.z + Math.cos(a) * R], rand() * 6.3, [sc * (1 + rand() * 0.5), sc * (0.6 + rand() * 0.4), sc * (1 + rand() * 0.5)]);
  }
  // Grass drips along the cap rim and hanging vines down the walls.
  const nDrip = Math.round(m.r * (near ? 4.5 : 2.5));
  for (let i = 0; i < nDrip; i++) {
    const a = (i / nDrip) * Math.PI * 2 + rand() * 0.2, R = m.r * 1.0 + 0.03;
    P_DRIP.add([m.x + Math.sin(a) * R, m.h - 0.52 - rand() * 0.12, m.z + Math.cos(a) * R], rand() * 6.3, [1, 0.7 + rand() * 0.9, 1]);
  }
  const nVine = near ? Math.round(m.r * 1.6) : Math.round(m.r * 0.6);
  for (let v = 0; v < nVine; v++) {
    const a0 = rand() * Math.PI * 2, len = 0.8 + rand() * Math.min(2.6, m.h * 0.55), ph = rand() * 6;
    const n = Math.round(len / 0.12);
    for (let j = 0; j < n; j++) {
      const y = m.h - 0.5 - j * 0.12;
      const a = a0 + Math.sin(j * 0.6 + ph) * 0.025 + (j % 2 ? 0.012 : -0.012);
      const R = wallRadius(m, jit, a, y) + 0.06;
      const sc = (1.25 - 0.6 * (j / n)) * (0.85 + rand() * 0.3);
      (j % 3 === 2 ? P_LEAF2 : P_LEAF).add([m.x + Math.sin(a) * R, y, m.z + Math.cos(a) * R], rand() * 6.3, [sc, sc * 0.8, sc]);
    }
  }
  // Ground cover on top: grass tufts, flowers, agave, prickly pear; acacia/cypress silhouettes.
  const scatter = (n, fn) => {
    for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
      const a = rand() * Math.PI * 2, rr = Math.sqrt(rand()) * m.r * 0.9;
      const x = m.x + Math.cos(a) * rr, z = m.z + Math.sin(a) * rr;
      if (blocked(x, z)) continue;
      fn(x, m.h, z, rand);
      i++;
    }
  };
  const area = m.r * m.r * (near ? 1 : 0.35);
  scatter(Math.round(area * 1.1), (x, y, z, r) => (r() < 0.55 ? P_TUFT_A : P_TUFT_B).add([x, y, z], r() * 6.3, 0.8 + r() * 0.7));
  scatter(Math.round(area * 0.22), (x, y, z, r) => {
    const k = Math.floor(r() * P_FLOWERS.length);
    const n = 2 + Math.floor(r() * 4);
    for (let f = 0; f < n; f++) {
      const fx = x + (r() - 0.5) * 0.5, fz = z + (r() - 0.5) * 0.5, fy = y + 0.12 + r() * 0.12, sc = 0.8 + r() * 0.6;
      P_FLOWERS[k].add([fx, fy, fz], r() * 6.3, sc, [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5]);
      P_FLOWER_C.add([fx, fy + 0.012, fz], 0, sc);
    }
  });
  scatter(Math.round(area * 0.025) + (near ? 1 : 0), (x, y, z, r) => P_AGAVE.add([x, y, z], r() * 6.3, 0.8 + r() * 0.6));
  scatter(Math.round(area * 0.012) + (near ? 1 : 0), (x, y, z, r) => {
    const ry = r() * 6.3, sc = 0.9 + r() * 0.6;
    P_PRICKLY.add([x, y, z], ry, sc);
    for (let f = 0; f < 3; f++) P_PRICKLY_FRUIT.add([x + Math.cos(ry) * (f - 1) * 0.18 * sc, y + (0.68 + r() * 0.12) * sc, z - Math.sin(ry) * (f - 1) * 0.18 * sc], 0, 1);
  });
  if (!near || m.r > 6.5) scatter(1 + Math.floor(rand() * 2), (x, y, z, r) => { const sc = 0.9 + r() * 0.5; P_ACACIA_T.add([x, y, z], r() * 6.3, sc); P_ACACIA_C.add([x, y, z], r() * 6.3, sc); });
  if (m.r < 7) scatter(Math.floor(rand() * 3), (x, y, z, r) => P_CYPRESS.add([x, y, z], r() * 6.3, [0.9 + r() * 0.3, 0.9 + r() * 0.5, 0.9 + r() * 0.3]));
}
for (const p of [P_OUTCROP, P_AGAVE, P_PRICKLY, P_PRICKLY_FRUIT, P_ACACIA_T, P_ACACIA_C, P_CYPRESS, P_FRUIT]) p.build(world);
for (const p of [P_DRIP, P_LEAF, P_LEAF2]) p.build(world, { cast: false, layer: LAYER_OVERLAY });
for (const p of [P_TUFT_A, P_TUFT_B, ...P_FLOWERS, P_FLOWER_C]) p.build(world, { cast: false, layer: LAYER_OVERLAY });
const swayMats = [tuftMatA, tuftMatB, ...flowerMats];

// Structures with story: camp at the start, shrine gateway at the sunstone, arch gate at the goal,
// an adobe village and a watchtower on the neighbouring mesas, a sailboat and buoys on the lagoon.
const camp = buildCamp(world, { x: -3.4, y: BY_ID.A.h, z: 3.4, yaw: Math.PI / 2 - 0.35, seed: 3 });
const pathDirB = new THREE.Vector3(GEM_POS.x - 1.15, 0, GEM_POS.z + 2.3).normalize();
const shrine = buildSunShrine(world, { x: GEM_POS.x, y: BY_ID.B.h, z: GEM_POS.z, yaw: Math.atan2(pathDirB.x, pathDirB.z), span: 4.4, height: 1.25 });
const arch = buildArchGate(world, { x: 1.3, y: BY_ID.C.h, z: -30.3, yaw: Math.atan2(-0.48, -7.1), span: 4.0, height: 2.2, poles: 3.0 });
{
  const E = MESAS.find((mm) => mm.seed === 5), F = MESAS.find((mm) => mm.seed === 6);
  const vb = new MergeBuilder();
  buildAdobe(vb, { x: E.x - 1.2, y: E.h, z: E.z + 1.0, yaw: -2.2, w: 2.3, h: 1.7, d: 1.9, storey2: true, seed: 1 });
  buildAdobe(vb, { x: E.x + 1.5, y: E.h, z: E.z + 0.4, yaw: -1.6, w: 1.8, h: 1.45, d: 1.6, seed: 2 });
  buildAdobe(vb, { x: E.x + 0.2, y: E.h, z: E.z - 1.8, yaw: -2.6, w: 1.7, h: 1.3, d: 1.5, seed: 3 });
  buildWatchtower(vb, { x: F.x + 0.6, y: F.h, z: F.z + 0.4, yaw: 0.6, h: 3.0 });
  vb.build(world);
}
const smokeVillage = (() => { const E = MESAS.find((mm) => mm.seed === 5); return { E }; })();
const sailboat = buildSailboat(world, { x: -14.6, z: 4.4, yaw: 0.35, seed: 2 });
const buoys = buildBuoys(world, [[-6.5, 12], [8.5, -4], [-8, -22], [9.5, -27.5], [-4.5, -45], [12, 8]]);
const waterfall = (() => {
  const D = MESAS.find((mm) => mm.seed === 4);
  return buildWaterfall(world, { x: D.x + D.r * 1.0 + 0.05, y: D.h - 0.35, z: D.z, yaw: Math.PI / 2, width: 1.3, height: D.h + 0.3, fog: P.fog });
})();
const birds = buildBirds(world);
const butterflies = buildButterflies(world, [
  [-1.6, BY_ID.A.h, 1.2], [2.9, BY_ID.A.h, 5.4], [-2.2, BY_ID.A.h, 6.6], [4.3, BY_ID.B.h, -7.2],
  [0.4, BY_ID.B.h, -13.2], [-2.6, BY_ID.C.h, -34.5], [3.9, BY_ID.C.h, -38.2], [-0.8, BY_ID.C.h, -40.2],
]);
buildStoneArch(world, { x: -78, z: -72, yaw: 0.85, scale: 0.9, texture: texFor(TEX.strata, [3, 2]) });
buildMountains(scene, { color: { night: '#2B3678', golden: '#C9A6C8' }[PRESET_NAME] || '#C7C0EA', haze: P.fog.color, hazeMix: PRESET_NAME === 'night' ? 0.25 : 0.5 });
let signsDrawn = false;

const water = createWater({ ...P.water, fog: P.fog, islands: MESAS.map((m) => ({ x: m.x, z: m.z, r: m.r * 1.1 })) });
scene.add(water);

// ---------------------------------------------------------------------------------------------
// Bridge (ropes survive, planks rebuild when the last sunstone is collected)
// ---------------------------------------------------------------------------------------------
const plankMat = toon('#FFFFFF', { map: TEX.plank });
const plankGeo = new THREE.BoxGeometry(BRIDGE.width, 0.13, 0.52);
const planksMeshes = Array.from({ length: BRIDGE.n }, () => { const p = mesh(plankGeo, plankMat); p.visible = false; scene.add(p); return p; });
const ropeMat = toon('#FFFFFF', { map: TEX.rope });
const ROPE_SEGS = 26;
const ropeMeshes = [-1, 1].map(() => {
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.045, 1, 6), ropeMat, ROPE_SEGS);
  m.castShadow = true; m.frustumCulled = false; scene.add(m); return m;
});
const hangerMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 5), ropeMat, BRIDGE.n * 2);
hangerMesh.frustumCulled = false; hangerMesh.castShadow = true; scene.add(hangerMesh);
const postMat = toon('#FFFFFF', { map: TEX.bark });
for (const end of [0, 1]) {
  for (const sd of [-1, 1]) {
    const base = end ? BRIDGE.p1 : BRIDGE.p0;
    const p = mesh(new THREE.CylinderGeometry(0.13, 0.16, 1.7, 8), postMat);
    p.position.copy(base).addScaledVector(BRIDGE.side, sd * 1.05).add(new THREE.Vector3(0, 0.75, 0));
    scene.add(p);
    const cap = mesh(new THREE.SphereGeometry(0.17, 10, 8), toon('#E9C77B'));
    cap.position.copy(p.position).add(new THREE.Vector3(0, 0.9, 0));
    scene.add(cap);
  }
}
const deckBase = (s) => lerp(BRIDGE.p0.y, BRIDGE.p1.y, s / BRIDGE.len) - BRIDGE.sag * Math.sin(Math.PI * clamp(s / BRIDGE.len));

// ---------------------------------------------------------------------------------------------
// Sunstone pickup, goal flag, lamps
// ---------------------------------------------------------------------------------------------
const glowTex = glowSprite();
const gem = new THREE.Group();
gem.position.copy(GEM_POS);
const gemMesh = mesh(new THREE.OctahedronGeometry(0.5, 0), toon('#FFB938', { emissive: '#FF7A00', emissiveIntensity: 0.6, rim: { color: '#FFF1C4', strength: 0.5 } }));
gemMesh.scale.set(1, 1.4, 1);
gem.add(gemMesh);
const gemGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#FFC25A', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
gemGlow.scale.set(2.8, 2.8, 1);
gemGlow.layers.set(LAYER_OVERLAY);
gem.add(gemGlow);
scene.add(gem);
// ?relic=1 swaps the primitive pickup for the Blender-built relic (starter-kit/blender/assets/sunstone_relic.py).
let relicObj = null;
if (params.has('relic')) {
  const r = toonify(await loadGLB('./assets/sunstone_relic.glb'), { rim: { color: '#FFF1C4', strength: 0.45 }, emissiveScale: 2.0 });
  const rb = new THREE.Box3().setFromObject(r);
  r.scale.setScalar(1.15 / Math.max(...rb.getSize(new THREE.Vector3()).toArray()));
  r.position.y = 0.06;
  gemMesh.visible = false;
  gem.add(r);
  relicObj = r;
}
const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48), flat('#FFE08A', { transparent: true, additive: true }));
ring.layers.set(LAYER_OVERLAY);
scene.add(ring);

function flagTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = '#6C5CE7'; x.fillRect(0, 0, 256, 160);
  x.fillStyle = '#5545CF'; x.fillRect(0, 128, 256, 32);
  x.fillStyle = '#FFC93C'; x.strokeStyle = '#1F1B33'; x.lineWidth = 7; x.lineJoin = 'round';
  x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 22 : 50; x.lineTo(128 + Math.cos(a) * r, 74 + Math.sin(a) * r); }
  x.closePath(); x.stroke(); x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const flag = new THREE.Group();
flag.position.copy(FLAG_POS);
const pole = mesh(new THREE.CylinderGeometry(0.065, 0.075, 3.4, 8).translate(0, 1.7, 0), toon('#FFF3DF'));
const poleTop = mesh(new THREE.SphereGeometry(0.15, 12, 10), toon('#FFC93C', { emissive: '#FF9A00', emissiveIntensity: 0.25 }));
poleTop.position.y = 3.45;
const clothGeo = new THREE.PlaneGeometry(1.5, 0.95, 18, 8).translate(0.75, 0, 0);
const clothBase = clothGeo.attributes.position.array.slice();
const cloth = mesh(clothGeo, toon('#FFFFFF', { map: flagTexture(), side: THREE.DoubleSide }));
flag.add(pole, poleTop, cloth);
scene.add(flag);

const lampLights = [];
if (P.lamps) {
  for (const [x, z, mid] of [[-5.6, 6.2, 'A'], [-2.4, -11.8, 'B'], [-2.5, -33.5, 'C'], [4.5, -38, 'C']]) {
    const y = BY_ID[mid].h;
    const post = mesh(new THREE.CylinderGeometry(0.07, 0.09, 1.6, 6).translate(0, 0.8, 0), toon('#5B4636'));
    post.position.set(x, y, z);
    const lamp = mesh(new THREE.IcosahedronGeometry(0.2, 1), toon('#FFE2A0', { emissive: '#FFB347', emissiveIntensity: 0.9 }));
    lamp.position.set(x, y + 1.75, z);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#FFB75E', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.35 }));
    halo.scale.set(2, 2, 1); halo.position.copy(lamp.position); halo.layers.set(LAYER_OVERLAY);
    const light = new THREE.PointLight('#FFB45C', 7, 11, 1.6);
    light.position.copy(lamp.position); light.layers.enableAll();
    scene.add(post, lamp, halo, light);
    lampLights.push(light);
  }
}

// ---------------------------------------------------------------------------------------------
// Hero: "Ollo, the sunstone courier", modeled, rigged and animated in Blender (blender/assets/ollo.py ->
// demo/assets/ollo.glb, driven by demo/hero-glb.js). ?legacyhero=1 brings back the primitive hero (demo/hero.js).
// ---------------------------------------------------------------------------------------------
const heroRig = params.has('legacyhero') ? createHero() : await createHeroGLB();
const hero = heroRig.group;
const PHASE_PER_M = heroRig.strideM ? (2 * Math.PI) / heroRig.strideM : 2.2; // legacy hero keeps its tuned gain
const STRIKE_CYCLE = heroRig.strikeCycle || 0;
scene.add(hero);

// ---------------------------------------------------------------------------------------------
// Particles
// ---------------------------------------------------------------------------------------------
const puffs = new Particles({ kind: 'puff', max: 220, seed: 3 });
const sparks = new Particles({ kind: 'spark', max: 220, seed: 5 });
const shards = new Particles({ kind: 'shard', max: 160, seed: 9 });
scene.add(puffs.mesh, sparks.mesh, shards.mesh);
// Ambient motes: pure functions of time (no simulation state).
const MOTES = Math.max(1, P.motes);
const motes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), MOTES);
motes.layers.set(LAYER_OVERLAY);
motes.frustumCulled = false;
motes.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MOTES * 3), 3);
const moteSeeds = (() => { const r = mulberry32(77); return Array.from({ length: MOTES }, () => [r(), r(), r(), r()]); })();
scene.add(motes);

// ---------------------------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------------------------
const hud = createHUD(stage, {
  icon: ICONS.gem(),
  level: '07 · Sunstone Mesas',
  abilities: [
    { label: 'RUN', key: 'WASD', accent: '#4FC3F7', fill: '#BFEBFF' },
    { label: 'JUMP', key: 'SPACE', accent: '#FFC93C', fill: '#FFE594' },
    { label: 'GLIDE', key: 'SHIFT', accent: '#8B7CF6', fill: '#DAD3FF' },
    { label: 'DASH', key: 'E', accent: '#FF6B6B', fill: '#FFD2CE' },
  ],
});
const post = createPost(renderer, scene, camera, { ink: P.ink, bloom: P.bloom, grade: P.grade });
if (KEYART) { hud.setVisible(false); createLockup(stage, { title: 'SUNSTONE\nMESAS', subtitle: 'An Encore Studio original · starter-kit calibration' }); }

// ---------------------------------------------------------------------------------------------
// Simulation (fixed step). Everything that changes over time and depends on history lives in S.
// ---------------------------------------------------------------------------------------------
const keys = createKeyboard();
// Reference framing: a wide third-person camera where the world dominates and the hero stays small but readable
// (the reference keeps its hero at ~3-5% of frame height; ours sits around 12% so the costume still reads).
const CAM = VERTICAL ? { distance: 11.0, height: 4.7, lookAhead: 2.6, lookHeight: 1.1 } : { distance: 11.5, height: 4.3, lookAhead: 3.2, lookHeight: 0.85 };
// The face close-up the standard opens on: a telephoto shot (narrow FOV from 2.6 m) so the small head fills
// the frame without the lens crowding the running hero. It crane-pulls to the wide game camera before the leap.
const FACE_H = heroRig.faceHeight || 1.42; // the hero's head centre, baked into its GLB
const CLOSE = { distance: FACE_H < 1.2 ? 2.25 : 2.6, height: FACE_H + 0.12, lookHeight: FACE_H + 0.04, fov: VERTICAL ? 40 : 28 };
const FOV_WIDE = VERTICAL ? 66 : 50;
const introAmt = (t) => 1 - easeInOutCubic(clamp((t - 0.35) / 0.9));
const chase = new ChaseCamera(camera, { ...CAM, stiffness: 5.5, yawStiffness: 3.2 });
const WAYPOINTS = [[1.15, -2.3], [2.6, -9.0], [BRIDGE.p0.x, BRIDGE.p0.z], [BRIDGE.p1.x, BRIDGE.p1.z], [0.95, -35.7]];
const JUMP_ZONES = [{ x: 1.03, z: -0.9, r: 0.8 }];
const SPEED = 7.5, GRAVITY = 30, JUMP_V = 11.5;
let S;

function camOffset(t) {
  // Open on a front close-up of the hero (held 0.45 s), swing behind through the leap, reveal at the end.
  const intro = introAmt(t);
  const outro = easeInOutCubic(clamp((t - 3.9) / 2.1)); // finishes before the payoff: no pillar crosses the hero at the flag
  return {
    yaw: 3.0 * intro - 1.0 * outro, // near-frontal on the face, where both decal eyes read cleanly
    distance: (CLOSE.distance - CAM.distance) * intro + 1.2 * outro,
    height: (CLOSE.height - CAM.height) * intro + 1.0 * outro,
    pitchLook: (CLOSE.lookHeight - CAM.lookHeight) * intro - 0.05 * outro,
    lookAhead: -CAM.lookAhead * intro, stiffness: lerp(5.5, 32, intro), // stiff follow keeps the telephoto face framed
  };
}

function reset() {
  S = {
    t: 0,
    pos: new THREE.Vector3(0.5, BY_ID.A.h, 6.0),
    vel: new THREE.Vector3(),
    yaw: 0, onGround: true, phase: 0, landT: -9, jumpT: -9, airborne: false,
    wp: 0, jumped: JUMP_ZONES.map(() => false), manual: false,
    collectT: null, plankLanded: Array(BRIDGE.n).fill(false), completeT: null, faceYaw: 0, ignited: false,
    onBridgeS: null,
  };
  const d = new THREE.Vector3(WAYPOINTS[0][0] - S.pos.x, 0, WAYPOINTS[0][1] - S.pos.z).normalize();
  S.yaw = Math.atan2(d.x, d.z);
  S.vel.copy(d).multiplyScalar(SPEED);
  puffs.reset(); sparks.reset(); shards.reset();
  chase.snap(S.pos, S.yaw, camOffset(0));
}

const plankLandT = (i) => (S.collectT === null ? Infinity : S.collectT + 0.22 + i * 0.045);

function groundAt(x, z, y) {
  let best = -Infinity;
  for (const m of MESAS) {
    if (Math.hypot(x - m.x, z - m.z) <= m.r - 0.1 && m.h <= y + 0.55) best = Math.max(best, m.h);
  }
  // Bridge deck.
  const rx = x - BRIDGE.p0.x, rz = z - BRIDGE.p0.z;
  const s = rx * BRIDGE.dir.x + rz * BRIDGE.dir.z;
  const lat = rx * BRIDGE.side.x + rz * BRIDGE.side.z;
  if (s >= 0 && s <= BRIDGE.len && Math.abs(lat) <= BRIDGE.width / 2 + 0.1) {
    const i = Math.min(BRIDGE.n - 1, Math.floor((s / BRIDGE.len) * BRIDGE.n));
    if (S.t >= plankLandT(i)) {
      const h = deckBase(s) + dip(s) + 0.07;
      if (h <= y + 0.55) best = Math.max(best, h);
    }
  }
  return best;
}
function dip(s) {
  if (S.onBridgeS === null) return 0;
  return -0.2 * Math.exp(-(((s - S.onBridgeS) / 1.4) ** 2)) * Math.sin(Math.PI * clamp(s / BRIDGE.len));
}

const emit = (name, data) => window.__encore?.emit(name, S.t, data);

function step(dt, t) {
  S.t = t + dt;
  // Input: live keyboard takes over; otherwise the autopilot replays the trailer route.
  const dir = new THREE.Vector3();
  let wantJump = false;
  if (!CAPTURE && (keys.isDown('KeyW') || keys.isDown('KeyA') || keys.isDown('KeyS') || keys.isDown('KeyD') || keys.isDown('ArrowUp') || keys.isDown('ArrowDown') || keys.isDown('ArrowLeft') || keys.isDown('ArrowRight'))) S.manual = true;
  if (S.manual) {
    const f = (keys.isDown('KeyW') || keys.isDown('ArrowUp') ? 1 : 0) - (keys.isDown('KeyS') || keys.isDown('ArrowDown') ? 1 : 0);
    const r = (keys.isDown('KeyD') || keys.isDown('ArrowRight') ? 1 : 0) - (keys.isDown('KeyA') || keys.isDown('ArrowLeft') ? 1 : 0);
    const cy = chase.yaw;
    dir.set(Math.sin(cy) * f - Math.cos(cy) * r, 0, Math.cos(cy) * f + Math.sin(cy) * r);
    if (dir.lengthSq() > 0) dir.normalize();
    wantJump = keys.consume('Space');
  } else if (S.wp < WAYPOINTS.length) {
    const [wx, wz] = WAYPOINTS[S.wp];
    dir.set(wx - S.pos.x, 0, wz - S.pos.z);
    if (dir.length() < 0.6) { S.wp++; dir.set(0, 0, 0); }
    else dir.normalize();
    JUMP_ZONES.forEach((zn, i) => {
      if (!S.jumped[i] && S.onGround && Math.hypot(S.pos.x - zn.x, S.pos.z - zn.z) < zn.r) { S.jumped[i] = true; wantJump = true; }
    });
  }
  if (S.completeT !== null) dir.set(0, 0, 0);
  // Movement.
  const accel = S.onGround ? 14 : 5;
  S.vel.x += (dir.x * SPEED - S.vel.x) * Math.min(1, accel * dt);
  S.vel.z += (dir.z * SPEED - S.vel.z) * Math.min(1, accel * dt);
  if (wantJump && S.onGround) {
    S.vel.y = JUMP_V; S.onGround = false; S.jumpT = S.t; emit('jump');
    puffs.emit(7, (r, i) => {
      const a = (i / 7) * Math.PI * 2 + r() * 0.5;
      return { pos: [S.pos.x + Math.cos(a) * 0.25, S.pos.y + 0.05, S.pos.z + Math.sin(a) * 0.25], vel: [Math.cos(a) * 1.6, 0.3 + r() * 0.5, Math.sin(a) * 1.6],
        life: 0.35 + r() * 0.15, size: 0.09 + r() * 0.06, color: '#FBEBD3', drag: 5, grow: 0.4 };
    });
  }
  S.vel.y -= GRAVITY * dt;
  S.pos.addScaledVector(S.vel, dt);
  const gh = groundAt(S.pos.x, S.pos.z, S.pos.y);
  if (S.vel.y <= 0 && S.pos.y <= gh) {
    if (!S.onGround && S.t - S.jumpT > 0.1) {
      S.landT = S.t;
      emit('land', { speed: Math.round(-S.vel.y * 10) / 10 });
      puffs.emit(12, (r, i) => {
        const a = (i / 12) * Math.PI * 2 + r() * 0.4;
        return { pos: [S.pos.x + Math.cos(a) * 0.35, S.pos.y + 0.08, S.pos.z + Math.sin(a) * 0.35], vel: [Math.cos(a) * (2 + r() * 1.5), 0.6 + r(), Math.sin(a) * (2 + r() * 1.5)],
          life: 0.4 + r() * 0.2, size: 0.11 + r() * 0.08, color: '#FBEBD3', drag: 4.5, grow: 0.5 };
      });
    }
    S.pos.y = gh; S.vel.y = 0; S.onGround = true;
  } else if (S.onGround && S.pos.y - gh < 0.35 && S.vel.y <= 0) {
    S.pos.y = gh; S.vel.y = 0; // stick to slopes (bridge sag)
  } else {
    S.onGround = false;
  }
  if (S.pos.y < -2) { S.pos.set(0.5, BY_ID.A.h, 6); S.vel.set(0, 0, 0); } // fell in the lagoon
  const hs = Math.hypot(S.vel.x, S.vel.z);
  if (hs > 0.4) {
    let dy = Math.atan2(S.vel.x, S.vel.z) - S.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    S.yaw += dy * Math.min(1, 12 * dt);
  }
  const prevPhase = S.phase;
  S.phase += hs * dt * PHASE_PER_M; // speed / stride: the planted foot stays still on the ground
  const stepIdx = (ph) => Math.floor((ph / (2 * Math.PI) - STRIKE_CYCLE) * 2); // a footstep on every foot strike
  if (S.onGround && hs > 2 && stepIdx(S.phase) !== stepIdx(prevPhase)) emit('step', { surface: S.onBridgeS !== null ? 'wood' : 'grass' });
  // On the bridge?
  {
    const rx = S.pos.x - BRIDGE.p0.x, rz = S.pos.z - BRIDGE.p0.z;
    const s = rx * BRIDGE.dir.x + rz * BRIDGE.dir.z;
    S.onBridgeS = s > 0 && s < BRIDGE.len && S.onGround && S.pos.y < BRIDGE.p0.y + 0.2 ? s : null;
  }
  // Pickup.
  if (S.collectT === null && S.pos.distanceTo(GEM_POS) < 1.35 + 0.0 * dt) {
    const d = new THREE.Vector3(S.pos.x, S.pos.y + 0.75, S.pos.z).distanceTo(GEM_POS);
    if (d < 1.2) {
      S.collectT = S.t;
      emit('collect', { count: 3, total: 3 });
      sparks.emit(34, (r) => {
        const a = r() * Math.PI * 2, e = (r() - 0.3) * Math.PI, sp = 4 + r() * 6;
        return { pos: [GEM_POS.x, GEM_POS.y, GEM_POS.z], vel: [Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 2, Math.sin(a) * Math.cos(e) * sp],
          life: 0.5 + r() * 0.45, size: 0.08 + r() * 0.09, color: [3.2, 2.1, 0.55], gravity: -7, drag: 2.6, spin: 9 };
      });
      shards.emit(14, (r) => {
        const a = r() * Math.PI * 2, sp = 3 + r() * 4;
        return { pos: [GEM_POS.x, GEM_POS.y, GEM_POS.z], vel: [Math.cos(a) * sp, 3 + r() * 4, Math.sin(a) * sp],
          life: 0.7 + r() * 0.3, size: 0.12 + r() * 0.08, color: r() < 0.5 ? '#FFC93C' : '#FFE9A8', gravity: -16, drag: 1.2, spin: 12 };
      });
    }
  }
  if (S.collectT !== null && !S.ignited && S.t >= S.collectT + 0.15) { S.ignited = true; emit('ignite', { count: 2 }); }
  // Bridge planks land one by one.
  for (let i = 0; i < BRIDGE.n; i++) {
    if (!S.plankLanded[i] && S.t >= plankLandT(i)) {
      S.plankLanded[i] = true;
      emit('plank', { index: i, of: BRIDGE.n });
      const s = ((i + 0.5) / BRIDGE.n) * BRIDGE.len;
      const c = BRIDGE.p0.clone().addScaledVector(BRIDGE.dir, s);
      c.y = deckBase(s);
      puffs.emit(5, (r) => {
        const sd = (r() - 0.5) * BRIDGE.width;
        return { pos: [c.x + BRIDGE.side.x * sd, c.y + 0.05, c.z + BRIDGE.side.z * sd], vel: [(r() - 0.5) * 2, 0.8 + r() * 1.2, (r() - 0.5) * 2],
          life: 0.4 + r() * 0.2, size: 0.12 + r() * 0.08, color: '#F3D9B0', drag: 4, grow: 0.5 };
      });
      sparks.emit(3, (r) => ({ pos: [c.x, c.y + 0.2, c.z], vel: [(r() - 0.5) * 3, 2 + r() * 2, (r() - 0.5) * 3], life: 0.45, size: 0.06, color: [2.6, 1.9, 0.6], gravity: -6, drag: 2 }));
    }
  }
  // Level complete at the flag.
  if (S.completeT === null && Math.hypot(S.pos.x - FLAG_POS.x, S.pos.z - FLAG_POS.z) < 2.1) {
    S.completeT = S.t;
    // Where the camera will be once the outro move settles: the hero ends the spin facing it.
    const endCam = chase._desired(S.pos, S.yaw, new THREE.Vector3());
    S.faceYaw = Math.atan2(endCam.x - S.pos.x, endCam.z - S.pos.z);
    emit('complete');
    shards.emit(60, (r) => {
      const a = r() * Math.PI * 2, sp = 2 + r() * 5;
      const cols = ['#FFC93C', '#6C5CE7', '#4FC3F7', '#FF6B6B', '#7DD87D', '#FFFFFF'];
      return { pos: [FLAG_POS.x, FLAG_POS.y + 3.3, FLAG_POS.z], vel: [Math.cos(a) * sp, 4 + r() * 6, Math.sin(a) * sp],
        life: 1.4 + r() * 0.8, size: 0.1 + r() * 0.07, color: cols[Math.floor(r() * cols.length)], gravity: -9, drag: 1.4, spin: 10 };
    });
    sparks.emit(30, (r) => {
      const a = r() * Math.PI * 2, e = r() * Math.PI * 0.5, sp = 3 + r() * 5;
      return { pos: [FLAG_POS.x, FLAG_POS.y + 3.4, FLAG_POS.z], vel: [Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 1, Math.sin(a) * Math.cos(e) * sp],
        life: 0.6 + r() * 0.4, size: 0.08 + r() * 0.06, color: [3, 2.4, 1.1], gravity: -5, drag: 2.4, spin: 8 };
    });
  }
  if (S.completeT !== null && S.onGround && S.t - S.completeT > 0.12 && S.t - S.completeT < 0.2 && S.vel.y === 0) { S.vel.y = 8.5; S.onGround = false; S.jumpT = S.t; }
  puffs.step(dt); sparks.step(dt); shards.step(dt);
  chase.step(dt, S.pos, S.yaw, S.manual ? {} : camOffset(S.t)); // trailer camera moves only while the autopilot plays
}

// ---------------------------------------------------------------------------------------------
// Render (reads state, never mutates it)
// ---------------------------------------------------------------------------------------------
const bridgeY = new THREE.Vector3(0, 1, 0);
function render(t) {
  // Hero pose.
  hero.position.copy(S.pos);
  hero.rotation.y = S.yaw;
  const hs = Math.hypot(S.vel.x, S.vel.z), run = clamp(hs / SPEED);
  const air = !S.onGround;
  let celebrate = 0;
  if (S.completeT !== null) {
    const c = easeInOutCubic(clamp((t - S.completeT - 0.1) / 0.75));
    let target = S.faceYaw - S.yaw;
    while (target < 0) target += Math.PI * 2;
    hero.rotation.y = S.yaw + c * (target + Math.PI * 2);
    celebrate = clamp((t - S.completeT - 0.05) / 0.25);
  }
  const gotIt = S.collectT !== null && t >= S.collectT;
  heroRig.update({
    t, run, phase: S.phase, air, vy: S.vel.y, landAge: t - S.landT, celebrate,
    excite: S.collectT !== null ? clamp(1 - Math.abs(t - S.collectT - 0.35) / 0.55) : 0,
    glow: gotIt ? clamp((t - S.collectT) / 0.5) : 0,
    face: !S.manual && t < 0.9 ? { eye: 'open', mouth: 'smile' } : null, // a friendly face for the opening close-up
  });

  // Gem.
  const collected = S.collectT !== null && t >= S.collectT;
  gem.visible = !collected;
  gem.position.set(GEM_POS.x, GEM_POS.y + Math.sin(t * 2.6) * 0.13, GEM_POS.z);
  gemMesh.rotation.y = t * 2.1;
  if (relicObj) { relicObj.rotation.y = t * 2.1; relicObj.rotation.z = Math.sin(t * 1.7) * 0.12; }
  gemGlow.material.opacity = 0.65 + 0.2 * Math.sin(t * 5.2);
  const ra = collected ? (t - S.collectT) / 0.45 : 2;
  ring.visible = ra < 1;
  if (ring.visible) {
    ring.position.copy(GEM_POS);
    ring.quaternion.copy(camera.quaternion);
    ring.scale.setScalar(0.3 + easeOutCubic(ra) * 2.6);
    ring.material.opacity = 1 - ra;
  }

  // Bridge planks, ropes, hangers.
  const deck = [];
  for (let i = 0; i < BRIDGE.n; i++) {
    const s = ((i + 0.5) / BRIDGE.n) * BRIDGE.len;
    const target = BRIDGE.p0.clone().addScaledVector(BRIDGE.dir, s);
    target.y = deckBase(s) + dip(s);
    deck.push(target);
    const p = planksMeshes[i];
    const lt = plankLandT(i);
    const a = (t - (lt - 0.42)) / 0.42;
    p.visible = a >= 0;
    if (!p.visible) continue;
    const yaw = Math.atan2(BRIDGE.dir.x, BRIDGE.dir.z);
    if (a < 1) {
      const e = easeOutBack(clamp(a), 1.3);
      const from = target.clone().addScaledVector(BRIDGE.side, (i % 2 ? 1 : -1) * 3.2).add(new THREE.Vector3(0, 3.6, 0));
      p.position.lerpVectors(from, target, e);
      p.rotation.set((1 - easeOutCubic(clamp(a))) * Math.PI * 2 * (i % 2 ? 1 : -1), yaw, 0, 'YXZ');
      p.scale.setScalar(0.4 + 0.6 * clamp(a * 1.6));
    } else {
      const b = t - lt;
      p.position.copy(target);
      p.position.y += b < 0.35 ? Math.sin(b * 28) * 0.07 * (1 - b / 0.35) : 0;
      p.rotation.set(0, yaw, 0, 'YXZ');
      p.scale.setScalar(1);
    }
  }
  ropeMeshes.forEach((m, k) => {
    const sd = k ? 1 : -1;
    const pts = [];
    for (let j = 0; j <= ROPE_SEGS; j++) {
      const s = (j / ROPE_SEGS) * BRIDGE.len;
      const p = BRIDGE.p0.clone().addScaledVector(BRIDGE.dir, s).addScaledVector(BRIDGE.side, sd * 1.02);
      p.y = deckBase(s) + dip(s) * 0.6 + lerp(1.38, 0.92, Math.sin(Math.PI * (s / BRIDGE.len)));
      pts.push(p);
    }
    for (let j = 0; j < ROPE_SEGS; j++) {
      const a = pts[j], b = pts[j + 1];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const len = a.distanceTo(b);
      tmpQ.setFromUnitVectors(bridgeY, b.clone().sub(a).normalize());
      tmpM.compose(mid, tmpQ, tmpS.set(1, len * 1.04, 1));
      m.setMatrixAt(j, tmpM);
    }
    m.instanceMatrix.needsUpdate = true;
    m.userData.pts = pts;
  });
  let hc = 0;
  for (let i = 0; i < BRIDGE.n; i += 2) {
    if (t < plankLandT(i)) continue;
    for (const k of [0, 1]) {
      const sd = k ? 1 : -1;
      const pts = ropeMeshes[k].userData.pts;
      const s = ((i + 0.5) / BRIDGE.n) * ROPE_SEGS;
      const top = pts[Math.round(s)];
      const bot = deck[i].clone().addScaledVector(BRIDGE.side, sd * 0.86);
      const len = top.y - bot.y;
      tmpM.compose(new THREE.Vector3(bot.x, bot.y + len / 2, bot.z), tmpQ.identity(), tmpS.set(1, Math.max(0.01, len), 1));
      hangerMesh.setMatrixAt(hc++, tmpM);
    }
  }
  hangerMesh.count = hc;
  hangerMesh.instanceMatrix.needsUpdate = true;

  // Flag: waves always, rises at level complete.
  const raise = S.completeT === null ? 0 : easeOutBack(clamp((t - S.completeT) / 0.7), 1.6);
  cloth.position.y = lerp(1.55, 2.95, raise);
  const arr = clothGeo.attributes.position.array;
  for (let i = 0; i < arr.length; i += 3) {
    const x = clothBase[i], y = clothBase[i + 1];
    arr[i + 2] = Math.sin(x * 3.4 - t * 7.5 + y * 0.8) * 0.13 * (x / 1.5);
    arr[i + 1] = y - 0.05 * (x / 1.5) * (x / 1.5);
  }
  clothGeo.attributes.position.needsUpdate = true;
  clothGeo.computeVertexNormals();

  // Motes (golden-hour dust, night fireflies).
  motes.visible = P.motes > 0;
  for (let i = 0; i < MOTES; i++) {
    const [a, b, c, d] = moteSeeds[i];
    const x = S.pos.x + (a - 0.5) * 34 + Math.sin(t * 0.5 + d * 9) * 1.2;
    const z = S.pos.z - 6 + (b - 0.5) * 34 + Math.cos(t * 0.4 + a * 7) * 1.2;
    const y = 4 + c * 7 + Math.sin(t * 0.7 + b * 11) * 0.6;
    const tw = 0.6 + 0.4 * Math.sin(t * 3 + d * 20);
    tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromEuler(tmpE.set(t + a, t * 0.7 + b, 0)), tmpS.setScalar(0.5 + d * 0.6));
    motes.setMatrixAt(i, tmpM);
    const k = (P.lamps ? 1.6 : 1.15) * tw;
    motes.instanceColor.setXYZ(i, k, k * 0.95, k * 0.8);
  }
  motes.instanceMatrix.needsUpdate = true;
  motes.instanceColor.needsUpdate = true;

  puffs.render(); sparks.render(); shards.render();

  // Camera, sky, shadows follow the action.
  chase.apply();
  if (!KEYART) { // lens: telephoto on the opening close-up, the wide game lens from the leap on (a pure function of time)
    camera.fov = lerp(FOV_WIDE, CLOSE.fov, introAmt(S.manual ? 9 : S.t));
    camera.updateProjectionMatrix();
  }
  if (KEYART) {
    // Poster camera: low 3/4 front view of the hero at the jump apex, from open air over the
    // lagoon (nothing between lens and hero), long-ish lens, sky behind. Hero on the right third.
    const h = S.pos, focus = new THREE.Vector3(h.x, h.y + FACE_H * 0.72, h.z); // the hero's chest
    const yaw = -2.55, elev = -0.16, dist = (VERTICAL ? 6.4 : 5.6) * Math.min(1, FACE_H / 1.42 + 0.12); // scale to the hero
    camera.fov = VERTICAL ? 48 : 32;
    camera.updateProjectionMatrix();
    camera.position.set(focus.x + Math.sin(yaw) * Math.cos(elev) * dist, focus.y + Math.sin(elev) * dist, focus.z + Math.cos(yaw) * Math.cos(elev) * dist);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    camera.lookAt(focus.clone().addScaledVector(right, VERTICAL ? 0 : -0.95).addScaledVector(up, VERTICAL ? -0.8 : -0.15));
    // Poster lighting: key from camera-left and above, so the face is in the lit band.
    const L = camera.position.clone().sub(focus).normalize().addScaledVector(right, -0.7);
    L.y += 1.0;
    L.normalize();
    sun.target.position.copy(focus);
    sun.position.copy(focus).addScaledVector(L, 90);
  }
  sky.update(camera.position);
  clouds.update(t, camera.position);
  water.update(t);
  updateFoam(t);
  if (!signsDrawn) { camp.signs.forEach((sg) => sg.redraw()); signsDrawn = true; } // fonts are loaded by the first render
  camp.update(t); shrine.update(t, S.collectT !== null ? clamp((t - S.collectT - 0.15) / 0.45) : 0); arch.update(t); sailboat.update(t); buoys.update(t); waterfall.update(t);
  birds.update(t); butterflies.update(t);
  swayMats.forEach((mm) => { mm.userData.sway.value = t; });
  if (!KEYART) {
    const snap = 64 / 4096;
    const fx = Math.round(S.pos.x / snap) * snap, fz = Math.round(S.pos.z / snap) * snap;
    sun.target.position.set(fx, 0, fz - 6);
    sun.position.set(fx, 0, fz - 6).addScaledVector(SUN_DIR, 90);
  }
  lampLights.forEach((l, i) => { l.intensity = 7 * (0.92 + 0.08 * Math.sin(t * 9 + i * 2)); });

  // HUD timeline.
  hud.setTitle('Sunstone Mesas', envelope(t, 0.15, 1.75, 0.3, 0.35), 1 - easeOutCubic(clamp((t - 0.15) / 0.5)));
  hud.setCaption('Sunstones rebuild what the wind took', envelope(t, 2.15, 4.5, 0.25, 0.3));
  hud.setCounter(collected ? '3 / 3' : '2 / 3', collected ? clamp((t - S.collectT) / 0.4) : 0);
  hud.setAbility(air ? 1 : 0, air ? clamp(1 - (t - S.jumpT) / 0.25) : 0);
  const endA = S.completeT === null ? 0 : clamp((t - S.completeT - 0.35) / 0.55);
  hud.setEndCard({ headline: 'The old bridge stands again.', stat: '3 / 3 sunstones  ·  0:48', cta: 'Next: Copperleaf Canyon  →' }, endA);
  hud.setBrand(endA);

  post.render();
}

run({ reset, step, render, totalFrames: TOTAL_FRAMES, fonts: HUD_FONTS, loop: () => !S.manual });
