// Blender -> three.js bridge: load a GLB exported by starter-kit/blender and give it the kit's look.
// GLTFLoader yields MeshStandardMaterial (PBR). toonify() swaps every material for the kit's banded
// MeshToonMaterial, keeping base colour, emissive and the exported normals, so Blender assets sit in
// the game with the same cel bands, rim light and ink lines as everything else.
//
//   const relic = await loadGLB('./assets/sunstone_relic.glb');   // top-level await before run()
//   toonify(relic, { rim: { color: '#FFF1C4', strength: 0.4 } });
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gradientMap, addRim, addGloss } from './toon.js';

const loader = new GLTFLoader();
const RAMP = gradientMap();

export function loadGLB(url) {
  return new Promise((resolve, reject) => loader.load(url, (gltf) => resolve(gltf.scene), undefined, reject));
}

/** Full glTF result (scene + animations), for skinned characters. */
export function loadGLTF(url) {
  return new Promise((resolve, reject) => loader.load(url, resolve, undefined, reject));
}

/**
 * Replace PBR materials with toon materials. Shared source materials map to shared toon materials.
 * opts: { rim, emissiveScale = 1, metalLift = 0.12, cast = true, receive = true }
 * metalLift brightens metallic surfaces slightly: toon shading has no reflections, so pure metals
 * would otherwise read darker than in Blender.
 */
export function toonify(root, { rim = null, emissiveScale = 1, metalLift = 0.12, cast = true, receive = true } = {}) {
  const cache = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const src = Array.isArray(o.material) ? o.material : [o.material];
    const out = src.map((m) => {
      if (cache.has(m)) return cache.get(m);
      const color = (m.color ? m.color.clone() : new THREE.Color(1, 1, 1));
      if (m.metalness > 0.5) color.lerp(new THREE.Color(1, 1, 1), metalLift);
      const t = new THREE.MeshToonMaterial({
        color,
        gradientMap: RAMP,
        map: m.map || null,
        emissive: m.emissive ? m.emissive.clone().multiplyScalar(emissiveScale * (m.emissiveIntensity ?? 1)) : new THREE.Color(0, 0, 0),
        side: m.side,
        alphaTest: m.alphaTest || 0,
        transparent: !!m.transparent,
        vertexColors: !!m.vertexColors, // SDF-sculpted characters carry their fur/skin regions per vertex
      });
      t.name = m.name;
      if (rim) addRim(t, rim);
      if (!m.map && (m.roughness ?? 1) < 0.35) addGloss(t, { strength: m.metalness > 0.5 ? 0.5 : 0.85 });
      cache.set(m, t);
      return t;
    });
    o.material = Array.isArray(o.material) ? out : out[0];
    o.castShadow = cast;
    o.receiveShadow = receive;
  });
  return root;
}

/** Report what came in (for QA logs): mesh count, triangle count, material names. */
export function describe(root) {
  let meshes = 0, tris = 0;
  const mats = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    const g = o.geometry;
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => mats.add(m.name));
  });
  return { meshes, tris: Math.round(tris), materials: [...mats] };
}
