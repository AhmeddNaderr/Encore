// The city at 11:57 PM. Parallax layers (pre-rendered, seeded) + dynamic flicker, neon, rain, fog,
// searchlights and lightning. Draws in screen space; the renderer handles sub-pixel compensation.

import { hash1, hash2, noise1 } from "../core/math";
import { RNG } from "../core/rng";
import { VIEW_H, VIEW_W } from "../game/constants";
import type { Art } from "./art";
import { maskPx, neonMask } from "./art";
import { drawText, textWidth } from "./font";
import { P, rgba } from "./palette";

interface Win { x: number; y: number; w: number; h: number; c: string; seed: number; mode: 0 | 1 | 2 }
interface Neon { x: number; y: number; text: string; color: string; seed: number; scale: number; vertical: boolean }
interface Blinker { x: number; y: number; seed: number }
interface Layer {
  canvas: HTMLCanvasElement;
  factor: number;
  yFactor: number;
  top: number; // screen y of canvas top when camY = 0
  wins: Win[];
  neons: Neon[];
  blinkers: Blinker[];
}

const SIGN_WORDS = ["LAUNDRY", "DINER", "ARCADE", "VIDEO", "24 HR", "MOTEL", "BAR", "OPEN", "LIQUOR", "PAWN", "KARAOKE", "NOODLES"];
const SIGN_COLORS = [P.pink, P.cyan, P.red, P.yellow, P.pink, P.cyan];

