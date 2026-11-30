// Character sheet (turnaround) for the hero, rendered in the shipping look (toon, ink, bloom, HUD type).
// Default: the Blender-built hero (demo/assets/ollo.glb). ?legacyhero=1 shows the old primitive hero.
// Capture: node capture/capture.mjs --page demo/character.html --out out/character.mp4 --ss 2 --stills 0 --stills-only
import * as THREE from 'three';
import { createStage, createRenderer, run, params, WIDTH, HEIGHT } from '../engine/core.js';
import { toon, mesh } from '../engine/toon.js';
import { createSky } from '../engine/sky.js';
import { createPost } from '../engine/post.js';
import { createLockup, HUD_FONTS } from '../engine/hud.js';
import { blotch } from '../engine/textures.js';
import { createHero } from './hero.js';
import { createHeroGLB } from './hero-glb.js';

const LEGACY = params.has('legacyhero');
const stage = createStage();
const renderer = createRenderer(stage);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(17, WIDTH / HEIGHT, 0.1, 2000);
renderer.setClearColor('#EAE4FF');
const hemi = new THREE.HemisphereLight('#E6E0FF', '#F6D9C0', 1.5);
const key = new THREE.DirectionalLight('#FFF4E0', 2.1);
key.position.set(4, 7, 9); key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 30 });
key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 3;
hemi.layers.enableAll(); key.layers.enableAll();
scene.add(hemi, key);
scene.add(createSky({ zenith: '#B7A9FF', horizon: '#FBE9F3', ground: '#F2E6FF' }));
const floor = mesh(new THREE.CylinderGeometry(9, 9, 0.2, 64), toon('#FFFFFF', { map: blotch({ base: '#F4EEFF', spot: '#E9E1FF', speckle: '#FFFFFF', speckleCount: 200, scale: 4, seed: 5, repeat: [3, 3] }) }), { cast: false });
floor.position.y = -0.1;
scene.add(floor);

// front / three-quarter / side / back, each with its own expression and pose
const views = [
  { x: -2.55, ry: 0, pose: { face: { eye: 'open', mouth: 'smile' } } },
  { x: -0.85, ry: -Math.PI / 4, pose: { excite: 1, face: { eye: 'sparkle', mouth: 'grin' } } },
  { x: 0.85, ry: -Math.PI / 2, pose: { run: 1, phase: 0.35, face: { eye: 'determined', mouth: 'small' } } },
  { x: 2.55, ry: Math.PI, pose: {} },
];
const heroes = [];
for (const v of views) {
  const h = LEGACY ? createHero() : await createHeroGLB();
  h.group.position.set(v.x, 0, 0);
  h.group.rotation.y = v.ry;
  scene.add(h.group);
  heroes.push({ h, v });
}
createLockup(stage, { title: 'OLLO', subtitle: 'The sunstone courier · modeled, rigged and animated in Blender', compact: true });
const post = createPost(renderer, scene, camera, { ink: { ink: '#1E1A33', inkMix: 0.74 }, bloom: { strength: 0.4, radius: 0.5, threshold: 1.0 }, grade: { saturation: 1.05, contrast: 1.03, vignette: 0.06 } });
camera.position.set(0, 1.35, 11.8); // framed for the 1.64 m, ~5.5-head hero (about half the frame height)
camera.lookAt(0, 0.8, 0);

run({
  reset() {}, step() {},
  render(t) {
    heroes.forEach(({ h, v }, i) => h.update({ t: t + i * 0.7 + 1.0, run: 0, phase: 0, glow: 1, ...v.pose }));
    renderer.shadowMap.needsUpdate = true;
    post.render();
  },
  totalFrames: 1, fonts: HUD_FONTS,
});
