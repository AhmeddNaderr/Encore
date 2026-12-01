// Gameplay layer: rooftops, props, hazards, enemies, the boss, the arcade, the fennec, particles.

import { clamp, ease, hash1, hash2, noise1 } from "../core/math";
import { RNG } from "../core/rng";
import { MARGIN, OUTFITS, VIEW_H, VIEW_W } from "../game/constants";
import { BOSS_H, BOSS_W } from "../game/boss";
import type { World } from "../game/world";
import type { Building, Prop } from "../game/level";
import { PK } from "../game/particles";
import type { Art } from "./art";
import { maskPx, neonMask } from "./art";
import type { City } from "./background";
import { drawNeonText, drawText, textWidth } from "./font";
import { P, rgba } from "./palette";
import {
  bouncerFrame, coinFrame, droneFrame, fennecFrame, fennecSilhouette, hotCoinFrame, SPR_H, SPR_OX, SPR_OY, SPR_W,
} from "./sprites";

const STYLES = [
  { wall: "#1b1030", wall2: "#22143b", brick: "#160d28", win: P.yellow, trim: "#3a2860" },
  { wall: "#1a1232", wall2: "#20173e", brick: "#140e29", win: "#ff9a3d", trim: "#382a62" },
  { wall: "#16122c", wall2: "#1d1838", brick: "#110d24", win: "#7ee8ff", trim: "#2f2a58" },
  { wall: "#1d0f2c", wall2: "#261538", brick: "#170b24", win: P.yellow, trim: "#46265e" },
  { wall: "#181030", wall2: "#20163d", brick: "#130c27", win: "#ffb36b", trim: "#36285e" },
  { wall: "#1a1030", wall2: "#22163e", brick: "#150c28", win: P.yellow, trim: "#3c2864" },
  { wall: "#1c1130", wall2: "#24173f", brick: "#160d28", win: "#ff9a3d", trim: "#3d2a62" },
  { wall: "#171030", wall2: "#1f163e", brick: "#120c27", win: "#7ee8ff", trim: "#33285e" },
  { wall: "#1e1028", wall2: "#281436", brick: "#180b22", win: P.yellow, trim: "#4a2458" },
];

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

export class SceneRenderer {
  private bCache = new Map<Building, HTMLCanvasElement>();
  private propCache = new Map<string, HTMLCanvasElement>();
  private cabinet: HTMLCanvasElement;
  private arcade: HTMLCanvasElement | null = null;
  private scratch = canvas(160, 64);
  private soft = new Map<string, HTMLCanvasElement>();

  constructor(private W: World, private art: Art, private city: City) {
    this.cabinet = this.makeCabinet();
  }

  // ------------------------------------------------------------------ static art builders
  private building(b: Building): HTMLCanvasElement {
    let c = this.bCache.get(b);
    if (c) return c;
    const st = STYLES[b.style % STYLES.length];
    const h = Math.max(40, 340 - b.top);
    c = canvas(b.w, h);
    const g = c.getContext("2d")!;
    const rng = new RNG(b.seed);
    // facade
    g.fillStyle = st.wall;
    g.fillRect(0, 0, b.w, h);
    // brick / panel texture
    g.fillStyle = st.brick;
    for (let y = 10; y < h; y += 4) {
      const off = (y / 4) % 2 ? 0 : 4;
      for (let x = off; x < b.w; x += 8) if (hash2(x + b.seed, y) > 0.45) g.fillRect(x, y, 6, 1);
    }
    // vertical light gradient: city glow from below + neon from above
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "rgba(255,63,164,0.10)");
    gr.addColorStop(0.25, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(5,2,10,0.55)");
    g.fillStyle = gr;
    g.fillRect(0, 0, b.w, h);
    // window rows
    const rows = rng.int(2, 4);
    const wy0 = 18;
    for (let r = 0; r < 12; r++) {
      const y = wy0 + r * 22;
      if (y > h - 10) break;
      for (let x = 6; x < b.w - 10; x += rng.chance(0.5) ? 14 : 18) {
        const lit = rng.chance(0.3);
        g.fillStyle = "#0b0614";
        g.fillRect(x, y, 8, 11);
        g.fillStyle = st.trim;
        g.fillRect(x - 1, y + 11, 10, 1);
        if (lit) {
          g.fillStyle = st.win;
          g.fillRect(x + 1, y + 1, 6, 9);
          g.fillStyle = "rgba(255,255,240,0.35)";
          g.fillRect(x + 1, y + 1, 2, 9);
          // blinds
          g.fillStyle = "rgba(10,4,20,0.35)";
          for (let k = 2; k < 9; k += 3) g.fillRect(x + 1, y + 1 + k, 6, 1);
        } else {
          g.fillStyle = "#1a1030";
          g.fillRect(x + 1, y + 1, 6, 9);
          g.fillStyle = "rgba(126,232,255,0.07)";
          g.fillRect(x + 1, y + 1, 1, 9);
        }
      }
      if (r > rows + 3) break;
    }
    // drainpipe
    if (b.w > 120) {
      const px = rng.int(10, b.w - 12);
      g.fillStyle = "#2a1d44";
      g.fillRect(px, 8, 2, h);
      g.fillStyle = "#3d2a62";
      g.fillRect(px, 8, 1, h);
    }
    // vertical neon strip on some buildings
    if (rng.chance(0.45) && b.w > 160) {
      const nx = rng.int(20, b.w - 20);
      g.fillStyle = rng.chance(0.5) ? "rgba(255,63,164,0.85)" : "rgba(63,240,255,0.85)";
      g.fillRect(nx, 12, 1, Math.min(h - 20, 90));
    }
    // darken the facade so the walkable roof line pops against the city
    g.fillStyle = "rgba(4,2,10,0.45)";
    g.fillRect(0, 10, b.w, h);
    // roof band (the walkable top seen slightly from above) + parapet
    g.fillStyle = "#2c1b44";
    g.fillRect(0, 0, b.w, 6);
    g.fillStyle = "#3d2a5e";
    for (let x = 0; x < b.w; x++) if (hash2(x, b.seed) > 0.7) g.fillRect(x, 2 + Math.floor(hash1(x + b.seed) * 3), 1, 1);
    // wet sheen streaks catching the neon
    for (let x = 0; x < b.w; x += 1) if (hash2(x * 3, b.seed) > 0.93) {
      g.fillStyle = hash1(x + b.seed) > 0.5 ? "rgba(255,63,164,0.45)" : "rgba(63,240,255,0.35)";
      g.fillRect(x, 3, Math.ceil(hash1(x) * 5) + 1, 1);
    }
    g.fillStyle = "#c2b0f2";
    g.fillRect(0, 0, b.w, 1);
    g.fillStyle = "#7c66b8";
    g.fillRect(0, 1, b.w, 1);
    g.fillStyle = "#0e0618";
    g.fillRect(0, 6, b.w, 1);
    g.fillStyle = "#3a2462";
    g.fillRect(0, 7, b.w, 3);
    g.fillStyle = "#6a4aa0";
    g.fillRect(0, 7, b.w, 1);
    g.fillStyle = "#08040f";
    g.fillRect(0, 10, b.w, 1);
    // side rims: neon pink spill on the left edge, deep shadow right
    g.fillStyle = "rgba(255,63,164,0.55)";
    g.fillRect(0, 0, 1, h);
    g.fillStyle = "#08040f";
    g.fillRect(b.w - 1, 0, 1, h);
    this.bCache.set(b, c);
    return c;
  }

