// Encore starter kit: renderer, fixed 1920x1080 stage, deterministic clock and capture hooks.
//
// Every game built from this kit runs in two modes:
//   live    (default) real-time loop with keyboard input, for playing and testing
//   capture (?capture=1) no rAF loop; the capture script calls window.__encore.renderFrame(i)
//           and the frame is a pure function of i (fixed timestep, seeded randomness, no wall clock).
import * as THREE from 'three';

export const params = new URLSearchParams(location.search);
export const CAPTURE = params.has('capture');
// Supersampling factor: the WebGL buffer renders at SS x 1080p and the compositor
// downsamples it, which gives clean anti-aliased ink lines. Use 2 for finals.
export const SS = Math.max(1, Math.min(3, parseFloat(params.get('ss') || (CAPTURE ? '2' : '1'))));
export const FPS = 60;
export const SUBSTEPS = 2; // physics runs at FPS * SUBSTEPS Hz
// 16:9 masters by default; ?vertical=1 renders a native 1080x1920 cut (never crop the 16:9 file).
export const VERTICAL = params.has('vertical');
export const WIDTH = VERTICAL ? 1080 : 1920;
export const HEIGHT = VERTICAL ? 1920 : 1080;

// Seeded PRNG. Never call Math.random() in game code: captures must be reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOutBack = (t, s = 1.70158) => { const u = t - 1; return 1 + (s + 1) * u * u * u + s * u * u; };
export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
// 0 -> 1 -> 0 envelope: fades in over `fadeIn` seconds from t0, holds, fades out ending at t1.
export const envelope = (t, t0, t1, fadeIn = 0.25, fadeOut = 0.3) =>
  clamp(Math.min((t - t0) / fadeIn, (t1 - t) / fadeOut));

// Fixed 1920x1080 stage. In live mode it is scaled to fit the window, so HUD layout is
// pixel-identical between playing and capturing.
export function createStage() {
  const stage = document.getElementById('stage');
  stage.style.width = WIDTH + 'px';
  stage.style.height = HEIGHT + 'px';
  if (!CAPTURE) {
    const fit = () => {
      const s = Math.min(innerWidth / WIDTH, innerHeight / HEIGHT);
      stage.style.transform = `translate(${(innerWidth - WIDTH * s) / 2}px, ${(innerHeight - HEIGHT * s) / 2}px) scale(${s})`;
    };
    addEventListener('resize', fit);
    fit();
  }
  return stage;
}

export function createRenderer(stage) {
  const renderer = new THREE.WebGLRenderer({
    antialias: false, // supersampling + ink pass instead of MSAA
    preserveDrawingBuffer: true, // required for page screenshots in capture mode
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(SS);
  renderer.setSize(WIDTH, HEIGHT, true);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping; // keep palette colours exact
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false; // the ink pass updates shadows once per frame
  renderer.domElement.className = 'gl';
  stage.prepend(renderer.domElement);
  return renderer;
}

// Live keyboard state (only used in live mode; capture mode replays an input track).
export function createKeyboard() {
  const down = new Set();
  const pressed = new Set();
  if (!CAPTURE) {
    addEventListener('keydown', (e) => { if (!down.has(e.code)) pressed.add(e.code); down.add(e.code); });
    addEventListener('keyup', (e) => down.delete(e.code));
  }
  return {
    isDown: (code) => down.has(code),
    consume: (code) => { const p = pressed.has(code); pressed.delete(code); return p; },
  };
}

/**
 * Drives the game.
 *  reset()             rebuild simulation state from scratch (called before frame 0 and when scrubbing back)
 *  step(dt, t)         advance the simulation by a fixed dt; t is simulation time at the start of the step
 *  render(t, frame)    draw the current state; must not mutate simulation state
 *  loop                live mode only: replay from frame 0 after totalFrames (boolean or () => boolean)
 */
export function run({ reset, step, render, totalFrames, loop = true, fonts = [] }) {
  const dt = 1 / (FPS * SUBSTEPS);
  let simFrame = 0;
  const api = {
    ready: false,
    fps: FPS,
    totalFrames,
    // Gameplay event log (jump, land, pickup, ...). The audio script places sound effects from it,
    // so every sound lands on the exact frame of the action that caused it.
    events: [],
    emit(name, t, data = {}) { api.events.push({ name, t: Math.round(t * 1e4) / 1e4, frame: Math.round(t * FPS), ...data }); },
    renderFrame(i) {
      advanceTo(i);
      render(i / FPS, i);
      return true;
    },
    // Simulate without drawing (fast): used to export the event log for audio work.
    simulateTo(i) { advanceTo(i); return api.events.length; },
  };
  const resetAll = () => { api.events.length = 0; simFrame = 0; reset(); };
  const advanceTo = (frame) => {
    if (frame < simFrame) resetAll();
    while (simFrame < frame) {
      for (let s = 0; s < SUBSTEPS; s++) step(dt, simFrame / FPS + s * dt);
      simFrame++;
    }
  };
  window.__encore = api;
  resetAll();

  const start = async () => {
    // Load every face the HUD uses before frame 0, or the first captured frames fall back to system fonts.
    await Promise.all(fonts.map((f) => document.fonts.load(f)));
    await document.fonts.ready;
    api.renderFrame(0);
    api.ready = true;
    if (CAPTURE) return;
    let t0 = performance.now();
    const tick = () => {
      let frame = Math.floor(((performance.now() - t0) / 1000) * FPS);
      // `loop` may be a function, e.g. () => !playerHasTakenControl, so live play never rewinds.
      const looping = typeof loop === 'function' ? loop() : loop;
      if (looping && totalFrames && frame >= totalFrames) { t0 = performance.now(); frame = 0; }
      api.renderFrame(frame);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  start();
  return api;
}
