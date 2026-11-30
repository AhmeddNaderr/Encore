// Post stack: ink outlines -> bloom on emissive highlights -> gentle grade -> sRGB output.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { InkPass } from './ink.js';
import { WIDTH, HEIGHT } from './core.js';

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    saturation: { value: 1.08 },
    contrast: { value: 1.04 },
    lift: { value: new THREE.Color(0, 0, 0) },
    gain: { value: new THREE.Color(1, 1, 1) },
    vignette: { value: 0.12 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float saturation, contrast, vignette; uniform vec3 lift, gain;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, saturation);
      c = max((c - 0.18) * contrast + 0.18, 0.0);
      c = c * gain + lift;
      float v = smoothstep(0.95, 0.35, length((vUv - 0.5) * vec2(1.0, 0.8)));
      c *= mix(1.0 - vignette, 1.0, v);
      gl_FragColor = vec4(c, 1.0);
    }
  `,
};

export function createPost(renderer, scene, camera, { ink = {}, bloom = {}, grade = {} } = {}) {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(WIDTH, HEIGHT);
  const inkPass = new InkPass(scene, camera, ink);
  composer.addPass(inkPass);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(WIDTH, HEIGHT), bloom.strength ?? 0.55, bloom.radius ?? 0.55, bloom.threshold ?? 1.0);
  composer.addPass(bloomPass);
  const gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);
  composer.addPass(new OutputPass());
  const setGrade = (g) => {
    for (const [k, v] of Object.entries(g)) {
      const u = gradePass.uniforms[k];
      if (!u) continue;
      if (u.value?.isColor) u.value.set(v); else u.value = v;
    }
  };
  setGrade(grade);
  return {
    composer, inkPass, bloomPass, gradePass, setGrade,
    render: () => composer.render(),
  };
}
