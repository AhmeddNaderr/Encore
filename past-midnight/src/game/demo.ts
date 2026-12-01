// Attract mode. A scripted pilot plays the real game through the same InputFrame interface as the
// keyboard. Cues fire in order: run cues trigger on the fennec's x position, boss cues on frames since
// the fight began. Everything is deterministic, so the run (and the trailer) is identical every time.

import { emptyInput, InputFrame, InputSource } from "../core/input";
import type { World } from "./world";

export interface Cue {
  /** fire when player center x >= x */
  x?: number;
  /** fire this many frames after the anchor event */
  f?: number;
  anchor?: "boss" | "outro" | "cue";
  /** extra condition on the fennec's state */
  when?: "wall" | "ground" | "air" | "fall";
  jump?: number;
  dash?: "r" | "l" | "u" | "d" | "ur" | "ul" | "dr" | "dl";
  swap?: number;
  power?: number;
  left?: number;
  wait?: number;
  up?: number;
  down?: number;
  note?: string;
}

export class DemoPilot implements InputSource {
  private i = 0;
  private jumpHold = 0;
  private powerHold = 0;
  private waitHold = 0;
  private leftHold = 0;
  private upHold = 0;
  private downHold = 0;
  private jumpQueued = 0;
  private powerQueued = 0;
  private bossFrame = -1;
  private outroFrame = -1;
  private cueFrame = 0;
  log: { frame: number; note: string }[] = [];

  constructor(private world: World, private cues: Cue[]) {}

  sample(): InputFrame {
    const W = this.world;
    const p = W.player;
    const f = emptyInput();
    if (W.phase === "boss" && this.bossFrame < 0) this.bossFrame = W.frame;
    if ((W.phase === "outro" || W.phase === "entering") && this.outroFrame < 0) this.outroFrame = W.frame;

    // fire every cue whose condition is met (in order)
    while (this.i < this.cues.length) {
      const c = this.cues[this.i];
      let ok = W.phase !== "intro" && W.phase !== "title";
      if (c.x !== undefined) ok = ok && p.cx >= c.x;
      if (c.f !== undefined) {
        const base = c.anchor === "boss" ? this.bossFrame : c.anchor === "outro" ? this.outroFrame : this.cueFrame;
        ok = ok && base >= 0 && W.frame >= base + c.f;
      }
      if (c.when === "wall") ok = ok && p.wallDir !== 0 && !p.onGround;
      else if (c.when === "ground") ok = ok && p.onGround;
      else if (c.when === "air") ok = ok && !p.onGround;
      else if (c.when === "fall") ok = ok && !p.onGround && p.vy > 0;
      if (!ok) break;
      this.i++;
      this.cueFrame = W.frame;
      if (c.note) this.log.push({ frame: W.frame, note: c.note });
      // a new press while the key is still held needs one released frame first
      if (c.jump) {
        if (this.jumpHold > 0) {
          this.jumpHold = 0;
          this.jumpQueued = c.jump;
        } else this.jumpHold = c.jump;
      }
      if (c.power) {
        if (this.powerHold > 0) {
          this.powerHold = 0;
          this.powerQueued = c.power;
        } else this.powerHold = c.power;
      }
      if (c.wait) this.waitHold = c.wait;
      if (c.left) this.leftHold = c.left;
      if (c.up) this.upHold = c.up;
      if (c.down) this.downHold = c.down;
      if (c.swap) f.swap = c.swap;
      if (c.dash) {
        f.dash = true;
        f.right = c.dash.includes("r");
        f.left = c.dash.includes("l");
        f.up = c.dash.includes("u");
        f.down = c.dash.includes("d");
        // a dash cue owns the directions this frame
        this.consume(f, true);
        return f;
      }
    }
    this.consume(f, false);
    return f;
  }

  private consume(f: InputFrame, dashFrame: boolean) {
    if (!dashFrame) {
      const running = this.waitHold <= 0 && this.leftHold <= 0;
      f.right = running;
      f.left = this.leftHold > 0;
      f.up = this.upHold > 0;
      f.down = this.downHold > 0;
    }
    f.jump = this.jumpHold > 0;
    f.power = this.powerHold > 0;
    if (this.jumpQueued > 0 && this.jumpHold <= 0) {
      f.jump = false;
      this.jumpHold = this.jumpQueued + 1;
      this.jumpQueued = 0;
    }
    if (this.powerQueued > 0 && this.powerHold <= 0) {
      f.power = false;
      this.powerHold = this.powerQueued + 1;
      this.powerQueued = 0;
    }
    if (this.jumpHold > 0) this.jumpHold--;
    if (this.powerHold > 0) this.powerHold--;
    if (this.waitHold > 0) this.waitHold--;
    if (this.leftHold > 0) this.leftHold--;
    if (this.upHold > 0) this.upHold--;
    if (this.downHold > 0) this.downHold--;
  }

