// The simulation. Deterministic: same seed + same inputs => same frames, sounds and score.
// Rendering only reads this state.

import { clamp, noise1, overlap, Rect } from "../core/math";
import { RNG } from "../core/rng";
import { InputFrame, InputState } from "../core/input";
import { Camera } from "./camera";
import {
  BEAT, CLOCK_MIDNIGHT, CLOCK_RATE_PLAY, COMBO, FRAMES_PER_BEAT, Outfit, PHYS, POWER, STEP, VIEW_W,
} from "./constants";
import { Afterimage, Coin, Enemy, enemyBox, Popup, Projectile, Shockwave, Sign, signBox } from "./entities";
import { buildLevel, DIALOGUE, Level, Ledge } from "./level";
import { Particles, PK } from "./particles";
import { Player } from "./player";
import { Boss, BOSS_H, BOSS_W } from "./boss";

export type MusicSection = "title" | "groove" | "build" | "peak" | "boss" | "victory" | "end";

export type GameEvent =
  | { type: "sfx"; name: string; vol?: number; pitch?: number }
  | { type: "music"; section: MusicSection }
  | { type: "duck"; amount: number; dur: number }
  | { type: "lowpass"; dur: number };

export type Phase = "title" | "intro" | "play" | "boss" | "outro" | "entering" | "end" | "timeup";

interface SfxOpts { vol?: number; pitch?: number }

export class World {
  rng: RNG;
  level: Level;
  player: Player;
  cam = new Camera();
  particles: Particles;
  input = new InputState();
  enemies: Enemy[] = [];
  coins: Coin[] = [];
  signs: Sign[] = [];
  projectiles: Projectile[] = [];
  shockwaves: Shockwave[] = [];
  popups: Popup[] = [];
  afterimages: Afterimage[] = [];
  shines: { x: number; y: number; t: number }[] = [];
  impacts: { x: number; y: number; t: number; size: number }[] = [];
  boss: Boss;
  events: GameEvent[] = [];

  frame = 0;
  time = 0; // world time (affected by slow-mo)
  rtime = 0; // real time
  readonly rdt = STEP;
  timeScale = 1;
  private slowTarget = 1;
  private slowLeft = 0;
  private slowRecover = 0.3;
  hitstop = 0;

  flashColor = "#ffffff";
  flashT = 0;
  flashDur = 0.1;
  flashAlpha = 0.5;
  ab = 0; // chromatic aberration energy

  comboSteps = 0;
  comboT = 0;
  comboPop = 0;
  comboDrop = 0;
  comboMaxFlash = 0;
  maxMult = 1;
  score = 0;
  coinCount = 0;
  coinPop = 0;
  style = 0;
  heartPop = 0;

  clock = 0;
  clockRate = CLOCK_RATE_PLAY;
  clockLocked = false;
  phase: Phase = "title";
  phaseT = 0;
  dialogue: { line: number; t: number; dur: number } | null = null;
  swapCard: { outfit: Outfit; t: number } | null = null;
  bossCard = -1;
  cleared = -1;
  chaos = 0;
  chaosT = 0;
  lightning = 0;
  checkpoint = { x: 0, y: 0 };
  musicStartFrame = -1;
  revealGrace = 0;
  revealVis = 0;
  door = { unlocked: false, open: 0 };
  enterT = 0;
  enterDur = 0.95;
  endT = 0;
  lastSwapAt = -10;
  arenaWall: Rect | null = null;
  stats = { kills: 0, nearMiss: 0, damage: 0, falls: 0, bossTime: 0 };
  demo = false;
  private nextId = 1;
  private oneWayCache: Ledge[] = [];
  private oneWayWithHidden: Ledge[] = [];
  private coinStreak = 0;
  private coinStreakT = 0;
  private beamCredit = 0;
  private lastPhasedPop = -10;

  constructor(seed = 0xc0ffee, opts: { demo?: boolean } = {}) {
    this.rng = new RNG(seed);
    this.particles = new Particles(new RNG(seed ^ 0x9e37));
    this.demo = !!opts.demo;
    this.level = buildLevel();
    this.player = new Player(this);
    this.boss = new Boss(this.level.arena.bossX, this.level.arena.floor);
    this.oneWayCache = this.level.ledges.slice();
    this.oneWayWithHidden = [...this.level.ledges, ...this.level.hidden.map((h) => ({ x: h.x, y: h.y, w: h.w, kind: "scaffold" as const }))];
    this.spawnEntities();
    const s = this.level.spawn;
    this.player.place(s.x, s.y);
    this.checkpoint = { x: 132, y: 200 };
    this.cam.minX = -160;
    this.cam.maxX = this.level.length - VIEW_W;
    this.cam.snap(s.x - VIEW_W * 0.42 + 54, 200 - 270 * 0.66);
  }

  private spawnEntities() {
    for (const d of this.level.spawns) {
      if (d.kind === "drone")
        this.enemies.push(this.makeEnemy("drone", d.x, d.y, d.range, d.speed ?? 30, d.phase ?? 0));
      else if (d.kind === "bouncer") {
        const floor = this.floorBelow(d.x, 0);
        this.enemies.push(this.makeEnemy("bouncer", d.x, floor, d.range, 22, 0));
      } else if (d.kind === "coin") {
        this.coins.push({ x: d.x, y: d.y, vx: 0, vy: 0, t: this.rng.range(0, 6), state: 0, delay: 0, physics: false, trail: 0 });
      } else if (d.kind === "sign") {
        const w = d.text.length * 7 + 12;
        this.signs.push({
          x: d.x, y: d.y, w, h: 16, text: d.text, color: d.color, trigger: d.trigger, slowmo: !!d.slowmo,
          state: 0, t: 0, vy: 0, rot: 0, floorY: this.floorBelow(d.x, d.y + 20), nearMissChecked: false, flicker: this.rng.next(),
        });
      }
    }
  }

  private makeEnemy(kind: "drone" | "bouncer", x: number, y: number, range: number, speed: number, phase: number): Enemy {
    return {
      id: this.nextId++, kind, x, y, homeX: x, homeY: y, range, speed, phase, dir: -1, vx: 0, vy: 0, t: phase,
      alive: true, dying: 0, stun: 0, spin: 0, armored: kind === "bouncer", alert: 0,
    };
  }

  /** Top of the first solid below (x, y). */
  floorBelow(x: number, y: number): number {
    let best = 1e9;
    for (const s of this.level.solids) if (x >= s.x && x <= s.x + s.w && s.y >= y && s.y < best) best = s.y;
    return best;
  }

  solidAt = (x: number, y: number): boolean => {
    for (const s of this.level.solids) if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return true;
    return false;
  };

  get hiddenSolid() {
    return this.player.revealT > 0 || this.revealGrace > 0;
  }
  oneWays(): Ledge[] {
    return this.hiddenSolid ? this.oneWayWithHidden : this.oneWayCache;
  }

  get mult() {
    return Math.min(COMBO.max, 1 + Math.floor(this.comboSteps));
  }
  get musicBeat(): number {
    if (this.musicStartFrame < 0) return -1;
    return (this.frame - this.musicStartFrame) / FRAMES_PER_BEAT;
  }

