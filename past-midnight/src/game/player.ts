// The fennec. Celeste-style movement (variable jump, coyote time, jump buffer, wall slide/kick,
// 8-way air dash) plus the outfit powers. Pure logic; the renderer reads `anim` + timers.

import { approach, clamp, Rect } from "../core/math";
import { InputState } from "../core/input";
import { KILL_Y, Outfit, OUTFITS, PHYS, POWER } from "./constants";
import { PK } from "./particles";
import type { World } from "./world";

export type Anim = "idle" | "run" | "jump" | "fall" | "wall" | "dash" | "charge" | "bash" | "hurt" | "shine" | "enter";

export class Player {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  w = PHYS.w;
  h = PHYS.h;
  facing = 1;
  onGround = false;
  wasOnGround = false;
  coyote = 0;
  buffer = 0;
  jumpCutUsed = true;
  wallDir = 0;
  wallSliding = false;
  wallLock = 0;
  dashT = 0;
  dashDX = 0;
  dashDY = 0;
  canDash = true;
  dashCool = 0;
  outfit: Outfit = Outfit.Leather;
  hearts = 3;
  invuln = 0;
  hurtT = 0;
  // powers
  revealT = 0;
  phaseT = 0;
  phaseCool = 0;
  chargeT = 0;
  charging = false;
  bashT = 0;
  bashHit = false;
  shineCool = 0;
  shineT = 0;
  swapT = 0;
  // presentation
  sx = 1;
  sy = 1;
  svx = 0;
  svy = 0;
  runPhase = 0;
  anim: Anim = "idle";
  animT = 0;
  landT = 0;
  afterT = 0;
  stepT = 0;
  slideT = 0;
  lastSafe = { x: 0, y: 0 };
  frozen = false; // cutscenes
  autoRun = false;
  spawnDrop = false;
  /** set by the world when the player is walking into the arcade */
  entering = 0;

  constructor(private w0: World) {}

  box(): Rect {
    return { x: this.x, y: this.y, w: this.w, h: this.h };
  }
  get cx() {
    return this.x + this.w / 2;
  }
  get cy() {
    return this.y + this.h / 2;
  }
  get feet() {
    return this.y + this.h;
  }
  get attacking() {
    return (this.dashT > 0 && this.outfit === Outfit.Leather) || this.bashT > 0;
  }

  place(x: number, y: number) {
    this.x = x - this.w / 2;
    this.y = y - this.h;
    this.vx = this.vy = 0;
    this.lastSafe = { x, y };
  }

  squash(sx: number, sy: number) {
    this.sx = sx;
    this.sy = sy;
    this.svx = this.svy = 0;
  }

  swapTo(o: Outfit) {
    if (o === this.outfit) return;
    const W = this.w0;
    this.outfit = o;
    this.swapT = 0.45;
    this.charging = false;
    this.chargeT = 0;
    const info = OUTFITS[o];
    W.sfx("swap", { pitch: 1 + o * 0.06 });
    W.particles.burst(26, { k: PK.Spark, x: this.cx, y: this.cy - 4, color: info.color, color2: "#ffffff", drag: 3, add: true, size: 1 }, [60, 190], [0, Math.PI * 2], [0.25, 0.55]);
    W.particles.burst(10, { k: PK.Confetti, x: this.cx, y: this.cy - 8, color: info.color, color2: info.accent, grav: 120, drag: 1, size: 2 }, [40, 120], [-Math.PI, 0], [0.5, 0.9]);
    W.shock(this.cx, this.cy - 2, 2, 26, info.color, 0.28, 2);
    W.flash("#ffffff", 0.05, 0.25);
    W.cam.punch(0.025);
    W.style += 6;
    W.swapLabel(o);
    W.events.push({ type: "duck", amount: 0.35, dur: 0.25 });
    W.lastSwapAt = W.time;
  }