  get done() {
    return this.i >= this.cues.length;
  }
}

/** The attract-mode run. Tuned with `npm run sim` against the 40 s trailer beat sheet. */
export const DEMO_CUES: Cue[] = [
  // ---- A: drop-in and warm-up
  { x: 300, jump: 16, note: "gap 1" },
  { x: 425, jump: 18, note: "stomp drone" },
  { x: 676, jump: 12, note: "gap 2" },
  { x: 812, jump: 20, note: "leap" },
  { f: 17, anchor: "cue", dash: "r", note: "air dash" },
  // ---- B: outfit showcase
  { x: 990, when: "ground", swap: 3, note: "MASK" },
  { x: 1064, power: 2, note: "PHASE" },
  { x: 1180, swap: 4, note: "PINSTRIPE" },
  { x: 1194, power: 24, note: "CHARGE" },
  { x: 1368, when: "ground", jump: 18, note: "stomp drone a" },
  { x: 1500, when: "fall", note: "bounce b" },
  { x: 1585, swap: 2, note: "SHADES" },
  { x: 1592, power: 2, note: "REVEAL" },
  { x: 1597, jump: 8, note: "hidden 1" },
  { x: 1666, when: "ground", jump: 8, note: "hidden 2" },
  { x: 1746, when: "ground", jump: 8, note: "hidden 3" },
  { x: 1828, when: "ground", jump: 9, note: "land roof 5" },
  { x: 1900, when: "ground", swap: 5, note: "PINK SUIT" },
  { x: 1912, power: 2, note: "SHINE" },
  { x: 1972, jump: 16, note: "through the stunned drones" },
  { x: 2170, when: "ground", swap: 1, note: "LEATHER" },
  { x: 2190, dash: "r", note: "breaker dash" },
  // ---- C: combo climb and chaos
  { x: 2300, when: "ground", jump: 14, note: "gap 6" },
  { x: 2458, when: "ground", jump: 18, note: "stomp" },
  { x: 2585, when: "wall", jump: 16, note: "wall kick" },
  { x: 2694, when: "ground", jump: 14, note: "stomp tower drone" },
  { x: 2792, when: "air", dash: "r", note: "air dash off the tower" },
  { x: 3250, when: "ground", dash: "r", note: "dash bouncer" },
  { x: 3330, when: "ground", jump: 18, note: "gap drone" },
  { x: 3540, when: "ground", jump: 14, note: "drone row" },
  { f: 6, anchor: "cue", dash: "r", note: "dash the row" },
  { x: 3778, when: "ground", jump: 18, note: "gap drone 2" },
  { x: 3990, when: "ground", jump: 14, note: "drone pair" },
  { f: 6, anchor: "cue", dash: "r", note: "dash the pair" },
  { x: 4116, when: "ground", jump: 16, note: "to the arena" },
  // ---- D: THE HOUSE (frames after the fight starts)
  { x: 4458, wait: 400, note: "hold position" },
  { f: 70, anchor: "boss", swap: 3, note: "MASK" },
  { f: 104, anchor: "boss", power: 2, note: "PHASE the barrage" },
  { f: 168, anchor: "boss", swap: 1, note: "LEATHER" },
  { f: 172, anchor: "boss", dash: "r", note: "dash hit 1" },
  { f: 222, anchor: "boss", jump: 18, note: "thread the laser gap" },
  { f: 252, anchor: "boss", swap: 4, note: "PINSTRIPE" },
  { f: 254, anchor: "boss", power: 18, note: "charge" },
  { f: 290, anchor: "boss", swap: 5, note: "PINK SUIT" },
  { f: 296, anchor: "boss", power: 2, note: "SHINE" },
  { f: 304, anchor: "boss", swap: 1, note: "LEATHER" },
  { f: 308, anchor: "boss", dash: "r", note: "dash hit 3" },
  { f: 338, anchor: "boss", dash: "r", note: "dash hit 4" },
  { f: 360, anchor: "boss", swap: 4, note: "PINSTRIPE" },
  { f: 362, anchor: "boss", power: 16, note: "finisher" },
  { f: 420, anchor: "boss", note: "walk to the door" },
];
