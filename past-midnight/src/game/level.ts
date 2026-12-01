// The rooftop route to the Midnight Arcade. Pure data + a tiny builder DSL.
// Positions were tuned with scripts/sim.ts so the attract-mode run lands its big moments on the beat.

import { Rect } from "../core/math";
import { WORLD_BOTTOM } from "./constants";

export interface Building { x: number; w: number; top: number; style: number; seed: number }
export interface Block extends Rect { kind: "penthouse" | "billboard" | "tank" | "wall" }
export interface Ledge { x: number; y: number; w: number; kind: "ac" | "scaffold" | "vent" }
export interface Hidden { x: number; y: number; w: number }
export interface LaserGate { x: number; y0: number; y1: number; mode: "always" | "beat"; offset: number; credited?: boolean }
export interface Puddle { x: number; y: number; w: number }
export interface RoofSign { x: number; y: number; text: string; color: string; seed: number }
export interface Prop { kind: PropKind; x: number; y: number; seed: number; flip?: boolean }
export type PropKind = "ac" | "antenna" | "dish" | "vent" | "tank" | "skylight" | "pipe" | "door" | "rail" | "chimney" | "crate" | "billboard";

export type SpawnDef =
  | { kind: "drone"; x: number; y: number; range: number; speed?: number; phase?: number }
  | { kind: "bouncer"; x: number; range: number }
  | { kind: "sign"; x: number; y: number; text: string; color: string; trigger: number; slowmo?: boolean }
  | { kind: "coin"; x: number; y: number };

export type Trigger =
  | { kind: "dialogue"; x: number; line: number }
  | { kind: "checkpoint"; x: number; y: number }
  | { kind: "arena"; x: number }
  | { kind: "chaos"; x: number; level: number };

export interface Level {
  buildings: Building[];
  blocks: Block[];
  ledges: Ledge[];
  hidden: Hidden[];
  lasers: LaserGate[];
  puddles: Puddle[];
  roofSigns: RoofSign[];
  props: Prop[];
  spawns: SpawnDef[];
  triggers: Trigger[];
  solids: Rect[];
  arena: { x0: number; camX: number; floor: number; bossX: number; doorX: number; arcadeX: number; arcadeW: number; arcadeTop: number };
  length: number;
  spawn: { x: number; y: number };
}

export const DIALOGUE = [
  { text: "WE DON'T WAIT IN LINE.", portrait: 0 },
  { text: "HE DOESN'T DRIVE. HE ARRIVES.", portrait: 3 },
  { text: "DRESSED FOR MIDNIGHT.", portrait: 0 },
];