  update(inp: InputState, dt: number) {
    const W = this.w0;
    this.animT += dt;
    this.swapT = Math.max(0, this.swapT - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.dashCool = Math.max(0, this.dashCool - dt);
    this.phaseCool = Math.max(0, this.phaseCool - dt);
    this.shineCool = Math.max(0, this.shineCool - dt);
    this.shineT = Math.max(0, this.shineT - dt);
    this.phaseT = Math.max(0, this.phaseT - dt);
    this.wallLock = Math.max(0, this.wallLock - dt);
    this.landT = Math.max(0, this.landT - dt);
    this.updateSquash(dt);

    if (this.frozen) {
      this.anim = this.entering > 0 ? "enter" : "idle";
      return;
    }

    const c = inp.cur;
    // ------------------------------------------------ outfit swap
    if (c.swap >= 1 && c.swap <= 5) this.swapTo((c.swap - 1) as Outfit);

    // ------------------------------------------------ powers
    this.updatePowers(inp, dt);

    // ------------------------------------------------ horizontal
    let move = (c.right ? 1 : 0) - (c.left ? 1 : 0);
    if (this.autoRun && move === 0) move = 1;
    if (this.hurtT > 0.25) move = 0;
    const max = PHYS.runMax * (this.charging ? 0.35 : 1);
    if (this.dashT <= 0 && this.bashT <= 0) {
      if (this.wallLock > 0) {
        // keep wall-kick momentum
      } else if (move !== 0) {
        const accel = this.onGround ? PHYS.runAccel : PHYS.airAccel;
        // turning around on the ground is snappier
        const turn = Math.sign(this.vx) !== move && this.onGround ? 1.6 : 1;
        this.vx = approach(this.vx, move * max, accel * turn * dt);
        this.facing = move;
      } else {
        this.vx = approach(this.vx, 0, (this.onGround ? PHYS.runDecel : PHYS.airDecel) * dt);
      }
    }

    // ------------------------------------------------ jump buffer + coyote
    if (inp.pressed("jump")) this.buffer = PHYS.buffer;
    else this.buffer = Math.max(0, this.buffer - dt);
    if (this.onGround) this.coyote = PHYS.coyote;
    else this.coyote = Math.max(0, this.coyote - dt);

    if (this.buffer > 0 && this.bashT <= 0) {
      if (this.coyote > 0 && this.dashT <= 0.03) {
        this.jump();
      } else if (!this.onGround && this.wallDir !== 0 && this.dashT <= 0) {
        this.wallJump();
      }
    }
    // variable height: releasing jump while rising cuts the arc
    if (!c.jump && this.vy < 0 && !this.jumpCutUsed && this.dashT <= 0) {
      this.vy *= PHYS.jumpCut;
      this.jumpCutUsed = true;
    }

    // ------------------------------------------------ dash
    const dashPressed = inp.pressed("dash") || (this.outfit === Outfit.Leather && inp.pressed("power"));
    if (dashPressed && this.canDash && this.dashCool <= 0 && this.dashT <= 0 && this.bashT <= 0 && !this.charging) this.startDash(c);

    if (this.dashT > 0) {
      this.dashT -= dt;
      this.vx = this.dashDX;
      this.vy = this.dashDY;
      this.afterT -= dt;
      if (this.afterT <= 0) {
        this.afterT = 0.022;
        W.afterimage(this, OUTFITS[this.outfit].color);
      }
      if (W.rng.chance(0.7))
        W.particles.spawn({ k: PK.Spark, x: this.cx - this.facing * 4, y: this.cy + W.rng.range(-6, 6), vx: -this.dashDX * 0.15, vy: W.rng.range(-20, 20), life: 0.25, color: OUTFITS[this.outfit].color, add: true, drag: 4 });
      // speed lines streaking past
      W.particles.spawn({ k: PK.Line, x: this.cx + W.rng.range(-30, 60) * this.facing, y: this.cy + W.rng.range(-26, 22), vx: -this.dashDX * 1.6, vy: -this.dashDY * 1.6, life: 0.12, color: "#e9e0ff", add: true });
      if (this.dashT <= 0) {
        this.vx *= PHYS.dashCarry;
        this.vy = this.dashDY < 0 ? this.dashDY * 0.35 : this.dashDY * PHYS.dashCarry;
        this.dashCool = 0.08;
      }
    } else if (this.bashT > 0) {
      this.bashT -= dt;
      this.vx = this.facing * POWER.bashSpeed;
      this.vy = 0;
      this.afterT -= dt;
      if (this.afterT <= 0) {
        this.afterT = 0.03;
        W.afterimage(this, OUTFITS[Outfit.Pinstripe].color);
      }
      if (this.bashT <= 0) this.vx *= 0.4;
    } else {
      // ------------------------------------------------ gravity + wall slide
      let g = PHYS.gravity;
      if (this.vy > 0) g *= PHYS.fallMult;
      else if (Math.abs(this.vy) < PHYS.apexThreshold && c.jump) g *= PHYS.apexGravityMult;
      this.vy += g * dt;
      this.wallSliding = false;
      if (this.wallDir !== 0 && !this.onGround && this.vy > 0 && move === this.wallDir) {
        if (this.vy > PHYS.wallSlideMax) this.vy = approach(this.vy, PHYS.wallSlideMax, 2400 * dt);
        this.wallSliding = true;
        this.facing = this.wallDir;
        this.slideT -= dt;
        if (this.slideT <= 0) {
          this.slideT = 0.05;
          W.particles.spawn({ k: PK.Dust, x: this.wallDir > 0 ? this.x + this.w : this.x, y: this.y + 6, vx: -this.wallDir * 12, vy: -16, life: 0.4, size: 2, color: "#8d77b8", drag: 2 });
          W.particles.spawn({ k: PK.Spark, x: this.wallDir > 0 ? this.x + this.w : this.x, y: this.y + 4, vx: -this.wallDir * W.rng.range(10, 50), vy: W.rng.range(-40, 10), life: 0.2, color: "#ffcc66", add: true, grav: 300 });
        }
      }
      if (this.vy > PHYS.maxFall) this.vy = PHYS.maxFall;
    }

    // ------------------------------------------------ integrate + collide
    this.wasOnGround = this.onGround;
    const impactVy = this.vy;
    this.moveX(this.vx * dt);
    this.moveY(this.vy * dt);
    this.detectWalls();

    if (this.onGround) {
      if (this.dashT <= 0) this.canDash = true;
      if (!this.wasOnGround) this.land(impactVy);
      this.lastSafe = { x: this.cx, y: this.feet };
    }

    // ------------------------------------------------ run dust + footsteps
    if (this.onGround && Math.abs(this.vx) > 40) {
      this.runPhase += Math.abs(this.vx) * dt * 0.068;
      this.stepT -= dt;
      if (this.stepT <= 0) {
        this.stepT = 0.16;
        W.particles.spawn({ k: PK.Dust, x: this.cx - this.facing * 4, y: this.feet - 1, vx: -this.facing * W.rng.range(10, 30), vy: -W.rng.range(6, 18), life: W.rng.range(0.25, 0.4), size: W.rng.chance(0.5) ? 2 : 1, color: "#6d5a92", drag: 3 });
        W.splashAt(this.cx, this.feet, 2);
      }
    } else if (!this.onGround) {
      this.runPhase += dt * 2;
    }

    // ------------------------------------------------ fell into an alley
    if (this.y > KILL_Y) W.fellOff();

    this.pickAnim();
  }

  private updatePowers(inp: InputState, dt: number) {
    const W = this.w0;
    const o = this.outfit;
    this.revealT = Math.max(0, this.revealT - W.rdt);
    if (o === Outfit.Shades && inp.pressed("power") && this.revealT <= 0) {
      this.revealT = POWER.revealDuration;
      W.sfx("reveal");
      W.events.push({ type: "lowpass", dur: POWER.revealDuration });
      W.slowmo(POWER.revealWorldScale, POWER.revealDuration, 0.25);
      W.shock(this.cx, this.cy, 4, 260, "#3ff0ff", 0.6, 1);
      W.flash("#3ff0ff", 0.08, 0.18);
    }
    if (o === Outfit.Mask && inp.pressed("power") && this.phaseCool <= 0) {
      this.phaseT = POWER.phaseDuration;
      this.phaseCool = POWER.phaseDuration + POWER.phaseCooldown;
      W.sfx("phase");
      W.aberration(1.2);
      W.particles.burst(18, { k: PK.Glow, x: this.cx, y: this.cy, color: "#b46bff", add: true, drag: 3, size: 2 }, [30, 110]);
    }
    if (o === Outfit.Pinstripe) {
      if (inp.cur.power && this.bashT <= 0 && this.dashT <= 0) {
        if (!this.charging) W.sfx("charge");
        this.charging = true;
        this.chargeT = Math.min(POWER.chargeMax, this.chargeT + dt);
        if (W.rng.chance(0.6)) {
          const a = W.rng.range(0, Math.PI * 2), r = W.rng.range(14, 24);
          W.particles.spawn({ k: PK.Spark, x: this.cx + Math.cos(a) * r, y: this.cy + Math.sin(a) * r, vx: -Math.cos(a) * r * 4, vy: -Math.sin(a) * r * 4, life: 0.22, color: "#ffcc66", add: true });
        }
      } else if (this.charging) {
        this.charging = false;
        if (this.chargeT >= POWER.chargeMin) {
          const k = this.chargeT / POWER.chargeMax;
          this.bashT = POWER.bashTime * (0.55 + 0.45 * k);
          this.bashHit = false;
          this.vy = 0;
          W.sfx("bash");
          W.cam.punch(0.03);
          this.squash(1.4, 0.7);
          W.shock(this.cx - this.facing * 6, this.cy, 2, 18, "#ffcc66", 0.2, 2);
        }
        this.chargeT = 0;
      }
    } else {
      this.charging = false;
      this.chargeT = 0;
    }
    if (o === Outfit.PinkSuit && inp.pressed("power") && this.shineCool <= 0) {
      this.shineCool = POWER.shineCooldown;
      this.shineT = 0.4;
      W.shine(this.cx, this.cy - 2);
    }
  }

  private startDash(c: { left: boolean; right: boolean; up: boolean; down: boolean }) {
    const W = this.w0;
    let dx = (c.right ? 1 : 0) - (c.left ? 1 : 0);
    let dy = (c.down ? 1 : 0) - (c.up ? 1 : 0);
    if (dx === 0 && dy === 0) dx = this.facing;
    if (this.onGround && dy > 0) dy = 0;
    const len = Math.hypot(dx, dy);
    const leather = this.outfit === Outfit.Leather;
    const sp = leather ? PHYS.leatherDashSpeed : PHYS.dashSpeed;
    this.dashDX = (dx / len) * sp;
    this.dashDY = (dy / len) * sp;
    this.dashT = leather ? PHYS.leatherDashTime : PHYS.dashTime;
    if (!this.onGround) this.canDash = false;
    if (dx !== 0) this.facing = Math.sign(dx);
    this.afterT = 0;
    this.jumpCutUsed = true;
    W.sfx(leather ? "dashBig" : "dash");
    W.cam.punch(0.02);
    W.aberration(0.5);
    this.squash(dy === 0 ? 1.45 : 0.75, dy === 0 ? 0.68 : 1.35);
    W.particles.burst(8, { k: PK.Dust, x: this.cx, y: this.cy + 4, color: "#9b86c9", drag: 4, size: 2 }, [20, 60], [0, Math.PI * 2], [0.2, 0.45]);
  }

  jump() {
    const W = this.w0;
    this.vy = -PHYS.jumpV;
    this.onGround = false;
    this.coyote = 0;
    this.buffer = 0;
    this.jumpCutUsed = false;
    this.squash(0.72, 1.34);
    W.sfx("jump");
    for (let i = 0; i < 6; i++)
      W.particles.spawn({ k: PK.Dust, x: this.cx + W.rng.range(-5, 5), y: this.feet - 1, vx: W.rng.range(-40, 40), vy: -W.rng.range(5, 30), life: W.rng.range(0.25, 0.45), size: W.rng.chance(0.4) ? 2 : 1, color: "#7a66a6", drag: 3 });
    W.splashAt(this.cx, this.feet, 4);
  }

  private wallJump() {
    const W = this.w0;
    const d = -this.wallDir;
    this.vx = d * PHYS.wallJumpVX;
    this.vy = -PHYS.wallJumpVY;
    this.wallLock = PHYS.wallJumpLock;
    this.facing = d;
    this.buffer = 0;
    this.jumpCutUsed = false;
    this.squash(0.75, 1.3);
    W.sfx("walljump");
    const wx = this.wallDir > 0 ? this.x + this.w : this.x;
    W.particles.burst(7, { k: PK.Dust, x: wx, y: this.cy, color: "#8d77b8", drag: 3, size: 2 }, [20, 60], d > 0 ? [-0.8, 0.8] : [Math.PI - 0.8, Math.PI + 0.8], [0.2, 0.4]);
    W.shock(wx, this.cy, 1, 12, "#ffffff", 0.16, 1);
  }

  /** Stomp bounce off an enemy. */
  bounce(held: boolean) {
    this.vy = -(held ? PHYS.stompBounceHeld : PHYS.stompBounce);
    this.jumpCutUsed = !held;
    this.canDash = true;
    this.squash(0.75, 1.3);
  }

  private land(impactVy: number) {
    const W = this.w0;
    const k = clamp(impactVy / PHYS.maxFall, 0.2, 1.2);
    this.squash(1 + 0.42 * k, 1 - 0.36 * k);
    this.landT = 0.12;
    const n = Math.round(4 + 8 * k);
    for (let i = 0; i < n; i++) {
      const s = i % 2 ? 1 : -1;
      W.particles.spawn({ k: PK.Dust, x: this.cx + s * W.rng.range(2, 7), y: this.feet - 1, vx: s * W.rng.range(30, 90) * k, vy: -W.rng.range(4, 26), life: W.rng.range(0.3, 0.55), size: W.rng.chance(0.5) ? 2 : 3, color: "#7a66a6", drag: 4 });
    }
    W.splashAt(this.cx, this.feet, 6);
    W.sfx("land", { vol: 0.4 + 0.6 * k });
    if (k > 0.85) W.cam.addTrauma(0.18 * k);
  }

  private updateSquash(dt: number) {
    // spring back to 1
    const k = 520, c = 26;
    this.svx += (-(this.sx - 1) * k - this.svx * c) * dt;
    this.svy += (-(this.sy - 1) * k - this.svy * c) * dt;
    this.sx += this.svx * dt;
    this.sy += this.svy * dt;
  }

  private moveX(dx: number) {
    const W = this.w0;
    this.x += dx;
    for (const s of W.level.solids) {
      if (this.x < s.x + s.w && this.x + this.w > s.x && this.y < s.y + s.h && this.y + this.h > s.y) {
        if (dx > 0) this.x = s.x - this.w;
        else if (dx < 0) this.x = s.x + s.w;
        if (this.bashT > 0) {
          this.bashT = 0;
          W.bashImpact(this.cx + this.facing * 6, this.cy);
        }
        this.vx = 0;
      }
    }
  }

  private moveY(dy: number) {
    const W = this.w0;
    const prevBottom = this.y + this.h;
    this.y += dy;
    this.onGround = false;
    for (const s of W.level.solids) {
      if (this.x < s.x + s.w && this.x + this.w > s.x && this.y < s.y + s.h && this.y + this.h > s.y) {
        if (dy > 0) {
          this.y = s.y - this.h;
          this.onGround = true;
        } else if (dy < 0) {
          this.y = s.y + s.h;
        }
        this.vy = 0;
      }
    }
    if (dy >= 0) {
      const bottom = this.y + this.h;
      const plats = W.oneWays();
      for (const p of plats) {
        if (this.x + this.w > p.x && this.x < p.x + p.w && prevBottom <= p.y + 0.5 && bottom >= p.y) {
          this.y = p.y - this.h;
          this.vy = 0;
          this.onGround = true;
        }
      }
    }
  }

  private detectWalls() {
    const W = this.w0;
    this.wallDir = 0;
    if (this.onGround) return;
    const y0 = this.y + 5, y1 = this.y + this.h - 5;
    for (const s of W.level.solids) {
      if (y1 <= s.y || y0 >= s.y + s.h) continue;
      if (Math.abs(this.x + this.w - s.x) < 1.5) this.wallDir = 1;
      else if (Math.abs(this.x - (s.x + s.w)) < 1.5) this.wallDir = -1;
    }
  }

  private pickAnim() {
    let a: Anim;
    if (this.hurtT > 0.15) a = "hurt";
    else if (this.bashT > 0) a = "bash";
    else if (this.dashT > 0) a = "dash";
    else if (this.charging) a = "charge";
    else if (this.shineT > 0.2) a = "shine";
    else if (this.wallSliding) a = "wall";
    else if (!this.onGround) a = this.vy < 0 ? "jump" : "fall";
    else if (Math.abs(this.vx) > 18) a = "run";
    else a = "idle";
    if (a !== this.anim) {
      this.anim = a;
      this.animT = 0;
    }
  }
}
