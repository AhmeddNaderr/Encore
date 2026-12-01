// Pooled particles. Lots of them, but each kind has a clear silhouette so the screen stays readable.

import { RNG } from "../core/rng";

export const enum PK {
  Dust = 0,
  Spark = 1,
  Debris = 2,
  Confetti = 3,
  Splash = 4,
  Steam = 5,
  Glow = 6,
  Shard = 7,
  Smoke = 8,
  Ember = 9,
  Line = 10,
}

export interface Particle {
  k: PK;
  x: number; y: number;
  vx: number; vy: number;
  t: number; life: number;
  size: number;
  color: string;
  color2: string;
  grav: number;
  drag: number;
  bounce: number;
  spin: number;
  add: boolean;
  seed: number;
}

export interface SolidQuery {
  (x: number, y: number): boolean;
}

export class Particles {
  list: Particle[] = [];
  max = 2400;
  constructor(private rng: RNG) {}

  spawn(p: Partial<Particle> & { k: PK; x: number; y: number }): Particle | null {
    if (this.list.length >= this.max) return null;
    const q: Particle = {
      vx: 0, vy: 0, t: 0, life: 0.6, size: 1, color: "#ffffff", color2: "#ffffff",
      grav: 0, drag: 0, bounce: 0, spin: 0, add: false, seed: this.rng.next(),
      ...p,
    } as Particle;
    this.list.push(q);
    return q;
  }

  burst(n: number, base: Partial<Particle> & { k: PK; x: number; y: number }, speed: [number, number], angle: [number, number] = [0, Math.PI * 2], life: [number, number] = [0.3, 0.7]) {
    const r = this.rng;
    for (let i = 0; i < n; i++) {
      const a = r.range(angle[0], angle[1]);
      const s = r.range(speed[0], speed[1]);
      this.spawn({ ...base, vx: Math.cos(a) * s + (base.vx ?? 0), vy: Math.sin(a) * s + (base.vy ?? 0), life: r.range(life[0], life[1]) });
    }
  }

  update(dt: number, solid: SolidQuery) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i];
      p.t += dt;
      if (p.t >= p.life) {
        L[i] = L[L.length - 1];
        L.pop();
        continue;
      }
      p.vy += p.grav * dt;
      if (p.drag) {
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d;
        p.vy *= d;
      }
      if (p.k === PK.Confetti) {
        // flutter: sideways sway that slows the fall
        p.vx += Math.sin((p.t + p.seed * 10) * 9) * 160 * dt;
        if (p.vy > 60) p.vy = 60;
      }
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      if (p.bounce > 0 && p.vy > 0 && solid(nx, ny)) {
        p.vy = -p.vy * p.bounce;
        p.vx *= 0.6;
        if (Math.abs(p.vy) < 25) {
          p.vy = 0;
          p.grav = 0;
          p.vx *= 0.3;
        }
      } else {
        p.y = ny;
      }
      p.x = nx;
    }
  }

  clear() {
    this.list.length = 0;
  }
}