  private prop(p: Prop): HTMLCanvasElement {
    const k = `${p.kind}:${p.seed % 3}`;
    let c = this.propCache.get(k);
    if (c) return c;
    const metal = "#4a3d66", metalD = "#2b2244", metalL = "#7d6f9e", dark = "#140c22";
    switch (p.kind) {
      case "ac": {
        c = canvas(18, 12);
        const g = c.getContext("2d")!;
        g.fillStyle = metalD; g.fillRect(0, 2, 18, 10);
        g.fillStyle = metal; g.fillRect(1, 2, 16, 8);
        g.fillStyle = metalL; g.fillRect(1, 2, 16, 1);
        g.fillStyle = dark; g.fillRect(3, 4, 7, 5);
        g.fillStyle = metalD; for (let i = 3; i < 10; i += 2) g.fillRect(i, 4, 1, 5);
        g.fillStyle = metalL; g.fillRect(12, 4, 3, 1); g.fillRect(12, 6, 3, 1);
        g.fillStyle = dark; g.fillRect(2, 10, 2, 2); g.fillRect(14, 10, 2, 2);
        break;
      }
      case "antenna": {
        c = canvas(13, 40);
        const g = c.getContext("2d")!;
        g.fillStyle = metalD; g.fillRect(6, 4, 1, 36);
        g.fillStyle = metal; g.fillRect(2, 10, 9, 1); g.fillRect(3, 16, 7, 1); g.fillRect(4, 22, 5, 1);
        g.fillStyle = metalD; g.fillRect(4, 36, 5, 4);
        break;
      }
      case "dish": {
        c = canvas(16, 16);
        const g = c.getContext("2d")!;
        g.fillStyle = metalL; g.beginPath(); g.ellipse(8, 7, 7, 5, -0.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = metal; g.beginPath(); g.ellipse(8.5, 7.5, 5, 3.5, -0.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = metalD; g.fillRect(7, 10, 2, 6); g.fillRect(4, 15, 8, 1);
        break;
      }
      case "vent": {
        c = canvas(10, 16);
        const g = c.getContext("2d")!;
        g.fillStyle = metalD; g.fillRect(2, 3, 6, 13);
        g.fillStyle = metal; g.fillRect(2, 3, 2, 13);
        g.fillStyle = metalL; g.fillRect(0, 0, 10, 3);
        g.fillStyle = dark; g.fillRect(1, 1, 8, 1);
        break;
      }
      case "tank": {
        c = canvas(22, 30);
        const g = c.getContext("2d")!;
        g.fillStyle = dark; g.fillRect(3, 20, 2, 10); g.fillRect(17, 20, 2, 10);
        g.fillStyle = "#3a2440"; g.fillRect(1, 6, 20, 15);
        g.fillStyle = "#5a3a5e"; g.fillRect(1, 6, 3, 15);
        g.fillStyle = "#2a1830"; for (let y = 8; y < 21; y += 4) g.fillRect(1, y, 20, 1);
        g.fillStyle = "#4a2e50"; g.beginPath(); g.moveTo(0, 6); g.lineTo(11, 0); g.lineTo(22, 6); g.fill();
        break;
      }
      case "skylight": {
        c = canvas(24, 10);
        const g = c.getContext("2d")!;
        g.fillStyle = metalD; g.fillRect(0, 8, 24, 2);
        g.fillStyle = "rgba(126,232,255,0.55)"; g.beginPath(); g.moveTo(1, 8); g.lineTo(12, 1); g.lineTo(23, 8); g.fill();
        g.fillStyle = "rgba(255,204,102,0.8)"; g.fillRect(8, 5, 8, 3);
        g.fillStyle = metalL; g.fillRect(11, 1, 2, 8);
        break;
      }
      case "rail": {
        c = canvas(40, 9);
        const g = c.getContext("2d")!;
        g.fillStyle = metal; g.fillRect(0, 0, 40, 1);
        g.fillStyle = metalD; for (let x = 0; x < 40; x += 6) g.fillRect(x, 0, 1, 9);
        g.fillRect(0, 4, 40, 1);
        break;
      }
      case "chimney": {
        c = canvas(12, 22);
        const g = c.getContext("2d")!;
        g.fillStyle = "#3a1c2a"; g.fillRect(1, 3, 10, 19);
        g.fillStyle = "#2a1220"; for (let y = 5; y < 22; y += 3) g.fillRect(1, y, 10, 1);
        g.fillStyle = "#5a2a3a"; g.fillRect(0, 0, 12, 3);
        break;
      }
      case "crate": {
        c = canvas(14, 12);
        const g = c.getContext("2d")!;
        g.fillStyle = "#4a2e24"; g.fillRect(0, 0, 14, 12);
        g.fillStyle = "#6a4232"; g.fillRect(0, 0, 14, 1); g.fillRect(0, 0, 1, 12);
        g.fillStyle = "#2a1610"; g.fillRect(1, 5, 12, 1); g.fillRect(6, 1, 1, 10);
        break;
      }
      default: {
        c = canvas(8, 8);
      }
    }
    this.propCache.set(k, c);
    return c;
  }

  private makeCabinet(): HTMLCanvasElement {
    // THE HOUSE: a giant red arcade cabinet, front view
    const w = BOSS_W, h = BOSS_H;
    const c = canvas(w, h);
    const g = c.getContext("2d")!;
    const red = "#c4161c", redD = "#6e0a14", redL = "#ff3b1f", blk = "#120a1c";
    // side panels (slight perspective lip)
    g.fillStyle = redD; g.fillRect(0, 18, w, h - 18);
    g.fillStyle = red; g.fillRect(4, 18, w - 8, h - 18);
    g.fillStyle = redL; g.fillRect(4, 18, 1, h - 18); g.fillRect(w - 5, 18, 1, h - 18);
    // marquee box
    g.fillStyle = redD; g.fillRect(2, 0, w - 4, 22);
    g.fillStyle = "#1a0610"; g.fillRect(6, 3, w - 12, 15);
    // screen bezel
    g.fillStyle = blk; g.fillRect(10, 26, w - 20, 62);
    g.fillStyle = "#2a1838"; g.fillRect(10, 26, w - 20, 1);
    // control panel
    g.fillStyle = redD; g.fillRect(4, 90, w - 8, 18);
    g.fillStyle = "#1c0e24"; g.fillRect(8, 92, w - 16, 12);
    g.fillStyle = redL; g.fillRect(4, 90, w - 8, 1);
    // coin door
    g.fillStyle = blk; g.fillRect(22, 112, w - 44, 32);
    g.fillStyle = "#2a1838"; g.fillRect(22, 112, w - 44, 1);
    g.fillStyle = "#3a2448"; g.fillRect(34, 120, 8, 12); g.fillRect(w - 42, 120, 8, 12);
    g.fillStyle = "#0a0410"; g.fillRect(37, 122, 2, 8); g.fillRect(w - 39, 122, 2, 8);
    // coin return mouth
    g.fillStyle = "#05020a"; g.fillRect(24, 136, 14, 6);
    // kick plate
    g.fillStyle = blk; g.fillRect(4, h - 10, w - 8, 10);
    g.fillStyle = redL; g.fillRect(4, h - 10, w - 8, 1);
    // side art: the club's fennec mark
    const lm = maskPx(this.art.logoMark, 22, "#8a0e18");
    g.drawImage(lm, 6, 112);
    g.drawImage(lm, w - 6 - lm.width, 112);
    return c;
  }

  private makeArcade(): HTMLCanvasElement {
    const A = this.W.level.arena;
    const w = A.arcadeW, h = A.floor - A.arcadeTop;
    const c = canvas(w, h);
    const g = c.getContext("2d")!;
    // brick facade
    g.fillStyle = "#24122c";
    g.fillRect(0, 0, w, h);
    for (let y = 2; y < h; y += 4) {
      const off = (y / 4) % 2 ? 0 : 5;
      g.fillStyle = "#1a0c22";
      for (let x = off; x < w; x += 10) g.fillRect(x, y, 9, 1);
    }
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "rgba(255,42,42,0.10)");
    gr.addColorStop(0.6, "rgba(255,63,164,0.06)");
    gr.addColorStop(1, "rgba(0,0,0,0.35)");
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    // upper windows
    for (let x = 140; x < w - 20; x += 26) {
      g.fillStyle = "#0b0614"; g.fillRect(x, 14, 12, 16);
      g.fillStyle = hash1(x) > 0.5 ? "#ff6a5a" : "#ffcc66"; g.fillRect(x + 1, 15, 10, 14);
      g.fillStyle = "rgba(20,6,30,0.45)"; for (let k = 2; k < 14; k += 3) g.fillRect(x + 1, 15 + k, 10, 1);
    }
    // cornice
    g.fillStyle = "#3a1c44"; g.fillRect(0, 0, w, 4);
    g.fillStyle = "#5a2a66"; g.fillRect(0, 0, w, 1);
    // awning over the door
    const dx = A.doorX - A.arcadeX;
    for (let x = dx - 26; x < dx + 26; x += 4) {
      g.fillStyle = ((x - dx) / 4) % 2 ? "#ff2a2a" : "#ffe0e0";
      g.fillRect(x, h - 58, 4, 7);
    }
    g.fillStyle = "#6e0a14"; g.fillRect(dx - 26, h - 51, 52, 2);
    // door frame
    g.fillStyle = "#0c0614"; g.fillRect(dx - 16, h - 46, 32, 46);
    g.fillStyle = "#3a1c44"; g.fillRect(dx - 17, h - 47, 34, 1);
    // side posters: the outfits, as pixel portraits in frames
    for (let i = 0; i < 2; i++) {
      const px = dx + (i === 0 ? -64 : 34), py = h - 52;
      g.fillStyle = "#0c0614"; g.fillRect(px - 2, py - 2, 30, 36);
      g.fillStyle = i === 0 ? "#ff3fa4" : "#3ff0ff"; g.fillRect(px - 2, py - 2, 30, 1); g.fillRect(px - 2, py + 33, 30, 1);
      const src = this.art.portraitsBig[i === 0 ? 3 : 4];
      g.drawImage(src, 0, 4, 44, 36, px, py, 26, 22);
      drawText(g, i === 0 ? "VIP" : "24/7", px + 13, py + 24, "#ffcc66", { align: "center" });
    }
    return c;
  }

  private softDot(color: string, r: number): HTMLCanvasElement {
    const k = `${color}:${r}`;
    let c = this.soft.get(k);
    if (!c) {
      c = canvas(r * 2, r * 2);
      const g = c.getContext("2d")!;
      const gr = g.createRadialGradient(r, r, 0, r, r, r);
      gr.addColorStop(0, rgba(color, 0.9));
      gr.addColorStop(0.6, rgba(color, 0.45));
      gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, r * 2, r * 2);
      this.soft.set(k, c);
    }
    return c;
  }

