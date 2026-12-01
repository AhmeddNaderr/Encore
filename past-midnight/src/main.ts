// Boot + loop. Modes:
//   (default)    playable build: title -> run -> THE HOUSE -> the arcade door
//   ?demo=1      attract mode: the scripted pilot plays the run (this is the trailer)
//   ?record=1    no realtime loop; record.ts steps frames through window.__rec
//   ?sheet=1     sprite sheet viewer for art review
//   ?crt=0       start with every post effect off

import { AudioEngine, encodeWav } from "./audio/audio";
import { clamp, ease } from "./core/math";
import { emptyInput, InputFrame, KeyboardSource } from "./core/input";
import { FPS, Outfit, STEP, VIEW_H, VIEW_W } from "./game/constants";
import { DEMO_CUES, DemoPilot } from "./game/demo";
import { Director, TRAILER } from "./game/director";
import { GameEvent, MusicSection, World } from "./game/world";
import { Art, loadArt } from "./render/art";
import { drawText, initFont } from "./render/font";
import { PostToggles } from "./render/post";
import { Renderer } from "./render/renderer";
import { ANIM_FRAMES, bouncerFrame, coinFrame, droneFrame, fennecFrame, prewarmFennec } from "./render/sprites";

const params = new URLSearchParams(location.search);
const DEMO = params.has("demo");
const RECORD = params.has("record");
const SEED = 0xc0ffee;

type LoggedEvent = { t: number; type: string; name?: string; section?: MusicSection; vol?: number; pitch?: number; amount?: number; dur?: number };

interface Settings extends PostToggles {
  autoRun: boolean;
  music: boolean;
  sfx: boolean;
}

