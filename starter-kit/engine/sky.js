// Gradient sky dome + painted cloud sprites, both on the sky layer (never inked).
import * as THREE from 'three';
import { LAYER_SKY } from './ink.js';
import { cloudSprite } from './textures.js';
import { mulberry32 } from './core.js';

export function createSky({ zenith = '#3E9BE6', horizon = '#CFF0FF', ground = '#BFE8F5', radius = 900, sunDir = null, sunColor = '#FFF6D8', sunSize = 0 } = {}) {
  const uniforms = {
    zenith: { value: new THREE.Color(zenith) },
    horizon: { value: new THREE.Color(horizon) },
    ground: { value: new THREE.Color(ground) },
    sunDir: { value: (sunDir || new THREE.Vector3(0.3, 0.6, -0.7)).clone().normalize() },
    sunColor: { value: new THREE.Color(sunColor) },
    sunSize: { value: sunSize },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 zenith, horizon, ground, sunDir, sunColor; uniform float sunSize;
      varying vec3 vDir;
      void main() {
        float h = vDir.y;
        vec3 col = h > 0.0 ? mix(horizon, zenith, pow(smoothstep(0.0, 0.62, h), 0.8)) : mix(horizon, ground, smoothstep(0.0, -0.2, h));
        float s = max(dot(normalize(vDir), sunDir), 0.0);
        col += sunColor * (smoothstep(1.0 - sunSize, 1.0 - sunSize * 0.6, s) * 0.9 + pow(s, 24.0) * 0.18) * step(0.0001, sunSize);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  dome.layers.set(LAYER_SKY);
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  dome.uniforms = uniforms;
  dome.update = (cam) => dome.position.copy(cam); // centred on the camera: the horizon never gets closer
  return dome;
}

/** Ring of soft cloud sprites at a distance. Returns a group; call group.update(t, cameraPosition). */
export function createClouds({ count = 14, seed = 11, minR = 260, maxR = 560, minY = 60, maxY = 190, top = '#FFFFFF', bottom = '#DCEBFA', opacity = 0.96, scale = 1 } = {}) {
  const rand = mulberry32(seed);
  const group = new THREE.Group();
  const textures = [0, 1, 2, 3].map((i) => cloudSprite({ seed: seed * 10 + i, top, bottom }));
  for (let i = 0; i < count; i++) {
    const mat = new THREE.SpriteMaterial({ map: textures[i % textures.length], transparent: true, opacity, depthWrite: false, fog: false });
    const s = new THREE.Sprite(mat);
    const a = (i / count) * Math.PI * 2 + rand() * 0.4;
    const r = minR + rand() * (maxR - minR);
    s.position.set(Math.cos(a) * r, minY + rand() * (maxY - minY), Math.sin(a) * r);
    const w = (120 + rand() * 160) * scale;
    s.scale.set(w, w * 0.5, 1);
    s.userData.baseY = s.position.y;
    s.layers.set(LAYER_SKY);
    s.renderOrder = -9;
    group.add(s);
  }
  // Pure function of t (no accumulated state), so capture frames are reproducible.
  group.update = (t, cam) => {
    group.position.set(cam.x, 0, cam.z); // clouds stay at the horizon wherever the camera goes
    group.children.forEach((s, i) => { s.position.y = s.userData.baseY + Math.sin(t * 0.3 + i) * 1.5; });
    group.rotation.y = t * 0.004;
  };
  return group;
}