class Builder {
  L: Level = {
    buildings: [], blocks: [], ledges: [], hidden: [], lasers: [], puddles: [], roofSigns: [], props: [],
    spawns: [], triggers: [], solids: [],
    arena: { x0: 0, camX: 0, floor: 0, bossX: 0, doorX: 0, arcadeX: 0, arcadeW: 0, arcadeTop: 0 }, length: 0, spawn: { x: 0, y: 0 },
  };
  private seed = 11;
  roof(x: number, w: number, top: number, style = 0) {
    this.L.buildings.push({ x, w, top, style, seed: this.seed++ * 7919 });
    return this;
  }
  block(x: number, y: number, w: number, h: number, kind: Block["kind"]) {
    this.L.blocks.push({ x, y, w, h, kind });
    return this;
  }
  ledge(x: number, y: number, w: number, kind: Ledge["kind"] = "ac") {
    this.L.ledges.push({ x, y, w, kind });
    return this;
  }
  hidden(x: number, y: number, w: number) {
    this.L.hidden.push({ x, y, w });
    return this;
  }
  laser(x: number, y0: number, y1: number, mode: LaserGate["mode"] = "always", offset = 0) {
    this.L.lasers.push({ x, y0, y1, mode, offset });
    return this;
  }
  puddle(x: number, y: number, w: number) {
    this.L.puddles.push({ x, y, w });
    return this;
  }
  /** big neon letters on a scaffold at the back of a roof (they light the scene) */
  roofSign(x: number, y: number, text: string, color: string) {
    this.L.roofSigns.push({ x, y, text, color, seed: this.seed++ * 7 });
    return this;
  }
  prop(kind: PropKind, x: number, y: number, flip = false) {
    this.L.props.push({ kind, x, y, seed: this.seed++ * 104729, flip });
    return this;
  }
  drone(x: number, y: number, range = 40, speed = 30, phase = 0) {
    this.L.spawns.push({ kind: "drone", x, y, range, speed, phase });
    return this;
  }
  bouncer(x: number, range = 30) {
    this.L.spawns.push({ kind: "bouncer", x, range });
    return this;
  }
  sign(x: number, y: number, text: string, color: string, trigger: number, slowmo = false) {
    this.L.spawns.push({ kind: "sign", x, y, text, color, trigger, slowmo });
    return this;
  }
  coins(x: number, y: number, n: number, dx = 14, arc = 0) {
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0.5;
      this.L.spawns.push({ kind: "coin", x: x + i * dx, y: y - Math.sin(t * Math.PI) * arc });
    }
    return this;
  }
  trigger(t: Trigger) {
    this.L.triggers.push(t);
    return this;
  }
  build(): Level {
    const L = this.L;
    for (const b of L.buildings) L.solids.push({ x: b.x, y: b.top, w: b.w, h: WORLD_BOTTOM - b.top });
    for (const b of L.blocks) L.solids.push({ x: b.x, y: b.y, w: b.w, h: b.h });
    L.length = Math.max(...L.buildings.map((b) => b.x + b.w));
    return L;
  }
}

