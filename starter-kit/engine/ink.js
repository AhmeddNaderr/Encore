// Ink pass: renders the scene and draws hand-inked outlines from depth and normal
// discontinuities (silhouettes AND creases), like the reference's comic look.
//
// Layers:
//   LAYER_SOLID   (0) outlined geometry: terrain, props, characters, water surface
//   LAYER_OVERLAY (1) drawn after inking, depth-tested, never outlined: particles, glows, glass/liquid
//   LAYER_SKY     (2) colour only, never outlined: sky dome, clouds
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const LAYER_SOLID = 0;
export const LAYER_OVERLAY = 1;
export const LAYER_SKY = 2;

const InkShader = {
  uniforms: {
    tColor: { value: null },
    tNormal: { value: null },
    tDepthN: { value: null },
    tDepthC: { value: null },
    texel: { value: new THREE.Vector2() },
    near: { value: 0.1 },
    far: { value: 1000 },
    lineWidth: { value: 1.5 },
    depthThreshold: { value: 0.03 },
    normalThreshold: { value: 0.6 },
    ink: { value: new THREE.Color('#1b1730') },
    inkMix: { value: 0.72 },
    fadeStart: { value: 70 },
    fadeEnd: { value: 260 },
    opacity: { value: 1 },
    creaseWeight: { value: 0.78 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tColor, tNormal, tDepthN, tDepthC;
    uniform vec2 texel;
    uniform float near, far, lineWidth, depthThreshold, normalThreshold, inkMix, fadeStart, fadeEnd, opacity, creaseWeight;
    uniform vec3 ink;
    varying vec2 vUv;
    float lin(float d) { float z = d * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
    vec3 nrm(vec2 uv) { return texture2D(tNormal, uv).rgb * 2.0 - 1.0; }
    void main() {
      vec4 c = texture2D(tColor, vUv);
      vec2 o = texel * lineWidth;
      vec2 uA = vUv + vec2(-o.x, -o.y), uB = vUv + vec2(o.x, o.y), uC = vUv + vec2(-o.x, o.y), uD = vUv + vec2(o.x, -o.y);
      float d0 = lin(texture2D(tDepthN, vUv).r);
      float dA = lin(texture2D(tDepthN, uA).r), dB = lin(texture2D(tDepthN, uB).r);
      float dC = lin(texture2D(tDepthN, uC).r), dD = lin(texture2D(tDepthN, uD).r);
      vec3 n0 = nrm(vUv);
      vec3 nA = nrm(uA), nB = nrm(uB), nC = nrm(uC), nD = nrm(uD);
      float dmin = min(d0, min(min(dA, dB), min(dC, dD)));
      // Depth edges, relative to distance; raise the threshold on grazing surfaces to avoid false lines.
      float dEdge = (abs(dA - dB) + abs(dC - dD)) / max(dmin, 1e-3);
      float grazing = 1.0 - clamp(abs(n0.z), 0.0, 1.0);
      float dTh = depthThreshold * (1.0 + grazing * grazing * 10.0);
      float lineD = smoothstep(dTh, dTh * 1.7, dEdge);
      // Crease edges from normal changes.
      float nEdge = length(nA - nB) + length(nC - nD);
      float lineN = smoothstep(normalThreshold, normalThreshold * 1.45, nEdge);
      float line = max(lineD, lineN * creaseWeight);
      line *= (1.0 - smoothstep(fadeStart, fadeEnd, dmin)) * opacity;
      vec3 inkCol = mix(c.rgb * 0.22, ink, inkMix);
      gl_FragColor = vec4(mix(c.rgb, inkCol, line), 1.0);
      gl_FragDepth = texture2D(tDepthC, vUv).r;
    }
  `,
};

export class InkPass extends Pass {
  constructor(scene, camera, opts = {}) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(InkShader.uniforms),
      vertexShader: InkShader.vertexShader,
      fragmentShader: InkShader.fragmentShader,
      depthTest: true,
      depthWrite: true,
      depthFunc: THREE.AlwaysDepth,
    });
    this.quad = new FullScreenQuad(this.material);
    this.normalMaterial = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this.set(opts);
    this.needsSwap = true;
    this.clear = true;
    this.normalTarget = null;
    this.colorTarget = null;
  }

  /** Update look parameters: ink, inkMix, lineWidth (px at 1080p), depthThreshold, normalThreshold, fadeStart, fadeEnd, opacity. */
  set(opts) {
    const u = this.material.uniforms;
    for (const [k, v] of Object.entries(opts)) {
      if (k === 'ink') u.ink.value.set(v);
      else if (k === 'lineWidth') this.lineWidth = v;
      else if (u[k]) u[k].value = v;
    }
    if (this.lineWidth === undefined) this.lineWidth = 1.5;
  }

  setSize(width, height) {
    this.normalTarget?.dispose();
    this.colorTarget?.dispose();
    const dN = new THREE.DepthTexture(width, height);
    this.normalTarget = new THREE.WebGLRenderTarget(width, height, { type: THREE.UnsignedByteType, depthTexture: dN });
    const dC = new THREE.DepthTexture(width, height);
    this.colorTarget = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, depthTexture: dC });
    this.material.uniforms.texel.value.set(1 / width, 1 / height);
    this.resScale = height / 1080;
  }

  render(renderer, writeBuffer) {
    const cam = this.camera, scene = this.scene, u = this.material.uniforms;
    const mask = cam.layers.mask, bg = scene.background, autoClear = renderer.autoClear;
    const clearColor = renderer.getClearColor(new THREE.Color()), clearAlpha = renderer.getClearAlpha();
    renderer.autoClear = true;

    // 1. Normals + depth of outlined geometry.
    cam.layers.set(LAYER_SOLID);
    scene.overrideMaterial = this.normalMaterial;
    scene.background = null;
    renderer.setClearColor(0x8080ff, 1);
    renderer.setRenderTarget(this.normalTarget);
    renderer.render(scene, cam);

    // 2. Colour of solid + sky. Shadows are refreshed once per frame here.
    scene.overrideMaterial = null;
    scene.background = bg;
    cam.layers.set(LAYER_SOLID);
    cam.layers.enable(LAYER_SKY);
    renderer.setClearColor(clearColor, clearAlpha);
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(this.colorTarget);
    renderer.render(scene, cam);

    // 3. Ink composite (also restores scene depth for the overlay layer).
    u.tColor.value = this.colorTarget.texture;
    u.tNormal.value = this.normalTarget.texture;
    u.tDepthN.value = this.normalTarget.depthTexture;
    u.tDepthC.value = this.colorTarget.depthTexture;
    u.near.value = cam.near;
    u.far.value = cam.far;
    u.lineWidth.value = this.lineWidth * this.resScale;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    renderer.clear();
    this.quad.render(renderer);

    // 4. Overlay layer: particles, glows, translucent bodies.
    cam.layers.set(LAYER_OVERLAY);
    renderer.autoClear = false;
    scene.background = null;
    renderer.render(scene, cam);

    scene.background = bg;
    cam.layers.mask = mask;
    renderer.autoClear = autoClear;
  }

  dispose() {
    this.normalTarget?.dispose();
    this.colorTarget?.dispose();
    this.material.dispose();
    this.quad.dispose();
  }
}