function loadSettings(): Settings {
  const base: Settings = { scanlines: true, curvature: true, aberration: true, bloom: true, vignette: true, grain: true, autoRun: false, music: true, sfx: true };
  try {
    const raw = localStorage.getItem("past-midnight:settings");
    if (raw) Object.assign(base, JSON.parse(raw));
  } catch {
    /* storage unavailable: defaults */
  }
  if (params.get("crt") === "0") Object.assign(base, { scanlines: false, curvature: false, aberration: false, bloom: false, vignette: false, grain: false });
  return base;
}
function saveSettings(s: Settings) {
  try {
    localStorage.setItem("past-midnight:settings", JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

async function boot() {
  await initFont();
  const art = await loadArt();
  prewarmFennec();

  const out = document.getElementById("screen") as HTMLCanvasElement;
  let world = new World(SEED, { demo: DEMO });
  let director = new Director(world, DEMO ? "demo" : "play");
  let pilot = DEMO ? new DemoPilot(world, DEMO_CUES) : null;
  const kb = RECORD ? null : new KeyboardSource();
  const renderer = new Renderer(out, world, art, RECORD);
  const settings = loadSettings();
  Object.assign(renderer.post.toggles, settings);
  world.player.autoRun = settings.autoRun;

  // ---------------------------------------------------------------- canvas size
  const fit = () => {
    if (RECORD) {
      out.width = 1920;
      out.height = 1080;
      out.style.width = "1920px";
      out.style.height = "1080px";
      return;
    }
    const dpr = window.devicePixelRatio || 1;
    const cw = window.innerWidth, ch = window.innerHeight;
    const scale = Math.max(1, Math.floor(Math.min((cw * dpr) / VIEW_W, (ch * dpr) / VIEW_H)));
    out.width = VIEW_W * scale;
    out.height = VIEW_H * scale;
    const css = Math.min(cw / VIEW_W, ch / VIEW_H);
    out.style.width = `${Math.floor(VIEW_W * css)}px`;
    out.style.height = `${Math.floor(VIEW_H * css)}px`;
  };
  fit();
  window.addEventListener("resize", fit);

  // ---------------------------------------------------------------- audio
  let audio: AudioEngine | null = null;
  let actx: AudioContext | null = null;
  const log: LoggedEvent[] = [];
  const ensureAudio = () => {
    if (RECORD || audio) {
      if (actx && actx.state !== "running") actx.resume();
      return;
    }
    try {
      actx = new AudioContext({ latencyHint: "interactive" });
      audio = new AudioEngine(actx);
      audio.setVolumes(settings.music ? 0.62 : 0, settings.sfx ? 0.95 : 0);
      actx.resume();
    } catch {
      audio = null;
    }
  };
  window.addEventListener("pointerdown", ensureAudio);
  window.addEventListener("keydown", ensureAudio);

  const emit = (e: GameEvent | { type: "sfx"; name: string; vol?: number; pitch?: number }, frame: number) => {
    const t = frame / FPS;
    if (RECORD) {
      if (e.type === "music" && !log.some((l) => l.type === "musicStart")) log.push({ t, type: "musicStart", section: e.section });
      else log.push({ t, ...(e as object), type: e.type } as LoggedEvent);
      return;
    }
    if (!audio || !actx) return;
    const now = actx.currentTime + 0.01;
    if (e.type === "sfx") audio.sfx(e.name, now, e.vol ?? 1, e.pitch ?? 1);
    else if (e.type === "music") {
      if (audio.musicStart < 0) audio.startMusic(now, e.section);
      else audio.requestSection(e.section, now);
    } else if (e.type === "duck") audio.duck(e.amount, e.dur, now);
    else if (e.type === "lowpass") audio.lowpass(e.dur, now);
  };

  // ---------------------------------------------------------------- title / transition state
  let playTitleT = 0; // play mode: time on the title card
  let startT = -1; // play mode: time since start was pressed (glitch-out)
  let paused = false;
  let lastTyped = 0;

  const restart = () => {
    world = new World(SEED, { demo: DEMO });
    world.player.autoRun = settings.autoRun;
    director = new Director(world, DEMO ? "demo" : "play");
    pilot = DEMO ? new DemoPilot(world, DEMO_CUES) : null;
    renderer.setWorld(world);
    playTitleT = 0;
    startT = -1;
    lastTyped = 0;
    if (audio) audio.musicStart = -1;
  };

  const titleTime = () => (DEMO ? world.frame / FPS : playTitleT);

  /** trailer-side sound cues for the title card (power-on, typing, riser, glitch) */
  const titleCues = () => {
    const f = world.frame;
    if (DEMO) {
      if (f === 2) emit({ type: "sfx", name: "powerOn" }, f);
      if (f === 36) emit({ type: "sfx", name: "riser" }, f);
      if (f === TRAILER.titleGlitch || f === TRAILER.titleGlitch + 18) emit({ type: "sfx", name: "glitch" }, f);
    }
    if (world.phase === "title") {
      const T = titleTime();
      const n = Math.floor(clamp((T - 0.85) / 0.065, 0, 13));
      if (n > lastTyped) {
        lastTyped = n;
        if (n <= 13 && "PAST MIDNIGHT"[n - 1] !== " ") emit({ type: "sfx", name: "type" }, f);
      }
    }
  };

  const stepOnce = () => {
    director.beforeStep();
    let inp: InputFrame;
    if (pilot) inp = pilot.sample();
    else if (kb) inp = kb.sample();
    else inp = emptyInput();
    // play-mode title: any key starts the run (with a glitch-out first)
    if (!DEMO && world.phase === "title") {
      playTitleT += STEP;
      if (inp.start && startT < 0 && playTitleT > 0.6) {
        startT = 0;
        emit({ type: "sfx", name: "glitch" }, world.frame);
      }
      if (startT >= 0) {
        startT += STEP;
        if (startT >= 0.4) world.startIntro();
      }
      inp = emptyInput();
    }
    if (kb && kb.takeCycle() && world.phase !== "title") inp.swap = ((world.player.outfit + 1) % 5) + 1;
    world.step(inp);
    titleCues();
    for (const e of world.events) emit(e, world.frame);
    world.events.length = 0;
  };

  const renderFrame = () => {
    // CRT power-on + title glitch
    const T = titleTime();
    const pk = DEMO ? T : playTitleT;
    renderer.power.x = ease.outCubic(clamp(pk / 0.15, 0, 1));
    renderer.power.y = ease.outCubic(clamp((pk - 0.12) / 0.25, 0, 1));
    if (world.phase !== "title" && !(DEMO && world.frame < 30)) {
      renderer.power.x = renderer.power.y = 1;
    }
    let gl = 0;
    if (DEMO) {
      const f = world.frame;
      if (f >= TRAILER.titleGlitch && world.phase === "title") gl = clamp((f - TRAILER.titleGlitch) / 30, 0, 1) * (0.5 + 0.5 * ((f >> 1) % 2));
      const since = world.phase === "intro" || world.phase === "play" ? world.phaseT + (world.phase === "play" ? 0.5 : 0) : 99;
      if (world.phase === "intro") gl = Math.max(gl, 1 - clamp(world.phaseT / 0.3, 0, 1));
      void since;
    } else if (startT >= 0 && world.phase === "title") gl = clamp(startT / 0.4, 0, 1);
    else if (world.phase === "intro") gl = 1 - clamp(world.phaseT / 0.3, 0, 1);
    renderer.glitch = gl;
    renderer.render(DEMO ? "demo" : "play", T);
    if (paused) drawPause();
  };

  // ---------------------------------------------------------------- pause menu (all effects toggleable)
  const MENU: [keyof Settings, string][] = [
    ["scanlines", "SCANLINES"], ["curvature", "CRT CURVATURE"], ["aberration", "CHROMATIC ABERRATION"], ["bloom", "BLOOM / GLOW"],
    ["vignette", "VIGNETTE"], ["grain", "FILM GRAIN"], ["autoRun", "AUTO-RUN"], ["music", "MUSIC"], ["sfx", "SOUND FX"],
  ];
  const drawPause = () => {
    const g = renderer.hudCv.getContext("2d")!;
    g.fillStyle = "rgba(6,3,12,0.82)";
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    drawText(g, "PAUSED", VIEW_W / 2, 40, "#ff3fa4", { align: "center", scale: 2, outline: "#0b0614" });
    MENU.forEach(([k, label], i) => {
      const on = settings[k];
      drawText(g, `${i + 1}  ${label}`, 120, 76 + i * 14, on ? "#fff6ec" : "#5a4a7a");
      drawText(g, on ? "ON" : "OFF", 360, 76 + i * 14, on ? "#3ff0ff" : "#ff2a2a");
    });
    drawText(g, "P / ESC  RESUME     R  RESTART", VIEW_W / 2, 220, "#ffcc66", { align: "center" });
    renderer.post.render(renderer.worldCv, renderer.hudCv, {
      offX: 0, offY: 0, zoom: 1, zoomCX: VIEW_W / 2, zoomCY: VIEW_H / 2, rot: 0, ab: 0, flash: [0, 0, 0, 0],
      powerX: 1, powerY: 1, glitch: 0, frame: world.frame, bloomBoost: 0.6, hudBloom: 0.3,
    });
  };

  if (kb) {
    kb.onToggle = (code) => {
      if (code === "KeyP" || code === "Escape") {
        paused = !paused;
        if (!paused) acc = 0;
        renderFrame();
        return;
      }
      if (code === "KeyR" && (paused || world.phase === "end" || world.phase === "timeup" || DEMO)) {
        paused = false;
        restart();
        return;
      }
      if (paused) {
        const n = Number(code.replace("Digit", "").replace("Numpad", ""));
        if (n >= 1 && n <= MENU.length) {
          const k = MENU[n - 1][0];
          settings[k] = !settings[k];
          Object.assign(renderer.post.toggles, settings);
          world.player.autoRun = settings.autoRun;
          if (audio) audio.setVolumes(settings.music ? 0.62 : 0, settings.sfx ? 0.95 : 0);
          saveSettings(settings);
          renderFrame();
        }
      }
    };
  }

  // ---------------------------------------------------------------- record API (deterministic capture)
  const rec = {
    get frame() {
      return world.frame;
    },
    total: TRAILER.frames,
    step(k = 1) {
      for (let i = 0; i < k; i++) stepOnce();
      renderFrame();
    },
    stepTo(n: number) {
      while (world.frame < n) stepOnce();
      renderFrame();
    },
    /** simulation only (no rendering): used to rebuild the audio event log quickly */
    simTo(n: number) {
      while (world.frame < n) stepOnce();
    },
    readPixels(): Uint8Array {
      const gl = renderer.post.gl!;
      const px = new Uint8Array(out.width * out.height * 4);
      gl.readPixels(0, 0, out.width, out.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    },
    events: log,
    async renderAudio(seconds = TRAILER.frames / FPS): Promise<ArrayBuffer> {
      const buf = await AudioEngine.renderOffline(log as never, seconds, 48000);
      return encodeWav(buf);
    },
    stats() {
      return { phase: world.phase, score: world.score, kills: world.stats.kills, maxMult: world.maxMult, damage: world.stats.damage, falls: world.stats.falls, clock: world.clock };
    },
  };
  (window as unknown as { __rec: typeof rec }).__rec = rec;

  document.getElementById("boot")?.classList.add("hidden");

  // ---------------------------------------------------------------- realtime loop
  let acc = 0;
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!paused) {
      acc += dt;
      let steps = 0;
      while (acc >= STEP && steps < 6) {
        stepOnce();
        acc -= STEP;
        steps++;
      }
      if (steps >= 6) acc = 0;
      if (audio && actx) audio.schedule(actx.currentTime, actx.currentTime + 0.25);
      if (DEMO && world.frame >= TRAILER.frames + 120) restart(); // attract mode loops
      renderFrame();
    }
    requestAnimationFrame(loop);
  };
  if (!RECORD) requestAnimationFrame(loop);
  else renderFrame();
  (window as unknown as { __ready: boolean }).__ready = true;
  void art;
}

// ---------------------------------------------------------------- sprite sheet (art review)
async function sheet() {
  await initFont();
  const art: Art = await loadArt();
  const cv = document.getElementById("screen") as HTMLCanvasElement;
  cv.width = 1920;
  cv.height = 1080;
  const ctx = cv.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#1a0f2e";
  ctx.fillRect(0, 0, 1920, 1080);
  const S = 4;
  let y = 8;
  for (let o = 0; o < 5; o++) {
    let x = 8;
    for (const a of Object.keys(ANIM_FRAMES)) {
      if (a === "enter") continue;
      for (let i = 0; i < ANIM_FRAMES[a]; i++) {
        const f = fennecFrame(o as Outfit, a, i);
        ctx.drawImage(f, x, y, f.width * S, f.height * S);
        x += f.width * S * 0.62;
        if (x > 1880) break;
      }
    }
    y += 46 * S * 0.98;
  }
  let x = 8;
  for (let i = 0; i < 3; i++) {
    const d = droneFrame(i, false);
    ctx.drawImage(d, x, 950, d.width * S, d.height * S);
    x += 120;
  }
  for (let i = 0; i < 4; i++) {
    const b = bouncerFrame(i, i === 3, false);
    ctx.drawImage(b, x, 1080 - b.height * S - 4, b.width * S, b.height * S);
    x += 130;
  }
  for (let i = 0; i < 8; i++) {
    const c = coinFrame(i);
    ctx.drawImage(c, x, 1000, c.width * S, c.height * S);
    x += 50;
  }
  // sliced brand art: portraits, icons, NFT busts
  x = 1180;
  art.portraitsBig.forEach((p, i) => ctx.drawImage(p, x + i * 148, 930, 132, 132));
  art.icons.forEach((p, i) => ctx.drawImage(p, x + i * 60, 880, 42, 42));
  art.nftPxBig.forEach((p, i) => ctx.drawImage(p, 1540 + i * 190, 700, 170, 170));
  document.getElementById("boot")?.classList.add("hidden");
  (window as unknown as { __ready: boolean }).__ready = true;
}

if (params.has("sheet")) sheet();
else boot().catch((e) => {
  const b = document.getElementById("boot");
  if (b) b.textContent = "Failed to start: " + (e as Error).message;
  console.error(e);
});
