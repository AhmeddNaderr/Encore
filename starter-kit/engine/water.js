// Stylised water: shallow-to-deep colour by distance from shore, animated Voronoi cell lines,
// twinkling surface dashes, a wobbling foam ring around every island, fresnel sky tint and fog.
import * as THREE from 'three';

const MAX_ISLANDS = 24;

export function createWater({
  size = 1600,
  shallow = '#5FD6D2', deep = '#2C6FB8',
  lineShallow = '#A6F1E6', lineDeep = '#5C95D6',
  foam = '#F4FFFC', sky = '#CDEFFF',
  cellScale = 0.32, shallowWidth = 14,
  islands = [], // [{x, z, r}] shore circles
  fog,
} = {}) {
  const uniforms = {
    time: { value: 0 },
    shallow: { value: new THREE.Color(shallow) },
    deep: { value: new THREE.Color(deep) },
    lineShallow: { value: new THREE.Color(lineShallow) },
    lineDeep: { value: new THREE.Color(lineDeep) },
    foam: { value: new THREE.Color(foam) },
    sky: { value: new THREE.Color(sky) },
    cellScale: { value: cellScale },
    shallowWidth: { value: shallowWidth },
    islands: { value: Array.from({ length: MAX_ISLANDS }, () => new THREE.Vector4(0, 0, -1, 0)) },
    islandCount: { value: 0 },
    fogColor: { value: new THREE.Color(fog?.color ?? '#CDEFFF') },
    fogNear: { value: fog?.near ?? 80 },
    fogFar: { value: fog?.far ?? 420 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float time;
      varying vec3 vWorld;
      varying float vDist;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += sin(wp.x * 0.16 + time * 1.1) * 0.05 + cos(wp.z * 0.19 + time * 0.85) * 0.05;
        vWorld = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time, cellScale, shallowWidth, fogNear, fogFar;
      uniform vec3 shallow, deep, lineShallow, lineDeep, foam, sky, fogColor;
      uniform vec4 islands[${MAX_ISLANDS}];
      uniform int islandCount;
      varying vec3 vWorld;
      varying float vDist;
      vec2 hash2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      // Voronoi with exact border distance (Inigo Quilez, 2012).
      float voronoiBorder(vec2 x, float t) {
        vec2 n = floor(x), f = fract(x), mg, mr; float md = 8.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j)); vec2 o = hash2(n + g); o = 0.5 + 0.45 * sin(t + 6.2831 * o);
          vec2 r = g + o - f; float d = dot(r, r);
          if (d < md) { md = d; mr = r; mg = g; }
        }
        md = 8.0;
        for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
          vec2 g = mg + vec2(float(i), float(j)); vec2 o = hash2(n + g); o = 0.5 + 0.45 * sin(t + 6.2831 * o);
          vec2 r = g + o - f;
          if (dot(mr - r, mr - r) > 0.00001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
        }
        return md;
      }
      float shoreDist(vec2 p) {
        float d = 1e5;
        for (int i = 0; i < ${MAX_ISLANDS}; i++) {
          if (i >= islandCount) break;
          vec4 s = islands[i];
          d = min(d, length(p - s.xy) - s.z);
        }
        return d;
      }
      void main() {
        vec2 p = vWorld.xz;
        float sd = shoreDist(p);
        float deepT = smoothstep(1.0, shallowWidth, sd);
        vec3 col = mix(shallow, deep, deepT);
        // Cell lines: thin, animated, slightly thicker in deep water, faded with distance (anti-moire).
        float px = vDist * 0.0016;
        float b = voronoiBorder(p * cellScale, time * 0.45);
        float w = mix(0.03, 0.045, deepT) + px;
        float edge = 1.0 - smoothstep(w, w + 0.02 + px, b);
        edge *= 1.0 - smoothstep(60.0, 220.0, vDist);
        col = mix(col, mix(lineShallow, lineDeep, deepT), edge * 0.8);
        // Twinkling dashes.
        vec2 g = p * vec2(0.55, 1.6); vec2 gi = floor(g), gf = fract(g); vec2 h = hash2(gi + 17.0);
        float tw = 0.5 + 0.5 * sin(time * 2.4 + h.x * 40.0);
        float dash = step(0.93, h.y) * step(abs(gf.x - 0.5), 0.2) * step(abs(gf.y - 0.5), 0.06) * smoothstep(0.55, 0.8, tw);
        dash *= 1.0 - smoothstep(40.0, 140.0, vDist);
        col = mix(col, foam, dash * 0.85);
        // Foam ring hugging the shore.
        float wob = 0.32 + 0.16 * sin(time * 1.7 + p.x * 0.9 + p.y * 0.7) + 0.08 * sin(time * 2.9 - p.y * 1.7);
        float ring = 1.0 - smoothstep(wob, wob + 0.08, sd);
        float ripple = 1.0 - smoothstep(0.05, 0.11, abs(sd - (0.95 + 0.18 * sin(time * 1.4 + p.x * 0.5 + p.y * 0.3))));
        col = mix(col, foam, max(ring * 0.5, ripple * 0.45 * (1.0 - deepT)));
        // Fresnel toward the sky colour at grazing angles.
        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
        col = mix(col, sky, fres * 0.35);
        col = mix(col, fogColor, smoothstep(fogNear, fogFar, vDist));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const geo = new THREE.PlaneGeometry(size, size, 160, 160);
  geo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(geo, material);
  water.receiveShadow = false;
  water.setIslands = (list) => {
    list.slice(0, MAX_ISLANDS).forEach((s, i) => uniforms.islands.value[i].set(s.x, s.z, s.r, 0));
    uniforms.islandCount.value = Math.min(list.length, MAX_ISLANDS);
  };
  water.setIslands(islands);
  water.update = (t) => { uniforms.time.value = t; };
  water.uniforms = uniforms;
  return water;
}
