// Enemies, coins, falling neon signs and laser gates.

import { Rect } from "../core/math";

export type EnemyKind = "drone" | "bouncer";

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number; // center x
  y: number; // center y (drone) / feet y (bouncer)
  homeX: number;
  homeY: number;
  range: number;
  speed: number;
  phase: number;
  dir: number;
  vx: number;
  vy: number;
  t: number;
  alive: boolean;
  /** frames of white hit-flash left before the enemy bursts */
  dying: number;
  stun: number;
  spin: number;
  armored: boolean;
  alert: number;
}

export function enemyBox(e: Enemy): Rect {
  if (e.kind === "drone") return { x: e.x - 8, y: e.y - 6, w: 16, h: 12 };
  return { x: e.x - 8, y: e.y - 24, w: 16, h: 24 };
}

export interface Coin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  state: 0 | 1 | 2; // idle, magnet, collected
  delay: number; // seconds before magnet can grab (jackpot coins)
  physics: boolean;
  trail: number;
}

export interface Sign {
  x: number; // center
  y: number; // top
  w: number;
  h: number;
  text: string;
  color: string;
  trigger: number;
  slowmo: boolean;
  state: 0 | 1 | 2 | 3; // hanging, shaking, falling, wrecked
  t: number;
  vy: number;
  rot: number;
  floorY: number;
  nearMissChecked: boolean;
  flicker: number;
}

export function signBox(s: Sign): Rect {
  return { x: s.x - s.w / 2, y: s.y, w: s.w, h: s.h };
}

export interface Shockwave {
  x: number;
  y: number;
  t: number;
  life: number;
  r0: number;
  r1: number;
  color: string;
  thick: number;
}

export interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  t: number;
  life: number;
  big: boolean;
}

export interface Afterimage {
  x: number;
  y: number;
  facing: number;
  frame: string;
  outfit: number;
  t: number;
  life: number;
  color: string;
  sx: number;
  sy: number;
}

export interface Projectile {
  kind: "coin" | "spark";
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  r: number;
  bounced: number;
  alive: boolean;
  nearMiss: boolean;
}
