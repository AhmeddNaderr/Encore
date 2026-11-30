// The Blender-built hero with the same interface as demo/hero.js: createHeroGLB() -> { group, update(pose), materials, parts }.
// Default: Ollo the fennec courier, an SDF-sculpted mascot (blender/assets/ollo_fox.py -> demo/assets/ollo_fox.glb).
// The earlier human build (assets/ollo.py -> ollo.glb) still loads with createHeroGLB({ url: './assets/ollo.glb' }).
//
// - Body motion: the five Blender clips (AN_Ollo_Idle/Run/Jump/Fall/Cheer), sampled by game state every
//   frame (action.time + weights, mixer.update(0)): a pure function of the pose, so captures stay deterministic.
// - Face: eye and mouth decals read a 4x2 atlas; expressions are texture offsets.
// - Ears, tail and scarf bones (and the human build's poncho/lantern) are procedural on top of the clips.
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { loadGLTF, toonify } from '../engine/gltf.js';
import { LAYER_OVERLAY } from '../engine/ink.js';
import { glowSprite } from '../engine/textures.js';
import { clamp, lerp } from '../engine/core.js';

export const EYES = { open: 0, half: 1, closed: 2, happy: 3, surprised: 4, determined: 5, sparkle: 6, look: 7 };
export const MOUTHS = { smile: 0, open: 1, o: 2, grin: 3, small: 4, determined: 5, cat: 6, wobbly: 7 };
const CLIPS = ['Idle', 'Run', 'Jump', 'Fall', 'Cheer'];
const cache = {};

