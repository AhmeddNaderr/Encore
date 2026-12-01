// HUD + cards. Everything here eases (outBack / outElastic / outCubic); nothing moves linearly.

import { clamp, ease, hash1, prog } from "../core/math";
import { CLOCK_MIDNIGHT, Outfit, OUTFITS, VIEW_H, VIEW_W } from "../game/constants";
import { DIALOGUE } from "../game/level";
import type { World } from "../game/world";
import type { Art } from "./art";
import { maskPx } from "./art";
import { drawMicro, drawText, textWidth } from "./font";
import { P, rgba } from "./palette";
import { coinFrame, fennecFrame, heartIcon, SPR_OX, SPR_OY } from "./sprites";

const SEG: Record<string, number[]> = {
  // a b c d e f g
  "0": [1, 1, 1, 1, 1, 1, 0], "1": [0, 1, 1, 0, 0, 0, 0], "2": [1, 1, 0, 1, 1, 0, 1], "3": [1, 1, 1, 1, 0, 0, 1],
  "4": [0, 1, 1, 0, 0, 1, 1], "5": [1, 0, 1, 1, 0, 1, 1], "6": [1, 0, 1, 1, 1, 1, 1], "7": [1, 1, 1, 0, 0, 0, 0],
  "8": [1, 1, 1, 1, 1, 1, 1], "9": [1, 1, 1, 1, 0, 1, 1],
};

export function clockText(c: number): { h: string; m: string; s: string } {
  const sec = Math.min(Math.floor(c), CLOCK_MIDNIGHT - 1);
  const m = 57 + Math.floor(sec / 60), s = sec % 60;
  return { h: "11", m: String(m).padStart(2, "0"), s: String(s).padStart(2, "0") };
}

export class Hud {
  private stampCv: HTMLCanvasElement | null = null;
  private icons: HTMLCanvasElement[] = [];
  constructor(private art: Art) {}

  /** crisp outfit icons cut from the in-game fennec (head + collar), 22x24 */
  private icon(o: number): HTMLCanvasElement {
    if (!this.icons[o]) {
      const src = fennecFrame(o as Outfit, "idle", 0);
      const c = document.createElement("canvas");
      c.width = 22;
      c.height = 24;
      const g = c.getContext("2d")!;
      g.fillStyle = "#140a24";
      g.fillRect(0, 0, 22, 24);
      g.drawImage(src, 12, 1, 22, 24, 0, 0, 22, 24);
      this.icons[o] = c;
    }
    return this.icons[o];
  }

  private segDigit(g: CanvasRenderingContext2D, ch: string, x: number, y: number, on: string, off: string, w = 8, h = 15) {
    const s = SEG[ch] ?? SEG["8"];
    const t = 2; // segment thickness
    const hh = Math.floor(h / 2);
    const segs: [number, number, number, number][] = [
      [x + 1, y, w - 2, t], // a
      [x + w - t, y + 1, t, hh - 1], // b
      [x + w - t, y + hh + 1, t, hh - 1], // c
      [x + 1, y + h - t, w - 2, t], // d
      [x, y + hh + 1, t, hh - 1], // e
      [x, y + 1, t, hh - 1], // f
      [x + 1, y + hh - 1, w - 2, t], // g
    ];
    segs.forEach((r, i) => {
      g.fillStyle = s[i] ? on : off;
      g.fillRect(r[0], r[1], r[2], r[3]);
    });
  }

  private crtFrame(g: CanvasRenderingContext2D, img: HTMLCanvasElement, x: number, y: number, w: number, h: number, bezel = "#c4161c") {
    g.fillStyle = "#05020a";
    g.fillRect(x - 3, y - 3, w + 6, h + 6);
    g.fillStyle = bezel;
    g.fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle = "#ff5a3a";
    g.fillRect(x - 2, y - 2, w + 4, 1);
    g.fillStyle = "#05020a";
    g.fillRect(x - 1, y - 1, w + 2, h + 2);
    g.drawImage(img, x, y, w, h);
    g.fillStyle = "rgba(0,0,0,0.22)";
    for (let sy = y + 1; sy < y + h; sy += 2) g.fillRect(x, sy, w, 1);
    // rounded CRT corners
    g.fillStyle = "#05020a";
    g.fillRect(x, y, 1, 1);
    g.fillRect(x + w - 1, y, 1, 1);
    g.fillRect(x, y + h - 1, 1, 1);
    g.fillRect(x + w - 1, y + h - 1, 1, 1);
    g.fillStyle = "rgba(255,255,255,0.12)";
    g.fillRect(x + 1, y + 1, Math.max(2, Math.floor(w * 0.4)), 1);
  }

