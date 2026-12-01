// WebGL2 post-process. Game renders to a 496x286 world canvas (with margin) + 480x270 HUD canvas.
// Passes: low-res composite -> bright extract -> two-level gaussian bloom -> final CRT pass at output
// resolution (sub-pixel world scroll, zoom punch, curvature, chromatic aberration, scanlines,
// vignette, grain, flash, glitch, power-on). Every effect has a toggle.

import { MARGIN, VIEW_H, VIEW_W } from "../game/constants";

export interface PostToggles {
  scanlines: boolean;
  curvature: boolean;
  aberration: boolean;
  bloom: boolean;
  vignette: boolean;
  grain: boolean;
}

export interface PostParams {
  offX: number; // world sub-pixel offset + shake, in game px
  offY: number;
  zoom: number;
  zoomCX: number; // screen px
  zoomCY: number;
  rot: number;
  ab: number;
  flash: [number, number, number, number];
  powerX: number;
  powerY: number;
  glitch: number;
  frame: number;
  bloomBoost: number;
  hudBloom: number;
}

const VS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos,0.0,1.0); }`;

const FS_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uWorld, uHud;
uniform vec2 uWorldSize, uOff;
uniform float uHudBloom;
void main(){
  // written top-down into the FBO so it can be sampled with the same uv as the screen
  vec2 p = vec2(vUv.x, 1.0-vUv.y) * vec2(${VIEW_W}.0, ${VIEW_H}.0);
  vec2 q = floor(p) + vec2(${MARGIN}.0) + floor(uOff + 0.5) + 0.5;
  vec3 w = texture(uWorld, q / uWorldSize).rgb;
  vec4 h = texture(uHud, (floor(p)+0.5) / vec2(${VIEW_W}.0, ${VIEW_H}.0));
  o = vec4(mix(w, h.rgb, h.a * uHudBloom), 1.0);
}`;