  // ------------------------------------------------------------------ frame
  draw(g: CanvasRenderingContext2D, camIX: number, camIY: number, t: number) {
    const W = this.W;
    const L = W.level;
    const vx0 = camIX - MARGIN - 4, vx1 = camIX + VIEW_W + MARGIN + 4;
    g.save();
    // world space -> world canvas (which has a MARGIN border for sub-pixel scroll and shake)
    g.setTransform(1, 0, 0, 1, MARGIN - camIX, MARGIN - camIY);

    // the arcade's storefront (scenery behind the boss)
    const A = L.arena;
    if (A.arcadeX < vx1 && A.arcadeX + A.arcadeW > vx0) this.drawArcade(g, t);

    // rooftops
    for (const b of L.buildings) {
      if (b.x > vx1 || b.x + b.w < vx0) continue;
      g.drawImage(this.building(b), b.x, b.top);
    }
    for (const bl of L.blocks) {
      if (bl.kind !== "wall") continue;
      g.fillStyle = "#1a0f2e";
      g.fillRect(bl.x, bl.y, bl.w, bl.h);
    }
    this.drawRoofSigns(g, t);
    // props
    for (const p of L.props) {
      if (p.x < vx0 - 40 || p.x > vx1 + 40) continue;
      const c = this.prop(p);
      if (p.flip) {
        g.save();
        g.translate(p.x + c.width / 2, 0);
        g.scale(-1, 1);
        g.drawImage(c, -c.width / 2, p.y - c.height);
        g.restore();
      } else g.drawImage(c, Math.round(p.x - c.width / 2), p.y - c.height);
      if (p.kind === "antenna" && Math.floor(t * 1.4 + p.seed) % 2 === 0) {
        g.drawImage(this.city.glowSprite(P.red, 7, 0.7), p.x - 7, p.y - 44);
        g.fillStyle = "#ff5a4a";
        g.fillRect(Math.round(p.x), p.y - 37, 1, 1);
      }
      if (p.kind === "skylight") g.drawImage(this.city.glowSprite(P.yellow, 14, 0.35), p.x - 14, p.y - 18);
    }

    this.drawLasers(g, t);
    this.drawHidden(g, t);
    this.drawCoins(g, t);
    this.drawSigns(g, t);
    this.drawBoss(g, t);
    this.drawEnemies(g, t);
    this.drawAfterimages(g);
    this.drawPlayer(g, t);
    this.drawProjectiles(g, t);
    this.drawParticles(g);
    this.drawShocks(g);
    g.restore();

    // reflections in rooftop puddles (they reflect everything drawn so far)
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    this.drawPuddles(g, camIX, camIY, t);
    g.setTransform(1, 0, 0, 1, MARGIN - camIX, MARGIN - camIY);
    this.drawPopups(g);
    g.restore();
  }

  private drawArcade(g: CanvasRenderingContext2D, t: number) {
    const W = this.W, A = W.level.arena;
    if (!this.arcade) this.arcade = this.makeArcade();
    const top = A.arcadeTop;
    g.drawImage(this.arcade, A.arcadeX, top);
    // big neon marquee: the club's own wordmark as glowing tubes
    const wm = neonMask(this.art.wordmark, 128, "#ff2a2a");
    const mx = Math.round(A.doorX - wm.width / 2 + 40), my = top + 34;
    const flick = noise1(t * 7, 5) < 0.08 ? 0.35 : 1;
    g.drawImage(this.city.glowSprite("#ff2a2a", 70, 0.28 * flick), mx + wm.width / 2 - 70, my + wm.height / 2 - 70);
    g.globalAlpha = flick;
    g.drawImage(wm, mx, my);
    g.globalAlpha = 1;
    const lm = neonMask(this.art.logoMark, 30, "#ff3fa4");
    g.drawImage(this.city.glowSprite("#ff3fa4", 30, 0.3), mx - 44, my - 6);
    g.drawImage(lm, mx - 36, my + 4);
    // vertical blade sign
    const bx = A.doorX + 112;
    g.fillStyle = "#0c0614";
    g.fillRect(bx, top + 14, 12, 66);
    const on = noise1(t * 5, 9) > 0.1;
    g.globalAlpha = on ? 1 : 0.25;
    "ARCADE".split("").forEach((ch, i) => drawText(g, ch, bx + 2, top + 18 + i * 10, P.cyan));
    g.globalAlpha = 1;
    if (on) g.drawImage(this.city.glowSprite(P.cyan, 26, 0.22), bx - 20, top + 22);
    // the door: dark glass until THE HOUSE falls, then it opens on warm light
    const dx = A.doorX, dy = A.floor - 45;
    const open = W.door.open;
    const unlocked = W.door.unlocked;
    const glow = unlocked ? 0.6 + 0.4 * Math.sin(t * 4) : 0.15;
    g.fillStyle = unlocked ? "#ffcc66" : "#1a0f2e";
    g.fillRect(dx - 14, dy, 28, 45);
    if (unlocked) {
      g.drawImage(this.city.glowSprite("#ffcc66", 40, 0.35 * glow + open * 0.4), dx - 40, dy - 10);
      // silhouettes of cabinets inside
      g.fillStyle = "rgba(90,30,60,0.55)";
      g.fillRect(dx - 11, dy + 18, 6, 27);
      g.fillRect(dx + 5, dy + 16, 6, 29);
    }
    const slide = ease.outCubic(open) * 14;
    g.fillStyle = unlocked ? "rgba(40,14,40,0.55)" : "#120a22";
    g.fillRect(dx - 14 - slide, dy, 14, 45);
    g.fillRect(dx + slide, dy, 14, 45);
    g.fillStyle = "rgba(126,232,255,0.25)";
    g.fillRect(dx - 13 - slide, dy + 2, 1, 41);
    g.fillRect(dx + 1 + slide, dy + 2, 1, 41);
    // OPEN sign
    const os = unlocked && (noise1(t * 8, 3) > 0.15);
    drawText(g, "OPEN", dx, dy - 20, os ? "#ff2a2a" : "#3a1428", { align: "center" });
    if (os) g.drawImage(this.city.glowSprite("#ff2a2a", 18, 0.35), dx - 18, dy - 34);
    if (open > 0) {
      // light spill on the roof
      g.globalCompositeOperation = "lighter";
      g.drawImage(this.city.glowSprite("#ffcc66", 60, 0.35 * open), dx - 60, A.floor - 60);
      g.globalCompositeOperation = "source-over";
    }
  }