  draw(g: CanvasRenderingContext2D, W: World, t: number, mode: "demo" | "play", titleT: number) {
    g.clearRect(0, 0, VIEW_W, VIEW_H);
    if (W.phase === "title") {
      this.drawTitle(g, W, titleT, mode, t);
      return;
    }
    if (W.phase === "end") {
      this.drawEnd(g, W, W.endT, mode, t);
      return;
    }
    if (W.phase === "timeup") {
      this.drawTimeUp(g, W, t);
      return;
    }
    // HUD slides in after the landing
    const inK = W.phase === "intro" ? 0 : ease.outBack(clamp(W.phaseT / 0.5 + (W.phase === "play" ? 0 : 1), 0, 1));
    if (inK > 0) this.drawTopBar(g, W, t, inK);
    this.drawCombo(g, W, t);
    this.drawBossBar(g, W, t);
    this.drawDialogue(g, W, t);
    this.drawSwapCard(g, W, t);
    this.drawBossCard(g, W);
    this.drawCleared(g, W);
  }

  // ------------------------------------------------------------------ top bar
  private drawTopBar(g: CanvasRenderingContext2D, W: World, t: number, k: number) {
    const dy = Math.round((1 - k) * -40);
    g.save();
    g.translate(0, dy + 3);
    // dark strip
    const gr = g.createLinearGradient(0, 0, 0, 36);
    gr.addColorStop(0, "rgba(6,3,12,0.92)");
    gr.addColorStop(0.75, "rgba(6,3,12,0.6)");
    gr.addColorStop(1, "rgba(6,3,12,0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, VIEW_W, 36);
    g.fillStyle = "rgba(6,3,12,0.55)";
    g.fillRect(VIEW_W - 146, 36, 146, 24);
    g.fillStyle = rgba(P.pink, 0.35);
    g.fillRect(0, 31, 150, 1);
    g.fillRect(VIEW_W - 150, 59, 150, 1);
    // portrait: current outfit, glitching on swaps
    const p = W.player;
    const glitch = p.swapT > 0.25;
    const por = this.art.portraits[p.outfit];
    this.crtFrame(g, por, 10, 5, 24, 24);
    if (glitch) {
      g.globalCompositeOperation = "lighter";
      g.globalAlpha = 0.6;
      g.drawImage(por, 0, Math.floor(hash1(Math.floor(t * 60)) * 18), 22, 4, 6 + (Math.floor(t * 60) % 2 ? 2 : -2), 5 + Math.floor(hash1(Math.floor(t * 61)) * 18), 22, 4);
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }
    // hearts
    for (let i = 0; i < 3; i++) {
      const full = i < p.hearts;
      const pop = !full && i === p.hearts && W.heartPop > 0 ? W.heartPop : 0;
      const bob = full ? Math.round(Math.sin(t * 5 + i * 0.6) * 0.6) : 0;
      const hx = 40 + i * 11, hy = 5 + bob - Math.round(pop * 3);
      if (pop > 0) {
        g.globalAlpha = 0.5 + 0.5 * Math.round(Math.sin(t * 60));
        g.drawImage(heartIcon(true), hx, hy);
        g.globalAlpha = 1;
      } else g.drawImage(heartIcon(full), hx, hy);
    }
    // coin count
    const cp = ease.outBack(1 - W.coinPop);
    g.drawImage(coinFrame(Math.floor(t * 10)), 74, 5);
    const cs = `x${String(W.coinCount).padStart(3, "0")}`;
    drawText(g, cs, 86, 6 - Math.round((1 - cp) * 2), W.coinPop > 0.5 ? "#fff3b0" : P.gold, { shadow: "#3a1d05" });
    // STYLE meter
    drawMicro(g, "STYLE", 40, 19, P.pink, 1);
    const bw = 76, bx = 61, by = 19;
    g.fillStyle = "#05020a";
    g.fillRect(bx - 1, by - 1, bw + 2, 7);
    g.fillStyle = "#1e1236";
    g.fillRect(bx, by, bw, 5);
    const fill = Math.round((W.style / 100) * bw);
    const full = W.style >= 99;
    for (let x = 0; x < fill; x++) {
      const kk = x / bw;
      g.fillStyle = full && Math.floor(t * 12) % 2 ? "#ffffff" : kk < 0.5 ? P.pink : kk < 0.85 ? "#ff5a5a" : P.red;
      g.fillRect(bx + x, by, 1, 5);
    }
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(bx, by, fill, 1);
    for (let s = 1; s < 8; s++) {
      g.fillStyle = "#05020a";
      g.fillRect(bx + Math.round((s / 8) * bw), by, 1, 5);
    }
    // clock (top right): big red 7-segment
    const c = clockText(W.clock);
    const late = W.clock >= 170;
    const pulse = late ? 0.5 + 0.5 * Math.sin(t * 14) : 0;
    const on = late && pulse > 0.5 ? "#ff6a5a" : P.red;
    const off = "#2a0810";
    let x = VIEW_W - 116;
    const y = 4;
    g.fillStyle = "rgba(20,4,8,0.85)";
    g.fillRect(x - 4, y - 2, 102, 20);
    g.fillStyle = "#3a0a14";
    g.fillRect(x - 4, y - 2, 102, 1);
    const colon = Math.floor(W.clock) % 2 === 0 || late;
    const digits = [c.h[0], c.h[1], ":", c.m[0], c.m[1], ":", c.s[0], c.s[1]];
    for (const d of digits) {
      if (d === ":") {
        g.fillStyle = colon ? on : "#8a1a24";
        g.fillRect(x + 1, y + 4, 2, 2);
        g.fillRect(x + 1, y + 10, 2, 2);
        x += 5;
      } else {
        this.segDigit(g, d, x, y, on, off);
        x += 10;
      }
    }
    drawText(g, "PM", x + 1, y + 7, on);
    // outfit icons
    const ix0 = VIEW_W - 140;
    for (let i = 0; i < 5; i++) {
      const info = OUTFITS[i];
      const active = p.outfit === i;
      const lift = active ? Math.round(ease.outBack(1 - clamp(p.swapT / 0.45, 0, 1)) * 2) : 0;
      const ix = ix0 + i * 26, iy = 25 - lift;
      g.fillStyle = active ? info.color : "#2a1838";
      g.fillRect(ix - 2, iy - 2, 26, 28);
      g.fillStyle = "#05020a";
      g.fillRect(ix - 1, iy - 1, 24, 26);
      g.globalAlpha = active ? 1 : 0.45;
      g.drawImage(this.icon(i), ix, iy);
      g.globalAlpha = 1;
      if (active) {
        g.fillStyle = "rgba(255,255,255,0.18)";
        g.fillRect(ix, iy, 22, 1);
      }
      drawMicro(g, info.key, ix + 10, iy + 27, active ? info.color : "#5a4a7a");
    }
    g.restore();
  }

  // ------------------------------------------------------------------ combo
  private drawCombo(g: CanvasRenderingContext2D, W: World, t: number) {
    const m = W.mult;
    if (W.phase === "entering") return;
    // in THE HOUSE's arena the right side belongs to the cabinet and the arcade sign, so the counter moves left
    const left = W.phase === "boss" || W.phase === "outro";
    const ax = left ? 14 : VIEW_W - 16, y = left ? 54 : 88;
    if (m < 2 && W.comboDrop <= 0) return;
    if (m >= 2) {
      const pop = W.comboPop;
      const s = Math.min(4, Math.max(2, Math.round(3 * (1 + pop * 0.9))));
      const shake = pop > 0 ? Math.round((hash1(Math.floor(t * 60)) - 0.5) * pop * 8) : 0;
      const shakeY = pop > 0 ? Math.round((hash1(Math.floor(t * 60) + 9) - 0.5) * pop * 6) : 0;
      const col = m >= 10 ? (Math.floor(t * 16) % 2 ? "#ffffff" : P.pink) : m >= 7 ? P.pink : m >= 4 ? "#ff8a5a" : P.yellow;
      const txt = `x${m}`;
      const w = textWidth(txt, s);
      const nx = left ? ax : ax - w;
      if (pop > 0) {
        g.globalCompositeOperation = "lighter";
        g.strokeStyle = rgba(col, pop * 0.8);
        g.lineWidth = 2;
        g.beginPath();
        g.arc(nx + w / 2, y + 4 * s, 6 + (1 - pop) * 26, 0, Math.PI * 2);
        g.stroke();
        g.globalCompositeOperation = "source-over";
      }
      drawMicro(g, "COMBO", left ? ax : ax - 1, y - 9 + shakeY, m >= 10 ? P.pink : "#c9b8ff", 1, left ? "left" : "right");
      drawText(g, txt, nx + shake, y + shakeY, col, { scale: s, outline: "#0b0614", shadow: "#5a0a30", shadowOffset: 1 });
      // window bar
      const k = clamp(W.comboT / 1.4, 0, 1);
      const bx = left ? ax : ax - 44;
      g.fillStyle = "#05020a";
      g.fillRect(bx, y + 8 * s + 3, 45, 3);
      g.fillStyle = col;
      g.fillRect(bx + 1, y + 8 * s + 4, Math.round(43 * k), 1);
      if (m >= 10) {
        const mk = W.comboMaxFlash;
        drawText(g, "MAX", nx - (left ? 0 : 2) + shake, y + 8 * s + 9, Math.floor(t * 10) % 2 ? P.yellow : "#ffffff", { outline: "#0b0614", alpha: 0.6 + 0.4 * mk });
      }
    } else if (W.comboDrop > 0) {
      const k = 1 - W.comboDrop;
      drawText(g, "x1", left ? ax : ax - 16, y + Math.round(ease.inQuad(k) * 30), "#5a4a7a", { scale: 2, alpha: 1 - k });
    }
  }

  // ------------------------------------------------------------------ boss bar
  private drawBossBar(g: CanvasRenderingContext2D, W: World, t: number) {
    const b = W.boss;
    if (b.state === "dormant") return;
    let k = ease.outBack(clamp(W.bossCard / 0.6, 0, 1));
    if (b.state === "dead") k = 1 - ease.inCubic(clamp((W.cleared - 0.6) / 0.4, 0, 1));
    if (k <= 0) return;
    const y = Math.round(VIEW_H - 22 + (1 - k) * 40);
    const bw = 300, x = Math.round((VIEW_W - bw) / 2);
    g.fillStyle = "rgba(6,3,12,0.85)";
    g.fillRect(x - 6, y - 12, bw + 12, 24);
    g.fillStyle = rgba(P.red, 0.6);
    g.fillRect(x - 6, y - 12, bw + 12, 1);
    drawText(g, "THE HOUSE", x, y - 9, P.red, { shadow: "#3a0410" });
    drawMicro(g, "INSERT COIN", x + bw, y - 8, Math.floor(t * 3) % 2 ? "#ffd34d" : "#5a3a10", 1, "right");
    g.fillStyle = "#05020a";
    g.fillRect(x - 1, y + 1, bw + 2, 8);
    g.fillStyle = "#2a0810";
    g.fillRect(x, y + 2, bw, 6);
    const lag = Math.round((b.hpLag / b.maxHp) * bw);
    const cur = Math.round((b.hp / b.maxHp) * bw);
    g.fillStyle = "#ffffff";
    g.fillRect(x, y + 2, lag, 6);
    const flash = b.hitFlash > 0;
    for (let i = 0; i < cur; i++) {
      g.fillStyle = flash ? "#ffffff" : i % 4 === 0 ? "#ff5a3a" : P.red;
      g.fillRect(x + i, y + 2, 1, 6);
    }
    g.fillStyle = "rgba(255,255,255,0.4)";
    g.fillRect(x, y + 2, cur, 1);
    for (let s = 1; s < b.maxHp; s++) {
      g.fillStyle = "#05020a";
      g.fillRect(x + Math.round((s / b.maxHp) * bw), y + 2, 1, 6);
    }
  }

  // ------------------------------------------------------------------ dialogue
  private portraitFor(i: number): HTMLCanvasElement {
    if (i >= 10) return this.art.nftPx[i - 10] ?? this.art.portraitsBig[0];
    return this.art.portraitsBig[i];
  }

  private drawDialogue(g: CanvasRenderingContext2D, W: World, t: number) {
    const d = W.dialogue;
    if (!d) return;
    const line = DIALOGUE[d.line];
    const inK = ease.outBack(clamp(d.t / 0.3, 0, 1));
    const outK = ease.inCubic(clamp((d.t - (d.dur - 0.3)) / 0.3, 0, 1));
    const chars = Math.floor(clamp((d.t - 0.2) / 0.035, 0, line.text.length));
    const shown = line.text.slice(0, chars);
    const bw = Math.max(170, textWidth(line.text) + 56), bh = 36;
    const x = 10, y = Math.round(VIEW_H - bh - 10 + (1 - inK) * 56 + outK * 56);
    g.globalAlpha = 1 - outK;
    g.fillStyle = "rgba(8,4,16,0.88)";
    g.fillRect(x, y, bw, bh);
    g.fillStyle = P.pink;
    g.fillRect(x, y, bw, 1);
    g.fillRect(x, y + bh - 1, bw, 1);
    g.fillRect(x, y, 1, bh);
    g.fillRect(x + bw - 1, y, 1, bh);
    const por = this.portraitFor(d.line === 1 ? 1 : d.line === 2 ? 11 : 0);
    this.crtFrame(g, por, x + 6, y + 6, 24, 24);
    drawMicro(g, d.line === 2 ? "REGULAR 03" : "THE FENNEC", x + 40, y + 7, P.pink);
    drawText(g, shown, x + 40, y + 17, "#fff6ec", { shadow: "#3a1040" });
    if (chars < line.text.length || Math.floor(t * 3) % 2) {
      g.fillStyle = P.pink;
      g.fillRect(x + 40 + textWidth(shown) + 2, y + 17, 5, 7);
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------------ outfit swap label
  private drawSwapCard(g: CanvasRenderingContext2D, W: World, t: number) {
    const c = W.swapCard;
    if (!c) return;
    const info = OUTFITS[c.outfit];
    const T = c.t;
    const inK = ease.outBack(clamp(T / 0.18, 0, 1));
    const outK = ease.inBack(clamp((T - 0.78) / 0.27, 0, 1));
    const boss = W.phase === "boss" || W.phase === "outro";
    const cx = (boss ? 168 : VIEW_W / 2) + (1 - inK) * -260 + outK * 300;
    const cy = boss ? 104 : 82;
    // streak band
    g.globalCompositeOperation = "lighter";
    const bandA = (1 - outK) * clamp(T / 0.1, 0, 1);
    g.fillStyle = rgba(info.color, 0.16 * bandA);
    g.beginPath();
    g.moveTo(0, cy - 6);
    g.lineTo(VIEW_W, cy - 18);
    g.lineTo(VIEW_W, cy + 22);
    g.lineTo(0, cy + 34);
    g.fill();
    g.fillStyle = rgba(info.color, 0.45 * bandA);
    g.fillRect(0, cy + 30 - Math.round((1 - inK) * 6), VIEW_W, 1);
    g.globalCompositeOperation = "source-over";
    // portrait card
    const por = this.art.portraitsBig[c.outfit];
    const px = Math.round(cx - 98), py = cy - 14;
    this.crtFrame(g, por, px, py, 40, 40, info.color);
    // labels
    const flash = T < 0.08;
    drawMicro(g, `${info.key}  ${info.name}`, Math.round(cx - 50), cy - 10, flash ? "#ffffff" : info.accent, 1);
    drawText(g, info.power, Math.round(cx - 50), cy - 1, flash ? "#ffffff" : info.color, { scale: 3, outline: "#0b0614", shadow: "#05020a", shadowOffset: 1 });
    drawMicro(g, info.blurb, Math.round(cx - 50), cy + 25, "#c9b8ff", 1);
    void t;
  }

  private drawBossCard(g: CanvasRenderingContext2D, W: World) {
    const T = W.bossCard;
    if (T < 0 || T > 1.3) return;
    const text = "THE HOUSE";
    const s = 4;
    const w = textWidth(text, s);
    const x0 = Math.round((VIEW_W - w) / 2), y = 64;
    const outK = ease.inCubic(clamp((T - 1.0) / 0.3, 0, 1));
    for (let i = 0; i < text.length; i++) {
      const k = ease.outBounce(clamp((T - i * 0.04) / 0.35, 0, 1));
      const yy = Math.round(y - (1 - k) * 60 - outK * 20);
      g.globalAlpha = (k > 0 ? 1 : 0) * (1 - outK);
      drawText(g, text[i], x0 + i * 7 * s, yy, P.red, { scale: s, outline: "#0b0614", shadow: "#3a0410", shadowOffset: 1 });
    }
    g.globalAlpha = (1 - outK) * clamp((T - 0.4) / 0.2, 0, 1);
    drawText(g, "ALWAYS WINS?", VIEW_W / 2, y + 38, P.yellow, { align: "center", outline: "#0b0614" });
    g.globalAlpha = 1;
  }

  private drawCleared(g: CanvasRenderingContext2D, W: World) {
    const T = W.cleared;
    if (T < 0 || T > 1.9) return;
    if (!this.stampCv) {
      const s = 4, text = "CLEARED";
      const w = textWidth(text, s);
      const c = document.createElement("canvas");
      c.width = w + 24;
      c.height = 8 * s + 22;
      const cg = c.getContext("2d")!;
      cg.fillStyle = P.red;
      cg.fillRect(0, 0, c.width, 3);
      cg.fillRect(0, c.height - 3, c.width, 3);
      cg.fillRect(0, 0, 3, c.height);
      cg.fillRect(c.width - 3, 0, 3, c.height);
      drawText(cg, text, 12, 11, P.red, { scale: s });
      // ink speckle: knock out a few pixels so it reads as a rubber stamp
      for (let k = 0; k < 140; k++) {
        cg.clearRect(Math.floor(hash1(k * 13) * c.width), Math.floor(hash1(k * 29) * c.height), 1, 1);
      }
      this.stampCv = c;
    }
    const c = this.stampCv;
    const k = ease.outBack(clamp(T / 0.22, 0, 1));
    const sc = 1 + (1 - k) * 1.8;
    const out = ease.inCubic(clamp((T - 1.5) / 0.4, 0, 1));
    g.save();
    g.globalAlpha = clamp(T / 0.08, 0, 1) * (1 - out);
    g.translate(150, 78);
    g.rotate(-0.14);
    g.scale(sc, sc);
    g.imageSmoothingEnabled = false;
    g.drawImage(c, -c.width / 2, -c.height / 2);
    g.restore();
  }

  // ------------------------------------------------------------------ title card
  drawTitle(g: CanvasRenderingContext2D, W: World, T: number, mode: "demo" | "play", t: number) {
    // red CRT card, like the club's own screens
    g.fillStyle = P.crt;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let y = 0; y < VIEW_H; y += 2) {
      g.fillStyle = "rgba(120,10,0,0.18)";
      g.fillRect(0, y, VIEW_W, 1);
    }
    const ink = "#1a0508";
    const wm = maskPx(this.art.wordmark, 300, ink);
    const wk = ease.outBack(clamp((T - 0.35) / 0.35, 0, 1));
    const wy = Math.round(40 - (1 - wk) * 16);
    g.globalAlpha = clamp((T - 0.3) / 0.12, 0, 1);
    g.drawImage(wm, Math.round((VIEW_W - wm.width) / 2), wy);
    g.globalAlpha = 1;
    // PAST MIDNIGHT typed out
    const title = "PAST MIDNIGHT";
    const n = Math.floor(clamp((T - 0.85) / 0.065, 0, title.length));
    const s = 3;
    const tw = textWidth(title, s);
    const tx = Math.round((VIEW_W - tw) / 2), ty = 148;
    g.fillStyle = ink;
    g.fillRect(tx - 10, ty - 10, tw + 20, 2);
    g.fillRect(tx - 10, ty + 8 * s + 8, tw + 20, 2);
    drawText(g, title.slice(0, n), tx, ty, ink, { scale: s });
    if (n < title.length || Math.floor(t * 3) % 2) {
      g.fillStyle = ink;
      g.fillRect(tx + textWidth(title.slice(0, n), s) + 2, ty, 6 * s / 2, 8 * s);
    }
    // tagline
    if (T > 1.9 || mode === "play") {
      const tg = maskPx(this.art.tagline, 110, ink);
      g.globalAlpha = mode === "play" ? 1 : clamp((T - 1.9) / 0.2, 0, 1);
      g.drawImage(tg, Math.round((VIEW_W - tg.width) / 2), mode === "play" ? 186 : 198);
      g.globalAlpha = 1;
    }
    // the fennec runs along the bottom of the card (loops on the playable title screen)
    const loopT = mode === "play" ? T % 4.5 : T;
    const fx = -30 + loopT * 190;
    if (fx < VIEW_W + 30) {
      const outfit = (mode === "play" ? Math.floor(T / 4.5) % 5 : Outfit.Leather) as Outfit;
      const fr = fennecFrame(outfit, "run", Math.floor(T * 14));
      g.drawImage(fr, Math.round(fx - SPR_OX), Math.round(256 - SPR_OY));
    }
    if (mode === "play") {
      drawMicro(g, "MOVE ARROWS/WASD   JUMP SPACE   DASH SHIFT   POWER E   OUTFITS 1-5   PAUSE P", VIEW_W / 2, 12, ink, 1, "center");
      if (Math.floor(t * 2) % 2 === 0) drawText(g, "PRESS SPACE TO RUN", VIEW_W / 2, 220, ink, { align: "center" });
      drawMicro(g, "CONCEPT / UNOFFICIAL. NOT AFFILIATED WITH MIDNIGHT ARCADE CLUB.", VIEW_W / 2, 262, "#5a1008", 1, "center");
    }
    void W;
  }

  // ------------------------------------------------------------------ end card
  drawEnd(g: CanvasRenderingContext2D, W: World, T: number, mode: "demo" | "play", t: number) {
    g.fillStyle = P.crt;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let y = 0; y < VIEW_H; y += 2) {
      g.fillStyle = "rgba(120,10,0,0.18)";
      g.fillRect(0, y, VIEW_W, 1);
    }
    const ink = "#1a0508";
    const k = (d: number, dur = 0.3) => ease.outBack(clamp((T - d) / dur, 0, 1));
    const a = (d: number) => clamp((T - d) / 0.15, 0, 1);
    // big title
    const s = 4;
    const title = "PAST MIDNIGHT.";
    const tw = textWidth(title, s);
    g.globalAlpha = a(0.12);
    drawText(g, title, Math.round((VIEW_W - tw) / 2), Math.round(18 - (1 - k(0.12)) * 14), ink, { scale: s });
    g.globalAlpha = 1;
    // the collection's REGULAR 03 bust in a CRT frame
    const nft = this.art.nftPxBig[1] ?? this.art.nftPxBig[0];
    if (nft) {
      g.globalAlpha = a(0.3);
      const nx = 40, ny = Math.round(70 + (1 - k(0.3)) * 18);
      this.crtFrame(g, nft, nx, ny, 72, 72, ink);
      drawMicro(g, "REGULAR 03", nx + 36, ny + 78, ink, 1, "center");
      g.globalAlpha = 1;
    }
    // the fennec at 2x, trying on every outfit
    const o = Math.floor(Math.max(0, T - 0.4) / 0.5) % 5;
    const fr = fennecFrame(o as Outfit, "idle", Math.floor(T * 5));
    g.globalAlpha = a(0.4);
    const fx = 160, fy = 168;
    if ((T - 0.4) % 0.5 < 0.06 && T > 0.45) g.drawImage(this.glowFor(OUTFITS[o].color), fx - 40, fy - 96);
    g.drawImage(fr, fx - SPR_OX * 2, fy - SPR_OY * 2, fr.width * 2, fr.height * 2);
    drawMicro(g, OUTFITS[o].name, fx, fy + 6, ink, 1, "center");
    g.globalAlpha = 1;
    // copy
    const cx = 222;
    const lines: [string, number, number][] = [
      ["A game concept for", 78, 0.5],
      ["Midnight Arcade Club,", 92, 0.56],
      ["by Encore Studio", 106, 0.62],
    ];
    for (const [txt, y, d] of lines) {
      g.globalAlpha = a(d);
      drawText(g, txt, cx, Math.round(y + (1 - k(d)) * 8), ink);
    }
    g.globalAlpha = a(0.8);
    g.fillStyle = ink;
    g.fillRect(cx, 122, 226, 2);
    drawText(g, "3,333 fennecs.", cx, 132, ink);
    drawText(g, "Coming to Robinhood.", cx, 146, ink);
    g.globalAlpha = a(0.95);
    const tg = maskPx(this.art.tagline, 132, ink);
    g.drawImage(tg, cx, 166);
    if (mode === "play") {
      g.globalAlpha = a(0.9);
      drawText(g, `SCORE ${W.score}   MAX COMBO x${W.maxMult}`, VIEW_W / 2, 210, ink, { align: "center" });
      if (Math.floor(t * 2) % 2 === 0) drawText(g, "PRESS R TO RUN IT BACK", VIEW_W / 2, 224, ink, { align: "center" });
    }
    // disclaimer
    g.globalAlpha = a(1.1);
    g.fillStyle = "rgba(26,5,8,0.12)";
    g.fillRect(28, 240, VIEW_W - 56, 22);
    g.fillStyle = ink;
    g.fillRect(28, 240, VIEW_W - 56, 1);
    drawMicro(g, "CONCEPT / UNOFFICIAL. NOT AFFILIATED WITH OR ENDORSED BY MIDNIGHT ARCADE CLUB.", VIEW_W / 2, 245, ink, 1, "center");
    drawMicro(g, "FENNEC ART AND BRAND BELONG TO MIDNIGHT ARCADE CLUB (@MIDNIGHTARCADEC).", VIEW_W / 2, 253, "#4a0a08", 1, "center");
    g.globalAlpha = 1;
    // white flash fading out over the card
    const fl = 1 - clamp(T / 0.45, 0, 1);
    if (fl > 0) {
      g.fillStyle = rgba("#ffffff", ease.inQuad(fl));
      g.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  private glowCache = new Map<string, HTMLCanvasElement>();
  private glowFor(color: string): HTMLCanvasElement {
    let c = this.glowCache.get(color);
    if (!c) {
      c = document.createElement("canvas");
      c.width = 80;
      c.height = 100;
      const g = c.getContext("2d")!;
      const gr = g.createRadialGradient(40, 50, 0, 40, 50, 46);
      gr.addColorStop(0, rgba("#ffffff", 0.9));
      gr.addColorStop(0.4, rgba(color, 0.5));
      gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr;
      g.fillRect(0, 0, 80, 100);
      this.glowCache.set(color, c);
    }
    return c;
  }

  private drawTimeUp(g: CanvasRenderingContext2D, W: World, t: number) {
    g.fillStyle = "rgba(6,3,12,0.7)";
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    const k = ease.outBack(clamp(W.phaseT / 0.4, 0, 1));
    drawText(g, "12:00", VIEW_W / 2, 80 - (1 - k) * 30, P.red, { align: "center", scale: 4, outline: "#0b0614" });
    drawText(g, "THE DOORS CLOSED.", VIEW_W / 2, 130, "#fff6ec", { align: "center" });
    if (Math.floor(t * 2) % 2 === 0) drawText(g, "PRESS R TO TRY AGAIN", VIEW_W / 2, 150, P.pink, { align: "center" });
    void prog;
  }
}