  // ------------------------------------------------------------------ events + fx helpers
  sfx(name: string, o: SfxOpts = {}) {
    this.events.push({ type: "sfx", name, vol: o.vol, pitch: o.pitch });
  }
  music(section: MusicSection) {
    this.events.push({ type: "music", section });
  }
  flash(color: string, dur: number, alpha: number) {
    this.flashColor = color;
    this.flashDur = dur;
    this.flashT = dur;
    this.flashAlpha = alpha;
  }
  aberration(a: number) {
    this.ab = Math.max(this.ab, a);
  }
  slowmo(scale: number, dur: number, recover = 0.3) {
    this.slowTarget = scale;
    this.slowLeft = dur;
    this.slowRecover = recover;
  }
  impact(x: number, y: number, size: number) {
    this.impacts.push({ x, y, t: 0, size });
  }
  shock(x: number, y: number, r0: number, r1: number, color: string, life: number, thick: number) {
    this.shockwaves.push({ x, y, r0, r1, color, life, t: 0, thick });
  }
  popup(x: number, y: number, text: string, color: string, big = false) {
    // a fresh score popup nearby absorbs the new points instead of stacking another number
    if (text.startsWith("+")) {
      const near = this.popups.find((q) => q.text.startsWith("+") && q.t < 0.3 && Math.abs(q.x - x) < 70 && Math.abs(q.y - y) < 40);
      if (near) {
        near.text = `+${Number(near.text.slice(1)) + Number(text.slice(1))}`;
        near.t = Math.min(near.t, 0.1);
        near.big = near.big || big;
        near.color = big ? color : near.color;
        return;
      }
    }
    // clamp into the view first, so popups near the edge stack instead of colliding there
    const half = (text.length * 7 * (big ? 2 : 1)) / 2;
    x = clamp(x, this.cam.x + 6 + half, this.cam.x + VIEW_W - 6 - half);
    // stack above any fresh popup nearby so numbers never pile on top of each other
    let yy = y;
    for (let k = 0; k < 4; k++) {
      const hit = this.popups.find((q) => q.t < 0.55 && Math.abs(q.x - x) < 48 && Math.abs(q.y - yy) < (q.big || big ? 18 : 11));
      if (!hit) break;
      yy = hit.y - (hit.big || big ? 18 : 11);
    }
    this.popups.push({ x, y: yy, text, color, t: 0, life: big ? 1.1 : 0.85, big });
  }
  afterimage(p: Player, color: string) {
    this.afterimages.push({ x: p.cx, y: p.feet, facing: p.facing, frame: p.anim, outfit: p.outfit, t: 0, life: 0.26, color, sx: p.sx, sy: p.sy });
  }
  swapLabel(o: Outfit) {
    this.swapCard = { outfit: o, t: 0 };
  }
  splashAt(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++)
      this.particles.spawn({ k: PK.Splash, x: x + this.rng.range(-4, 4), y: y - 1, vx: this.rng.range(-40, 40), vy: -this.rng.range(40, 90), grav: 600, life: this.rng.range(0.2, 0.35), color: "#a7c4ff" });
  }

  // ------------------------------------------------------------------ combo / score
  comboAdd(steps: number) {
    const before = this.mult;
    this.comboSteps = Math.min(COMBO.max - 1 + 0.999, this.comboSteps + steps);
    this.comboT = COMBO.window;
    const m = this.mult;
    if (m > before) {
      this.comboPop = 1;
      this.sfx("combo", { pitch: 1 + (m - 2) * 0.07 });
      if (m >= COMBO.max && before < COMBO.max) {
        this.comboMaxFlash = 1;
        this.flash("#ff3fa4", 0.12, 0.25);
        this.cam.addTrauma(0.3);
        this.sfx("comboMax");
        this.popup(this.player.cx, this.player.y - 26, "MAX COMBO", "#ff3fa4", true);
        this.style = 100;
      }
    }
    if (m > this.maxMult) this.maxMult = m;
  }
  comboBreak() {
    if (this.comboSteps >= 1) this.comboDrop = 1;
    this.comboSteps = 0;
    this.comboT = 0;
  }
  addScore(base: number) {
    const s = base * this.mult;
    this.score += s;
    return s;
  }

  // ------------------------------------------------------------------ combat
  kill(e: Enemy, how: string) {
    if (!e.alive) return;
    e.alive = false;
    e.dying = 4;
    this.stats.kills++;
    this.comboAdd(1);
    const pts = this.addScore(100);
    const big = this.mult >= 5;
    this.popup(e.x, e.kind === "drone" ? e.y - 12 : e.y - 34, `+${pts}`, big ? "#ff3fa4" : "#ffcc66", big);
    this.hitstop = Math.max(this.hitstop, 4);
    this.cam.addTrauma(how === "bash" ? 0.42 : 0.28);
    this.cam.punch(how === "bash" ? 0.06 : 0.032);
    this.aberration(0.9);
    this.style = Math.min(100, this.style + 12 + (this.time - this.lastSwapAt < 1.2 ? 8 : 0));
    this.sfx("kill", { pitch: 1 + Math.min(9, this.mult - 1) * 0.045 });
    const cy = e.kind === "drone" ? e.y : e.y - 12;
    const cols = e.kind === "drone" ? ["#4a3d66", "#7d6f9e", "#ff2a2a", "#3ff0ff", "#1a0f2e"] : ["#2a1d44", "#56477a", "#ff3fa4", "#ffcc66", "#0e0819"];
    for (let i = 0; i < 16; i++)
      this.particles.spawn({
        k: PK.Debris, x: e.x + this.rng.range(-6, 6), y: cy + this.rng.range(-5, 5),
        vx: this.rng.range(-150, 150) + this.player.vx * 0.3, vy: this.rng.range(-230, -40), grav: 700, bounce: 0.45,
        life: this.rng.range(0.6, 1.1), size: this.rng.chance(0.4) ? 2 : 1, color: this.rng.pick(cols),
      });
    this.particles.burst(14, { k: PK.Spark, x: e.x, y: cy, color: "#fff3b0", color2: "#ff2a2a", add: true, drag: 5 }, [80, 260], [0, Math.PI * 2], [0.15, 0.35]);
    this.particles.burst(5, { k: PK.Smoke, x: e.x, y: cy, color: "#3a2a55", drag: 2, size: 4 }, [10, 40], [0, Math.PI * 2], [0.4, 0.7]);
    this.shock(e.x, cy, 3, 24, "#ffffff", 0.22, 2);
    this.impact(e.x, cy, how === "bash" ? 16 : 11);
  }

  hurtPlayer(srcX: number, reason = "hit") {
    const p = this.player;
    if (p.invuln > 0 || p.phaseT > 0 || this.phase === "entering" || this.phase === "end") return;
    p.hearts--;
    this.heartPop = 1;
    this.stats.damage++;
    p.invuln = PHYS.hurtInvuln;
    p.hurtT = 0.42;
    p.vx = (p.cx < srcX ? -1 : 1) * 170;
    p.vy = -230;
    p.dashT = 0;
    p.bashT = 0;
    p.charging = false;
    this.comboBreak();
    this.style = Math.max(0, this.style - 30);
    this.hitstop = Math.max(this.hitstop, 6);
    this.cam.addTrauma(0.55);
    this.aberration(2.2);
    this.flash("#ff2a2a", 0.14, 0.35);
    this.sfx("hurt");
    this.events.push({ type: "duck", amount: 0.5, dur: 0.4 });
    this.particles.burst(14, { k: PK.Spark, x: p.cx, y: p.cy, color: "#ff2a2a", add: true, drag: 4 }, [60, 180]);
    if (p.hearts <= 0) this.wipe(reason);
  }

  private wipe(_reason: string) {
    const p = this.player;
    this.popup(p.cx, p.y - 20, "WIPED", "#ff2a2a", true);
    p.hearts = 3;
    p.place(this.checkpoint.x, this.checkpoint.y);
    p.invuln = 1.6;
    this.flash("#000000", 0.25, 0.85);
  }

  fellOff() {
    const p = this.player;
    this.stats.falls++;
    p.hearts--;
    this.heartPop = 1;
    this.comboBreak();
    this.sfx("fall");
    this.flash("#000000", 0.2, 0.8);
    if (p.hearts <= 0) {
      p.hearts = 3;
      p.place(this.checkpoint.x, this.checkpoint.y);
    } else {
      // back to the last solid ground, nudged away from the edge
      const back = this.findSafeSpot(p.lastSafe.x);
      p.place(back.x, back.y);
    }
    p.invuln = 1.4;
  }

  private findSafeSpot(x: number): { x: number; y: number } {
    for (let dx = 0; dx < 600; dx += 4) {
      for (const sx of [x - dx, x + dx]) {
        const fy = this.floorBelow(sx, -200);
        if (fy < 400 && this.floorBelow(sx - 12, -200) === fy && this.floorBelow(sx + 12, -200) === fy) return { x: sx, y: fy };
      }
    }
    return this.checkpoint;
  }

  bashImpact(x: number, y: number) {
    this.shock(x, y, 4, 46, "#ffcc66", 0.35, 3);
    this.shock(x, y, 2, 30, "#ffffff", 0.22, 1);
    this.cam.addTrauma(0.45);
    this.cam.punch(0.05);
    this.hitstop = Math.max(this.hitstop, 5);
    this.sfx("shockwave");
    this.particles.burst(18, { k: PK.Spark, x, y, color: "#ffcc66", add: true, drag: 4 }, [80, 240]);
    this.particles.burst(10, { k: PK.Dust, x, y: y + 8, color: "#8d77b8", drag: 3, size: 3 }, [30, 90], [Math.PI, Math.PI * 2]);
    // the shockwave ring also knocks nearby drones out of the air
    for (const e of this.enemies)
      if (e.alive && Math.hypot(e.x - x, (e.kind === "drone" ? e.y : e.y - 12) - y) < 46) this.kill(e, "bash");
  }

  shine(x: number, y: number) {
    this.shines.push({ x, y, t: 0 });
    this.sfx("shine");
    this.flash("#ff3fa4", 0.12, 0.32);
    this.cam.addTrauma(0.3);
    this.cam.punch(0.05);
    this.aberration(1.4);
    this.events.push({ type: "duck", amount: 0.45, dur: 0.5 });
    this.shock(x, y, 6, POWER.shineRadius * 0.6, "#ffd6ec", 0.5, 3);
    this.shock(x, y, 2, POWER.shineRadius * 0.4, "#ff3fa4", 0.42, 2);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      this.particles.spawn({ k: PK.Line, x, y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, life: 0.28, color: "#ffd6ec", add: true, drag: 3 });
    }
    let stunned = 0;
    const camL = this.cam.x - 20, camR = this.cam.x + VIEW_W + 20;
    for (const e of this.enemies)
      if (e.alive && e.x > camL && e.x < camR && Math.hypot(e.x - x, e.y - y) < POWER.shineRadius) {
        e.stun = POWER.shineStun;
        stunned++;
        this.particles.burst(6, { k: PK.Spark, x: e.x, y: e.y - (e.kind === "drone" ? 0 : 14), color: "#ffd6ec", add: true, drag: 3 }, [20, 70]);
      }
    for (const pr of this.projectiles) if (pr.alive) {
      pr.alive = false;
      this.particles.burst(5, { k: PK.Spark, x: pr.x, y: pr.y, color: "#ffd34d", add: true, drag: 3 }, [30, 90]);
    }
    if (this.boss.fighting && this.boss.state !== "boot") {
      this.boss.beamOn = false;
      this.boss.setState("stunned");
      this.boss.stun = 2.4;
      stunned++;
    }
    if (stunned > 0) this.popup(x, y - 30, stunned > 1 ? `STUNNED x${stunned}` : "STUNNED", "#ff3fa4", true);
    this.style = Math.min(100, this.style + 10);
  }

  // ------------------------------------------------------------------ the step
  step(f: InputFrame) {
    this.frame++;
    this.rtime += STEP;
    this.phaseT += STEP;
    this.input.push(f);
    const rdt = STEP;

    // real-time presentation timers
    this.cam.updateFx(rdt);
    this.flashT = Math.max(0, this.flashT - rdt);
    this.ab = Math.max(0, this.ab - rdt * 7);
    this.comboPop = Math.max(0, this.comboPop - rdt * 3.5);
    this.comboDrop = Math.max(0, this.comboDrop - rdt * 1.8);
    this.comboMaxFlash = Math.max(0, this.comboMaxFlash - rdt * 0.8);
    this.coinPop = Math.max(0, this.coinPop - rdt * 5);
    this.heartPop = Math.max(0, this.heartPop - rdt * 2.5);
    this.lightning = Math.max(0, this.lightning - rdt * 3);
    for (const p of this.popups) p.t += rdt;
    this.popups = this.popups.filter((p) => p.t < p.life);
    if (this.dialogue) {
      this.dialogue.t += rdt;
      if (this.dialogue.t > this.dialogue.dur) this.dialogue = null;
    }
    if (this.swapCard) {
      this.swapCard.t += rdt;
      if (this.swapCard.t > 1.05) this.swapCard = null;
    }
    if (this.bossCard >= 0) this.bossCard += rdt;
    if (this.cleared >= 0) this.cleared += rdt;
    if (this.boss.hitFlash > 0) this.boss.hitFlash -= rdt;
    for (const e of this.enemies) if (e.dying > 0) e.dying--;
    for (const im of this.impacts) im.t += rdt;
    this.impacts = this.impacts.filter((im) => im.t < 0.12);

    if (this.hitstop > 0) {
      this.hitstop--;
      return;
    }

    // slow-mo time scale (eased in/out)
    if (this.slowLeft > 0) {
      this.slowLeft -= rdt;
      this.timeScale += (this.slowTarget - this.timeScale) * clamp(rdt * 18, 0, 1);
    } else {
      this.timeScale += (1 - this.timeScale) * clamp(rdt / Math.max(0.05, this.slowRecover) * 3, 0, 1);
      if (this.timeScale > 0.995) this.timeScale = 1;
    }
    const dt = STEP * this.timeScale;
    this.time += dt;
    const p = this.player;
    const pScale = p.revealT > 0 ? Math.max(this.timeScale, POWER.revealPlayerScale) : this.timeScale;
    const pdt = STEP * pScale;

    // reveal grace (hidden platforms stay a moment after REVEAL ends)
    if (p.revealT > 0) this.revealGrace = POWER.revealFade;
    else this.revealGrace = Math.max(0, this.revealGrace - rdt);
    const vis = p.revealT > 0 ? 1 : this.revealGrace > 0 ? this.revealGrace / POWER.revealFade : 0;
    this.revealVis += (vis - this.revealVis) * clamp(rdt * 12, 0, 1);

    if (this.phase === "title") {
      // the world idles behind the title card
      this.updateAmbient(dt);
      return;
    }

    if (this.phase === "intro") this.updateIntro(pdt);
    else p.update(this.input, pdt);

    this.updateEnemies(dt);
    this.updateSigns(dt);
    this.updateCoins(pdt);
    this.updateProjectiles(dt);
    this.updateBoss(dt);
    if (this.phase !== "intro") this.collide();
    this.updateAmbient(dt);
    this.updateTriggers();
    this.updatePhase(rdt);

    // clock
    if (!this.clockLocked && (this.phase === "play" || this.phase === "boss" || this.phase === "outro")) {
      this.clock += dt * this.clockRate;
      if (!this.demo && this.clock >= CLOCK_MIDNIGHT && this.phase !== "outro") this.timeUp();
    }
    this.clock = Math.min(this.clock, CLOCK_MIDNIGHT - 0.01);

    // combo decay
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.comboBreak();
    }
    this.style = Math.max(0, this.style - dt * 5);
    this.coinStreakT -= dt;
    if (this.coinStreakT <= 0) this.coinStreak = 0;

    // camera
    const grounded = p.onGround;
    this.cam.follow(rdt, p.cx, p.feet, p.vx, p.facing, grounded);
  }

  private updateAmbient(dt: number) {
    this.particles.update(dt, this.solidAt);
    for (const s of this.shockwaves) s.t += dt;
    this.shockwaves = this.shockwaves.filter((s) => s.t < s.life);
    for (const a of this.afterimages) a.t += dt;
    this.afterimages = this.afterimages.filter((a) => a.t < a.life);
    for (const s of this.shines) s.t += dt;
    this.shines = this.shines.filter((s) => s.t < 0.6);
    // rain splashes on the roofs in view
    const n = this.chaos >= 2 ? 5 : this.chaos >= 1 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      const x = this.cam.x + this.rng.range(-10, VIEW_W + 10);
      const fy = this.floorBelow(x, this.cam.y - 40);
      if (fy < this.cam.y + 300) {
        const big = this.rng.chance(0.25);
        this.particles.spawn({ k: PK.Splash, x, y: fy - 1, vx: this.rng.range(-25, 25), vy: -this.rng.range(30, big ? 80 : 50), grav: 520, life: this.rng.range(0.15, 0.3), color: big ? "#c9dcff" : "#8fa6e0" });
      }
    }
    // steam vents
    if (this.frame % 3 === 0)
      for (const pr of this.level.props) {
        if (pr.kind !== "vent") continue;
        if (pr.x < this.cam.x - 40 || pr.x > this.cam.x + VIEW_W + 40) continue;
        this.particles.spawn({ k: PK.Steam, x: pr.x + this.rng.range(-3, 3), y: pr.y - 14, vx: this.rng.range(-6, 10) + 6, vy: -this.rng.range(14, 30), life: this.rng.range(1.0, 1.8), size: this.rng.range(3, 6), color: "#5b4a80", drag: 0.6 });
      }
    // rooftop neon buzz: crackle when a nearby sign drops out (same noise the renderer uses)
    for (const rs of this.level.roofSigns) {
      if (Math.abs(rs.x - this.player.cx) > 220) continue;
      const th = 0.05 + this.chaos * 0.03;
      const now = noise1(this.rtime * 7, rs.seed) < th;
      const before = noise1((this.rtime - STEP) * 7, rs.seed) < th;
      if (now && !before) this.sfx("buzz", { vol: 0.5 });
    }
    // chaos: lightning
    if (this.chaos >= 1) {
      this.chaosT -= dt;
      if (this.chaosT <= 0) {
        this.chaosT = this.chaos >= 2 ? this.rng.range(2.4, 3.6) : this.rng.range(4, 6);
        this.lightning = 1;
        this.sfx("thunder", { vol: 0.5 });
      }
    }
  }

  private updateIntro(pdt: number) {
    // the dive: a fixed-speed drop so the landing lands exactly on the music drop
    const p = this.player;
    p.anim = "fall";
    p.vy = 560;
    p.animT += pdt;
    p.y += p.vy * pdt;
    if (this.rng.chance(0.8))
      this.particles.spawn({ k: PK.Line, x: p.cx + this.rng.range(-6, 6), y: p.y - 6, vx: 0, vy: -240, life: 0.12, color: "#ffd6ec", add: true });
    const floor = this.floorBelow(p.cx, -400);
    if (p.feet >= floor) {
      p.y = floor - p.h;
      p.vy = 0;
      p.onGround = true;
      p.squash(1.6, 0.55);
      this.phase = "play";
      this.phaseT = 0;
      this.cam.addTrauma(0.55);
      this.cam.punch(0.08);
      this.aberration(1.5);
      this.hitstop = 3;
      this.sfx("drop");
      this.shock(p.cx, p.feet - 2, 4, 64, "#ff3fa4", 0.45, 2);
      this.shock(p.cx, p.feet - 2, 2, 40, "#ffffff", 0.3, 1);
      for (let i = 0; i < 26; i++) {
        const s = i % 2 ? 1 : -1;
        this.particles.spawn({ k: PK.Dust, x: p.cx + s * this.rng.range(0, 8), y: p.feet - 1, vx: s * this.rng.range(40, 170), vy: -this.rng.range(5, 50), life: this.rng.range(0.4, 0.8), size: this.rng.int(2, 4), color: "#7a66a6", drag: 3.5 });
      }
      this.splashAt(p.cx, p.feet, 14);
      this.musicStartFrame = this.frame;
      this.music("groove");
    }
  }

  startIntro() {
    if (this.phase !== "title") return;
    this.phase = "intro";
    this.phaseT = 0;
    const s = this.level.spawn;
    this.player.place(s.x, s.y);
    this.player.y = s.y - this.player.h;
  }

  private updateEnemies(dt: number) {
    const p = this.player;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      e.t += dt;
      if (e.stun > 0) {
        e.stun -= dt;
        e.spin += dt * 12;
        if (e.kind === "drone") {
          e.vy = Math.min(e.vy + 50 * dt, 24);
          e.y += e.vy * dt;
          e.x += Math.sin(e.t * 30) * 0.15;
        }
        if (this.rng.chance(0.15)) this.particles.spawn({ k: PK.Spark, x: e.x + this.rng.range(-6, 6), y: e.y - (e.kind === "drone" ? 6 : 26), vx: this.rng.range(-20, 20), vy: -this.rng.range(10, 40), life: 0.3, color: "#ffd6ec", add: true });
        continue;
      }
      if (e.kind === "drone") {
        e.vy = 0;
        const tx = e.homeX + (e.range > 0 ? Math.sin(e.phase + (e.t * e.speed) / Math.max(1, e.range)) * e.range : 0);
        const ty = e.homeY + Math.sin(e.t * 2.6 + e.phase) * 3;
        e.dir = tx < e.x ? -1 : 1;
        e.x += (tx - e.x) * clamp(dt * 8, 0, 1);
        e.y += (ty - e.y) * clamp(dt * 6, 0, 1);
      } else {
        const dx = p.cx - e.x;
        const near = Math.abs(dx) < 80 && Math.abs(p.feet - e.y) < 40;
        e.alert += ((near ? 1 : 0) - e.alert) * clamp(dt * 6, 0, 1);
        if (near) {
          e.dir = Math.sign(dx) || e.dir;
        } else {
          e.x += e.dir * e.speed * dt;
          if (e.x > e.homeX + e.range) e.dir = -1;
          if (e.x < e.homeX - e.range) e.dir = 1;
        }
      }
    }
  }

  private updateSigns(dt: number) {
    const p = this.player;
    for (const s of this.signs) {
      s.t += dt;
      if (s.state === 0) {
        if (p.cx >= s.x - s.trigger && p.cx < s.x + s.w && (this.phase === "play" || this.phase === "boss")) {
          s.state = 1;
          s.t = 0;
          this.sfx("creak");
        }
      } else if (s.state === 1) {
        if (s.t >= 0.2) {
          s.state = 2;
          s.t = 0;
          this.sfx("snap");
          this.particles.burst(10, { k: PK.Spark, x: s.x, y: s.y - 6, color: "#ffcc66", add: true, grav: 400 }, [40, 140], [0, Math.PI]);
          if (s.slowmo) {
            this.slowmo(0.28, 0.75, 0.35);
            this.cam.punch(0.06);
            this.events.push({ type: "duck", amount: 0.55, dur: 0.8 });
            this.events.push({ type: "lowpass", dur: 0.8 });
          }
        }
      } else if (s.state === 2) {
        s.vy += 900 * dt;
        s.y += s.vy * dt;
        s.rot += dt * 0.9;
        if (s.y + s.h >= s.floorY) {
          s.y = s.floorY - s.h;
          s.state = 3;
          s.t = 0;
          this.sfx("crash");
          this.cam.addTrauma(0.38);
          this.cam.punch(0.03);
          this.particles.burst(22, { k: PK.Shard, x: s.x, y: s.floorY - 4, color: s.color, color2: "#ffffff", grav: 500, bounce: 0.3, size: 1 }, [60, 220], [Math.PI * 1.05, Math.PI * 1.95], [0.5, 1.0]);
          this.particles.burst(16, { k: PK.Spark, x: s.x, y: s.floorY - 4, color: "#fff3b0", add: true, grav: 300, drag: 2 }, [60, 200], [Math.PI, Math.PI * 2], [0.2, 0.5]);
          this.particles.burst(8, { k: PK.Smoke, x: s.x, y: s.floorY - 6, color: "#3a2a55", drag: 2, size: 4 }, [10, 50], [Math.PI, Math.PI * 2], [0.5, 0.9]);
          if (!s.nearMissChecked) {
            s.nearMissChecked = true;
            const gap = Math.abs(p.cx - s.x) - s.w / 2;
            if (gap < 28 && p.invuln <= 0) {
              this.stats.nearMiss++;
              this.popup(p.cx, p.y - 18, "CLOSE!", "#3ff0ff", true);
              this.style = Math.min(100, this.style + 20);
              this.comboAdd(0.5);
              this.sfx("nearmiss");
            }
          }
        }
      }
    }
  }

  private updateCoins(dt: number) {
    const p = this.player;
    const px = p.cx, py = p.cy;
    for (const c of this.coins) {
      if (c.state === 2) continue;
      c.t += dt;
      if (c.physics) {
        c.vy += 620 * dt;
        c.x += c.vx * dt;
        const ny = c.y + c.vy * dt;
        if (c.vy > 0 && this.solidAt(c.x, ny + 4)) {
          c.vy *= -0.5;
          c.vx *= 0.8;
          if (Math.abs(c.vy) < 40) {
            c.vy = 0;
            c.physics = false;
          }
        } else c.y = ny;
      }
      if (c.delay > 0) {
        c.delay -= dt;
        continue;
      }
      const dx = px - c.x, dy = py - c.y;
      const d = Math.hypot(dx, dy);
      const R = c.trail > 0 ? 150 : 46;
      if (c.state === 0 && d < R) c.state = 1;
      if (c.state === 1) {
        c.physics = false;
        const acc = 2200 * dt;
        c.vx += (dx / (d || 1)) * acc;
        c.vy += (dy / (d || 1)) * acc;
        const sp = Math.hypot(c.vx, c.vy);
        const maxSp = 470;
        if (sp > maxSp) {
          c.vx *= maxSp / sp;
          c.vy *= maxSp / sp;
        }
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        if (this.rng.chance(0.85)) this.particles.spawn({ k: PK.Glow, x: c.x, y: c.y, vx: -c.vx * 0.05, vy: -c.vy * 0.05, life: 0.22, color: "#ffd34d", add: true, size: 1 });
        if (Math.hypot(px - c.x, py - c.y) < 10) this.collectCoin(c);
      }
    }
  }

  private collectCoin(c: Coin) {
    c.state = 2;
    this.coinCount++;
    this.coinPop = 1;
    this.coinStreak++;
    this.coinStreakT = 0.6;
    this.comboAdd(COMBO.coinStep);
    this.addScore(10);
    this.style = Math.min(100, this.style + 2);
    this.sfx("coin", { pitch: 1 + Math.min(12, this.coinStreak) * 0.059 });
    this.particles.burst(7, { k: PK.Glow, x: c.x, y: c.y, color: "#fff3b0", add: true, drag: 5, size: 1 }, [40, 110], [0, Math.PI * 2], [0.15, 0.3]);
  }

  private updateProjectiles(dt: number) {
    const p = this.player;
    for (const pr of this.projectiles) {
      if (!pr.alive) continue;
      pr.t += dt;
      pr.vy += 700 * dt;
      pr.x += pr.vx * dt;
      const ny = pr.y + pr.vy * dt;
      if (pr.vy > 0 && ny + pr.r >= this.level.arena.floor) {
        pr.alive = false;
        this.particles.burst(7, { k: PK.Spark, x: pr.x, y: this.level.arena.floor - 1, color: "#ffd34d", color2: "#ff2a2a", add: true, grav: 400 }, [40, 120], [Math.PI * 1.1, Math.PI * 1.9], [0.15, 0.35]);
        this.particles.burst(3, { k: PK.Debris, x: pr.x, y: this.level.arena.floor - 2, color: "#c98a1b", grav: 600, bounce: 0.3 }, [30, 90], [Math.PI * 1.1, Math.PI * 1.9], [0.4, 0.7]);
        this.sfx("tink", { vol: 0.4 });
        continue;
      }
      pr.y = ny;
      if (pr.t > pr.life || pr.y > this.level.arena.floor + 20) pr.alive = false;
      // near miss
      const d = Math.hypot(pr.x - p.cx, pr.y - p.cy);
      if (!pr.nearMiss && d < 20 && d > 11 && p.invuln <= 0) {
        pr.nearMiss = true;
        this.style = Math.min(100, this.style + 4);
      }
    }
    this.projectiles = this.projectiles.filter((q) => q.alive);
  }

  // ------------------------------------------------------------------ THE HOUSE
  private updateBoss(dt: number) {
    const b = this.boss;
    const p = this.player;
    b.t += dt;
    b.total += dt;
    b.iframes = Math.max(0, b.iframes - dt);
    b.insertBlink += dt;
    b.shake = Math.max(0, b.shake - dt * 6);
    if (b.hpLag > b.hp) b.hpLag = Math.max(b.hp, b.hpLag - dt * (b.iframes > 0.15 ? 0 : 5));
    if (b.fighting) this.stats.bossTime += dt;
    const mouth = b.coinMouth();
    switch (b.state) {
      case "dormant":
        b.face = "off";
        break;
      case "boot":
        b.face = "boot";
        if (b.t >= 0.7) b.setState("idle");
        break;
      case "idle":
        b.face = "smug";
        if (b.t >= 0.35) b.setState(b.pattern++ % 2 === 0 ? "barrage" : "sweep");
        break;
      case "barrage": {
        b.face = "charge";
        const tele = 0.38, gap = 0.12, n = 7;
        if (b.t < dt * 1.5) this.sfx("bossCharge");
        while (b.fired < n && b.t >= tele + b.fired * gap) {
          const i = b.fired++;
          const T = 0.62 + (i % 3) * 0.12;
          const tx = p.cx + (i % 2 ? -1 : 1) * (10 + (i * 13) % 40) - 10;
          const ty = this.level.arena.floor - 6;
          const vx = (tx - mouth.x) / T;
          const vy = (ty - mouth.y) / T - 0.5 * 700 * T;
          this.projectiles.push({ kind: "coin", x: mouth.x, y: mouth.y, vx, vy, t: 0, life: 2.2, r: 4, bounced: 0, alive: true, nearMiss: false });
          this.sfx("bossCoin", { pitch: 0.9 + (i % 4) * 0.08 });
          this.particles.burst(5, { k: PK.Spark, x: mouth.x, y: mouth.y, color: "#ffd34d", add: true, drag: 3 }, [40, 120], [Math.PI * 0.8, Math.PI * 1.4]);
          b.shake = 0.5;
        }
        if (b.t >= tele + n * gap + 0.55) b.setState("idle");
        break;
      }
      case "sweep": {
        const tele = 0.6;
        b.face = b.t < tele ? "charge" : "angry";
        b.beamWarn = clamp(b.t / tele, 0, 1);
        if (b.t < dt * 1.5) {
          this.sfx("bossCharge", { pitch: 0.8 });
          this.beamCredit = 0;
        }
        if (b.t >= tele && !b.beamOn && b.fired === 0) {
          b.fired = 1;
          b.beamOn = true;
          b.beamX = b.x - 2;
          b.beamGapY = this.level.arena.floor - 84;
          this.sfx("bossLaser");
          this.cam.addTrauma(0.25);
          this.aberration(1.0);
        }
        if (b.beamOn) {
          b.beamX -= (b.pattern > 2 ? 290 : 250) * dt;
          if (this.rng.chance(0.8)) {
            this.particles.spawn({ k: PK.Spark, x: b.beamX, y: this.level.arena.floor - 1, vx: this.rng.range(-30, 80), vy: -this.rng.range(40, 140), grav: 500, life: 0.3, color: "#ff2a2a", add: true });
            this.particles.spawn({ k: PK.Spark, x: b.beamX, y: b.beamGapY + this.rng.range(0, 4), vx: this.rng.range(-20, 20), vy: this.rng.range(-20, 20), life: 0.2, color: "#ffffff", add: true });
          }
          if (b.beamX < this.level.arena.camX - 6) {
            b.beamOn = false;
            b.setState("idle");
          }
        }
        break;
      }
      case "stunned":
        b.face = "dizzy";
        b.stun -= dt;
        if (this.rng.chance(0.2)) this.particles.spawn({ k: PK.Spark, x: b.x + this.rng.range(10, BOSS_W - 10), y: b.top + this.rng.range(0, 30), vx: this.rng.range(-20, 20), vy: -this.rng.range(20, 50), life: 0.4, color: "#ffd6ec", add: true });
        if (b.stun <= 0) b.setState("idle");
        break;
      case "dying": {
        b.face = "tilt";
        b.deathT += dt;
        b.shake = 1;
        if (this.rng.chance(0.55)) {
          const ex = b.x + this.rng.range(8, BOSS_W - 8), ey = b.top + this.rng.range(8, BOSS_H - 10);
          this.particles.burst(6, { k: PK.Ember, x: ex, y: ey, color: "#ffcc66", color2: "#ff2a2a", add: true, drag: 3, size: 2 }, [30, 110], [0, Math.PI * 2], [0.2, 0.45]);
          this.particles.spawn({ k: PK.Smoke, x: ex, y: ey, vx: 0, vy: -20, life: 0.8, size: 5, color: "#2b1d40", drag: 1 });
          if (this.rng.chance(0.3)) this.sfx("pop", { vol: 0.5, pitch: this.rng.range(0.8, 1.3) });
        }
        if (b.deathT >= 0.25 && !b.exploded) this.bossExplode();
        break;
      }
      case "dead":
        if (this.rng.chance(0.25)) this.particles.spawn({ k: PK.Smoke, x: b.x + this.rng.range(16, BOSS_W - 16), y: this.level.arena.floor - 14, vx: this.rng.range(-4, 8), vy: -this.rng.range(14, 26), life: 1.6, size: this.rng.range(4, 7), color: "#2b1d40", drag: 0.5 });
        break;
    }
    // laser curtain damage
    if (b.beamOn) {
      const bx = b.beamX;
      if (p.x < bx + 2 && p.x + p.w > bx - 2) {
        const inGap = p.y >= b.beamGapY && p.feet <= b.beamGapY + 44;
        if (p.phaseT > 0) {
          if (!this.beamCredit) {
            this.beamCredit = 1;
            this.popup(p.cx, p.y - 16, "PHASED", "#b46bff", true);
            this.style = Math.min(100, this.style + 16);
            this.comboAdd(0.5);
            this.sfx("nearmiss");
          }
        } else if (inGap) {
          if (!this.beamCredit) {
            this.beamCredit = 1;
            this.popup(p.cx, p.y - 16, "THREADED", "#3ff0ff", true);
            this.comboAdd(0.5);
            this.sfx("nearmiss");
          }
        } else this.hurtPlayer(bx + 10, "laser");
      }
    }
  }

  bossHit(dmg: number, how: string): boolean {
    const b = this.boss;
    const p = this.player;
    if (b.iframes > 0 || !b.fighting || b.state === "boot") return false;
    if (b.state === "stunned") dmg += 1;
    b.hp = Math.max(0, b.hp - dmg);
    b.iframes = 0.3;
    b.hitFlash = 0.07;
    b.shake = 1;
    b.lastHitBy = how;
    this.comboAdd(1);
    const pts = this.addScore(250 * dmg);
    this.popup(p.cx + p.facing * 10, p.y - 18, `+${pts}`, "#ff3fa4", true);
    this.hitstop = Math.max(this.hitstop, 7);
    this.cam.addTrauma(0.5);
    this.cam.punch(0.07);
    this.aberration(1.8);
    this.sfx("bossHit", { pitch: 1 + (b.maxHp - b.hp) * 0.03 });
    const fc = b.faceCenter();
    const hx = clamp(p.cx + p.facing * 8, b.x + 4, b.x + BOSS_W - 4), hy = clamp(p.cy, b.top + 20, b.top + BOSS_H - 20);
    this.particles.burst(18, { k: PK.Shard, x: hx, y: hy, color: "#3ff0ff", color2: "#ffffff", grav: 500, bounce: 0.3 }, [60, 220], [Math.PI * 0.5, Math.PI * 1.5], [0.4, 0.8]);
    this.particles.burst(16, { k: PK.Spark, x: hx, y: hy, color: "#fff3b0", add: true, drag: 4 }, [80, 260], [0, Math.PI * 2], [0.15, 0.35]);
    this.particles.burst(8, { k: PK.Debris, x: hx, y: hy, color: "#c4161c", grav: 700, bounce: 0.4, size: 2 }, [60, 180], [Math.PI * 0.6, Math.PI * 1.4], [0.6, 1.0]);
    this.shock(hx, hy, 4, 36, "#ffffff", 0.25, 2);
    this.impact(hx, hy, 20);
    void fc;
    // knock the player back off the cabinet
    p.dashT = 0;
    p.bashT = 0;
    p.vx = -90;
    p.vy = -260;
    p.canDash = true;
    p.facing = 1;
    if (b.hp <= 0) {
      b.setState("dying");
      b.beamOn = false;
      this.projectiles.length = 0;
      this.slowmo(0.2, 0.8, 0.4);
      this.cam.punch(0.16);
      this.cam.addTrauma(0.8);
      this.flash("#ffffff", 0.1, 0.7);
      this.hitstop = 10;
      this.aberration(3);
      this.sfx("bossDown");
      this.events.push({ type: "duck", amount: 0.8, dur: 1.4 });
      this.events.push({ type: "lowpass", dur: 1.3 });
      this.music("victory");
      this.popup(p.cx, p.y - 30, "FINISH", "#ffffff", true);
      this.showDialogue(2);
    }
    return true;
  }

  private bossExplode() {
    const b = this.boss;
    b.exploded = true;
    b.setState("dead");
    const cx = b.x + BOSS_W / 2, cy = b.top + BOSS_H / 2;
    this.sfx("bigExplosion");
    this.flash("#ffffff", 0.3, 0.85);
    this.cam.addTrauma(1);
    this.cam.punch(0.12);
    this.aberration(3);
    this.shock(cx, cy, 10, 220, "#ffffff", 0.6, 4);
    this.shock(cx, cy, 6, 160, "#ff3fa4", 0.7, 3);
    this.shock(cx, cy, 4, 110, "#ffcc66", 0.55, 2);
    const conf = ["#ff2a2a", "#ff3fa4", "#ffcc66", "#3ff0ff", "#ffffff", "#b46bff"];
    for (let i = 0; i < 240; i++)
      this.particles.spawn({ k: PK.Confetti, x: cx + this.rng.range(-30, 30), y: cy + this.rng.range(-50, 40), vx: this.rng.range(-260, 260), vy: this.rng.range(-420, -60), grav: 330, drag: 0.8, life: this.rng.range(1.6, 3.2), size: this.rng.chance(0.3) ? 2 : 1, color: this.rng.pick(conf), color2: "#ffffff" });
    for (let i = 0; i < 46; i++)
      this.particles.spawn({ k: PK.Debris, x: cx + this.rng.range(-40, 40), y: cy + this.rng.range(-60, 50), vx: this.rng.range(-280, 280), vy: this.rng.range(-380, -40), grav: 720, bounce: 0.4, life: this.rng.range(1.0, 1.8), size: this.rng.int(2, 3), color: this.rng.pick(["#c4161c", "#ff2a2a", "#1a0f2e", "#3ff0ff", "#6e0a14"]) });
    this.particles.burst(40, { k: PK.Ember, x: cx, y: cy, color: "#fff3b0", color2: "#ff2a2a", add: true, drag: 2, size: 2 }, [80, 320], [0, Math.PI * 2], [0.3, 0.8]);
    this.particles.burst(22, { k: PK.Smoke, x: cx, y: cy, color: "#2b1d40", drag: 1.2, size: 7 }, [20, 90], [0, Math.PI * 2], [0.9, 1.6]);
    // the house pays out
    for (let i = 0; i < 28; i++) {
      const a = -Math.PI / 2 + this.rng.range(-1.1, 1.1);
      const s = this.rng.range(140, 330);
      this.coins.push({ x: cx, y: cy, vx: Math.cos(a) * s - 40, vy: Math.sin(a) * s, t: this.rng.range(0, 6), state: 0, delay: 0.35 + i * 0.012, physics: true, trail: 1 });
    }
    this.cleared = 0;
    this.door.unlocked = true;
    this.sfx("cleared");
  }

  // ------------------------------------------------------------------ collisions
  private collide() {
    const p = this.player;
    const pb = p.box();
    const prevFeet = p.feet - p.vy * STEP;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const eb = enemyBox(e);
      if (!overlap(pb, eb)) continue;
      if (p.phaseT > 0) continue;
      if (e.stun > 0) {
        this.kill(e, "stun");
        if (!p.onGround && p.vy > 0) p.bounce(this.input.cur.jump);
        continue;
      }
      if (p.dashT > 0 && p.outfit === Outfit.Leather) {
        this.kill(e, "dash");
        continue;
      }
      if (p.bashT > 0) {
        this.kill(e, "bash");
        if (e.kind === "bouncer") {
          p.bashT = 0;
          this.bashImpact(e.x, e.y - 12);
        }
        continue;
      }
      const stomp = p.vy > 0 && prevFeet <= eb.y + 6;
      if (stomp) {
        if (e.kind === "drone") {
          this.kill(e, "stomp");
          p.bounce(this.input.cur.jump);
          this.sfx("stomp");
        } else {
          p.bounce(this.input.cur.jump);
          this.sfx("clank");
          this.cam.addTrauma(0.15);
          this.particles.burst(8, { k: PK.Spark, x: e.x, y: eb.y, color: "#ffffff", add: true, drag: 3 }, [40, 120], [Math.PI, Math.PI * 2]);
          this.popup(e.x, eb.y - 8, "CLANK", "#7d6f9e");
        }
        continue;
      }
      this.hurtPlayer(e.x, e.kind);
    }
    // lasers
    for (const l of this.level.lasers) {
      if (!this.laserOn(l)) continue;
      if (pb.x < l.x + 2 && pb.x + pb.w > l.x - 2 && pb.y < l.y1 && pb.y + pb.h > l.y0) {
        if (p.phaseT > 0) {
          if (!l.credited) {
            l.credited = true;
            if (this.time - this.lastPhasedPop < 0.8) continue;
            this.lastPhasedPop = this.time;
            this.popup(p.cx, p.y - 16, "PHASED", "#b46bff", true);
            this.style = Math.min(100, this.style + 10);
            this.comboAdd(0.5);
            this.sfx("nearmiss");
          }
        } else this.hurtPlayer(l.x + (p.vx > 0 ? 10 : -10), "laser");
      }
    }
    // falling signs
    for (const s of this.signs) {
      if (s.state !== 2) continue;
      if (overlap(pb, signBox(s))) this.hurtPlayer(s.x, "sign");
    }
    // boss projectiles
    for (const pr of this.projectiles) {
      if (!pr.alive) continue;
      if (Math.abs(pr.x - p.cx) < pr.r + 4 && Math.abs(pr.y - p.cy) < pr.r + 9) {
        if (p.phaseT > 0 || p.attacking) {
          pr.alive = false;
          this.particles.burst(6, { k: PK.Spark, x: pr.x, y: pr.y, color: "#ffd34d", add: true, drag: 3 }, [30, 110]);
          if (p.phaseT > 0 && this.time - this.lastPhasedPop > 1.2) {
            this.lastPhasedPop = this.time;
            this.popup(p.cx, p.y - 16, "PHASED", "#b46bff", true);
            this.comboAdd(0.5);
            this.sfx("nearmiss");
          }
          continue;
        }
        pr.alive = false;
        this.hurtPlayer(pr.x, "coin");
      }
    }
    // THE HOUSE itself
    const b = this.boss;
    if (b.fighting) {
      const bb = b.box();
      if (overlap(pb, bb)) {
        const stomp = p.vy > 0 && prevFeet <= bb.y + 8;
        if (stomp) {
          if (this.bossHit(1, "stomp")) {
            p.vx = -120;
            p.bounce(true);
          }
        } else if (p.bashT > 0) {
          this.bossHit(2, "bash");
          this.bashImpact(b.x, p.cy);
        } else if (p.dashT > 0 && p.outfit === Outfit.Leather) {
          this.bossHit(1, "dash");
        } else if (b.state === "stunned") {
          this.bossHit(1, "touch");
        } else if (p.phaseT <= 0 && b.iframes <= 0) {
          this.hurtPlayer(b.x + BOSS_W / 2, "boss");
        }
        // never let the player stand inside the cabinet
        if (p.x + p.w > bb.x && p.cx < bb.x + bb.w / 2) p.x = Math.min(p.x, bb.x - p.w);
      }
    }
    // arena wall
    if (this.arenaWall && p.x < this.arenaWall.x + this.arenaWall.w) {
      p.x = this.arenaWall.x + this.arenaWall.w;
      if (p.vx < 0) p.vx = 0;
    }
  }

  laserOn(l: { mode: string; offset: number }): boolean {
    if (l.mode === "always") return true;
    const b = this.musicBeat;
    if (b < 0) return true;
    return (Math.floor(b) + l.offset) % 2 === 0;
  }
  laserWarn(l: { mode: string; offset: number }): boolean {
    if (l.mode === "always") return false;
    const b = this.musicBeat;
    if (b < 0) return false;
    const next = Math.floor(b) + 1;
    return (next + l.offset) % 2 === 0 && b - Math.floor(b) > 0.78;
  }

  // ------------------------------------------------------------------ triggers + phases
  private firedTriggers = new Set<number>();
  private updateTriggers() {
    const p = this.player;
    this.level.triggers.forEach((t, i) => {
      if (this.firedTriggers.has(i) || p.cx < t.x) return;
      this.firedTriggers.add(i);
      switch (t.kind) {
        case "checkpoint":
          this.checkpoint = { x: t.x, y: t.y };
          break;
        case "dialogue":
          this.showDialogue(t.line);
          break;
        case "chaos":
          this.chaos = t.level;
          this.chaosT = 0.4;
          this.music(t.level >= 2 ? "peak" : "build");
          break;
        case "arena":
          this.startBoss();
          break;
      }
    });
  }

  showDialogue(line: number) {
    const text = DIALOGUE[line].text;
    this.dialogue = { line, t: 0, dur: 0.6 + text.length * 0.045 + 1.3 };
  }

  private startBoss() {
    const A = this.level.arena;
    this.phase = "boss";
    this.phaseT = 0;
    this.cam.lockX = A.camX;
    this.arenaWall = { x: A.camX - 20, y: -400, w: 22, h: 800 };
    this.boss.setState("boot");
    this.bossCard = 0;
    this.music("boss");
    this.sfx("bossIntro");
    this.cam.addTrauma(0.3);
    this.events.push({ type: "duck", amount: 0.4, dur: 0.6 });
  }

  private updatePhase(_rdt: number) {
    const A = this.level.arena;
    const p = this.player;
    if (this.phase === "boss" && this.boss.state === "dead") {
      this.phase = "outro";
      this.phaseT = 0;
    }
    if (this.phase === "outro") {
      // the door is already in frame, so the camera stays put while the dust settles
      if (this.door.unlocked && p.cx >= A.doorX - 6 && p.onGround) {
        this.phase = "entering";
        this.phaseT = 0;
        this.enterT = 0;
        p.frozen = true;
        p.entering = 1;
        p.vx = 0;
        this.clockLocked = true;
        this.sfx("door");
        this.events.push({ type: "duck", amount: 0.3, dur: 0.6 });
      }
    }
    if (this.phase === "entering") {
      this.enterT += STEP;
      this.door.open = clamp(this.enterT / 0.35, 0, 1);
      // walk into the light
      const target = A.doorX;
      p.x += (target - p.cx) * clamp(STEP * 8, 0, 1);
      if (this.enterT > this.enterDur && this.phase === "entering") {
        this.phase = "end";
        this.phaseT = 0;
        this.endT = 0;
        this.flash("#ffffff", 0.5, 1);
        this.sfx("victory");
        this.music("end");
      }
    }
    if (this.phase === "end") this.endT += STEP;
  }

  private timeUp() {
    this.phase = "timeup";
    this.phaseT = 0;
    this.player.frozen = true;
    this.sfx("hurt");
    this.flash("#ff2a2a", 0.4, 0.6);
  }

  /** beats since music start, as seconds, for the renderer's pulse effects */
  get beatPhase(): number {
    const b = this.musicBeat;
    return b < 0 ? 0 : b - Math.floor(b);
  }
  get beatT(): number {
    return BEAT;
  }
}