const FS_BRIGHT = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uSrc; uniform vec2 uTexel; uniform float uBoost;
void main(){
  vec3 c = vec3(0.0);
  c += texture(uSrc, vUv + uTexel*vec2(-0.5,-0.5)).rgb;
  c += texture(uSrc, vUv + uTexel*vec2( 0.5,-0.5)).rgb;
  c += texture(uSrc, vUv + uTexel*vec2(-0.5, 0.5)).rgb;
  c += texture(uSrc, vUv + uTexel*vec2( 0.5, 0.5)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  float sat = l - min(c.r, min(c.g, c.b));
  // neon (bright + saturated) blooms hardest
  float k = smoothstep(0.52, 1.0, l) * (0.45 + 0.8*sat) * uBoost;
  o = vec4(c * k, 1.0);
}`;

const FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uSrc; uniform vec2 uDir;
void main(){
  vec3 c = texture(uSrc, vUv).rgb * 0.227027;
  c += texture(uSrc, vUv + uDir*1.3846).rgb * 0.316216;
  c += texture(uSrc, vUv - uDir*1.3846).rgb * 0.316216;
  c += texture(uSrc, vUv + uDir*3.2308).rgb * 0.070270;
  c += texture(uSrc, vUv - uDir*3.2308).rgb * 0.070270;
  o = vec4(c, 1.0);
}`;

const FS_FINAL = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uWorld, uHud, uBloom1, uBloom2;
uniform vec2 uWorldSize, uOff, uOut, uZoomC;
uniform float uZoom, uRot, uAb, uCurve, uScan, uVig, uGrain, uBloomOn, uCaOn, uFrame, uPowerX, uPowerY, uGlitch;
uniform vec4 uFlash;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
vec2 warp(vec2 uv){
  vec2 c = uv*2.0-1.0;
  c *= vec2(1.0 + c.y*c.y*0.032*uCurve, 1.0 + c.x*c.x*0.045*uCurve);
  return c*0.5+0.5;
}
vec3 world(vec2 p){
  // zoom + rotation around the focus point, then sub-pixel camera offset
  vec2 d = p - uZoomC;
  float cs = cos(uRot), sn = sin(uRot);
  d = vec2(cs*d.x - sn*d.y, sn*d.x + cs*d.y) / uZoom;
  vec2 q = uZoomC + d + vec2(${MARGIN}.0) + uOff;
  return texture(uWorld, q / uWorldSize).rgb;
}
vec4 hud(vec2 p){ return texture(uHud, p / vec2(${VIEW_W}.0, ${VIEW_H}.0)); }
vec3 sceneAt(vec2 p){ vec4 h = hud(p); return mix(world(p), h.rgb, h.a); }
void main(){
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  vec2 wuv = mix(uv, warp(uv), 1.0);
  vec2 p = wuv * vec2(${VIEW_W}.0, ${VIEW_H}.0);
  // glitch: horizontal band tears
  if (uGlitch > 0.0) {
    float band = floor(p.y / 6.0);
    float r = hash(vec2(band, floor(uFrame*0.5)));
    if (r > 1.0 - uGlitch*0.55) p.x += (hash(vec2(band*3.1, uFrame)) - 0.5) * 60.0 * uGlitch;
  }
  vec2 cdir = (p - vec2(${VIEW_W}.0, ${VIEW_H}.0)*0.5) / ${VIEW_W}.0;
  float ca = (0.1 + min(uAb, 2.0) * 0.9 + uGlitch * 4.0) * uCaOn * (0.2 + length(cdir)*2.6);
  vec3 col;
  if (ca > 0.12) {
    vec2 o2 = normalize(cdir + 1e-5) * ca;
    col.r = sceneAt(p + o2).r;
    col.g = sceneAt(p).g;
    col.b = sceneAt(p - o2).b;
  } else col = sceneAt(p);
  // bloom
  if (uBloomOn > 0.5) {
    // bloom targets are stored bottom-up (GL convention): flip to screen space
    vec2 buv = vec2(wuv.x, 1.0 - wuv.y);
    vec3 b = texture(uBloom1, buv).rgb * 0.8 + texture(uBloom2, buv).rgb * 0.55;
    col += b;
  }
  // scanlines (4 output rows per game pixel at 1080p), bright pixels bleed through
  float fy = fract(p.y);
  float luma = dot(col, vec3(0.299,0.587,0.114));
  float scan = mix(1.0, 0.72 + 0.28*sin(fy*3.14159), uScan);
  scan = mix(scan, 1.0, clamp(luma*0.55, 0.0, 0.6));
  col *= scan;
  // subtle aperture grille
  float m = mod(gl_FragCoord.x, 3.0);
  vec3 mask = m < 1.0 ? vec3(1.04,0.97,0.97) : m < 2.0 ? vec3(0.97,1.04,0.97) : vec3(0.97,0.97,1.04);
  col *= mix(vec3(1.0), mask, 0.5*uScan);
  // vignette
  vec2 c = wuv*2.0-1.0;
  float vig = smoothstep(1.55, 0.45, length(c*vec2(0.92,1.08)));
  col *= mix(1.0, 0.32 + 0.68*vig, uVig);
  // grain
  float gn = hash(gl_FragCoord.xy + vec2(uFrame*7.13, uFrame*3.71)) - 0.5;
  col += gn * 0.045 * uGrain * (1.0 - luma*0.6);
  // flash
  col = mix(col, uFlash.rgb, uFlash.a);
  // CRT power-on: a line that opens into the picture
  vec2 cc = uv*2.0-1.0;
  float vis = step(abs(cc.x), uPowerX) * step(abs(cc.y), max(uPowerY, 0.006));
  float bright = 1.0 + (1.0 - uPowerY) * 3.0;
  col *= vis * bright;
  // bezel: outside the curved tube is black, with soft rounded corners
  vec2 e = min(wuv, 1.0 - wuv);
  float edge = smoothstep(0.0, 0.006, min(e.x, e.y));
  if (uCurve > 0.5) {
    vec2 cr = abs(c) - vec2(1.0 - 0.03);
    float corner = 1.0 - smoothstep(0.0, 0.025, length(max(cr, 0.0)) - 0.0);
    edge *= corner;
  }
  col *= edge;
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }

export class Post {
  gl: WebGL2RenderingContext | null = null;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private progs: Record<string, WebGLProgram> = {};
  private worldTex!: WebGLTexture;
  private hudTex!: WebGLTexture;
  private tLow!: Target;
  private tB1a!: Target;
  private tB1b!: Target;
  private tB2a!: Target;
  private tB2b!: Target;
  private vao!: WebGLVertexArrayObject;
  toggles: PostToggles = { scanlines: true, curvature: true, aberration: true, bloom: true, vignette: true, grain: true };

  constructor(public out: HTMLCanvasElement, preserve = false) {
    const gl = out.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: preserve, premultipliedAlpha: false });
    if (!gl) {
      this.ctx2d = out.getContext("2d");
      return;
    }
    this.gl = gl;
    this.progs.comp = this.program(VS, FS_COMPOSITE);
    this.progs.bright = this.program(VS, FS_BRIGHT);
    this.progs.blur = this.program(VS, FS_BLUR);
    this.progs.final = this.program(VS, FS_FINAL);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    for (const p of Object.values(this.progs)) {
      const loc = gl.getAttribLocation(p, "aPos");
      if (loc >= 0) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      }
    }
    this.worldTex = this.texture(gl.NEAREST);
    this.hudTex = this.texture(gl.NEAREST);
    this.tLow = this.target(VIEW_W, VIEW_H, gl.LINEAR);
    this.tB1a = this.target(240, 136, gl.LINEAR);
    this.tB1b = this.target(240, 136, gl.LINEAR);
    this.tB2a = this.target(120, 68, gl.LINEAR);
    this.tB2b = this.target(120, 68, gl.LINEAR);
  }

  private program(vs: string, fs: string): WebGLProgram {
    const gl = this.gl!;
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader error");
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, mk(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link error");
    return p;
  }

  private texture(filter: number): WebGLTexture {
    const gl = this.gl!;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private target(w: number, h: number, filter: number): Target {
    const gl = this.gl!;
    const tex = this.texture(filter);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }

  private use(name: string, target: Target | null) {
    const gl = this.gl!;
    const p = this.progs[name];
    gl.useProgram(p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, target ? target.w : this.out.width, target ? target.h : this.out.height);
    return p;
  }
  private bindTex(p: WebGLProgram, name: string, unit: number, tex: WebGLTexture) {
    const gl = this.gl!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(gl.getUniformLocation(p, name), unit);
  }
  private u1(p: WebGLProgram, n: string, v: number) {
    this.gl!.uniform1f(this.gl!.getUniformLocation(p, n), v);
  }
  private u2(p: WebGLProgram, n: string, a: number, b: number) {
    this.gl!.uniform2f(this.gl!.getUniformLocation(p, n), a, b);
  }
  private draw() {
    this.gl!.drawArrays(this.gl!.TRIANGLE_STRIP, 0, 4);
  }

  render(world: HTMLCanvasElement, hud: HTMLCanvasElement, P: PostParams) {
    if (!this.gl) {
      // 2D fallback: nearest-neighbour upscale, no effects
      const g = this.ctx2d!;
      g.imageSmoothingEnabled = false;
      g.drawImage(world, MARGIN + Math.round(P.offX), MARGIN + Math.round(P.offY), VIEW_W, VIEW_H, 0, 0, this.out.width, this.out.height);
      g.drawImage(hud, 0, 0, this.out.width, this.out.height);
      if (P.flash[3] > 0) {
        g.fillStyle = `rgba(${P.flash[0] * 255},${P.flash[1] * 255},${P.flash[2] * 255},${P.flash[3]})`;
        g.fillRect(0, 0, this.out.width, this.out.height);
      }
      return;
    }
    const gl = this.gl;
    const T = this.toggles;
    gl.bindVertexArray(this.vao);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.worldTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, world);
    gl.bindTexture(gl.TEXTURE_2D, this.hudTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, hud);

    if (T.bloom) {
      let p = this.use("comp", this.tLow);
      this.bindTex(p, "uWorld", 0, this.worldTex);
      this.bindTex(p, "uHud", 1, this.hudTex);
      this.u2(p, "uWorldSize", world.width, world.height);
      this.u2(p, "uOff", P.offX, P.offY);
      this.u1(p, "uHudBloom", P.hudBloom);
      this.draw();
      p = this.use("bright", this.tB1a);
      this.bindTex(p, "uSrc", 0, this.tLow.tex);
      this.u2(p, "uTexel", 1 / VIEW_W, 1 / VIEW_H);
      this.u1(p, "uBoost", P.bloomBoost);
      this.draw();
      p = this.use("blur", this.tB1b);
      this.bindTex(p, "uSrc", 0, this.tB1a.tex);
      this.u2(p, "uDir", 1 / 240, 0);
      this.draw();
      p = this.use("blur", this.tB1a);
      this.bindTex(p, "uSrc", 0, this.tB1b.tex);
      this.u2(p, "uDir", 0, 1 / 136);
      this.draw();
      // second, wider level
      p = this.use("blur", this.tB2a);
      this.bindTex(p, "uSrc", 0, this.tB1a.tex);
      this.u2(p, "uDir", 1.5 / 240, 0);
      this.draw();
      p = this.use("blur", this.tB2b);
      this.bindTex(p, "uSrc", 0, this.tB2a.tex);
      this.u2(p, "uDir", 1.5 / 120, 0);
      this.draw();
      p = this.use("blur", this.tB2a);
      this.bindTex(p, "uSrc", 0, this.tB2b.tex);
      this.u2(p, "uDir", 0, 1.5 / 68);
      this.draw();
    }
    const p = this.use("final", null);
    this.bindTex(p, "uWorld", 0, this.worldTex);
    this.bindTex(p, "uHud", 1, this.hudTex);
    this.bindTex(p, "uBloom1", 2, this.tB1a.tex);
    this.bindTex(p, "uBloom2", 3, this.tB2a.tex);
    this.u2(p, "uWorldSize", world.width, world.height);
    this.u2(p, "uOff", P.offX, P.offY);
    this.u2(p, "uOut", this.out.width, this.out.height);
    this.u2(p, "uZoomC", P.zoomCX, P.zoomCY);
    this.u1(p, "uZoom", P.zoom);
    this.u1(p, "uRot", P.rot);
    this.u1(p, "uAb", P.ab);
    this.u1(p, "uCurve", T.curvature ? 1 : 0);
    this.u1(p, "uScan", T.scanlines ? 1 : 0);
    this.u1(p, "uVig", T.vignette ? 1 : 0);
    this.u1(p, "uGrain", T.grain ? 1 : 0);
    this.u1(p, "uBloomOn", T.bloom ? 1 : 0);
    this.u1(p, "uCaOn", T.aberration ? 1 : 0);
    this.u1(p, "uFrame", P.frame);
    this.u1(p, "uPowerX", P.powerX);
    this.u1(p, "uPowerY", P.powerY);
    this.u1(p, "uGlitch", P.glitch);
    gl.uniform4f(gl.getUniformLocation(p, "uFlash"), P.flash[0], P.flash[1], P.flash[2], P.flash[3]);
    this.draw();
  }
}
