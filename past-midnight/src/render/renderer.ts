// Frame composition: world canvas (with margin) + HUD canvas -> WebGL post-process.

import { clamp, ease } from "../core/math";
import { MARGIN, VIEW_H, VIEW_W } from "../game/constants";
import type { World } from "../game/world";
import type { Art } from "./art";
import { City } from "./background";
import { Hud } from "./hud";
import { hexToRgb } from "./palette";
import { Post } from "./post";
import { SceneRenderer } from "./scene";

export class Renderer {
  worldCv = document.createElement("canvas");
  hudCv = document.createElement("canvas");
  private wctx: CanvasRenderingContext2D;
  private hctx: CanvasRenderingContext2D;
  city: City;
  scene: SceneRenderer;
  hud: Hud;
  post: Post;
  /** title-card CRT power-on and glitch, driven by main */
  power = { x: 1, y: 1 };
  glitch = 0;

  constructor(out: HTMLCanvasElement, private W: World, art: Art, preserve: boolean) {
    this.worldCv.width = VIEW_W + MARGIN * 2;
    this.worldCv.height = VIEW_H + MARGIN * 2;
    this.hudCv.width = VIEW_W;
    this.hudCv.height = VIEW_H;
    this.wctx = this.worldCv.getContext("2d", { willReadFrequently: true })!;
    this.hctx = this.hudCv.getContext("2d")!;
    this.wctx.imageSmoothingEnabled = false;
    this.hctx.imageSmoothingEnabled = false;
    this.city = new City(W.level.length + 600, art);
    this.scene = new SceneRenderer(W, art, this.city);
    this.hud = new Hud(art);
    this.post = new Post(out, preserve);
  }

  setWorld(W: World) {
    this.W = W;
    this.scene = new SceneRenderer(W, (this.scene as unknown as { art: Art }).art, this.city);
  }

  render(mode: "demo" | "play", titleT: number) {
    const W = this.W;
    const t = W.rtime;
    const g = this.wctx;
    const camX = W.cam.x, camY = W.cam.y;
    const camIX = Math.floor(camX), camIY = Math.floor(camY);
    const fx = camX - camIX, fy = camY - camIY;

    // ---- world layer
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "#05020b";
    g.fillRect(0, 0, this.worldCv.width, this.worldCv.height);
    g.setTransform(1, 0, 0, 1, MARGIN, MARGIN);
    this.city.draw(g, camX, camY, fx, fy, t, W.chaos, W.lightning);
    this.scene.draw(g, camIX, camIY, t);
    g.setTransform(1, 0, 0, 1, MARGIN, MARGIN);
    this.city.drawGroundFog(g, camX, camY, fx, fy, t);
    this.city.drawRain(g, camX, camY, fx, fy, t, W.chaos);
    this.city.drawForeground(g, camX, camY, fx, fy, t);
    // REVEAL tint: the world goes cool while time slows
    if (W.revealVis > 0.01) {
      g.globalCompositeOperation = "multiply";
      g.fillStyle = `rgba(150,220,255,${0.35 * W.revealVis})`;
      g.fillRect(-MARGIN, -MARGIN, this.worldCv.width, this.worldCv.height);
      g.globalCompositeOperation = "source-over";
    }
    // slow-mo vignette tint
    if (W.timeScale < 0.9) {
      g.fillStyle = `rgba(40,0,60,${(1 - W.timeScale) * 0.18})`;
      g.fillRect(-MARGIN, -MARGIN, this.worldCv.width, this.worldCv.height);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);

    // ---- HUD layer
    this.hud.draw(this.hctx, W, t, mode, titleT);

    // ---- post
    const p = W.player;
    const shX = clamp(W.cam.shakeX, -MARGIN + 1.5, MARGIN - 1.5);
    const shY = clamp(W.cam.shakeY, -MARGIN + 1.5, MARGIN - 1.5);
    const fl = W.flashT > 0 ? W.flashAlpha * ease.inQuad(W.flashT / W.flashDur) : 0;
    const [fr, fg, fb] = hexToRgb(W.flashColor);
    const hudless = W.phase === "title" || W.phase === "end";
    this.post.render(this.worldCv, this.hudCv, {
      offX: fx + shX,
      offY: fy + shY,
      zoom: hudless ? 1 : W.cam.zoom,
      zoomCX: clamp(p.cx - camX, 60, VIEW_W - 60),
      zoomCY: clamp(p.cy - camY, 50, VIEW_H - 40),
      rot: hudless ? 0 : W.cam.rot,
      ab: W.ab,
      flash: [fr / 255, fg / 255, fb / 255, clamp(fl, 0, 1)],
      powerX: this.power.x,
      powerY: this.power.y,
      glitch: this.glitch,
      frame: W.frame,
      bloomBoost: hudless ? 0.22 : 1 + W.chaos * 0.08 + (W.phase === "boss" ? 0.1 : 0),
      hudBloom: hudless ? 1 : 0.3,
    });
  }
}