export function buildLevel(): Level {
  const B = new Builder();
  const K = "#ff3fa4", C = "#3ff0ff", Y = "#ffcc66";

  // ---------------------------------------------------------------- A: drop-in and warm-up (bars 0-2)
  B.roof(-240, 560, 200, 0)
    .prop("antenna", -150, 200).prop("tank", -80, 200).prop("ac", 20, 200).prop("vent", 230, 200)
    .prop("rail", 270, 200).puddle(150, 200, 34).puddle(60, 200, 22)
    .trigger({ kind: "checkpoint", x: 0, y: 200 })
    .trigger({ kind: "dialogue", x: 136, line: 0 })
    .coins(334, 176, 4, 15, 18);
  B.roofSign(150, 200, "24 HR", "#ff2a2a");
  B.roofSign(560, 212, "DINER", "#ff3fa4");
  B.roof(392, 300, 212, 1)
    .prop("ac", 420, 212).prop("dish", 650, 212, true).prop("vent", 600, 212).puddle(560, 212, 40)
    .drone(500, 170, 4, 12)
    .coins(560, 196, 4, 14);
  B.roof(736, 92, 206, 2)
    .prop("chimney", 760, 206);
  B.coins(846, 140, 5, 18, 14);
  // ---------------------------------------------------------------- B: outfit showcase (bars 2-6)
  B.roofSign(1200, 196, "LAUNDRY", "#3ff0ff");
  B.roofSign(1470, 196, "OPEN", "#ffcc66");
  B.roof(968, 640, 196, 4)
    .prop("vent", 1000, 196).prop("ac", 1180, 196).puddle(1140, 196, 40).prop("crate", 1560, 196).prop("antenna", 1590, 196)
    .trigger({ kind: "checkpoint", x: 990, y: 196 })
    .laser(1090, 98, 196, "always").laser(1112, 98, 196, "always")
    .bouncer(1300, 10)
    .drone(1440, 150, 4, 12).drone(1540, 150, 4, 12, 1.1)
    .coins(1380, 180, 3, 14);
  // hidden platforms over the void (SHADES)
  B.hidden(1628, 186, 48).hidden(1708, 176, 48).hidden(1790, 186, 48);
  B.roofSign(2120, 194, "VIDEO", "#ffcc66");
  B.roof(1866, 456, 194, 5)
    .prop("antenna", 1890, 194).prop("tank", 2260, 194).puddle(2020, 194, 46)
    .trigger({ kind: "checkpoint", x: 1890, y: 194 })
    .drone(1990, 152, 5, 16, 0).drone(2026, 138, 5, 16, 1.2).drone(2062, 154, 5, 16, 2.1).drone(2098, 140, 5, 16, 3.0)
    .bouncer(2224, 8);
  // ---------------------------------------------------------------- C: combo climb and chaos (bars 6-12)
  B.roof(2376, 236, 200, 6)
    .prop("ac", 2390, 200).puddle(2460, 200, 40)
    .trigger({ kind: "dialogue", x: 2390, line: 1 })
    .sign(2440, 106, "DINER", K, 40)
    .drone(2530, 160, 3, 14);
  // tower: stomp -> bounce -> wall-kick up its face
  B.roof(2612, 196, 108, 3)
    .prop("antenna", 2790, 108).prop("rail", 2700, 108)
    .trigger({ kind: "chaos", x: 2616, level: 1 })
    .trigger({ kind: "checkpoint", x: 2660, y: 108 })
    .coins(2640, 88, 4, 14)
    .drone(2760, 70, 3, 14);
  B.coins(2830, 84, 5, 18, 10);
  B.roofSign(2990, 186, "MOTEL", "#ff3fa4");
  B.roof(2940, 410, 186, 7)
    .prop("skylight", 3210, 186).puddle(3120, 186, 38)
    .laser(3060, 96, 186, "beat", 0)
    .sign(3180, 92, "24 HR", Y, 60, true)
    .coins(2980, 168, 4, 14)
    .bouncer(3290, 8)
    .trigger({ kind: "checkpoint", x: 2960, y: 186 });
  B.drone(3424, 160, 2, 14, 0.5);
  B.roofSign(3700, 196, "ARCADE", "#3ff0ff");
  B.roof(3436, 400, 196, 0)
    .prop("ac", 3460, 196).prop("vent", 3780, 196).puddle(3700, 196, 44)
    .trigger({ kind: "chaos", x: 3450, level: 2 })
    .drone(3580, 152, 0, 10).drone(3612, 152, 0, 10, 1).drone(3644, 152, 0, 10, 2)
    .coins(3680, 150, 4, 14, 12)
    .sign(3730, 100, "VIDEO", C, 58)
    .coins(3760, 178, 3, 14);
  B.drone(3866, 166, 3, 14, 0.3);
  B.roofSign(3930, 202, "->", "#ff2a2a");
  B.roof(3900, 236, 202, 1)
    .prop("antenna", 3920, 202).puddle(4080, 202, 40)
    .drone(4034, 156, 0, 10).drone(4066, 156, 0, 10, 1.3)
    .coins(3940, 184, 3, 13).coins(4090, 150, 2, 14)
    .sign(3960, 106, "LAUNDRY", K, 40);

  // ---------------------------------------------------------------- D: THE HOUSE + the arcade door
  const arenaX = 4190;
  B.roof(arenaX, 920, 200, 8)
    .trigger({ kind: "checkpoint", x: arenaX + 30, y: 200 })
    .trigger({ kind: "arena", x: arenaX + 112 })
    .puddle(arenaX + 90, 200, 50).puddle(arenaX + 250, 200, 40);
  // The arcade's storefront faces the camera, so it is scenery; an end wall stops the player.
  B.block(arenaX + 900, 0, 30, 200, "wall");
  // THE HOUSE stands right in front of the arcade's door
  B.L.arena = {
    x0: arenaX, camX: arenaX + 46, floor: 200, bossX: arenaX + 336, doorX: arenaX + 420,
    arcadeX: arenaX + 350, arcadeW: 550, arcadeTop: 40,
  };

  B.L.spawn = { x: 132, y: -70 };
  return B.build();
}