  private drawRoofSigns(g: CanvasRenderingContext2D, t: number) {
    const W = this.W;
    for (const s of W.level.roofSigns) {
      const scale = 2;
      const tw = textWidth(s.text, scale);
      const x0 = Math.round(s.x - tw / 2);
      if (x0 > W.cam.x + VIEW_W + 40 || x0 + tw < W.cam.x - 40) continue;
      const base = s.y, scaffH = 42, ly = base - scaffH - 16;
      // buzz: mostly lit; one letter stutters; rare full blackouts
      const fl = noise1(t * 7, s.seed);
      const black = fl < 0.05 + W.chaos * 0.03;
      const badIdx = Math.floor(hash1(s.seed) * s.text.length);
      const off = (i: number) => black || (i === badIdx && noise1(t * 16, s.seed + 9) < 0.16);
      // light: glow behind the letters + a coloured pool on the wet roof
      if (!black) {
        g.globalCompositeOperation = "lighter";
        const R = Math.round(tw / 2 + 26);
        g.drawImage(this.city.glowSprite(s.color, R, 0.26), Math.round(s.x - R), Math.round(ly + 8 - R));
        g.drawImage(this.city.glowSprite(s.color, R, 0.35), Math.round(s.x - R), base - 9, R * 2, 18);
        g.globalCompositeOperation = "source-over";
      }
      // scaffold
      g.fillStyle = "#1c1430";
      g.fillRect(x0 - 3, base - scaffH, tw + 6, 1);
      g.fillRect(x0 - 3, base - 2, tw + 6, 1);
      for (let x = x0 - 3; x <= x0 + tw + 3; x += 12) {
        g.fillRect(x, base - scaffH, 1, scaffH);
        for (let seg = 0; seg < 3; seg++) {
          const y0 = base - scaffH + seg * 14;
          for (let k = 0; k < 12 && x + k <= x0 + tw + 3; k += 1) g.fillRect(x + k, y0 + Math.round((seg % 2 ? 12 - k : k) * (13 / 12)), 1, 1);
        }
      }
      g.fillRect(x0 - 3, base - scaffH + 14, tw + 6, 1);
      g.fillRect(x0 - 3, base - scaffH + 28, tw + 6, 1);
      g.fillStyle = "#3a2c5a";
      g.fillRect(x0 - 3, base - scaffH, tw + 6, 1);
      // tube letters (dark backing first so off letters still read as tubes)
      g.fillStyle = "rgba(8,4,16,0.65)";
      g.fillRect(x0 - 2, ly - 2, tw + 4, 20);
      drawNeonText(g, s.text, x0, ly, s.color, "#fff4f8", scale, off);
      if (!black && Math.floor(t * 9 + s.seed) % 23 === 0) {
        g.fillStyle = "#fff3b0";
        g.fillRect(x0 + Math.floor(hash1(Math.floor(t * 9)) * tw), ly + 15, 1, 2);
      }
    }
  }

  private drawLasers(g: CanvasRenderingContext2D, t: number) {
    const W = this.W;
    for (const l of W.level.lasers) {
      if (l.x < W.cam.x - 40 || l.x > W.cam.x + VIEW_W + 40) continue;
      // emitters
      g.fillStyle = "#2b2244";
      g.fillRect(l.x - 4, l.y0 - 7, 8, 7);
      g.fillRect(l.x - 4, l.y1 - 6, 8, 6);
      g.fillStyle = "#7d6f9e";
      g.fillRect(l.x - 4, l.y0 - 7, 8, 1);
      g.fillRect(l.x - 4, l.y1 - 6, 8, 1);
      const on = W.laserOn(l), warn = W.laserWarn(l);
      g.fillStyle = on ? "#ff2a2a" : warn ? "#ffcc66" : "#3a1428";
      g.fillRect(l.x - 1, l.y0 - 1, 2, 1);
      g.fillRect(l.x - 1, l.y1 - 6, 2, 1);
      if (on) {
        const flick = 0.75 + 0.25 * Math.sin(t * 60 + l.x);
        g.drawImage(this.city.glowSprite("#ff2a2a", 18, 0.25), l.x - 18, (l.y0 + l.y1) / 2 - 18);
        g.globalCompositeOperation = "lighter";
        g.fillStyle = rgba("#ff2a2a", 0.35 * flick);
        g.fillRect(l.x - 2, l.y0, 4, l.y1 - l.y0 - 6);
        g.fillStyle = rgba("#ff6a5a", 0.9);
        g.fillRect(l.x - 1, l.y0, 2, l.y1 - l.y0 - 6);
        g.fillStyle = rgba("#fff0f0", flick);
        g.fillRect(l.x, l.y0, 1, l.y1 - l.y0 - 6);
        g.globalCompositeOperation = "source-over";
      } else if (warn && Math.floor(t * 30) % 2 === 0) {
        g.fillStyle = rgba("#ffcc66", 0.5);
        for (let y = l.y0; y < l.y1 - 6; y += 3) g.fillRect(l.x, y, 1, 1);
      } else {
        g.fillStyle = rgba("#ff2a2a", 0.18);
        for (let y = l.y0; y < l.y1 - 6; y += 4) g.fillRect(l.x, y, 1, 1);
      }
    }
  }

  private drawHidden(g: CanvasRenderingContext2D, t: number) {
    const W = this.W;
    const v = W.revealVis;
    for (const h of W.level.hidden) {
      if (h.x > W.cam.x + VIEW_W + 20 || h.x + h.w < W.cam.x - 20) continue;
      if (v <= 0.02) {
        // a faint glint hints that something is there
        const a = 0.05 + 0.05 * Math.max(0, Math.sin(t * 2 + h.x));
        g.fillStyle = rgba(P.cyan, a);
        for (let x = h.x; x < h.x + h.w; x += 3) g.fillRect(x, h.y, 1, 1);
        continue;
      }
      const flick = W.player.revealT > 0 ? 1 : noise1(t * 30, h.x) > 0.4 ? 1 : 0.3;
      const a = v * flick;
      g.drawImage(this.city.glowSprite(P.cyan, 30, 0.3 * a), h.x + h.w / 2 - 30, h.y - 26);
      g.globalAlpha = a;
      g.fillStyle = "rgba(20,60,80,0.55)";
      g.fillRect(h.x, h.y, h.w, 4);
      g.fillStyle = P.cyan;
      g.fillRect(h.x, h.y, h.w, 1);
      g.fillRect(h.x, h.y + 4, h.w, 1);
      g.fillRect(h.x, h.y, 1, 5);
      g.fillRect(h.x + h.w - 1, h.y, 1, 5);
      // scanning sparkle
      const sx = h.x + ((t * 60) % h.w);
      g.fillStyle = "#ffffff";
      g.fillRect(Math.round(sx), h.y, 2, 1);
      g.globalAlpha = 1;
    }
  }

