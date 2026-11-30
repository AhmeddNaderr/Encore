// Cel shading: banded light ramp, tinted shadows from the hemisphere light, optional procedural map.
import * as THREE from 'three';

export function gradientMap(levels = [0.38, 0.7, 1.0]) {
  const data = new Uint8Array(levels.length * 4);
  levels.forEach((l, i) => {
    const v = Math.round(l * 255);
    data.set([v, v, v, 255], i * 4);
  });
  const tex = new THREE.DataTexture(data, levels.length, 1, THREE.RGBAFormat);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

const RAMP = gradientMap();
export const RAMP_SOFT = gradientMap([0.55, 0.8, 1.0]);

/** Toon material. Colours are sRGB hex strings, as picked from a palette. */
export function toon(color, opts = {}) {
  const m = new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: opts.ramp || RAMP,
    map: opts.map || null,
    emissive: new THREE.Color(opts.emissive || '#000000'),
    emissiveIntensity: opts.emissiveIntensity ?? 1,
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
    fog: opts.fog ?? true,
  });
  if (opts.depthWrite === false) m.depthWrite = false;
  if (opts.rim) addRim(m, opts.rim);
  return m;
}

/**
 * Banded fresnel rim light: makes heroes and pickups pop off busy backgrounds
 * (the reference's player always reads first). rim = { color, strength, power }.
 */
export function addRim(material, { color = '#FFFFFF', strength = 0.35, power = 2.2 } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rimColor = { value: new THREE.Color(color) };
    shader.uniforms.rimStrength = { value: strength };
    shader.uniforms.rimPower = { value: power };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 rimColor; uniform float rimStrength; uniform float rimPower;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float rimF = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), rimPower);
          totalEmissiveRadiance += rimColor * smoothstep(0.42, 0.62, rimF) * rimStrength; }`);
  };
  material.customProgramCacheKey = () => `rim-${color}-${strength}-${power}`;
  return material;
}

/**
 * Toon gloss: a hard-edged highlight for glossy toon materials (nose, gems, metal trims), placed from a
 * fixed view-space light direction, so it reads like the painted highlights in the reference. Chains any
 * previous onBeforeCompile (rim, sway).
 */
export function addGloss(material, { strength = 0.85, size = 0.93, dir = [-0.35, 0.6, 0.72], color = '#FFFFFF' } = {}) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    prev?.(shader, r);
    shader.uniforms.glossDir = { value: new THREE.Vector3(...dir).normalize() };
    shader.uniforms.glossColor = { value: new THREE.Color(color) };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 glossDir; uniform vec3 glossColor;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float g = dot(normalize(vNormal), glossDir);
          totalEmissiveRadiance += glossColor * smoothstep(${size.toFixed(3)}, ${(size + 0.02).toFixed(3)}, g) * ${strength.toFixed(3)}; }`);
  };
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}-gloss-${strength}-${size}-${dir.join(',')}`;
  return material;
}

/**
 * Wind sway for foliage on the OVERLAY layer (grass, flowers, reeds). Displaces vertices by height
 * in object space, phase-shifted per instance. Keep inked (solid-layer) objects still: the ink pass
 * renders un-swayed normals and lines would drift. Update `material.userData.sway.value = t` per frame.
 */
export function addSway(material, { amp = 0.06, speed = 1.6 } = {}) {
  const swayTime = { value: 0 };
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    prev?.(shader, r);
    shader.uniforms.swayTime = swayTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float swayTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 swayP = instanceMatrix[3].xz;
        #else
          vec2 swayP = modelMatrix[3].xz;
        #endif
        float swayK = ${amp.toFixed(4)} * pow(max(position.y, 0.0), 1.4);
        transformed.x += sin(swayTime * ${speed.toFixed(3)} + swayP.x * 0.37 + swayP.y * 0.23) * swayK;
        transformed.z += cos(swayTime * ${(speed * 0.8).toFixed(3)} + swayP.y * 0.31 - swayP.x * 0.17) * swayK * 0.6;`);
  };
  const prevKey = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}-sway-${amp}-${speed}`;
  material.userData.sway = swayTime;
  return material;
}

/**
 * Average normals across duplicated vertices (UV seams) whose normals are within maxAngle,
 * so the ink pass does not draw a false crease down every cylinder seam.
 */
export function fixSeams(geometry, maxAngleDeg = 50) {
  geometry.computeVertexNormals();
  const pos = geometry.attributes.position, nrm = geometry.attributes.normal;
  const cos = Math.cos((maxAngleDeg * Math.PI) / 180);
  const buckets = new Map();
  // Integer keys (|0 also folds -0 into 0, which toFixed would keep as "-0.0000").
  const key = (i) => `${Math.round(pos.getX(i) * 1e4) | 0},${Math.round(pos.getY(i) * 1e4) | 0},${Math.round(pos.getZ(i) * 1e4) | 0}`;
  for (let i = 0; i < pos.count; i++) { const k = key(i); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(i); }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), sum = new THREE.Vector3();
  const out = new Float32Array(nrm.array.length);
  for (const list of buckets.values()) {
    for (const i of list) {
      a.fromBufferAttribute(nrm, i);
      sum.set(0, 0, 0);
      for (const j of list) { b.fromBufferAttribute(nrm, j); if (a.dot(b) >= cos) sum.add(b); }
      sum.normalize();
      out.set([sum.x, sum.y, sum.z], i * 3);
    }
  }
  geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return geometry;
}

/** Flat unlit colour (UI-like props, distant silhouettes, emissive cores). */
export function flat(color, opts = {}) {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: !!opts.transparent,
    opacity: opts.opacity ?? 1,
    fog: opts.fog ?? true,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    depthWrite: opts.depthWrite ?? !opts.additive,
    side: opts.side ?? THREE.FrontSide,
  });
}

/** Mesh helper: casts/receives shadows by default. */
export function mesh(geometry, material, { cast = true, receive = true, layer = 0 } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  m.layers.set(layer);
  return m;
}

/** Recursively put an object and its children on one render layer. */
export function setLayer(obj, layer) {
  obj.traverse((o) => o.layers.set(layer));
  return obj;
}