export async function createHeroGLB({ url = './assets/ollo_fox.glb', rim = { color: '#FFF1DC', strength: 0.3, power: 2.2 } } = {}) {
  if (!cache[url]) cache[url] = await loadGLTF(url);
  const cached = cache[url];
  const gltf = cached;
  const model = skeletonClone(gltf.scene);
  toonify(model, { rim });
  const group = new THREE.Group();
  group.add(model);

  const byName = (n) => model.getObjectByName(n);
  const materials = {};
  model.traverse((o) => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { materials[m.name] = m; });
    o.frustumCulled = false; // skinned bounds don't follow the pose
    if (/Hand|Cuff/.test(o.name)) o.receiveShadow = false; // hands under the capelet would go grey
  });

  // Face decals: overlay layer (drawn after the ink pass), crisp alpha cut, own texture for atlas offsets.
  const decal = (name) => {
    const m = byName(name);
    if (!m) return null;
    const mat = m.material.clone();
    mat.map = m.material.map.clone();
    mat.map.needsUpdate = true;
    mat.alphaTest = 0.5;
    mat.transparent = false;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -4;
    m.material = mat;
    m.castShadow = false;
    m.receiveShadow = true;
    m.layers.set(LAYER_OVERLAY);
    return mat;
  };
  const eyeMat = decal('SM_Ollo_Eyes');
  const mouthMat = decal('SM_Ollo_Mouth');
  const setCell = (mat, i) => { if (mat) mat.map.offset.set((i % 4) * 0.25, Math.floor(i / 4) * 0.5); };

  // Lantern halo.
  const lanternBone = byName('lantern');
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: '#FFB75E', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 }));
  halo.scale.setScalar(0.36);
  halo.layers.set(LAYER_OVERLAY);
  if (lanternBone) { halo.position.set(0, 0.08, 0); lanternBone.add(halo); }

  // Clips.
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const n of CLIPS) {
    const clip = gltf.animations.find((a) => a.name === `AN_Ollo_${n}`);
    if (!clip) continue;
    const a = mixer.clipAction(clip);
    a.play();
    a.setEffectiveWeight(0);
    actions[n] = a;
  }

  // Procedural bones: rotate about model-space axes expressed in each bone's rest frame.
  model.updateMatrixWorld(true);
  const proc = {};
  for (const n of ['poncho_f', 'poncho_b', 'lantern', 'scarf_a_01', 'scarf_a_02', 'scarf_a_03', 'scarf_b_01', 'scarf_b_02', 'scarf_b_03',
    'ear_l_01', 'ear_l_02', 'ear_r_01', 'ear_r_02', 'tail_01', 'tail_02', 'tail_03', 'tail_04']) {
    const b = byName(n);
    if (!b) continue;
    const qw = b.getWorldQuaternion(new THREE.Quaternion());
    proc[n] = { bone: b, rest: b.quaternion.clone(), inv: qw.invert() };
  }
  const tmpQ = new THREE.Quaternion(), tmpA = new THREE.Vector3();
  const AX = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
  function turn(name, rx = 0, rz = 0, ry = 0) {
    const p = proc[name];
    if (!p) return;
    p.bone.quaternion.copy(p.rest);
    for (const [ax, ang] of [['x', rx], ['z', rz], ['y', ry]]) {
      if (!ang) continue;
      tmpA.copy(AX[ax]).applyQuaternion(p.inv).normalize();
      p.bone.quaternion.multiply(tmpQ.setFromAxisAngle(tmpA, ang));
    }
  }

  // Warm self-lift on skin: shadowed hands and cheeks stay warm instead of going grey in the dark band.
  if (materials.MAT_Ollo_Skin) materials.MAT_Ollo_Skin.emissive.copy(materials.MAT_Ollo_Skin.color).multiplyScalar(0.22);
  const sunstone = materials.MAT_Ollo_Sunstone;
  const sunBase = sunstone ? sunstone.emissive.clone() : null;
  const durations = Object.fromEntries(Object.entries(actions).map(([k, a]) => [k, a.getClip().duration]));

  /**
   * pose: { t, run (0..1), phase, air, vy, landAge, excite (0..1), celebrate (0..1), glow (0..1) }
   */
  function update({ t, run = 0, phase = 0, air = false, vy = 0, landAge = 9, excite = 0, celebrate = 0, glow = 0, face = null }) {
    const cheer = celebrate;
    const inAir = air ? 1 - cheer : 0;
    const ground = (1 - inAir) * (1 - cheer);
    const rising = clamp(vy / 6 + 0.5);
    const w = {
      Idle: ground * (1 - run), Run: ground * run,
      Jump: inAir * rising, Fall: inAir * (1 - rising), Cheer: cheer,
    };
    const cycle = ((phase / (Math.PI * 2)) % 1 + 1) % 1;
    for (const [n, a] of Object.entries(actions)) {
      a.setEffectiveWeight(w[n] || 0);
      const d = durations[n];
      a.time = n === 'Run' ? cycle * d : (t % d);
    }
    mixer.update(0);

    // Secondary motion on top of the clips.
    const swing = Math.sin(t * 11), flutter = Math.sin(t * 15);
    const lift = air ? clamp(-vy / 10) * 0.5 - clamp(vy / 10) * 0.2 : 0;
    turn('poncho_f', 0.28 * run + 0.05 * flutter * run - lift * 0.4, 0);
    turn('poncho_b', -0.18 * run - 0.04 * flutter * run + lift * 0.3, 0);
    turn('lantern', 0.35 * run + 0.22 * Math.sin(t * 8.5 + 1) * (0.4 + run) + lift * 0.4, 0.15 * Math.sin(t * 6.1));
    // Fennec ears: lean back with speed, flop with vertical motion, an idle twitch every few seconds.
    const twitch = (() => { const u = (t + 1.3) % 3.7; return u < 0.22 ? Math.sin((u / 0.22) * Math.PI) : 0; })();
    for (const [side, sg] of [['l', 1], ['r', -1]]) {
      const back = 0.42 * run + (air ? clamp(vy / 9) * 0.35 - clamp(-vy / 9) * 0.25 : 0);
      const wob = Math.sin(t * 9.5 + (sg > 0 ? 0 : 1.1)) * 0.05 * (0.3 + run);
      turn(`ear_${side}_01`, -back + wob + (side === 'l' ? 0.12 * twitch : 0), -sg * (0.06 * run + 0.05 * twitch), 0);
      turn(`ear_${side}_02`, -0.45 * back + wob * 1.6, 0, 0);
    }
    // Tail: streams back and straightens with speed, sways with the stride, lifts in the air.
    const sway = run > 0.05 ? 0.26 * Math.sin(cycle * Math.PI * 2) * run : 0.16 * Math.sin(t * 1.7);
    const tailLift = air ? -0.25 * clamp(vy / 10) + 0.35 * clamp(-vy / 10) : 0;
    turn('tail_01', -0.3 * run + tailLift, 0, sway);
    for (let k = 2; k <= 4; k++) turn(`tail_0${k}`, -0.2 * run + 0.04 * Math.sin(t * 4 - k), 0, sway * (0.4 + 0.25 * k) + Math.sin(t * 2.3 - k * 0.8) * 0.06);
    for (const tail of ['a', 'b']) {
      for (let k = 1; k <= 3; k++) {
        const base = k === 1 ? 0.18 + 0.85 * run + lift * 1.2 : 0.1 + 0.2 * run;
        turn(`scarf_${tail}_0${k}`, base + Math.sin(t * 13 - k * 0.9 + (tail === 'b' ? 1.7 : 0)) * (0.06 + 0.05 * k) * (0.3 + run),
             Math.sin(t * 9 - k * 0.7) * 0.06 * (1 + run));
      }
    }

    // Squash & stretch on landing / take-off (feet stay planted: origin is at the floor).
    const squash = landAge >= 0 && landAge < 0.2 ? 0.2 * (1 - landAge / 0.2) : 0;
    const stretch = air ? 0.1 * clamp(vy / 11.5) : 0;
    model.scale.set(1 + squash * 0.5 - stretch * 0.35, 1 - squash + stretch, 1 + squash * 0.5 - stretch * 0.35);

    // Face.
    let eye = 'open', mouth = 'smile';
    if (run > 0.55) { eye = 'determined'; mouth = 'small'; }
    if (air) { eye = vy > 0 ? 'determined' : 'surprised'; mouth = vy > 0 ? 'open' : 'o'; }
    if (excite > 0.25) { eye = 'sparkle'; mouth = 'grin'; }
    if (cheer > 0.2) { eye = 'happy'; mouth = 'grin'; }
    if (face) { eye = face.eye || eye; mouth = face.mouth || mouth; }
    const bt = (t + 0.37) % 2.9;
    if (eye !== 'happy' && eye !== 'closed' && bt < 0.15) eye = bt < 0.04 || bt > 0.11 ? 'half' : 'closed';
    setCell(eyeMat, EYES[eye]);
    setCell(mouthMat, MOUTHS[mouth]);

    if (sunstone) sunstone.emissive.copy(sunBase).multiplyScalar(1 + 2.4 * glow + 0.5 * glow * Math.sin(t * 5));
    halo.material.opacity = 0.42 + 0.08 * Math.sin(t * 9);
  }

  // Gait data baked by blender/assets/ollo.py (glTF node extras): ground metres per run cycle and the cycle
  // fraction of the left-foot strike. Advance the run phase by speed / stride and the stance foot stays planted.
  let gait = {};
  cached.scene.traverse((o) => { if (o.userData && o.userData.ollo_run_stride_m) gait = o.userData; });
  const strideM = gait.ollo_run_stride_m || (2 * Math.PI) / 2.2;
  const strikeCycle = gait.ollo_run_strike_cycle || 0;
  const faceHeight = gait.ollo_face_height_m || 1.42; // head centre (m): framing for close-ups and key art
  return { group, update, materials, strideM, strikeCycle, faceHeight, parts: { model, mixer, actions } };
}
