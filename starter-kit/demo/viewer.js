// Blender asset viewer: shows a GLB from starter-kit/blender in the kit's real renderer (cel bands, ink,
// bloom, HUD type) as a turntable, so every Blender asset is reviewed in the exact look it ships in.
//   http://localhost:8080/demo/viewer.html?asset=sunstone_relic
//   node capture/capture.mjs --page demo/viewer.html --query asset=sunstone_relic --out out/viewer.mp4 --ss 2 --stills 0 --stills-only
import * as THREE from 'three';
import { createStage, createRenderer, run, params, WIDTH, HEIGHT } from '../engine/core.js';
import { toon, mesh } from '../engine/toon.js';
import { createSky } from '../engine/sky.js';
import { createPost } from '../engine/post.js';
import { createLockup, HUD_FONTS } from '../engine/hud.js';
import { blotch } from '../engine/textures.js';
import { loadGLTF, toonify, describe } from '../engine/gltf.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';

const ASSET = (params.get('asset') || 'sunstone_relic').replace(/[^a-z0-9_-]/gi, '');
const stage = createStage();
const renderer = createRenderer(stage);
const scene = new THREE.Scene();
renderer.setClearColor('#EAE4FF');
const camera = new THREE.PerspectiveCamera(24, WIDTH / HEIGHT, 0.05, 500);
const hemi = new THREE.HemisphereLight('#E6E0FF', '#F6D9C0', 1.45);
const key = new THREE.DirectionalLight('#FFF4E0', 2.2);
key.position.set(3, 6, 5); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
hemi.layers.enableAll(); key.layers.enableAll();
scene.add(hemi, key, createSky({ zenith: '#B7A9FF', horizon: '#FBE9F3', ground: '#F2E6FF' }));
const floor = mesh(new THREE.CylinderGeometry(4, 4, 0.1, 64), toon('#FFFFFF', { map: blotch({ base: '#F4EEFF', spot: '#E9E1FF', speckle: '#FFFFFF', speckleCount: 200, scale: 4, seed: 5, repeat: [2, 2] }) }), { cast: false });
floor.position.y = -0.05;
scene.add(floor);

const gltf = await loadGLTF(`./assets/${ASSET}.glb`);
const asset = gltf.scene;
toonify(asset, { rim: { color: '#FFF1C4', strength: 0.35 } });
asset.traverse((o) => { if (o.isMesh && o.material && o.material.alphaTest > 0) o.layers.set(1); }); // decals on the overlay layer
const mixers = [];
const info = describe(asset);
console.log(`[viewer] ${ASSET}: ${info.meshes} meshes, ${info.tris} tris, materials ${info.materials.join(', ')}`);
// Three copies: hero turntable plus two fixed angles, like a mini QA sheet in the shipping look.
const box = new THREE.Box3().setFromObject(asset);
const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
const k = 1.0 / Math.max(size.x, size.y, size.z);
const copies = [[0, 1.0, 0], [-1.35, 0.62, 0.9], [1.35, 0.62, 2.2]].map(([x, s, ry]) => {
  const g = new THREE.Group();
  const c = skeletonClone(asset); // skinned meshes need their own skeleton per copy
  if (gltf.animations.length) {
    const mx = new THREE.AnimationMixer(c);
    const clip = gltf.animations.find((a) => /Idle/.test(a.name)) || gltf.animations[0];
    mx.clipAction(clip).play();
    mixers.push({ mx, dur: clip.duration });
  }
  c.position.sub(centre);
  g.add(c);
  g.scale.setScalar(k * s);
  const standing = gltf.animations.length > 0; // characters stand on the floor; props float for the turntable
  g.position.set(x, standing ? -box.min.y * k * s : size.y * k * s * 0.5 + 0.08 + (s === 1 ? 0.18 : 0), 0);
  g.userData.ry = ry;
  scene.add(g);
  return g;
});
createLockup(stage, { title: ASSET.replace(/_/g, ' ').toUpperCase(), subtitle: `Blender → GLB → kit toon/ink · ${info.tris.toLocaleString('en-US')} tris · ${info.materials.length} materials`, compact: true });
const post = createPost(renderer, scene, camera, { ink: { ink: '#1E1A33', inkMix: 0.74 }, bloom: { strength: 0.5, radius: 0.5, threshold: 1.0 }, grade: { saturation: 1.05, contrast: 1.03, vignette: 0.06 } });
camera.position.set(0, 1.25, 6.2);
camera.lookAt(0, 0.45, 0);

run({
  reset() {}, step() {},
  render(t) {
    copies.forEach((g, i) => { g.rotation.y = g.userData.ry + (i === 0 ? t * 0.9 : 0); g.position.y += 0; });
    if (!mixers.length) copies[0].position.y = size.y * k * 0.5 + 0.26 + Math.sin(t * 2.6) * 0.04;
    mixers.forEach(({ mx, dur }) => { mx.setTime(t % dur); });
    renderer.shadowMap.needsUpdate = true;
    post.render();
  },
  totalFrames: 240, fonts: HUD_FONTS,
});
