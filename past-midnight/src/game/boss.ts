// THE HOUSE: a giant red arcade cabinet with a face screen. It guards the arcade door.
// Patterns: coin barrage (arcing hot tokens) and laser sweep (a curtain with a jump gap; MASK phases it).

import { Rect } from "../core/math";

export type BossState = "dormant" | "boot" | "idle" | "barrage" | "sweep" | "stunned" | "dying" | "dead";

export const BOSS_W = 108;
export const BOSS_H = 156;

export class Boss {
  state: BossState = "dormant";
  t = 0; // time in state
  total = 0;
  hp = 8;
  maxHp = 8;
  /** display hp that lags behind for the health bar's white chunk */
  hpShown = 8;
  hpLag = 8;
  iframes = 0;
  hitFlash = 0;
  stun = 0;
  pattern = 0;
  fired = 0;
  /** laser curtain */
  beamX = 0;
  beamOn = false;
  beamGapY = 0;
  beamWarn = 0;
  face: "off" | "boot" | "smug" | "angry" | "charge" | "hurt" | "dizzy" | "tilt" = "off";
  shake = 0;
  deathT = 0;
  exploded = false;
  barX: number;
  floor: number;
  insertBlink = 0;
  lastHitBy = "";
  // gentle idle sway (visual only, still deterministic)
  sway = 0;

  constructor(public x: number, floor: number) {
    this.barX = x;
    this.floor = floor;
  }

  get top() {
    return this.floor - BOSS_H;
  }
  box(): Rect {
    return { x: this.x + 6, y: this.top + 4, w: BOSS_W - 12, h: BOSS_H - 4 };
  }
  faceCenter() {
    return { x: this.x + BOSS_W / 2, y: this.top + 58 };
  }
  coinMouth() {
    return { x: this.x + 30, y: this.floor - 34 };
  }
  get alive() {
    return this.state !== "dying" && this.state !== "dead";
  }
  get fighting() {
    return this.state !== "dormant" && this.alive;
  }

  setState(s: BossState) {
    this.state = s;
    this.t = 0;
    this.fired = 0;
  }
}