function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export class City {
  layers: Layer[] = [];
  private stars: { x: number; y: number; b: number; s: number; c: string }[] = [];
  private moon: HTMLCanvasElement;
  private sky: HTMLCanvasElement;
  private fog: HTMLCanvasElement;
  private glow = new Map<string, HTMLCanvasElement>();
  private clouds: HTMLCanvasElement;
  private billboard: HTMLCanvasElement | null = null;

  constructor(private levelLen: number, private art: Art, seed = 77) {
    const rng = new RNG(seed);
    this.sky = this.makeSky();
    this.moon = this.makeMoon();
    this.fog = this.makeFog();
    this.clouds = this.makeClouds(rng);
    for (let i = 0; i < 150; i++) {
      const y = Math.pow(rng.next(), 1.6) * 170;
      this.stars.push({ x: rng.range(0, 1400), y, b: rng.range(0.3, 1), s: rng.range(0.5, 3), c: rng.pick(["#ffffff", "#ffd6ec", "#cfe9ff", "#ffffff", "#e9d8ff"]) });
    }
    this.billboard = this.makeBillboard();
    this.layers.push(this.makeSkyline(rng, 0.07, 0.05, "#20133a", "#2a1a48", 110, 40, 95, 230, 0.06, false));
    this.layers.push(this.makeSkyline(rng, 0.17, 0.12, "#1c1034", "#2b1a4c", 150, 55, 140, 242, 0.16, false));
    this.layers.push(this.makeSkyline(rng, 0.36, 0.28, "#170d2b", "#2f1d52", 200, 70, 190, 268, 0.24, true));
    this.layers.push(this.makeNear(rng));
  }

  // ------------------------------------------------------------------ static art
  private makeSky(): HTMLCanvasElement {
    const c = makeCanvas(VIEW_W + 32, VIEW_H + 220);
    const g = c.getContext("2d")!;
    const gr = g.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0.0, "#05020b");
    gr.addColorStop(0.3, "#0b0614");
    gr.addColorStop(0.52, "#170c2a");
    gr.addColorStop(0.68, "#2d1b4e");
    gr.addColorStop(0.8, "#4b2470");
    gr.addColorStop(0.9, "#6b2a6e");
    gr.addColorStop(1.0, "#3a1650");
    g.fillStyle = gr;
    g.fillRect(0, 0, c.width, c.height);
    // ordered dither to break up the gradient into pixel bands
    const id = g.getImageData(0, 0, c.width, c.height);
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        const t = (bayer[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 6;
        id.data[i] = Math.max(0, Math.min(255, id.data[i] + t));
        id.data[i + 1] = Math.max(0, Math.min(255, id.data[i + 1] + t));
        id.data[i + 2] = Math.max(0, Math.min(255, id.data[i + 2] + t));
      }
    g.putImageData(id, 0, 0);
    return c;
  }

  private makeMoon(): HTMLCanvasElement {
    const R = 21, pad = 40;
    const c = makeCanvas(R * 2 + pad * 2, R * 2 + pad * 2);
    const g = c.getContext("2d")!;
    const cx = R + pad, cy = R + pad;
    const halo = g.createRadialGradient(cx, cy, R * 0.8, cx, cy, R + pad);
    halo.addColorStop(0, "rgba(214,170,255,0.32)");
    halo.addColorStop(0.35, "rgba(160,110,230,0.12)");
    halo.addColorStop(1, "rgba(120,60,200,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, c.width, c.height);
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const d = Math.hypot(x, y);
        if (d > R) continue;
        // lit from the upper right, cool shadow lower left, dithered terminator
        const lx = (x + 7) / R, ly = (y - 7) / R;
        let l = 1 - Math.hypot(lx, ly) * 0.55;
        const crater = hash2(Math.floor((x + 40) / 4), Math.floor((y + 40) / 4)) > 0.82 ? -0.18 : 0;
        l += crater + (hash2(x + 99, y + 7) - 0.5) * 0.08;
        const dither = ((x + y) & 1) * 0.06;
        const v = l + dither;
        g.fillStyle = v > 0.82 ? "#fff6ff" : v > 0.66 ? "#f0dcff" : v > 0.5 ? "#d4b8f2" : v > 0.36 ? "#a98bd6" : "#7a5ea8";
        g.fillRect(cx + x, cy + y, 1, 1);
      }
    return c;
  }

  private makeClouds(rng: RNG): HTMLCanvasElement {
    const c = makeCanvas(1600, 120);
    const g = c.getContext("2d")!;
    for (let k = 0; k < 9; k++) {
      const x0 = rng.range(0, 1500), y0 = rng.range(10, 100), len = rng.range(120, 320), th = rng.range(3, 8);
      for (let x = 0; x < len; x++) {
        const t = x / len;
        const h = Math.sin(t * Math.PI) * th * (0.6 + 0.4 * noise1(x * 0.05, k));
        g.fillStyle = "rgba(42,24,72,0.85)";
        g.fillRect(Math.round(x0 + x), Math.round(y0 - h / 2), 1, Math.max(1, Math.round(h)));
        g.fillStyle = "rgba(150,110,210,0.22)";
        g.fillRect(Math.round(x0 + x), Math.round(y0 - h / 2), 1, 1);
      }
    }
    return c;
  }

  private makeFog(): HTMLCanvasElement {
    const c = makeCanvas(260, 90);
    const g = c.getContext("2d")!;
    for (let k = 0; k < 7; k++) {
      const x = 40 + k * 30, y = 45 + Math.sin(k * 1.7) * 10, r = 40 + (k % 3) * 12;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(120,80,180,0.22)");
      gr.addColorStop(1, "rgba(120,80,180,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, c.width, c.height);
    }
    return c;
  }

  glowSprite(color: string, r: number, a = 0.5): HTMLCanvasElement {
    const k = `${color}:${r}:${a}`;
    let c = this.glow.get(k);
    if (!c) {
      c = makeCanvas(r * 2, r * 2);
      const g = c.getContext("2d")!;
      const gr = g.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, rgba(color, a));
      gr.addColorStop(0.4, rgba(color, a * 0.35));
      gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, r * 2, r * 2);
      this.glow.set(k, c);
    }
    return c;
  }

  private makeBillboard(): HTMLCanvasElement {
    // a rooftop billboard: the club's red CRT banner, in pixels
    const w = 104, h = 44;
    const c = makeCanvas(w, h);
    const g = c.getContext("2d")!;
    g.fillStyle = "#0c0612";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ff3b1f";
    g.fillRect(2, 2, w - 4, h - 4);
    for (let y = 2; y < h - 2; y += 2) {
      g.fillStyle = "rgba(120,10,0,0.35)";
      g.fillRect(2, y, w - 4, 1);
    }
    const wm = maskPx(this.art.wordmark, 64, "#1a0508");
    g.drawImage(wm, 6, 6);
    const tg = maskPx(this.art.tagline, 30, "#1a0508");
    g.drawImage(tg, 70, 8);
    const lm = maskPx(this.art.logoMark, 26, "#1a0508");
    g.drawImage(lm, 72, h - lm.height - 5);
    g.fillStyle = "#1a0508";
    g.fillRect(6, h - 9, 56, 2);
    return c;
  }

  private makeSkyline(rng: RNG, factor: number, yFactor: number, col: string, rimCol: string, maxH: number, minH: number, _hRange: number, baseY: number, winDensity: number, withSigns: boolean): Layer {
    const width = VIEW_W + Math.ceil(this.levelLen * factor) + 260;
    const height = maxH + 40;
    const canvas = makeCanvas(width, height);
    const g = canvas.getContext("2d")!;
    const wins: Win[] = [];
    const neons: Neon[] = [];
    const blinkers: Blinker[] = [];
    const top = baseY - height;
    let x = -20;
    const near = factor > 0.3;
    while (x < width) {
      const bw = Math.round(rng.range(near ? 34 : 16, near ? 86 : 52));
      const bh = Math.round(rng.range(minH, maxH));
      const by = height - bh;
      // body
      g.fillStyle = col;
      g.fillRect(x, by, bw, bh);
      // roof variations
      const roofType = rng.int(0, 5);
      if (roofType === 0) {
        g.fillRect(x + Math.round(bw * 0.3), by - 6, Math.round(bw * 0.4), 6);
      } else if (roofType === 1 && bh > maxH * 0.7) {
        // spire with a blinking light
        const sx = x + Math.round(bw / 2);
        g.fillRect(sx - 1, by - 18, 2, 18);
        g.fillRect(sx - 3, by - 6, 6, 6);
        blinkers.push({ x: sx, y: top + by - 18, seed: rng.next() });
      } else if (roofType === 2) {
        g.fillRect(x + 3, by - 3, bw - 6, 3);
        g.fillRect(x + 6, by - 7, Math.round(bw * 0.25), 4);
      } else if (roofType === 3 && near) {
        // water tower silhouette
        const tx = x + rng.int(4, Math.max(5, bw - 18));
        g.fillRect(tx, by - 16, 12, 10);
        g.fillRect(tx + 1, by - 18, 10, 2);
        g.fillRect(tx + 2, by - 6, 1, 6);
        g.fillRect(tx + 9, by - 6, 1, 6);
      }
      // rim light: city glow on the left edges and the roof line
      g.fillStyle = rimCol;
      g.fillRect(x, by, 1, bh);
      g.fillRect(x, by, bw, 1);
      // windows
      const ww = near ? 2 : 1, wh = near ? 2 : 1;
      const gx = near ? 5 : 3, gy = near ? 6 : 4;
      const lit = winDensity * rng.range(0.4, 1.6);
      for (let wy = by + 6; wy < height - 4; wy += gy)
        for (let wx = x + 3; wx < x + bw - 3; wx += gx) {
          const hv = rng.next();
          if (hv < lit) {
            const c = rng.chance(0.08) ? "#7ee8ff" : rng.chance(0.25) ? "#ff9a3d" : rng.chance(0.5) ? P.yellow : "#d9a24a";
            const mode = rng.chance(0.06) ? 2 : rng.chance(0.1) ? 1 : 0;
            if (mode === 0) {
              g.fillStyle = c;
              g.fillRect(wx, wy, ww, wh);
              if (near && rng.chance(0.3)) {
                g.fillStyle = "rgba(255,240,200,0.5)";
                g.fillRect(wx, wy, 1, 1);
              }
            } else wins.push({ x: wx, y: top + wy, w: ww, h: wh, c, seed: rng.next(), mode });
          } else if (near && hv < lit + 0.18) {
            g.fillStyle = "#24163e";
            g.fillRect(wx, wy, ww, wh);
          }
        }
      // fire escape zigzags on near buildings
      if (near && rng.chance(0.35) && bw > 40) {
        g.fillStyle = "#2a1c45";
        const fx = x + rng.int(6, bw - 20);
        for (let fy = by + 14; fy < height - 10; fy += 14) {
          g.fillRect(fx, fy, 14, 1);
          for (let k = 0; k < 14; k += 3) g.fillRect(fx + k, fy - 3, 1, 3);
        }
      }
      // neon signs on the facades
      if (withSigns && rng.chance(0.42) && bh > 70) {
        const text = rng.pick(SIGN_WORDS);
        const vertical = rng.chance(0.3) && text.length <= 6;
        const color = rng.pick(SIGN_COLORS);
        neons.push({ x: x + rng.int(4, Math.max(5, bw - 30)), y: top + by + rng.int(12, Math.max(13, bh - 60)), text, color, seed: rng.next(), scale: 1, vertical });
      }
      x += bw + rng.int(0, near ? 6 : 3);
    }
    // atmospheric haze: far layers sink into the purple glow of the city
    g.globalCompositeOperation = "source-atop";
    const hz = g.createLinearGradient(0, 0, 0, height);
    const amt = near ? 0.22 : factor < 0.1 ? 0.5 : 0.36;
    hz.addColorStop(0, `rgba(70,40,110,${amt * 0.4})`);
    hz.addColorStop(1, `rgba(90,44,120,${amt})`);
    g.fillStyle = hz;
    g.fillRect(0, 0, width, height);
    g.globalCompositeOperation = "source-over";
    return { canvas, factor, yFactor, top, wins, neons, blinkers };
  }

  private makeNear(rng: RNG): Layer {
    // near rooftops: water towers, billboards, poles + wires, steam stacks. Darker, bigger.
    const factor = 0.62, yFactor = 0.5;
    const width = VIEW_W + Math.ceil(this.levelLen * factor) + 300;
    const height = 200;
    const top = 238 - height;
    const canvas = makeCanvas(width, height);
    const g = canvas.getContext("2d")!;
    const wins: Win[] = [];
    const blinkers: Blinker[] = [];
    let x = 0;
    const poles: number[] = [];
    let lastBB = -2000;
    while (x < width) {
      const bw = Math.round(rng.range(50, 130));
      const bh = Math.round(rng.range(34, 92));
      const by = height - bh;
      g.fillStyle = "#1a1030";
      g.fillRect(x, by, bw, bh);
      g.fillStyle = "#241640";
      g.fillRect(x, by, bw, 1);
      g.fillRect(x, by, 1, bh);
      // parapet
      g.fillStyle = "#1d1232";
      g.fillRect(x - 1, by - 2, bw + 2, 2);
      for (let wy = by + 8; wy < height; wy += 9)
        for (let wx = x + 5; wx < x + bw - 6; wx += 8) {
          if (rng.chance(0.18)) {
            const c = rng.chance(0.3) ? "#c9773a" : "#c9a050";
            if (rng.chance(0.15)) wins.push({ x: wx, y: top + wy, w: 2, h: 2, c, seed: rng.next(), mode: 1 });
            else {
              g.fillStyle = c;
              g.fillRect(wx, wy, 2, 2);
            }
          }
        }
      const kind = rng.int(0, 4);
      if (kind === 0) {
        // water tower
        const tx = x + rng.int(6, Math.max(7, bw - 30));
        g.fillStyle = "#0d0718";
        g.fillRect(tx + 3, by - 10, 2, 10);
        g.fillRect(tx + 19, by - 10, 2, 10);
        g.fillRect(tx, by - 32, 24, 22);
        g.beginPath();
        g.moveTo(tx - 1, by - 32);
        g.lineTo(tx + 12, by - 41);
        g.lineTo(tx + 25, by - 32);
        g.fill();
        g.fillStyle = "#2a1a46";
        for (let k = 0; k < 22; k += 4) g.fillRect(tx, by - 32 + k, 24, 1);
        g.fillStyle = "#3a2860";
        g.fillRect(tx, by - 32, 1, 22);
      } else if (kind === 1 && this.billboard && x - lastBB > 900) {
        // the club billboard on a scaffold (rare, so it stays special)
        lastBB = x;
        const bx = x + 6;
        g.fillStyle = "#0d0718";
        g.fillRect(bx + 10, by - 18, 2, 18);
        g.fillRect(bx + 90, by - 18, 2, 18);
        g.fillRect(bx, by - 18, 104, 2);
        g.globalAlpha = 0.62;
        g.drawImage(this.billboard, bx, by - 18 - this.billboard.height);
        g.globalAlpha = 1;
        g.fillStyle = "rgba(20,6,30,0.25)";
        g.fillRect(bx, by - 18 - this.billboard.height, this.billboard.width, this.billboard.height);
        // lamp arms
        g.fillStyle = "#3a2860";
        g.fillRect(bx + 20, by - 64, 1, 4);
        g.fillRect(bx + 80, by - 64, 1, 4);
      } else if (kind === 2) {
        // stack with a red aircraft light
        const sx = x + rng.int(8, Math.max(9, bw - 14));
        g.fillStyle = "#0d0718";
        g.fillRect(sx, by - 26, 7, 26);
        g.fillStyle = "#2a1a46";
        g.fillRect(sx, by - 26, 7, 1);
        blinkers.push({ x: sx + 3, y: top + by - 28, seed: rng.next() });
      }
      if (rng.chance(0.6)) poles.push(x + rng.int(4, bw - 4));
      x += bw + rng.int(8, 40);
    }
    // haze so the near rooftops sit behind the playable ones
    g.globalCompositeOperation = "source-atop";
    const hz = g.createLinearGradient(0, 0, 0, height);
    hz.addColorStop(0, "rgba(80,46,120,0.18)");
    hz.addColorStop(1, "rgba(60,30,96,0.42)");
    g.fillStyle = hz;
    g.fillRect(0, 0, width, height);
    g.globalCompositeOperation = "source-over";
    // power poles with sagging wires
    g.strokeStyle = "#0a0614";
    for (let i = 0; i < poles.length; i++) {
      const px = poles[i];
      g.fillStyle = "#0a0614";
      g.fillRect(px, 10, 2, height - 10);
      g.fillRect(px - 6, 18, 14, 2);
      if (i + 1 < poles.length) {
        const qx = poles[i + 1];
        for (let k = 0; k < 2; k++) {
          const y0 = 19 + k * 0;
          for (let t = 0; t <= 1; t += 1 / Math.max(8, qx - px)) {
            const wx = px + (qx - px) * t, wy = y0 + Math.sin(t * Math.PI) * (10 + k * 4) - 1 + k;
            g.fillRect(Math.round(wx + (k ? 6 : -5)), Math.round(wy), 1, 1);
          }
        }
      }
    }
    return { canvas, factor, yFactor, top, wins, neons: [], blinkers };
  }

  // ------------------------------------------------------------------ per frame
  /** layer scroll helper: returns integer draw offset compensating for the shader's sub-pixel shift */
  private off(cam: number, factor: number, frac: number) {
    return Math.round(frac - cam * factor);
  }

  draw(g: CanvasRenderingContext2D, camX: number, camY: number, fx: number, fy: number, t: number, chaos: number, lightning: number) {
    // sky
    const skyY = Math.round(-150 - camY * 0.04 + fy);
    g.drawImage(this.sky, Math.round(fx) - 16, skyY);
    // stars
    for (const s of this.stars) {
      const x = ((s.x - camX * 0.015) % 1400 + 1400) % 1400 - 400;
      if (x < -2 || x > VIEW_W + 2) continue;
      const tw = 0.55 + 0.45 * Math.sin(t * s.s + s.x);
      const a = s.b * tw;
      if (a < 0.25) continue;
      g.fillStyle = s.c;
      g.globalAlpha = a;
      g.fillRect(Math.round(x + fx), Math.round(s.y - camY * 0.04 + fy), 1, 1);
      if (a > 0.92 && s.b > 0.85) {
        g.globalAlpha = a * 0.4;
        g.fillRect(Math.round(x + fx) - 1, Math.round(s.y - camY * 0.04 + fy), 3, 1);
        g.fillRect(Math.round(x + fx), Math.round(s.y - camY * 0.04 + fy) - 1, 1, 3);
      }
    }
    g.globalAlpha = 1;
    // moon
    g.drawImage(this.moon, Math.round(352 - camX * 0.01 + fx) - 61, Math.round(58 - camY * 0.03 + fy) - 61);
    // clouds drift across the moon
    const cx = this.off(camX, 0.03, fx) - Math.round(t * 2) % 1600;
    g.globalAlpha = 0.9;
    g.drawImage(this.clouds, cx, Math.round(18 - camY * 0.035 + fy));
    g.drawImage(this.clouds, cx + 1600, Math.round(18 - camY * 0.035 + fy));
    g.globalAlpha = 1;
    // lightning: sky flash + bolt
    if (lightning > 0) {
      g.fillStyle = rgba("#b9a6ff", lightning * 0.32);
      g.fillRect(0, 0, VIEW_W + 16, VIEW_H + 16);
      if (lightning > 0.55) this.drawBolt(g, Math.floor(t * 0.37) * 131, fy);
    }
    // searchlights when the city gets wild
    if (chaos >= 1) {
      g.globalCompositeOperation = "lighter";
      for (let k = 0; k < 2; k++) {
        const bx = (k === 0 ? 120 : 380) + Math.sin(t * 0.4 + k) * 40;
        const ang = -Math.PI / 2 + Math.sin(t * (0.55 + k * 0.2) + k * 2) * 0.55;
        const len = 260;
        const ex = bx + Math.cos(ang) * len, ey = 250 + Math.sin(ang) * len;
        const gr = g.createLinearGradient(bx, 250, ex, ey);
        gr.addColorStop(0, rgba(k ? P.pink : P.cyan, 0.16));
        gr.addColorStop(1, rgba(k ? P.pink : P.cyan, 0));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(bx + fx - 2, 250 + fy);
        g.lineTo(ex + Math.cos(ang + Math.PI / 2) * 26 + fx, ey + Math.sin(ang + Math.PI / 2) * 26 + fy);
        g.lineTo(ex - Math.cos(ang + Math.PI / 2) * 26 + fx, ey - Math.sin(ang + Math.PI / 2) * 26 + fy);
        g.lineTo(bx + fx + 2, 250 + fy);
        g.fill();
      }
      g.globalCompositeOperation = "source-over";
    }
    // skyline layers
    for (let i = 0; i < this.layers.length; i++) {
      const L = this.layers[i];
      const ox = this.off(camX, L.factor, fx) - 40;
      const oy = Math.round(L.top - camY * L.yFactor + fy);
      g.drawImage(L.canvas, ox, oy);
      if (lightning > 0.3 && i < 2) {
        g.globalAlpha = (lightning - 0.3) * 0.25;
        g.fillStyle = "#d8ccff";
        g.fillRect(0, oy, VIEW_W + 16, L.canvas.height);
        g.globalAlpha = 1;
      }
      // flickering windows
      for (const w of L.wins) {
        const sx = ox + w.x, sy = oy - L.top + w.y;
        if (sx < -4 || sx > VIEW_W + 20) continue;
        const on = w.mode === 1 ? noise1(t * 0.7, w.seed * 100) > 0.45 : noise1(t * 9, w.seed * 100) > 0.35 || noise1(t * 0.5, w.seed * 50) > 0.6;
        if (!on) continue;
        g.fillStyle = w.c;
        g.fillRect(sx, sy, w.w, w.h);
      }
      for (const b of L.blinkers) {
        const sx = ox + b.x, sy = oy - L.top + b.y;
        if (sx < -4 || sx > VIEW_W + 20) continue;
        const ph = (t * 0.9 + b.seed * 3) % 1.6;
        if (ph < 0.18) {
          g.drawImage(this.glowSprite(P.red, 6, 0.6), sx - 6, sy - 6);
          g.fillStyle = "#ff5a4a";
          g.fillRect(sx, sy, 1, 1);
        }
      }
      for (const n of L.neons) this.drawNeon(g, n, ox, oy - L.top, t, chaos);
      // fog band between layers
      if (i === 1 || i === 2) {
        const fxo = this.off(camX, L.factor * 1.1, fx) + Math.round(t * (6 + i * 3));
        g.globalAlpha = i === 1 ? 0.32 : 0.22;
        for (let k = -1; k < 4; k++) g.drawImage(this.fog, ((fxo + k * 230) % 920 + 920) % 920 - 260, Math.round(oy + L.canvas.height - 70));
        g.globalAlpha = 1;
      }
    }
  }

  private drawBolt(g: CanvasRenderingContext2D, seed: number, fy: number) {
    let x = 60 + hash1(seed) * 360, y = 0;
    g.fillStyle = "#f1eaff";
    for (let k = 0; k < 40 && y < 170; k++) {
      const nx = x + (hash1(seed + k * 7) - 0.5) * 14, ny = y + 4 + hash1(seed + k * 13) * 6;
      const steps = Math.ceil(Math.max(Math.abs(nx - x), ny - y));
      for (let s = 0; s <= steps; s++) g.fillRect(Math.round(x + ((nx - x) * s) / steps), Math.round(y + ((ny - y) * s) / steps + fy), 1, 1);
      x = nx;
      y = ny;
    }
  }

  private drawNeon(g: CanvasRenderingContext2D, n: Neon, ox: number, oy: number, t: number, chaos: number) {
    const sx = ox + n.x, sy = oy + n.y;
    if (sx < -80 || sx > VIEW_W + 40) return;
    // flicker: mostly on, with buzzing drop-outs; more broken when chaos rises
    const f = noise1(t * (6 + chaos * 4), n.seed * 300);
    const off = f < 0.12 + chaos * 0.06 || (noise1(t * 0.3, n.seed * 50) > 0.92 && f < 0.6);
    const dim = off ? 0.18 : 1;
    const w = n.vertical ? 9 : textWidth(n.text) + 6;
    const h = n.vertical ? n.text.length * 8 + 4 : 12;
    // wall light spill
    if (!off) g.drawImage(this.glowSprite(n.color, 28, 0.22), Math.round(sx + w / 2 - 28), Math.round(sy + h / 2 - 28));
    // backing box
    g.fillStyle = "#0d0716";
    g.fillRect(sx, sy, w, h);
    g.fillStyle = off ? "#24163e" : rgba(n.color, 0.75);
    g.fillRect(sx, sy, w, 1);
    g.fillRect(sx, sy + h - 1, w, 1);
    g.fillRect(sx, sy, 1, h);
    g.fillRect(sx + w - 1, sy, 1, h);
    g.globalAlpha = dim;
    if (n.vertical) {
      for (let i = 0; i < n.text.length; i++) drawText(g, n.text[i], sx + 1, sy + 2 + i * 8, n.color);
    } else {
      // one letter buzzes independently
      const bad = Math.floor(n.seed * n.text.length);
      for (let i = 0; i < n.text.length; i++) {
        if (i === bad && noise1(t * 14, n.seed * 99) < 0.3) continue;
        drawText(g, n.text[i], sx + 3 + i * 7, sy + 2, n.color);
      }
    }
    g.globalAlpha = 1;
  }

  /** rain, drawn over everything in the world layer */
  drawRain(g: CanvasRenderingContext2D, camX: number, camY: number, fx: number, fy: number, t: number, heavy: number) {
    const W = VIEW_W + 40, H = VIEW_H + 40;
    const layers = [
      { n: 150, len: 2, speed: 260, par: 0.4, col: "rgba(110,90,170,0.45)" },
      { n: 110, len: 4, speed: 380, par: 0.8, col: "rgba(150,135,215,0.5)" },
      { n: 46 + Math.round(heavy * 30), len: 8, speed: 520, par: 1.2, col: "rgba(205,195,255,0.55)" },
    ];
    for (let li = 0; li < layers.length; li++) {
      const L = layers[li];
      g.fillStyle = L.col;
      for (let i = 0; i < L.n; i++) {
        const sx = hash1(i * 31 + li * 977) * W, sy = hash1(i * 17 + li * 541) * H;
        let x = (sx - camX * L.par - t * L.speed * 0.28) % W;
        let y = (sy - camY * L.par + t * L.speed) % H;
        if (x < 0) x += W;
        if (y < 0) y += H;
        x = Math.round(x - 20 + fx);
        y = Math.round(y - 20 + fy);
        for (let k = 0; k < L.len; k++) g.fillRect(x - Math.round(k * 0.28), y + k, 1, 1);
      }
    }
  }

  /** low fog hugging the alleys between buildings */
  drawGroundFog(g: CanvasRenderingContext2D, camX: number, camY: number, fx: number, fy: number, t: number) {
    const y0 = Math.round(236 - camY + fy);
    const gr = g.createLinearGradient(0, y0, 0, y0 + 70);
    gr.addColorStop(0, "rgba(45,27,78,0)");
    gr.addColorStop(0.5, "rgba(60,32,100,0.35)");
    gr.addColorStop(1, "rgba(30,14,54,0.75)");
    g.fillStyle = gr;
    g.fillRect(0, y0, VIEW_W + 16, 80);
    g.globalAlpha = 0.35;
    const o = this.off(camX, 1.0, fx) + Math.round(t * 10);
    for (let k = -1; k < 4; k++) g.drawImage(this.fog, ((o + k * 240) % 960 + 960) % 960 - 260, y0 + 10);
    g.globalAlpha = 1;
  }

  /** foreground: dark poles + sagging wires that sweep past in front of the action */
  drawForeground(g: CanvasRenderingContext2D, camX: number, camY: number, fx: number, fy: number, t: number) {
    const f = 1.32, spacing = 520;
    const sx = camX * f;
    const first = Math.floor((sx - 60) / spacing);
    for (let k = first; k <= first + 2; k++) {
      const wx = k * spacing + hash1(k * 7) * 140;
      const x = Math.round(wx - sx + fx);
      if (hash1(k * 3) < 0.35) continue;
      const top = Math.round(-30 - camY * 1.1 + fy + hash1(k) * 30);
      // pole
      g.fillStyle = "#05020a";
      g.fillRect(x, top, 5, VIEW_H + 60);
      g.fillRect(x - 12, top + 22, 29, 3);
      g.fillStyle = "rgba(255,63,164,0.35)";
      g.fillRect(x, top, 1, VIEW_H + 60);
      // wires to the next pole
      const nx = Math.round((k + 1) * spacing + hash1((k + 1) * 7) * 140 - sx + fx);
      g.fillStyle = "#05020a";
      for (let w = 0; w < 2; w++) {
        const y0 = top + 23 + w * 2;
        const sag = 26 + w * 8 + Math.sin(t * 1.3 + k) * 1.5;
        const x0 = x - 10 + w * 24, x1 = nx - 10 + w * 24;
        for (let xx = Math.max(-10, x0); xx < Math.min(VIEW_W + 20, x1); xx++) {
          const tt = (xx - x0) / Math.max(1, x1 - x0);
          g.fillRect(xx, Math.round(y0 + Math.sin(tt * Math.PI) * sag), 1, 1);
        }
      }
    }
  }

  neonMaskFor(img: HTMLImageElement, w: number, c: string) {
    return neonMask(img, w, c);
  }
}
