// Smooth-follow camera with lookahead, trauma-based shake, spring zoom-punches and arena locks.

import { clamp, damp, noise1 } from "../core/math";
import { VIEW_H, VIEW_W } from "./constants";

export class Camera {
  x = 0;
  y = 0;
  look = 0;
  trauma = 0;
  shakeX = 0;
  shakeY = 0;
  rot = 0;
  zoom = 1;
  private zv = 0;
  private zo = 0;
  focusX = VIEW_W / 2;
  focusY = VIEW_H / 2;
  lockX: number | null = null;
  minX = -200;
  maxX = 1e9;
  minY = -150;
  maxY = 10;
  private t = 0;

  snap(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  addTrauma(a: number) {
    this.trauma = Math.min(1, this.trauma + a);
  }

  /** Kick the zoom spring. Positive = punch in. */
  punch(a: number) {
    this.zv += a * 9;
  }

  follow(dt: number, px: number, py: number, vx: number, facing: number, grounded: boolean) {
    // lookahead leans toward where the player is heading
    const lookTarget = clamp(facing * 54 + vx * 0.22, -80, 96);
    this.look += (lookTarget - this.look) * damp(2.6, dt);
    let tx = px - VIEW_W * 0.42 + this.look;
    // vertical: keep the player in the lower-middle, only chase when needed
    let ty = py - VIEW_H * 0.66;
    if (this.lockX !== null) tx = this.lockX;
    tx = clamp(tx, this.minX, this.maxX);
    ty = clamp(ty, this.minY, this.maxY);
    this.x += (tx - this.x) * damp(this.lockX !== null ? 3.5 : 7.5, dt);
    const vy = grounded ? 5 : 3.2;
    this.y += (ty - this.y) * damp(vy, dt);
  }

  /** Real-time effects (shake, zoom) keep running during hit-stop and slow-mo. */
  updateFx(rdt: number) {
    this.t += rdt;
    const s = this.trauma * this.trauma;
    this.shakeX = (noise1(this.t * 38, 1) * 2 - 1) * 7 * s;
    this.shakeY = (noise1(this.t * 38, 7) * 2 - 1) * 6 * s;
    this.rot = (noise1(this.t * 22, 13) * 2 - 1) * 0.012 * s;
    this.trauma = Math.max(0, this.trauma - rdt * 1.55);
    // damped spring for zoom
    const k = 160, c = 15;
    const a = -k * this.zo - c * this.zv;
    this.zv += a * rdt;
    this.zo += this.zv * rdt;
    this.zoom = 1 + clamp(this.zo, -0.12, 0.25);
  }
}