  private drawCoins(g: CanvasRenderingContext2D, t: number) {
    const W = this.W;
    for (const c of W.coins) {
      if (c.state === 2) continue;
      if (c.x < W.cam.x - 20 || c.x > W.cam.x + VIEW_W + 20) continue;
      const bob = c.state === 0 && !c.physics ? Math.sin(c.t * 4) * 1.5 : 0;
      const f = coinFrame(Math.floor(c.t * 12));
      g.drawImage(this.city.glowSprite("#ffd34d", 8, 0.35), Math.round(c.x) - 8, Math.round(c.y + bob) - 8);
      g.drawImage(f, Math.round(c.x) - 5, Math.round(c.y + bob) - 5);
      if (Math.floor(c.t * 3 + c.x) % 7 === 0) {
        g.fillStyle = "#fff3b0";
        g.fillRect(Math.round(c.x) + 2, Math.round(c.y + bob) - 4, 1, 1);
      }
    }
  }

  private drawSigns(g: CanvasRenderingContext2D, t: number) {
    const W = this.W;
    for (const s of W.signs) {
      if (s.x < W.cam.x - 80 || s.x > W.cam.x + VIEW_W + 80) continue;
      const x0 = s.x - s.w / 2;
      if (s.state <= 1) {
        // chains + bracket
        g.fillStyle = "#4a3d66";
        g.fillRect(Math.round(x0 + 4), Math.round(s.y - 18), 1, 18);
        g.fillRect(Math.round(x0 + s.w - 5), Math.round(s.y - 18), 1, 18);
        g.fillRect(Math.round(x0 - 2), Math.round(s.y - 19), Math.round(s.w + 4), 2);
      }
      g.save();
      const jx = s.state === 1 ? (Math.floor(t * 50) % 2 ? 1 : -1) : 0;
      g.translate(Math.round(s.x + jx), Math.round(s.y + s.h / 2));
      if (s.state >= 2) g.rotate(s.state === 3 ? 0.18 : s.rot * 0.35);
      const wreck = s.state === 3;
      const flick = wreck ? noise1(t * 12, s.flicker * 40) > 0.55 : noise1(t * 6, s.flicker * 40) > 0.1;
      if (flick && !wreck) g.drawImage(this.city.glowSprite(s.color, 30, 0.3), -30, -30);
      g.fillStyle = "#0d0716";
      g.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
      g.fillStyle = flick ? s.color : "#2a1838";
      g.fillRect(-s.w / 2, -s.h / 2, s.w, 1);
      g.fillRect(-s.w / 2, s.h / 2 - 1, s.w, 1);
      g.fillRect(-s.w / 2, -s.h / 2, 1, s.h);
      g.fillRect(s.w / 2 - 1, -s.h / 2, 1, s.h);
      drawText(g, s.text, 0, -4, flick ? s.color : "#3a2450", { align: "center" });
      g.restore();
    }
  }

  private drawBoss(g: CanvasRenderingContext2D, t: number) {
    const W = this.W, b = W.boss;
    if (b.state === "dead" || b.exploded) {
      // smouldering wreck
      g.fillStyle = "#1a0a14";
      g.fillRect(b.x + 8, b.floor - 14, BOSS_W - 16, 14);
      g.fillStyle = "#4a0a14";
      for (let k = 0; k < 9; k++) g.fillRect(b.x + 12 + k * 10, b.floor - 14 - (k % 3) * 3, 8, 3 + (k % 3) * 3);
      g.fillStyle = "#ff3b1f";
      if (Math.floor(t * 8) % 3 === 0) g.fillRect(b.x + 40, b.floor - 12, 2, 1);
      return;
    }
    const shake = b.shake > 0 ? Math.round(Math.sin(t * 90) * 2 * b.shake) : 0;
    const x = Math.round(b.x + shake), y = Math.round(b.top);
    // pool of red light on the roof
    g.globalCompositeOperation = "lighter";
    g.drawImage(this.city.glowSprite("#ff2a2a", 80, 0.22), x + BOSS_W / 2 - 80, b.floor - 60);
    g.globalCompositeOperation = "source-over";
    g.drawImage(this.cabinet, x, y);
    // marquee
    const mOn = b.state !== "dormant" || noise1(t * 3, 4) > 0.5;
    drawText(g, "THE HOUSE", x + BOSS_W / 2, y + 7, mOn ? "#ffe0d8" : "#5a1a20", { align: "center" });
    if (mOn) g.drawImage(this.city.glowSprite("#ff3b1f", 40, 0.25), x + BOSS_W / 2 - 40, y - 30);
    // the face screen
    this.drawFace(g, x + 14, y + 30, BOSS_W - 28, 54, t);
    // controls light up while it attacks
    const lit = b.state === "barrage" || b.state === "sweep";
    const btn = ["#ff3fa4", "#3ff0ff", "#ffcc66"];
    for (let k = 0; k < 3; k++) {
      const on = lit ? Math.floor(t * 12 + k) % 3 === 0 : k === Math.floor(t * 2) % 3;
      g.fillStyle = on ? btn[k] : "#3a2448";
      g.fillRect(x + 56 + k * 12, y + 96, 6, 4);
    }
    // joystick
    const jx = b.state === "barrage" ? Math.round(Math.sin(t * 30) * 2) : 0;
    g.fillStyle = "#2a1838";
    g.fillRect(x + 26, y + 95, 2, 6);
    g.fillStyle = "#ff2a2a";
    g.fillRect(x + 24 + jx, y + 92, 6, 4);
    g.fillStyle = "#ffb0a8";
    g.fillRect(x + 25 + jx, y + 92, 2, 1);
    // INSERT COIN
    const blink = Math.floor(b.insertBlink * 2.5) % 2 === 0;
    if (blink || b.state === "barrage") {
      drawText(g, "INSERT", x + BOSS_W / 2, y + 114, b.state === "barrage" ? "#ffd34d" : "#ff3b1f", { align: "center" });
      drawText(g, "COIN", x + BOSS_W / 2, y + 123, b.state === "barrage" ? "#ffd34d" : "#ff3b1f", { align: "center" });
    }
    // coin mouth glow when firing
    if (b.state === "barrage") g.drawImage(this.city.glowSprite("#ffd34d", 16, 0.6), x + 31 - 16, y + 139 - 16);
    if (b.hitFlash > 0) {
      // hit flash: the cabinet overexposes (additive) instead of turning into a flat white block
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = Math.min(1, b.hitFlash / 0.05) * 0.85;
      g.drawImage(this.cabinet, x, y);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }
    // laser curtain
    if (b.beamOn || (b.state === "sweep" && b.beamWarn < 1)) this.drawBeam(g, t);
  }

