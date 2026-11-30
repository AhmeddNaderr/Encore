// "Ollo, the sunstone courier": the calibration hero, built for detail density at 1080p.
// Original character: hooded traveller with a woven poncho, striped scarf, packed rucksack,
// lantern and a sunstone pendant. Every part has its own material, ink and secondary motion.
//
// createHero() -> { group, update(pose) }. Origin at the feet, +z forward, ~1.65 m tall.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { toon, flat, mesh } from '../engine/toon.js';
import { weave, stripes, leather, glowSprite } from '../engine/textures.js';
import { LAYER_OVERLAY } from '../engine/ink.js';
import { clamp, lerp } from '../engine/core.js';

export const HERO_COLORS = {
  poncho: '#6C5CE7', hood: '#5F4FD8', trim: '#FFF1D6', skin: '#FFE2C2', skinShade: '#FFC9A6',
  hair: '#9A4E2E', iris: '#D9822B', ink: '#231A33', mouth: '#6B2B3A', tongue: '#FF8FA3', cheek: '#FF9AA2',
  scarfA: '#FFC93C', scarfB: '#FF6F61', pack: '#9A6234', packLight: '#BC7C46', packDark: '#6E4224',
  bedroll: '#2FA89A', strap: '#4A2E1F', gold: '#FFC93C', pants: '#33305A', boot: '#94603A', sole: '#4A3326',
  sunstone: '#FFB938',
};

