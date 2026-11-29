// Character sheet (turnaround) for the calibration hero: same engine, ink and type as the game.
// Capture: node capture/capture.mjs --page demo/character.html --out out/character.mp4 --ss 2 --stills 0 --stills-only
import * as THREE from 'three';
import { createStage, createRenderer, run, WIDTH, HEIGHT } from '../engine/core.js';
import { toon, mesh } from '../engine/toon.js';
import { createSky } from '../engine/sky.js';
import { createPost } from '../engine/post.js';
import { createLockup, HUD_FONTS } from '../engine/hud.js';
import { blotch } from '../engine/textures.js';
import { createHero } from './hero.js';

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

const views = [
  { x: -2.55, ry: 0, label: 'front', celebrate: 0.0 },
  { x: -0.85, ry: -Math.PI / 4, label: '3/4', celebrate: 0 },
  { x: 0.85, ry: -Math.PI / 2, label: 'side', celebrate: 0 },
  { x: 2.55, ry: Math.PI, label: 'back', celebrate: 0 },
];
const heroes = views.map((v) => {
  const h = createHero();
  h.group.position.set(v.x, 0, 0);
  h.group.rotation.y = v.ry;
  scene.add(h.group);
  return { h, v };
});
createLockup(stage, { title: 'OLLO', subtitle: 'The sunstone courier · Sunstone Mesas calibration hero', compact: true });
const post = createPost(renderer, scene, camera, { ink: { ink: '#1E1A33', inkMix: 0.74 }, bloom: { strength: 0.4, radius: 0.5, threshold: 1.0 }, grade: { saturation: 1.05, contrast: 1.03, vignette: 0.06 } });
camera.position.set(0, 2.2, 15.5);
camera.lookAt(0, 0.62, 0);

run({
  reset() {}, step() {},
  render(t) {
    heroes.forEach(({ h, v }, i) => h.update({ t: t + i * 0.7 + 1.0, run: 0, phase: 0, celebrate: v.celebrate, glow: 1 }));
    renderer.shadowMap.needsUpdate = true;
    post.render();
  },
  totalFrames: 1, fonts: HUD_FONTS,
});