  private drawFace(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number) {
    const b = this.W.boss;
    const face = b.face;
    // CRT glass
    const bg = face === "off" ? "#06030c" : face === "angry" || face === "charge" ? "#2a0408" : face === "dizzy" ? "#2a0a24" : face === "tilt" ? "#1a0a10" : "#041216";
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    const C = face === "angry" ? "#ff2a2a" : face === "charge" ? (Math.floor(t * 16) % 2 ? "#ffd34d" : "#ff3b1f") : face === "dizzy" ? "#ff3fa4" : face === "hurt" || b.hitFlash > 0 ? "#ffffff" : "#3ff0ff";
    const px = (cx: number, cy: number, cw = 1, ch = 1) => g.fillRect(x + cx * 3, y + cy * 3, cw * 3, ch * 3);
    if (face === "off") {
      g.fillStyle = "rgba(126,232,255,0.06)";
      g.fillRect(x + 4, y + 4, 10, 2);
    } else if (face === "boot") {
      for (let k = 0; k < 90; k++) {
        g.fillStyle = hash2(k, Math.floor(t * 30)) > 0.5 ? "#7ee8ff" : "#1a3a44";
        g.fillRect(x + Math.floor(hash1(k * 7 + Math.floor(t * 30)) * w), y + Math.floor(hash1(k * 13) * h), 3, 1);
      }
      drawText(g, "HELLO", x + w / 2, y + h / 2 - 4, "#3ff0ff", { align: "center" });
    } else if (face === "tilt") {
      g.fillStyle = Math.floor(t * 12) % 2 ? "#ff2a2a" : "#ffffff";
      drawText(g, "TILT", x + w / 2, y + h / 2 - 8, Math.floor(t * 12) % 2 ? "#ff2a2a" : "#ffffff", { align: "center", scale: 2 });
    } else {
      g.fillStyle = C;
      // eyes
      if (face === "dizzy") {
        for (const ex of [5, 15]) {
          const a = t * 12;
          for (let k = 0; k < 6; k++) px(ex + Math.round(Math.cos(a + k) * (k / 2)), 5 + Math.round(Math.sin(a + k) * (k / 2)));
        }
      } else if (face === "smug") {
        px(3, 5, 5, 1); px(4, 6, 3, 1); px(14, 5, 5, 1); px(15, 6, 3, 1);
      } else if (face === "angry" || face === "charge") {
        px(3, 4, 2, 1); px(5, 5, 2, 1); px(7, 6, 1, 1); px(4, 6, 3, 2);
        px(17, 4, 2, 1); px(15, 5, 2, 1); px(14, 6, 1, 1); px(15, 6, 3, 2);
      } else if (face === "hurt") {
        px(4, 4, 1, 1); px(5, 5, 1, 1); px(6, 6, 1, 1); px(6, 4, 1, 1); px(4, 6, 1, 1);
        px(15, 4, 1, 1); px(16, 5, 1, 1); px(17, 6, 1, 1); px(17, 4, 1, 1); px(15, 6, 1, 1);
      }
      // mouth
      if (face === "smug") {
        px(5, 12, 12, 1); px(4, 11, 1, 1); px(17, 11, 1, 1); px(7, 13, 8, 1);
      } else if (face === "charge") {
        // cash-register grin full of coins
        px(5, 11, 12, 4);
        g.fillStyle = "#120408";
        for (let k = 0; k < 4; k++) px(6 + k * 3, 12, 2, 2);
      } else if (face === "angry") {
        px(5, 12, 12, 2);
        g.fillStyle = bg;
        for (let k = 0; k < 6; k++) px(5 + k * 2, 12, 1, 1);
      } else if (face === "dizzy") {
        const wv = Math.floor(t * 8) % 2;
        for (let k = 0; k < 12; k++) px(5 + k, 12 + ((k + wv) % 2), 1, 1);
      } else {
        px(7, 12, 8, 2);
      }
    }
    // cracks as it takes damage
    const dmg = 1 - b.hp / b.maxHp;
    if (dmg > 0.2 && face !== "off") {
      g.fillStyle = "rgba(255,255,255,0.75)";
      const n = Math.floor(dmg * 10);
      for (let k = 0; k < n; k++) {
        let cx = x + w * (0.25 + hash1(k * 31) * 0.5), cy = y + h * hash1(k * 17);
        for (let s = 0; s < 8; s++) {
          g.fillRect(Math.round(cx), Math.round(cy), 1, 1);
          cx += (hash1(k * 7 + s) - 0.5) * 4;
          cy += (hash1(k * 11 + s) - 0.3) * 3;
        }
      }
    }
    // scanlines + glass glare
    g.fillStyle = "rgba(0,0,0,0.25)";
    for (let sy = y; sy < y + h; sy += 2) g.fillRect(x, sy, w, 1);
    g.fillStyle = "rgba(255,255,255,0.06)";
    g.fillRect(x + 2, y + 2, w * 0.35, 3);
    if (face !== "off") g.drawImage(this.city.glowSprite(C, 50, 0.18), x + w / 2 - 50, y + h / 2 - 50);
  }

  private drawBeam(g: CanvasRenderingContext2D, t: number) {
    const W = this.W, b = W.boss;
    const fc = b.faceCenter();
    if (!b.beamOn) {
      // telegraph: a flickering warning line where the curtain will start
      if (Math.floor(t * 20) % 2 === 0) {
        g.fillStyle = rgba("#ff2a2a", 0.4 * b.beamWarn);
        for (let yy = -40; yy < b.floor; yy += 3) g.fillRect(Math.round(b.x - 2), yy, 1, 2);
      }
      g.drawImage(this.city.glowSprite("#ff2a2a", 24, 0.6 * b.beamWarn), fc.x - 24, fc.y - 24);
      return;
    }
    const bx = Math.round(b.beamX);
    const gy0 = Math.round(b.beamGapY), gy1 = gy0 + 44;
    g.globalCompositeOperation = "lighter";
    const flick = 0.8 + 0.2 * Math.sin(t * 70);
    for (const [y0, y1] of [[W.cam.y - 20, gy0], [gy1, b.floor]] as [number, number][]) {
      g.fillStyle = rgba("#ff2a2a", 0.3 * flick);
      g.fillRect(bx - 3, y0, 7, y1 - y0);
      g.fillStyle = rgba("#ff5a4a", 0.9);
      g.fillRect(bx - 1, y0, 3, y1 - y0);
      g.fillStyle = rgba("#fff0f0", flick);
      g.fillRect(bx, y0, 1, y1 - y0);
    }
    // gap brackets
    g.fillStyle = rgba("#ffd0d0", 0.9);
    g.fillRect(bx - 4, gy0 - 1, 9, 1);
    g.fillRect(bx - 4, gy1, 9, 1);
    g.globalCompositeOperation = "source-over";
    // the beam is fed from the boss's face
    g.globalCompositeOperation = "lighter";
    g.fillStyle = rgba("#ff2a2a", 0.25);
    g.fillRect(bx, Math.round(fc.y) - 1, Math.round(fc.x - bx), 2);
    g.globalCompositeOperation = "source-over";
  }

  private drawEnemies(g: CanvasRenderingContext2D, t: number) {
    const W = this.W;
    for (const e of W.enemies) {
      if (!e.alive && e.dying <= 0) continue;
      if (e.x < W.cam.x - 30 || e.x > W.cam.x + VIEW_W + 30) continue;
      const white = e.dying > 0;
      if (e.kind === "drone") {
        const f = droneFrame(Math.floor(t * 30), e.stun > 0);
        const x = Math.round(e.x), y = Math.round(e.y);
        // eye glow + searchlight cone below the drone
        if (!white) g.drawImage(this.city.glowSprite(e.stun > 0 ? "#ff3fa4" : "#ff2a2a", 10, 0.55), x - 10, y - 10);
        if (!white && e.stun <= 0) {
          g.globalCompositeOperation = "lighter";
          g.fillStyle = rgba("#ff2a2a", 0.07);
          g.beginPath();
          g.moveTo(x - 1, y + 4);
          g.lineTo(x - 9, y + 34);
          g.lineTo(x + 9, y + 34);
          g.lineTo(x + 1, y + 4);
          g.fill();
          g.globalCompositeOperation = "source-over";
        }
        g.save();
        g.translate(x, y);
        if (e.stun > 0) g.rotate(Math.sin(e.spin) * 0.5);
        if (e.dir > 0) g.scale(-1, 1);
        if (white) {
          g.drawImage(this.whiten(f), -13, -9);
        } else g.drawImage(f, -13, -9);
        g.restore();
        if (e.stun > 0) this.stunStars(g, x, y - 10, t);
      } else {
        const f = bouncerFrame(Math.floor(e.t * 6), e.alert > 0.5, e.stun > 0);
        const x = Math.round(e.x), y = Math.round(e.y);
        g.save();
        g.translate(x, y);
        if (e.dir < 0) g.scale(-1, 1);
        g.drawImage(white ? this.whiten(f) : f, -14, -30);
        g.restore();
        if (e.alert > 0.5 && e.stun <= 0 && !white) {
          const bob = Math.round(Math.sin(t * 10) * 1);
          drawText(g, "!", x - 3, y - 42 + bob, "#ff3fa4", { outline: "#0b0614" });
        }
        if (e.stun > 0) this.stunStars(g, x, y - 34, t);
      }
    }
  }