export function createHero({ colors = HERO_COLORS, rim = { color: '#ECE6FF', strength: 0.42, power: 2.0 } } = {}) {
  const C = colors;
  const T = {
    poncho: weave({
      base: C.poncho, w: 512, h: 512,
      bands: [
        { v0: 0.10, v1: 0.30, kind: 'zigzag', bg: C.trim, fg: C.scarfB, count: 18 },
        { v0: 0.31, v1: 0.34, kind: 'stripe', fg: C.scarfA },
        { v0: 0.44, v1: 0.58, kind: 'diamond', bg: '#5A4AD0', fg: '#3CC8B4', fg2: C.scarfA, count: 14 },
        { v0: 0.66, v1: 0.69, kind: 'stripe', fg: C.trim },
      ],
    }),
    scarf: stripes({ colors: [C.scarfA, C.scarfB, C.scarfA, C.trim], widths: [3, 2, 3, 1], repeat: [7, 1] }),
    bedroll: stripes({ colors: [C.bedroll, '#1F7F75', C.trim, C.bedroll], widths: [4, 1, 1, 4], vertical: false, repeat: [1, 1] }),
    leather: leather({ base: C.pack, dark: '#8A5630' }),
    boot: leather({ base: C.boot, dark: '#7A4A2A', stitch: '#E8C99A', seed: 31 }),
  };
  const M = {
    poncho: toon('#FFFFFF', { map: T.poncho, rim }),
    hood: toon(C.hood, { side: THREE.DoubleSide, rim }),
    trim: toon(C.trim),
    hem: toon('#8476F2', { rim: { color: '#ECE6FF', strength: 0.3 } }),
    skin: toon(C.skin, { rim: { color: '#FFF6EA', strength: 0.3 } }),
    skinShade: toon(C.skinShade),
    hair: toon(C.hair, { rim: { color: '#FFD9B8', strength: 0.25 } }),
    white: toon('#FFFFFF'),
    iris: toon(C.iris, { emissive: '#7A3A0A', emissiveIntensity: 0.25 }),
    ink: toon(C.ink),
    mouth: toon(C.mouth),
    tongue: toon(C.tongue),
    scarf: toon('#FFFFFF', { map: T.scarf, rim: { color: '#FFF4D0', strength: 0.3 } }),
    scarfA: toon(C.scarfA), scarfB: toon(C.scarfB),
    pack: toon('#FFFFFF', { map: T.leather }),
    packLight: toon(C.packLight), packDark: toon(C.packDark),
    bedroll: toon('#FFFFFF', { map: T.bedroll }),
    strap: toon(C.strap), gold: toon(C.gold, { emissive: '#7A4A00', emissiveIntensity: 0.2 }),
    pants: toon(C.pants), boot: toon('#FFFFFF', { map: T.boot }), sole: toon(C.sole),
    sunstone: toon(C.sunstone, { emissive: '#FF7A00', emissiveIntensity: 0.5 }),
    lampCore: toon('#FFE2A0', { emissive: '#FFB347', emissiveIntensity: 1.6 }),
    iron: toon('#4B4560'),
  };
  const glowTex = glowSprite();

  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  // --- Poncho with woven bands and fringe ---------------------------------------------------
  const prof = [[0, 0.3], [0.4, 0.3], [0.46, 0.33], [0.47, 0.37], [0.455, 0.45], [0.425, 0.54], [0.385, 0.63], [0.335, 0.72], [0.285, 0.8], [0.235, 0.88], [0.195, 0.94], [0, 0.97]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  body.add(mesh(new THREE.LatheGeometry(prof, 28), M.poncho));
  const FRINGE = 30;
  const fringe = [M.scarfA, M.trim].map((m) => {
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.01, 0.075, 5).translate(0, -0.0375, 0), m, FRINGE / 2);
    im.castShadow = true; im.frustumCulled = false; im.layers.set(LAYER_OVERLAY); body.add(im); return im;
  });
  // Sunstone pendant (glows once all sunstones are found).
  const pendant = new THREE.Group();
  pendant.position.set(0, 0.8, 0.3);
  const gem = mesh(new THREE.OctahedronGeometry(0.058, 0), M.sunstone);
  gem.scale.set(1, 1.35, 0.7);
  const setting = mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 16), M.gold);
  setting.scale.set(1, 1.3, 1);
  const pendantGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#FF9A2E', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.0 }));
  pendantGlow.scale.setScalar(0.32);
  pendantGlow.layers.set(LAYER_OVERLAY);
  pendant.add(gem, setting, pendantGlow);
  body.add(pendant);
  // Shoulder straps (front).
  for (const s of [-1, 1]) {
    const strap = mesh(new THREE.BoxGeometry(0.045, 0.3, 0.02), M.strap);
    strap.position.set(s * 0.13, 0.76, 0.27); strap.rotation.set(-0.42, 0, s * -0.12);
    body.add(strap);
    const buckle = mesh(new THREE.BoxGeometry(0.05, 0.035, 0.022), M.gold);
    buckle.position.set(s * 0.125, 0.7, 0.305); buckle.rotation.x = -0.42;
    body.add(buckle);
  }

  // --- Scarf: striped ring + two fluttering tails ----------------------------------------------
  const scarfRing = mesh(new THREE.TorusGeometry(0.2, 0.082, 12, 32), M.scarf);
  scarfRing.rotation.x = Math.PI / 2; scarfRing.position.y = 0.97;
  body.add(scarfRing);
  const knot = mesh(new THREE.SphereGeometry(0.075, 14, 10), M.scarfB);
  knot.position.set(0.24, 0.93, -0.06); knot.scale.set(0.9, 0.8, 0.8);
  body.add(knot);
  const tails = [[0.27, -0.06, -0.52, 4], [0.24, -0.12, -0.8, 5]].map(([x, z, yaw, n], ti) => {
    const root = new THREE.Group();
    root.position.set(x, 0.92, z); root.rotation.y = yaw;
    body.add(root);
    const segs = [];
    let parent = root;
    for (let i = 0; i < n; i++) {
      const seg = new THREE.Group();
      if (i > 0) seg.position.y = -0.13;
      const w = 0.13 - i * 0.012;
      seg.add(mesh(new THREE.BoxGeometry(w, 0.13, 0.032).translate(0, -0.065, 0), (i + ti) % 2 ? M.scarfB : M.scarfA));
      parent.add(seg); segs.push(seg); parent = seg;
    }
    return segs;
  });

  // --- Backpack: rucksack, flap, buckle, pockets, bedroll, lantern -------------------------------
  const pack = new THREE.Group();
  pack.position.set(0, 0.7, -0.34);
  body.add(pack);
  pack.add(mesh(new RoundedBoxGeometry(0.4, 0.46, 0.22, 3, 0.06), M.pack));
  const flap = mesh(new RoundedBoxGeometry(0.42, 0.17, 0.245, 2, 0.05), M.packLight);
  flap.position.y = 0.17; pack.add(flap);
  const pBuckle = mesh(new THREE.BoxGeometry(0.075, 0.055, 0.02), M.gold);
  pBuckle.position.set(0, 0.09, -0.125); pack.add(pBuckle);
  for (const s of [-1, 1]) {
    const pocket = mesh(new RoundedBoxGeometry(0.08, 0.2, 0.16, 2, 0.03), M.packDark);
    pocket.position.set(s * 0.225, -0.07, 0); pack.add(pocket);
  }
  const roll = mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.52, 16), M.bedroll);
  roll.rotation.z = Math.PI / 2; roll.position.set(0, 0.32, 0.01); pack.add(roll);
  for (const s of [-1, 1]) {
    const band = mesh(new THREE.TorusGeometry(0.09, 0.013, 6, 18), M.strap);
    band.rotation.y = Math.PI / 2; band.position.set(s * 0.15, 0.32, 0.01); pack.add(band);
  }
  const lantern = new THREE.Group();
  lantern.position.set(-0.25, 0.02, -0.06);
  pack.add(lantern);
  const lanternHang = new THREE.Group();
  lantern.add(lanternHang);
  const ring = mesh(new THREE.TorusGeometry(0.025, 0.006, 5, 12), M.iron); ring.position.y = -0.02; lanternHang.add(ring);
  const lCap = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.03, 8), M.iron); lCap.position.y = -0.06; lanternHang.add(lCap);
  const lBase = mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.025, 8), M.iron); lBase.position.y = -0.19; lanternHang.add(lBase);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const bar = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 4), M.iron);
    bar.position.set(Math.cos(a) * 0.043, -0.125, Math.sin(a) * 0.043); lanternHang.add(bar);
  }
  const core = mesh(new THREE.SphereGeometry(0.032, 12, 8), M.lampCore, { cast: false });
  core.position.y = -0.125; lanternHang.add(core);
  const lanternGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#FFB75E', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
  lanternGlow.scale.setScalar(0.42); lanternGlow.position.y = -0.125; lanternGlow.layers.set(LAYER_OVERLAY);
  lanternHang.add(lanternGlow);

  // --- Head: face, hair, hood with trim and pompom, expressive eyes, brows, mouth -----------------
  const head = new THREE.Group();
  head.position.y = 1.2;
  body.add(head);
  head.add(mesh(new THREE.SphereGeometry(0.34, 36, 24), M.skin));
  const onFace = (x, y, z, r = 0.335) => new THREE.Vector3(x, y, z).normalize().multiplyScalar(r);
  const faceQuat = (p) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), p.clone().normalize());
  // Hair: bangs and side locks peeking from the hood.
  for (const [x, y, rz, len] of [[-0.15, 0.2, 0.35, 0.15], [-0.055, 0.225, 0.12, 0.17], [0.045, 0.225, -0.1, 0.16], [0.14, 0.2, -0.35, 0.14]]) {
    const tuft = mesh(new THREE.SphereGeometry(0.05, 12, 8), M.hair, { cast: false });
    tuft.scale.set(0.95, len / 0.1, 0.55);
    const p = onFace(x, y - 0.015, 0.28, 0.33);
    tuft.position.copy(p);
    tuft.rotation.set(0.35, 0, rz);
    head.add(tuft);
  }
  for (const s of [-1, 1]) {
    const lock = mesh(new THREE.SphereGeometry(0.055, 12, 8), M.hair, { cast: false });
    lock.scale.set(0.8, 2.0, 0.6);
    lock.position.copy(onFace(s * 0.28, -0.02, 0.16, 0.31));
    lock.rotation.set(0.15, 0, s * 0.2);
    head.add(lock);
  }
  const hood = mesh(new THREE.SphereGeometry(0.385, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.58), M.hood);
  hood.rotation.x = -1.05;
  head.add(hood);
  const hoodTrim = mesh(new THREE.TorusGeometry(0.373, 0.03, 8, 48), M.hem);
  hoodTrim.position.y = 0.385 * Math.cos(Math.PI * 0.58);
  hoodTrim.rotation.x = Math.PI / 2;
  hood.add(hoodTrim);
  const hoodTip = mesh(new THREE.ConeGeometry(0.11, 0.3, 14), M.hood);
  hoodTip.position.set(0, 0.26, -0.3); hoodTip.rotation.x = -2.1;
  head.add(hoodTip);
  const pomPivot = new THREE.Group();
  pomPivot.position.set(0, 0.184, -0.43);
  head.add(pomPivot);
  const pom = mesh(new THREE.IcosahedronGeometry(0.075, 1), M.scarfA);
  pom.position.set(0, -0.06, -0.02); pomPivot.add(pom);
  // Eyes.
  const eyes = [-1, 1].map((s) => {
    const root = new THREE.Group();
    const p = onFace(s * 0.125, 0.0, 0.3, 0.327);
    root.position.copy(p); root.quaternion.copy(faceQuat(p));
    head.add(root);
    const ball = new THREE.Group();
    root.add(ball);
    const sclera = mesh(new THREE.SphereGeometry(0.075, 22, 14), M.white, { cast: false }); sclera.scale.set(0.8, 1.12, 0.36); ball.add(sclera);
    const iris = mesh(new THREE.SphereGeometry(0.056, 20, 12), M.iris, { cast: false }); iris.scale.set(0.8, 1.12, 0.36); iris.position.set(s * -0.006, -0.004, 0.012); ball.add(iris);
    const pupil = mesh(new THREE.SphereGeometry(0.031, 16, 10), M.ink, { cast: false }); pupil.scale.set(0.8, 1.12, 0.36); pupil.position.set(s * -0.007, -0.006, 0.021); ball.add(pupil);
    const hl1 = mesh(new THREE.SphereGeometry(0.017, 10, 8), flat('#FFFFFF'), { cast: false, layer: LAYER_OVERLAY }); hl1.position.set(0.017, 0.03, 0.035); ball.add(hl1);
    const hl2 = mesh(new THREE.SphereGeometry(0.008, 8, 6), flat('#FFFFFF'), { cast: false, layer: LAYER_OVERLAY }); hl2.position.set(-0.02, -0.03, 0.033); ball.add(hl2);
    const lid = mesh(new THREE.TorusGeometry(0.066, 0.011, 6, 18, Math.PI), M.ink, { cast: false });
    lid.scale.set(0.95, 1.18, 1); lid.position.set(0, 0.006, 0.006); root.add(lid);
    const lash = mesh(new THREE.ConeGeometry(0.012, 0.04, 5), M.ink, { cast: false });
    lash.position.set(s * 0.06, 0.06, 0.004); lash.rotation.z = s * -1.0; root.add(lash);
    const brow = mesh(new THREE.CapsuleGeometry(0.011, 0.055, 4, 8), M.hair, { cast: false });
    brow.rotation.z = Math.PI / 2 + s * 0.18;
    const browRoot = new THREE.Group();
    const bp = onFace(s * 0.13, 0.125, 0.285, 0.338);
    browRoot.position.copy(bp); browRoot.quaternion.copy(faceQuat(bp)); browRoot.add(brow);
    head.add(browRoot);
    const cheek = mesh(new THREE.CircleGeometry(0.05, 16), flat(C.cheek, { transparent: true, opacity: 0.75 }), { cast: false, layer: LAYER_OVERLAY });
    const cp = onFace(s * 0.205, -0.085, 0.265, 0.343);
    cheek.position.copy(cp); cheek.quaternion.copy(faceQuat(cp)); cheek.scale.set(1.2, 0.85, 1);
    head.add(cheek);
    return { root, ball, brow, browRoot, browBase: bp.clone() };
  });
  // Nose and mouth.
  const np = onFace(0, -0.045, 0.335, 0.34);
  const nose = mesh(new THREE.SphereGeometry(0.02, 10, 8), M.skinShade, { cast: false });
  nose.position.copy(np); nose.scale.set(1.2, 0.9, 0.8); head.add(nose);
  const mouthRoot = new THREE.Group();
  const mp = onFace(0, -0.115, 0.32, 0.337);
  mouthRoot.position.copy(mp); mouthRoot.quaternion.copy(faceQuat(mp));
  head.add(mouthRoot);
  const smile = mesh(new THREE.TorusGeometry(0.038, 0.0095, 6, 16, Math.PI), M.mouth, { cast: false });
  smile.rotation.z = Math.PI; mouthRoot.add(smile);
  const open = new THREE.Group();
  const openM = mesh(new THREE.SphereGeometry(0.042, 16, 10), M.mouth, { cast: false }); openM.scale.set(1, 0.8, 0.35); open.add(openM);
  const tongue = mesh(new THREE.SphereGeometry(0.022, 10, 8), M.tongue, { cast: false }); tongue.position.set(0, -0.016, 0.01); tongue.scale.set(1.1, 0.6, 0.5); open.add(tongue);
  open.visible = false; mouthRoot.add(open);

  // --- Arms: sleeves, cuffs, mitten hands with thumbs -----------------------------------------
  const arms = [-1, 1].map((s) => {
    const a = new THREE.Group();
    a.position.set(s * 0.31, 0.8, 0.02);
    body.add(a);
    a.add(mesh(new THREE.CapsuleGeometry(0.078, 0.16, 4, 12).translate(0, -0.12, 0), M.poncho));
    const cuff = mesh(new THREE.TorusGeometry(0.07, 0.026, 8, 16), M.trim); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.23; a.add(cuff);
    const hand = mesh(new THREE.SphereGeometry(0.07, 16, 12), M.skin); hand.position.y = -0.3; hand.scale.set(1, 1.05, 0.9); a.add(hand);
    const thumb = mesh(new THREE.SphereGeometry(0.03, 10, 8), M.skin); thumb.position.set(s * -0.045, -0.28, 0.045); a.add(thumb);
    return a;
  });

  // --- Legs and boots (not squashed with the body) ---------------------------------------------
  const legs = [-1, 1].map((s) => {
    const hip = new THREE.Group();
    hip.position.set(s * 0.13, 0.3, 0);
    group.add(hip);
    hip.add(mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.2, 10).translate(0, -0.1, 0), M.pants));
    const boot = new THREE.Group();
    boot.position.set(0, -0.2, 0.0);
    hip.add(boot);
    const b = mesh(new RoundedBoxGeometry(0.15, 0.13, 0.24, 2, 0.045), M.boot); b.position.set(0, 0, 0.035); boot.add(b);
    const sole = mesh(new THREE.BoxGeometry(0.16, 0.035, 0.25), M.sole); sole.position.set(0, -0.068, 0.035); boot.add(sole);
    const cuff = mesh(new THREE.TorusGeometry(0.068, 0.024, 8, 16), M.trim); cuff.rotation.x = Math.PI / 2; cuff.position.y = 0.068; boot.add(cuff);
    const toe = mesh(new THREE.SphereGeometry(0.03, 8, 6), M.gold); toe.position.set(0, 0.035, 0.155); toe.scale.set(1.2, 0.6, 0.6); boot.add(toe);
    return hip;
  });

  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(1, 1, 1);

  /**
   * pose: { t, run (0..1), phase, air, vy, landAge, excite (0..1), celebrate (0..1), glow (0..1) }
   */
  function update({ t, run = 0, phase = 0, air = false, vy = 0, landAge = 9, excite = 0, celebrate = 0, glow = 0 }) {
    const s1 = Math.sin(phase), s2 = Math.sin(phase + Math.PI);
    // Legs: stride swing, lift on the forward leg, tuck in the air.
    legs.forEach((hip, i) => {
      const sw = i ? s2 : s1;
      hip.rotation.x = air ? (i ? -0.5 : 0.35) : -sw * 0.75 * run;
      hip.position.y = 0.3 + (air ? 0.06 : Math.max(0, -sw) * 0.05 * run);
    });
    // Arms: counter-swing; up and out in the air; cheer at the end.
    arms.forEach((a, i) => {
      const sw = i ? s1 : s2;
      let rx = air ? 0.3 : sw * 0.95 * run;
      let rz = (i ? 1 : -1) * (air ? 1.75 : 0.55);
      if (celebrate > 0) {
        rx = lerp(rx, -0.25, celebrate);
        rz = lerp(rz, (i ? 1 : -1) * 2.5, celebrate) + Math.sin(t * 14 + i * 3) * 0.15 * celebrate;
      }
      a.rotation.set(rx, 0, rz);
    });
    // Body: bob, lean, squash and stretch.
    const squash = landAge >= 0 && landAge < 0.2 ? 0.24 * (1 - landAge / 0.2) : 0;
    const stretch = air ? 0.12 * clamp(vy / 11.5) : 0;
    const sy = 1 - squash + stretch, sxz = 1 + squash * 0.55 - stretch * 0.4;
    body.scale.set(sxz, sy, sxz);
    body.position.y = air ? 0 : Math.abs(Math.sin(phase)) * 0.06 * run;
    body.rotation.x = 0.14 * run;
    head.rotation.set(-0.06 * run + (air ? -0.12 : 0), 0, Math.sin(phase * 0.5) * 0.05 * run);
    // Scarf tails trail with speed and flutter; pompom and lantern swing; fringe ripples.
    tails.forEach((segs, ti) => segs.forEach((seg, i) => {
      const base = i === 0 ? 0.6 + 0.75 * run + (air ? 0.45 : 0) : 0.06 + 0.1 * run;
      seg.rotation.x = base + Math.sin(t * 13 - i * 0.9 + ti * 1.7) * (0.06 + 0.06 * i) * (0.3 + run);
      seg.rotation.z = Math.sin(t * 9 - i * 0.7 + ti) * 0.05 * (1 + run);
    }));
    pomPivot.rotation.set(0.5 + 0.6 * run + Math.sin(t * 11) * 0.2 * (0.3 + run) + (air ? -0.4 * clamp(vy / 11.5) : 0), 0, Math.sin(t * 7) * 0.15);
    lanternHang.rotation.set(0.25 * run + Math.sin(t * 8.5 + 1) * 0.18 * (0.4 + run), 0, Math.sin(t * 6.1) * 0.12);
    fringe.forEach((im, k) => {
      for (let i = 0; i < FRINGE / 2; i++) {
        const idx = i * 2 + k;
        const a = (idx / FRINGE) * Math.PI * 2;
        const sway = Math.sin(t * 10 + idx * 0.8) * 0.25 * (0.3 + run) + 0.35 * run * Math.cos(a);
        tmpE.set(sway * Math.cos(a), a, sway * Math.sin(a) * 0.5);
        tmpQ.setFromEuler(tmpE);
        tmpM.compose(tmpV.set(Math.sin(a) * 0.455, 0.305, Math.cos(a) * 0.455), tmpQ, tmpS);
        im.setMatrixAt(i, tmpM);
      }
      im.instanceMatrix.needsUpdate = true;
    });
    // Face: blink, brows, mouth.
    const bt = (t + 0.37) % 2.9;
    const blink = bt < 0.13 ? 1 - Math.sin((bt / 0.13) * Math.PI) * 0.9 : 1;
    eyes.forEach((e) => {
      e.ball.scale.y = blink;
      const lift = (air ? 0.022 : 0) + excite * 0.018;
      e.browRoot.position.set(e.browBase.x, e.browBase.y + lift, e.browBase.z);
    });
    const openMouth = air || excite > 0.3 || celebrate > 0.2;
    smile.visible = !openMouth;
    open.visible = openMouth;
    // Pendant glows once the last sunstone is found.
    M.sunstone.emissiveIntensity = 0.5 + 1.0 * glow + 0.25 * glow * Math.sin(t * 5);
    pendantGlow.material.opacity = 0.45 * glow;
    pendant.rotation.x = 0.1 + 0.15 * run + Math.sin(t * 9) * 0.05 * run;
  }

  return { group, update, materials: M, parts: { body, head, legs, arms, pack, hood } };
}