  private whiteCache = new Map<HTMLCanvasElement, HTMLCanvasElement>();
  private whiten(src: HTMLCanvasElement): HTMLCanvasElement {
    let c = this.whiteCache.get(src);
    if (!c) {
      c = canvas(src.width, src.height);
      const g = c.getContext("2d")!;
      g.drawImage(src, 0, 0);
      g.globalCompositeOperation = "source-in";
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, c.width, c.height);
      this.whiteCache.set(src, c);
    }
    return c;
  }

  private stunStars(g: CanvasRenderingContext2D, x: number, y: number, t: number) {
    for (let k = 0; k < 3; k++) {
      const a = t * 6 + (k * Math.PI * 2) / 3;
      const sx = Math.round(x + Math.cos(a) * 7), sy = Math.round(y + Math.sin(a) * 2.5);
      g.fillStyle = k % 2 ? "#ffd6ec" : "#ff3fa4";
      g.fillRect(sx, sy, 1, 1);
      g.fillRect(sx - 1, sy, 3, 1);
      g.fillRect(sx, sy - 1, 1, 3);
    }
  }

  private frameFor(anim: string, animT: number, runPhase: number, vy: number): [string, number] {
    switch (anim) {
      case "idle": return ["idle", Math.floor(animT * 5)];
      case "run": return ["run", Math.floor(runPhase)];
      case "enter": return ["run", Math.floor(animT * 10)];
      case "jump": return ["jump", vy < -200 ? 0 : 1];
      case "fall": return ["fall", vy > 260 ? 1 : 0];
      case "charge": return ["charge", Math.floor(animT * 20)];
      default: return [anim, 0];
    }
  }

  private drawAfterimages(g: CanvasRenderingContext2D) {
    const W = this.W;
    g.globalCompositeOperation = "lighter";
    for (const a of W.afterimages) {
      const k = 1 - a.t / a.life;
      const [an, fi] = this.frameFor(a.frame, 0, 0, 0);
      const sil = fennecSilhouette(a.outfit, an === "dash" || an === "bash" ? an : "run", fi, a.color);
      g.globalAlpha = 0.5 * k * k;
      this.blitFennec(g, sil, a.x, a.y, a.facing, a.sx, a.sy);
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  private blitFennec(g: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, facing: number, sx: number, sy: number) {
    const dw = SPR_W * sx, dh = SPR_H * sy;
    g.save();
    g.translate(Math.round(x), Math.round(y));
    if (facing < 0) g.scale(-1, 1);
    g.drawImage(img, Math.round(-SPR_OX * sx), Math.round(-SPR_OY * sy), Math.round(dw), Math.round(dh));
    g.restore();
  }

  private drawPlayer(g: CanvasRenderingContext2D, t: number) {
    const W = this.W, p = W.player;
    if (W.phase === "title" || W.phase === "end") return;
    let x = p.cx, y = p.feet;
    if (W.phase === "entering") {
      // walk into the light: fade + shrink slightly
      const k = clamp(W.enterT / Math.max(0.3, W.enterDur), 0, 1);
      g.globalAlpha = 1 - ease.inCubic(k);
    }
    if (p.charging) x += Math.floor(t * 40) % 2 ? 1 : -1;
    const [anim, fi] = this.frameFor(p.anim, p.animT, p.runPhase, p.vy);
    const frame = fennecFrame(p.outfit, anim, fi);
    const info = OUTFITS[p.outfit];
    // faint backlight in the outfit colour so the hero always separates from the city
    g.globalCompositeOperation = "lighter";
    g.drawImage(this.city.glowSprite(OUTFITS[p.outfit].color, 24, 0.1), Math.round(x - 24), Math.round(y - 40));
    g.globalCompositeOperation = "source-over";
    // contact shadow
    if (p.onGround) {
      g.fillStyle = "rgba(5,2,10,0.45)";
      g.fillRect(Math.round(x - 6), Math.round(y), 12, 1);
    }
    // charge aura
    if (p.charging) {
      const k = p.chargeT / 0.5;
      g.globalCompositeOperation = "lighter";
      g.drawImage(this.city.glowSprite("#ffcc66", 22, 0.25 + 0.35 * k), Math.round(x - 22), Math.round(y - 34));
      g.globalCompositeOperation = "source-over";
    }
    const flashing = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0 && W.phase !== "entering";
    if (p.phaseT > 0) {
      // phase: RGB-split ghost
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.55;
      this.blitFennec(g, fennecSilhouette(p.outfit, anim, fi, "#3ff0ff"), x - 2, y, p.facing, p.sx, p.sy);
      this.blitFennec(g, fennecSilhouette(p.outfit, anim, fi, "#ff3fa4"), x + 2, y, p.facing, p.sx, p.sy);
      g.globalCompositeOperation = "source-over";
      g.globalAlpha = 0.65 + 0.2 * Math.sin(t * 40);
      this.blitFennec(g, frame, x, y, p.facing, p.sx, p.sy);
      g.globalAlpha = 1;
    } else if (!flashing) {
      this.blitFennec(g, frame, x, y, p.facing, p.sx, p.sy);
    } else {
      this.blitFennec(g, fennecSilhouette(p.outfit, anim, fi, "#ffffff"), x, y, p.facing, p.sx, p.sy);
    }
    // outfit swap flash: a white silhouette burst
    if (p.swapT > 0.3) {
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = (p.swapT - 0.3) / 0.15;
      this.blitFennec(g, fennecSilhouette(p.outfit, anim, fi, "#ffffff"), x, y, p.facing, p.sx * 1.1, p.sy * 1.1);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }
    // shades REVEAL: cyan scan ring around the fennec
    if (p.revealT > 0) {
      g.globalCompositeOperation = "lighter";
      g.drawImage(this.city.glowSprite("#3ff0ff", 26, 0.18), Math.round(x - 26), Math.round(y - 40));
      g.globalCompositeOperation = "source-over";
    }
    g.globalAlpha = 1;
    void info;
  }

  private drawProjectiles(g: CanvasRenderingContext2D, t: number) {
    for (const pr of this.W.projectiles) {
      const f = hotCoinFrame(Math.floor(pr.t * 20));
      g.globalCompositeOperation = "lighter";
      g.drawImage(this.city.glowSprite("#ff3b1f", 10, 0.5), Math.round(pr.x) - 10, Math.round(pr.y) - 10);
      // short trail
      g.fillStyle = rgba("#ffd34d", 0.5);
      g.fillRect(Math.round(pr.x - pr.vx * 0.02), Math.round(pr.y - pr.vy * 0.02), 2, 2);
      g.globalCompositeOperation = "source-over";
      g.drawImage(f, Math.round(pr.x) - 5, Math.round(pr.y) - 5);
      void t;
    }
  }

  private drawParticles(g: CanvasRenderingContext2D) {
    const W = this.W;
    const L = W.particles.list;
    const x0 = W.cam.x - 30, x1 = W.cam.x + VIEW_W + 30;
    // normal pass
    for (const p of L) {
      if (p.add || p.x < x0 || p.x > x1) continue;
      const k = p.t / p.life;
      switch (p.k) {
        case PK.Dust:
          g.globalAlpha = (1 - k) * 0.8;
          g.fillStyle = p.color;
          g.fillRect(Math.round(p.x - p.size / 2), Math.round(p.y - p.size / 2), Math.ceil(p.size * (1 + k * 0.6)), Math.ceil(p.size * (1 + k * 0.6)));
          break;
        case PK.Debris:
        case PK.Shard:
          g.globalAlpha = k > 0.8 ? (1 - k) * 5 : 1;
          g.fillStyle = p.k === PK.Shard && Math.floor(p.t * 20 + p.seed * 10) % 3 === 0 ? p.color2 : p.color;
          g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          break;
        case PK.Confetti: {
          g.globalAlpha = k > 0.85 ? (1 - k) * 6.6 : 1;
          const flip = Math.sin(p.t * 14 + p.seed * 20) > 0;
          g.fillStyle = flip ? p.color : p.color2;
          g.fillRect(Math.round(p.x), Math.round(p.y), flip ? p.size + 1 : p.size, p.size);
          break;
        }
        case PK.Splash:
          g.globalAlpha = (1 - k) * 0.85;
          g.fillStyle = p.color;
          g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
          break;
        case PK.Steam:
        case PK.Smoke: {
          const r = Math.max(2, Math.round(p.size * (1 + k * 1.4)));
          g.globalAlpha = (1 - k) * (p.k === PK.Steam ? 0.28 : 0.55);
          g.drawImage(this.softDot(p.color, 8), Math.round(p.x - r), Math.round(p.y - r), r * 2, r * 2);
          break;
        }
      }
    }
    g.globalAlpha = 1;
    // additive pass
    g.globalCompositeOperation = "lighter";
    for (const p of L) {
      if (!p.add || p.x < x0 || p.x > x1) continue;
      const k = p.t / p.life;
      g.globalAlpha = 1 - k;
      switch (p.k) {
        case PK.Spark:
        case PK.Ember: {
          g.fillStyle = k < 0.4 ? p.color : p.color2 && p.color2 !== "#ffffff" ? p.color2 : p.color;
          const len = Math.min(4, Math.hypot(p.vx, p.vy) * 0.012);
          g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          if (len > 1) g.fillRect(Math.round(p.x - (p.vx / Math.hypot(p.vx, p.vy)) * len), Math.round(p.y - (p.vy / Math.hypot(p.vx, p.vy)) * len), 1, 1);
          break;
        }
        case PK.Glow:
          g.drawImage(this.city.glowSprite(p.color, 4, 0.8), Math.round(p.x) - 4, Math.round(p.y) - 4);
          g.fillStyle = "#ffffff";
          g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
          break;
        case PK.Line: {
          g.fillStyle = p.color;
          const sp = Math.hypot(p.vx, p.vy) || 1;
          const n = 6;
          for (let s = 0; s < n; s++) g.fillRect(Math.round(p.x - (p.vx / sp) * s * 1.5), Math.round(p.y - (p.vy / sp) * s * 1.5), 1, 1);
          break;
        }
        default:
          g.fillStyle = p.color;
          g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  }

  private drawShocks(g: CanvasRenderingContext2D) {
    const W = this.W;
    g.globalCompositeOperation = "lighter";
    for (const s of W.shockwaves) {
      const k = s.t / s.life;
      const r = s.r0 + (s.r1 - s.r0) * ease.outCubic(k);
      g.strokeStyle = rgba(s.color, (1 - k) * 0.9);
      g.lineWidth = Math.max(1, s.thick * (1 - k * 0.6));
      g.beginPath();
      g.arc(Math.round(s.x), Math.round(s.y), r, 0, Math.PI * 2);
      g.stroke();
    }
    for (const st of W.impacts) {
      const k = st.t / 0.12;
      if (k >= 1) continue;
      const r = Math.round(4 + st.size * (1 - k) * 0.8 + st.size * 0.4);
      g.fillStyle = rgba("#ffffff", 1 - k * 0.7);
      g.fillRect(Math.round(st.x - r), Math.round(st.y), r * 2 + 1, 1);
      g.fillRect(Math.round(st.x), Math.round(st.y - r), 1, r * 2 + 1);
      const d = Math.round(r * 0.55);
      for (let q = 1; q <= d; q++) {
        g.fillRect(Math.round(st.x + q), Math.round(st.y + q), 1, 1);
        g.fillRect(Math.round(st.x - q), Math.round(st.y + q), 1, 1);
        g.fillRect(Math.round(st.x + q), Math.round(st.y - q), 1, 1);
        g.fillRect(Math.round(st.x - q), Math.round(st.y - q), 1, 1);
      }
      g.drawImage(this.city.glowSprite("#ffffff", r + 6, 0.6 * (1 - k)), Math.round(st.x - r - 6), Math.round(st.y - r - 6));
    }
    for (const s of W.shines) {
      const k = s.t / 0.6;
      g.drawImage(this.city.glowSprite("#ff3fa4", 120, 0.5 * (1 - k)), Math.round(s.x) - 120, Math.round(s.y) - 120);
      g.drawImage(this.city.glowSprite("#ffffff", 50, 0.7 * (1 - k)), Math.round(s.x) - 50, Math.round(s.y) - 50);
    }
    g.globalCompositeOperation = "source-over";
  }

  private drawPuddles(g: CanvasRenderingContext2D, camIX: number, camIY: number, t: number) {
    const W = this.W;
    const sg = this.scratch.getContext("2d")!;
    for (const pd of W.level.puddles) {
      const sx = pd.x - camIX + MARGIN, sy = pd.y - camIY + MARGIN;
      if (sx + pd.w < 0 || sx > VIEW_W + MARGIN * 2) continue;
      const depth = 4, srcH = 40;
      // copy what's above the puddle, then draw it flipped into the puddle with a ripple
      sg.clearRect(0, 0, this.scratch.width, this.scratch.height);
      sg.drawImage(g.canvas, sx, sy - srcH, pd.w, srcH, 0, 0, pd.w, srcH);
      for (let row = 0; row < depth; row++) {
        const wob = Math.round(Math.sin(t * 3 + row * 1.7 + pd.x) * 1);
        const srcRow = srcH - 1 - row * 3;
        g.globalAlpha = 0.5 - row * 0.08;
        g.drawImage(this.scratch, 0, srcRow, pd.w, 1, sx + wob, sy + 1 + row, pd.w, 1);
      }
      g.globalAlpha = 1;
      g.fillStyle = "rgba(160,200,255,0.25)";
      g.fillRect(sx + 2, sy + 1, Math.max(2, pd.w - 6), 1);
    }
  }

  private drawPopups(g: CanvasRenderingContext2D) {
    for (const p of this.W.popups) {
      const k = p.t / p.life;
      const sIn = ease.outBack(clamp(p.t / 0.18, 0, 1));
      const rise = ease.outCubic(clamp(p.t / p.life, 0, 1)) * (p.big ? 18 : 14);
      const a = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      const scale = p.big ? (sIn > 1.05 ? 2 : 1 + Math.round(sIn)) : 1;
      const w = textWidth(p.text, scale);
      // keep every popup fully on screen
      const cx = clamp(p.x - w / 2, this.W.cam.x + 6, this.W.cam.x + VIEW_W - 6 - w);
      g.globalAlpha = a;
      drawText(g, p.text, Math.round(cx), Math.round(p.y - rise - 4 * scale), p.color, { scale, outline: "#0b0614" });
      g.globalAlpha = 1;
    }
  }
}

export const SCENE_H = VIEW_H;
