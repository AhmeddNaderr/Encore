// Procedural pixel sprites. The fennec matches the collection: orange fur ramp from the REGULAR 03 NFT,
// cream throat and inner ears, black-tipped tail, and the brand logo's profile (huge ears swept back,
// long muzzle). Each outfit recolours the clothes and adds its accessory. Frames are cached canvases.

import { TAU } from "../core/math";
import { Outfit } from "../game/constants";
import { col, Col, mixCol, Raster, shade } from "./raster";
import { FUR } from "./palette";

export const SPR_W = 44;
export const SPR_H = 46;
export const SPR_OX = 22; // feet centre
export const SPR_OY = 43;

type V2 = [number, number];
interface Pose {
  hip: V2;
  lean: number;
  legF: { knee?: V2; foot: V2 };
  legB: { knee?: V2; foot: V2 };
  armF: { hand: V2; elbow?: V2 };
  armB: { hand: V2; elbow?: V2 };
  head: V2; // offset of the neck from the default
  ears: number; // extra sweep back
  tail: number; // tail lift angle
  squint?: boolean;
  crouch?: number;
}

interface OutfitLook {
  jacket: string;
  jacketDark: string;
  jacketLight: string;
  pants: string;
  pantsDark: string;
  shoes: string;
  shoesLight: string;
  hands: string | null; // null = fur
  hair: string;
  hairLight: string;
  hairStyle: "swoop" | "spiky" | "none";
  stripes?: string;
  shirt?: string;
  tie?: string;
  trim?: string;
}

const LOOKS: Record<Outfit, OutfitLook> = {
  [Outfit.Leather]: {
    jacket: "#17131f", jacketDark: "#0b0910", jacketLight: "#4a4262", pants: "#262a44", pantsDark: "#171a2c",
    shoes: "#ece6f2", shoesLight: "#ffffff", hands: null, hair: "#f3efe6", hairLight: "#ffffff", hairStyle: "spiky", trim: "#c9c2dc",
  },
  [Outfit.Shades]: {
    jacket: "#6a3420", jacketDark: "#43200f", jacketLight: "#9a5a36", pants: "#15121c", pantsDark: "#0b0910",
    shoes: "#15121c", shoesLight: "#3a3450", hands: null, hair: "#3a1a14", hairLight: "#6b3524", hairStyle: "swoop", shirt: "#f2e8dc",
  },
  [Outfit.Mask]: {
    jacket: "#1c1828", jacketDark: "#0e0c16", jacketLight: "#3b3452", pants: "#1c1828", pantsDark: "#0e0c16",
    shoes: "#0e0c16", shoesLight: "#3b3452", hands: "#14111c", hair: "#14111c", hairLight: "#2a2438", hairStyle: "none",
  },
  [Outfit.Pinstripe]: {
    jacket: "#2a2840", jacketDark: "#18172a", jacketLight: "#45426a", pants: "#2a2840", pantsDark: "#18172a",
    shoes: "#3a1d14", shoesLight: "#6b3524", hands: null, hair: "#3a1a14", hairLight: "#6b3524", hairStyle: "swoop",
    stripes: "#8a86b4", shirt: "#f4ece0", tie: "#c4161c",
  },
  [Outfit.PinkSuit]: {
    jacket: "#ff5fb4", jacketDark: "#c22f82", jacketLight: "#ffa0d4", pants: "#ff5fb4", pantsDark: "#c22f82",
    shoes: "#f5f0f8", shoesLight: "#ffffff", hands: "#16121e", hair: "#fbf4ea", hairLight: "#ffffff", hairStyle: "spiky", shirt: "#1a1424",
  },
};

const OUT = col(FUR.outline);
const C = {
  fur: col(FUR.base), furL: col(FUR.light), furD: col(FUR.dark), furDD: col(FUR.deep), cream: col(FUR.cream),
  pale: col(FUR.pale), earIn: col(FUR.earIn), earInD: col(FUR.earInDark), nose: col(FUR.nose), eye: col(FUR.eye),
  tip: col(FUR.tailTip), white: col("#ffffff"),
};

function ik(h: V2, f: V2, l1: number, l2: number, bend: number): V2 {
  const dx = f[0] - h[0], dy = f[1] - h[1];
  let d = Math.hypot(dx, dy);
  d = Math.max(0.01, Math.min(d, l1 + l2 - 0.05));
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  const base = Math.atan2(dy, dx);
  const ang = base + bend * a;
  return [h[0] + Math.cos(ang) * l1, h[1] + Math.sin(ang) * l1];
}

// ------------------------------------------------------------------ poses
function standing(): Pose {
  return {
    hip: [0, 10], lean: 0,
    legF: { foot: [2, 0] }, legB: { foot: [-2, 0] },
    armF: { hand: [3, 11] }, armB: { hand: [-3, 11] },
    head: [0, 0], ears: 0, tail: 0,
  };
}

function poseFor(anim: string, i: number): Pose {
  const p = standing();
  switch (anim) {
    case "idle": {
      const b = [0, 0, -1, -1][i % 4];
      p.hip = [0, 10 + b];
      p.head = [0, b];
      p.armF.hand = [3, 11 + b];
      p.armB.hand = [-3, 11 + b];
      p.tail = [0, 0.1, 0.2, 0.1][i % 4];
      p.ears = i === 3 ? -0.15 : 0;
      break;
    }
    case "run":
    case "enter": {
      const a = (i / 8) * TAU;
      const s = Math.sin(a), c = Math.cos(a);
      const bob = Math.abs(Math.sin(a)) * -1 + 1;
      p.lean = 2;
      p.hip = [0, 9.5 + bob];
      const foot = (ph: number): V2 => {
        const ss = Math.sin(ph), cc = Math.cos(ph);
        return [6.5 * ss, cc > 0 ? 4.2 * cc : 0];
      };
      p.legF.foot = foot(a);
      p.legB.foot = foot(a + Math.PI);
      p.armF.hand = [-4.5 * s + 3, 12.5 + bob + Math.max(0, -s) * 2];
      p.armB.hand = [4.5 * s + 1, 12.5 + bob + Math.max(0, s) * 2];
      p.head = [1, bob];
      p.ears = 0.35;
      p.tail = 0.55 + 0.15 * c;
      break;
    }
    case "jump":
      p.hip = [0, 12];
      p.lean = 1;
      p.legF = { foot: [4, 7] };
      p.legB = { foot: [-3, 3] };
      p.armF.hand = [4, 21];
      p.armB.hand = [-5, 17];
      p.head = [1, 1];
      p.ears = 0.25 + i * 0.1;
      p.tail = 0.9;
      break;
    case "fall":
      p.hip = [0, 11];
      p.legF = { foot: [3, 1] };
      p.legB = { foot: [-3, 2.5] };
      p.armF.hand = [6, 18 + i];
      p.armB.hand = [-6, 17 + i];
      p.head = [0, 0];
      p.ears = -0.25 - i * 0.1;
      p.tail = 1.2;
      break;
    case "wall":
      p.hip = [-1, 11];
      p.lean = -1;
      p.legF = { foot: [3, 4] };
      p.legB = { foot: [-1, 1] };
      p.armF.hand = [5, 20];
      p.armB.hand = [4, 14];
      p.head = [-1, 0];
      p.ears = -0.3;
      p.tail = 1.0;
      break;
    case "dash":
      p.hip = [-1, 11];
      p.lean = 6;
      p.legF = { foot: [-5, 6] };
      p.legB = { foot: [-9, 9] };
      p.armF.hand = [-6, 15];
      p.armB.hand = [-9, 16];
      p.head = [5, -2];
      p.ears = 0.9;
      p.tail = 0.0;
      p.squint = true;
      break;
    case "charge":
      p.hip = [-1, 8 + (i % 2) * 0.0];
      p.lean = 3;
      p.crouch = 2;
      p.legF = { foot: [4, 0] };
      p.legB = { foot: [-5, 0] };
      p.armF.hand = [5, 13];
      p.armB.hand = [-4, 9];
      p.head = [2, -3];
      p.ears = 0.55;
      p.tail = 0.3;
      p.squint = true;
      break;
    case "bash":
      p.hip = [0, 9];
      p.lean = 6;
      p.legF = { foot: [5, 1] };
      p.legB = { foot: [-8, 2] };
      p.armF.hand = [9, 14];
      p.armB.hand = [-5, 12];
      p.head = [4, -3];
      p.ears = 0.95;
      p.tail = 0.1;
      p.squint = true;
      break;
    case "shine":
      p.hip = [0, 10];
      p.legF = { foot: [4, 0] };
      p.legB = { foot: [-4, 0] };
      p.armF.hand = [9, 23];
      p.armB.hand = [-9, 23];
      p.head = [0, 1];
      p.ears = -0.3;
      p.tail = 1.1;
      break;
    case "hurt":
      p.hip = [-1, 10];
      p.lean = -3;
      p.legF = { foot: [4, 2] };
      p.legB = { foot: [-2, 0] };
      p.armF.hand = [7, 17];
      p.armB.hand = [-7, 19];
      p.head = [-3, 1];
      p.ears = -0.6;
      p.tail = 1.3;
      p.squint = true;
      break;
  }
  return p;
}

// ------------------------------------------------------------------ drawing
function drawLimb(r: Raster, a: V2, b: V2, c: V2, colA: Col, thick = 2) {
  r.line(a[0], a[1], b[0], b[1], colA, thick);
  r.line(b[0], b[1], c[0], c[1], colA, thick);
}

function drawTail(r: Raster, hip: V2, lift: number) {
  // bushy fennec tail rooted at the lower back, curving back; black tip
  const base: V2 = [hip[0] - 3.0, hip[1] + 3.0];
  const ang = Math.PI + 0.55 - lift * 0.75;
  const len = 9;
  const dir: V2 = [Math.cos(ang), Math.sin(ang)];
  const nrm: V2 = [-dir[1], dir[0]];
  const width = (t: number) => 1.1 + Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.8) * 2.2;
  // rest: hangs and curls the tip up; running: streams straight back
  const bend = (t: number) => -Math.sin(t * Math.PI * 0.9) * (2.4 - lift * 1.8) + t * t * (1.2 - lift) * 2.2;
  const top: V2[] = [], bot: V2[] = [];
  const steps = 8;
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const cx = base[0] + dir[0] * len * t + nrm[0] * bend(t), cy = base[1] + dir[1] * len * t + nrm[1] * bend(t);
    top.push([cx + nrm[0] * width(t), cy + nrm[1] * width(t)]);
    bot.push([cx - nrm[0] * width(t) * 0.8, cy - nrm[1] * width(t) * 0.8]);
  }
  r.poly([...top, ...bot.reverse()], C.furD);
  r.poly([...top, [base[0] + dir[0] * len, base[1] + dir[1] * len], [base[0], base[1]]], C.fur, true);
  for (let k = 1; k < steps - 2; k += 2) r.paint(top[k][0] - nrm[0] * 0.8, top[k][1] - nrm[1] * 0.8, C.furL);
  const tip: V2 = [base[0] + dir[0] * len + nrm[0] * bend(1), base[1] + dir[1] * len + nrm[1] * bend(1)];
  r.ellipse(tip[0] - dir[0] * 1.5, tip[1] - dir[1] * 1.5, 2.4, 2.4, C.tip, true);
  r.ellipse(tip[0] - dir[0] * 0.4, tip[1] - dir[1] * 0.4, 1.7, 1.7, C.tip);
}

function earPoly(base0: V2, base1: V2, tip: V2, bulge: number): V2[] {
  // a broad triangle with a slightly convex outer edge
  const mid: V2 = [(base0[0] + tip[0]) / 2, (base0[1] + tip[1]) / 2];
  const dx = tip[0] - base0[0], dy = tip[1] - base0[1];
  const len = Math.hypot(dx, dy) || 1;
  const out: V2 = [mid[0] - (dy / len) * bulge, mid[1] + (dx / len) * bulge];
  return [base0, out, tip, base1];
}

function drawHead(r: Raster, N: V2, look: OutfitLook, outfit: Outfit, ears: number, squint: boolean) {
  const [nx, ny] = N;
  const sw = ears; // 0 = upright-ish, 1 = flat back for speed
  // far ear: behind and to the back, darker
  {
    const b0: V2 = [nx - 5.0, ny + 5.6], b1: V2 = [nx - 0.6, ny + 7.8];
    const tip: V2 = [nx - 8.6 - sw * 4.5, ny + 17.4 - sw * 3.2];
    r.poly(earPoly(b0, b1, tip, 1.2), C.furD);
    const i0: V2 = [b0[0] + 1.4, b0[1] + 1.2], i1: V2 = [b1[0] - 1.2, b1[1] + 0.4];
    r.poly([i0, [tip[0] + 1.0, tip[1] - 2.0], i1], C.earInD, true);
  }
  // cranium
  r.ellipse(nx + 1.0, ny + 5.0, 4.8, 4.2, C.fur);
  // muzzle: long and slightly down, like the brand mark
  r.poly([[nx + 3.0, ny + 7.4], [nx + 10.6, ny + 3.9], [nx + 10.2, ny + 2.1], [nx + 2.6, ny + 1.4]], C.fur);
  r.poly([[nx + 3.2, ny + 3.0], [nx + 10.0, ny + 2.6], [nx + 9.4, ny + 1.8], [nx + 3.0, ny + 1.2]], C.cream);
  // throat (cream) kept small so it reads as a chest tuft, not a beard
  r.poly([[nx - 1.5, ny + 2.6], [nx + 3.2, ny + 2.2], [nx + 1.6, ny + 0.0], [nx - 1.0, ny + 0.6]], C.cream);
  r.set(nx + 1.5, ny + 0.2, C.pale);
  // shading under the jaw and on the back of the skull
  r.set(nx - 3.4, ny + 4.0, C.furD);
  r.set(nx - 3.4, ny + 5.0, C.furD);
  r.set(nx - 3.0, ny + 3.0, C.furD);
  r.set(nx - 2.6, ny + 7.2, C.furD);
  // forehead + muzzle top highlight
  r.set(nx + 2, ny + 8.2, C.furL);
  r.set(nx + 3, ny + 7.8, C.furL);
  r.set(nx + 5, ny + 6.4, C.furL);
  r.set(nx + 6, ny + 5.9, C.furL);
  r.set(nx + 7, ny + 5.4, C.furL);
  // near ear: the big broad triangle
  {
    const b0: V2 = [nx - 2.6, ny + 7.6], b1: V2 = [nx + 3.6, ny + 8.4];
    const tip: V2 = [nx - 3.8 - sw * 6.0, ny + 21.0 - sw * 4.0];
    r.poly(earPoly(b0, b1, tip, 1.4), C.fur);
    const i0: V2 = [b0[0] + 1.6, b0[1] + 1.0], i1: V2 = [b1[0] - 1.6, b1[1] + 0.6];
    r.poly([i0, [tip[0] + 0.6, tip[1] - 2.6], i1], C.earIn, true);
    r.line(b1[0] - 0.4, b1[1] + 0.2, tip[0] + 0.6, tip[1] - 0.6, C.furL, 1);
  }
  // nose + mouth
  r.set(nx + 10.6, ny + 3.6, C.nose);
  r.set(nx + 10.0, ny + 3.9, C.nose);
  r.set(nx + 10.6, ny + 2.8, C.nose);
  r.set(nx + 8.0, ny + 2.0, C.furDD);
  r.set(nx + 7.0, ny + 2.2, C.furDD);

  const ex = nx + 4.4, ey = ny + 5.4;
  if (outfit === Outfit.Mask) {
    // black ski mask over the head and upper muzzle; glowing red eyes
    const m = col(look.jacket), ml = col(look.jacketLight);
    r.ellipse(nx + 1.0, ny + 5.1, 5.0, 4.4, m, true);
    r.poly([[nx + 3.0, ny + 7.5], [nx + 8.6, ny + 4.6], [nx + 8.2, ny + 3.0], [nx + 2.6, ny + 2.8]], m, true);
    r.set(nx, ny + 8.6, ml);
    r.set(nx + 1, ny + 8.8, ml);
    r.set(nx - 2, ny + 8.0, ml);
    r.rect(Math.round(ex - 2), Math.round(ey), Math.round(ex + 1), Math.round(ey), col("#2a0408"));
    r.set(ex, ey, col("#ff2a2a"));
    r.set(ex - 1, ey, col("#ff7a6a"));
    r.set(ex + 1, ey, col("#c4161c"));
    return;
  }
  if (squint) {
    r.set(ex - 1, ey, C.furDD);
    r.set(ex, ey, C.nose);
    r.set(ex + 1, ey + 0.4, C.nose);
  } else {
    r.set(ex, ey, C.nose);
    r.set(ex, ey + 1, C.nose);
    r.set(ex + 1, ey + 1, C.nose);
    r.set(ex - 1, ey, C.furDD);
    r.set(ex + 1, ey, C.eye);
  }
  r.set(ex - 1, ey + 2, C.furDD);
  r.set(ex, ey + 2, C.furDD);
  r.set(ex + 1, ey + 2, C.furDD);

  if (outfit === Outfit.Shades) {
    const red = col("#e01e2a"), dk = col("#5a0610"), gl = col("#ffd8d8");
    r.rect(Math.round(ex - 3), Math.round(ey), Math.round(ex + 3), Math.round(ey + 1), red);
    r.set(ex + 3, ey + 2, red);
    r.rect(Math.round(ex - 3), Math.round(ey - 1), Math.round(ex), Math.round(ey - 1), dk);
    r.set(ex + 1, ey + 1, gl);
    r.set(ex + 2, ey + 1, gl);
    r.set(ex - 4, ey + 1, dk);
    r.set(ex - 5, ey + 1, dk);
  } else if (outfit === Outfit.PinkSuit) {
    const pk = col("#ff3fa4"), lt = col("#ffe0f0");
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, 1], [1, 1], [-1, -1], [1, -1]]) r.set(ex + dx, ey + dy, pk);
    r.set(ex, ey, lt);
    r.set(ex - 2, ey + 1, pk);
    r.set(ex - 3, ey + 1, pk);
  }
  const h = col(look.hair), hl = col(look.hairLight);
  if (look.hairStyle === "swoop") {
    r.poly([[nx - 2.8, ny + 7.8], [nx + 4.4, ny + 9.4], [nx + 5.4, ny + 7.8], [nx + 1.4, ny + 7.0], [nx - 2.4, ny + 6.4]], h);
    r.set(nx + 2, ny + 9.0, hl);
    r.set(nx + 3, ny + 9.0, hl);
  } else if (look.hairStyle === "spiky") {
    r.poly([[nx - 1.8, ny + 7.6], [nx - 0.6, ny + 11.2], [nx + 0.8, ny + 8.8], [nx + 2.4, ny + 11.6], [nx + 3.0, ny + 8.8], [nx + 5.0, ny + 9.8], [nx + 4.6, ny + 7.4], [nx + 1.4, ny + 6.8]], h);
    r.set(nx + 2.4, ny + 10.6, hl);
    r.set(nx - 0.5, ny + 10.0, hl);
  }
}

function drawTorso(r: Raster, hip: V2, sh: V2, look: OutfitLook, outfit: Outfit) {
  const J = col(look.jacket), JD = col(look.jacketDark), JL = col(look.jacketLight);
  const w0 = 3.4, w1 = 4.4; // half widths at hip / shoulder
  const pts: V2[] = [
    [hip[0] - w0, hip[1] - 1], [hip[0] + w0, hip[1] - 1],
    [sh[0] + w1 - 0.4, sh[1] + 0.2], [sh[0] + 1, sh[1] + 1.6], [sh[0] - 2, sh[1] + 1.4], [sh[0] - w1, sh[1]],
  ];
  r.poly(pts, J);
  // back shading + front highlight
  r.line(hip[0] - w0 + 0.5, hip[1], sh[0] - w1 + 0.6, sh[1], JD, 1);
  r.line(hip[0] + w0 - 0.6, hip[1] + 0.5, sh[0] + w1 - 1, sh[1] - 0.3, JL, 1);
  // details per outfit
  const mid = (t: number): V2 => [hip[0] + (sh[0] - hip[0]) * t + 1.2, hip[1] + (sh[1] - hip[1]) * t];
  if (outfit === Outfit.Pinstripe && look.stripes) {
    const S = col(look.stripes);
    for (let k = -2; k <= 2; k += 2) {
      for (let t = 0.05; t <= 0.95; t += 0.12) {
        const p = mid(t);
        r.paint(p[0] + k - 1.2, p[1], S);
      }
    }
  }
  if (look.shirt) {
    // open collar / shirt triangle
    const S = col(look.shirt);
    const top = mid(0.98);
    r.poly([[top[0] - 1.2, top[1] + 0.6], [top[0] + 1.8, top[1] + 0.6], [top[0] + 0.4, top[1] - 4.2]], S, true);
    if (look.tie) {
      const T = col(look.tie);
      r.paint(top[0] + 0.4, top[1] - 1, T);
      r.paint(top[0] + 0.4, top[1] - 2, T);
      r.paint(top[0] + 0.4, top[1] - 3, T);
    }
  }
  if (outfit === Outfit.Leather && look.trim) {
    // zipper + collar studs catching the neon
    const T = col(look.trim);
    for (let t = 0.1; t < 0.95; t += 0.18) {
      const p = mid(t);
      r.paint(p[0] + 0.2, p[1], T);
    }
    const c0 = mid(1.0);
    r.paint(c0[0] - 2.4, c0[1] - 0.4, T);
    r.paint(c0[0] + 2.0, c0[1] - 0.2, T);
  }
  // belt line
  r.line(hip[0] - w0 + 0.5, hip[1] - 0.2, hip[0] + w0 - 0.5, hip[1] - 0.2, shade(J, 0.6), 1);
}

export function drawFennec(outfit: Outfit, anim: string, i: number): HTMLCanvasElement {
  const look = LOOKS[outfit];
  const p = poseFor(anim, i);
  const r = new Raster(SPR_W, SPR_H, SPR_OX, SPR_OY);
  const hip: V2 = [p.hip[0], p.hip[1] - (p.crouch ?? 0)];
  const sh: V2 = [hip[0] + p.lean, hip[1] + 8.6];
  const N: V2 = [sh[0] + 0.8 + p.head[0], sh[1] + 1.4 + p.head[1]];
  const P = col(look.pants), PD = col(look.pantsDark);
  const J = col(look.jacket), JD = col(look.jacketDark);
  const hands = look.hands ? col(look.hands) : C.furL;
  const handsD = look.hands ? col(look.hands) : C.fur;
  const SH = col(look.shoes), SHL = col(look.shoesLight);

  const leg = (L: { knee?: V2; foot: V2 }, colr: Col, dark: boolean) => {
    const hp: V2 = [hip[0] + (dark ? -1 : 1), hip[1]];
    const foot: V2 = [L.foot[0], L.foot[1] + 1.2];
    const knee = L.knee ?? ik(hp, foot, 5.2, 5.4, 1);
    drawLimb(r, hp, knee, foot, colr, 2);
    // shoe
    const s = dark ? shade(SH, 0.7) : SH;
    r.rect(Math.round(foot[0] - 1), Math.round(foot[1] - 1.2), Math.round(foot[0] + 2), Math.round(foot[1] - 0.2), s);
    if (!dark) r.set(foot[0] + 2, foot[1] - 0.2, SHL);
  };
  const arm = (A: { hand: V2; elbow?: V2 }, colr: Col, hc: Col, dark: boolean) => {
    const s0: V2 = [sh[0] + (dark ? -2 : 1.2), sh[1] - 0.4];
    const elbow = A.elbow ?? ik(s0, A.hand, 4.2, 4.4, -1);
    drawLimb(r, s0, elbow, A.hand, colr, 2);
    r.rect(Math.round(A.hand[0]), Math.round(A.hand[1]), Math.round(A.hand[0]) + 1, Math.round(A.hand[1]) + 1, hc);
  };

  drawTail(r, hip, p.tail);
  arm(p.armB, JD, handsD, true);
  leg(p.legB, PD, true);
  drawTorso(r, hip, sh, look, outfit);
  leg(p.legF, P, false);
  drawHead(r, N, look, outfit, p.ears, !!p.squint);
  arm(p.armF, J, hands, false);
  // cuff highlight on the near arm
  r.outline(OUT);
  r.rim(col("#ff3fa4"), -1, 0.45, OUT);
  r.rim(col("#3ff0ff"), 2, 0.25, OUT);
  return r.toCanvas();
}

// frame tables
export const ANIM_FRAMES: Record<string, number> = {
  idle: 4, run: 8, enter: 8, jump: 2, fall: 2, wall: 1, dash: 1, charge: 2, bash: 1, shine: 1, hurt: 1,
};

const cache = new Map<string, HTMLCanvasElement>();
const silhouette = new Map<string, HTMLCanvasElement>();

export function fennecFrame(outfit: Outfit, anim: string, i: number): HTMLCanvasElement {
  const n = ANIM_FRAMES[anim] ?? 1;
  const k = `${outfit}:${anim}:${((i % n) + n) % n}`;
  let c = cache.get(k);
  if (!c) {
    c = drawFennec(outfit, anim, ((i % n) + n) % n);
    cache.set(k, c);
  }
  return c;
}

/** Solid-colour silhouette of a frame (hit flashes, afterimages, swap flash). */
export function fennecSilhouette(outfit: Outfit, anim: string, i: number, color: string): HTMLCanvasElement {
  const n = ANIM_FRAMES[anim] ?? 1;
  const k = `${outfit}:${anim}:${((i % n) + n) % n}:${color}`;
  let c = silhouette.get(k);
  if (!c) {
    const src = fennecFrame(outfit, anim, i);
    c = document.createElement("canvas");
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, c.width, c.height);
    silhouette.set(k, c);
  }
  return c;
}

export function prewarmFennec() {
  for (let o = 0; o < 5; o++) for (const a in ANIM_FRAMES) for (let i = 0; i < ANIM_FRAMES[a]; i++) fennecFrame(o as Outfit, a, i);
}

// ------------------------------------------------------------------ enemies, coins
const misc = new Map<string, HTMLCanvasElement>();
function memo(k: string, f: () => HTMLCanvasElement) {
  let c = misc.get(k);
  if (!c) {
    c = f();
    misc.set(k, c);
  }
  return c;
}

/** Patrol drone: dark hull, red eye, twin rotors. 24x16, origin centre. */
export function droneFrame(i: number, stunned: boolean): HTMLCanvasElement {
  return memo(`drone:${i % 3}:${stunned}`, () => {
    const r = new Raster(26, 18, 13, 9);
    const hull = col("#2c2344"), hullD = col("#191329"), hullL = col("#5a4d82"), red = col(stunned ? "#ffd6ec" : "#ff2a2a");
    // arms
    r.line(-9, 2, 9, 2, hullD, 1);
    // rotors (blurred discs)
    const blur = [col("#b8b0d8", 160), col("#8a82b0", 120), col("#d8d0f0", 180)][i % 3];
    const w = [5, 3, 6][i % 3];
    r.rect(-9 - w, 4, -9 + w, 4, blur);
    r.rect(9 - w, 4, 9 + w, 4, blur);
    r.rect(-10, 2, -8, 3, hullL);
    r.rect(8, 2, 10, 3, hullL);
    // hull
    r.ellipse(0, 0, 6, 4, hull);
    r.rect(-5, -3, 5, -2, hullD);
    r.line(-4, 3, 3, 3, hullL, 1);
    // eye
    r.rect(-2, -1, 2, 1, col("#120a1c"));
    r.rect(-1, 0, 1, 0, red);
    r.set(0, 1, red);
    if (!stunned) r.set(1, 0, col("#ffd0d0"));
    // underside light + antenna
    r.set(0, -4, col("#3ff0ff"));
    r.line(3, 4, 5, 7, hullL, 1);
    r.set(5, 7, red);
    r.outline(col("#07040c"));
    r.rim(col("#ff3fa4"), -1, 0.55, col("#07040c"));
    r.rim(col("#3ff0ff"), 2, 0.45, col("#07040c"));
    return r.toCanvas();
  });
}

/** Bouncer bot: club security in a black suit and shades. 26x30, origin feet centre. */
export function bouncerFrame(i: number, alert: boolean, stunned: boolean): HTMLCanvasElement {
  return memo(`bouncer:${i % 4}:${alert}:${stunned}`, () => {
    const r = new Raster(28, 32, 14, 30);
    const suit = col("#1d1730"), suitD = col("#0f0b1a"), suitL = col("#3d3460"), metal = col("#6b5f96"), metalL = col("#a79ad0");
    const step = [0, 1, 0, -1][i % 4];
    // legs
    r.rect(-5, 0, -2, 8 + (step > 0 ? 1 : 0), suitD);
    r.rect(2, 0, 5, 8 + (step < 0 ? 1 : 0), suitD);
    r.rect(-6, 0, -2, 1, col("#05030a"));
    r.rect(2, 0, 6, 1, col("#05030a"));
    // body (broad)
    r.poly([[-7, 8], [7, 8], [9, 20], [6, 22], [-6, 22], [-9, 20]], suit);
    r.line(-8, 20, -6, 9, suitL, 1);
    // shirt + tie
    r.poly([[-1.5, 21], [1.5, 21], [0, 15]], col("#e8e0f0"));
    r.set(0, 19, col("#ff3fa4"));
    r.set(0, 18, col("#ff3fa4"));
    // arms
    if (alert) {
      // crossed arms
      r.rect(-7, 13, 7, 16, suitL);
      r.rect(-7, 13, 7, 13, suit);
      r.rect(-2, 14, 2, 15, metal);
    } else {
      r.rect(-10, 10 + step, -8, 19, suit);
      r.rect(8, 10 - step, 10, 19, suit);
      r.rect(-10, 9 + step, -8, 10 + step, metal);
      r.rect(8, 9 - step, 10, 10 - step, metal);
    }
    // head
    r.rect(-4, 22, 4, 28, metal);
    r.rect(-4, 27, 4, 28, metalL);
    r.rect(-5, 24, 5, 25, col("#05030a"));
    r.set(3, 25, stunned ? col("#ffd6ec") : col("#ff3fa4"));
    r.set(4, 25, col("#ffffff"));
    // earpiece
    r.set(-5, 23, col("#3ff0ff"));
    r.outline(col("#07040c"));
    r.rim(col("#ff3fa4"), -1, 0.35, col("#07040c"));
    return r.toCanvas();
  });
}

/** Spinning arcade token. 9x9, origin centre. */
export function coinFrame(i: number): HTMLCanvasElement {
  return memo(`coin:${i % 8}`, () => {
    const r = new Raster(11, 11, 5, 5);
    const k = Math.abs(Math.cos((i % 8) / 8 * Math.PI));
    const rx = Math.max(0.6, 4 * k);
    const g = col("#ffd34d"), gd = col("#c98a1b"), gl = col("#fff3b0");
    r.ellipse(0, 0, rx, 4, gd);
    if (rx > 1.5) {
      r.ellipse(0, 0, rx - 1, 3, g);
      // punched centre like an arcade token
      r.ellipse(0, 0, Math.max(0.4, rx - 3), 1, gd);
      r.set(-Math.round(rx * 0.5), 2, gl);
      r.set(-Math.round(rx * 0.5) + 1, 3, gl);
    } else {
      r.rect(0, -3, 0, 3, g);
    }
    r.outline(col("#3a1d05"));
    return r.toCanvas();
  });
}

/** Boss coin (hot red token). */
export function hotCoinFrame(i: number): HTMLCanvasElement {
  return memo(`hot:${i % 4}`, () => {
    const r = new Raster(11, 11, 5, 5);
    const k = Math.abs(Math.cos((i % 4) / 4 * Math.PI));
    const rx = Math.max(1, 4 * k);
    r.ellipse(0, 0, rx, 4, col("#c4161c"));
    if (rx > 1.5) r.ellipse(0, 0, rx - 1, 3, col("#ff3b1f"));
    r.set(0, 0, col("#fff3b0"));
    r.outline(col("#2a0408"));
    return r.toCanvas();
  });
}

/** Tiny pixel heart (HUD), matching the brand's fiery pixel heart. */
export function heartIcon(full: boolean): HTMLCanvasElement {
  return memo(`heart:${full}`, () => {
    const map = [
      ".XX.XX.",
      "XHHXXXX",
      "XHXXXXX",
      "XXXXXXX",
      ".XXXXX.",
      "..XXX..",
      "...X...",
    ];
    const cv = document.createElement("canvas");
    cv.width = 9;
    cv.height = 9;
    const ctx = cv.getContext("2d")!;
    const fill = full ? "#ff2a2a" : "#3a1428";
    const hi = full ? "#ffd0c0" : "#5a2440";
    const dark = full ? "#c4161c" : "#2a0e1e";
    ctx.fillStyle = "#12060e";
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) if (map[y][x] !== ".") {
      ctx.fillRect(x, y + 1, 1, 1);
      ctx.fillRect(x + 2, y + 1, 1, 1);
      ctx.fillRect(x + 1, y, 1, 1);
      ctx.fillRect(x + 1, y + 2, 1, 1);
    }
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const m = map[y][x];
      if (m === ".") continue;
      ctx.fillStyle = m === "H" ? hi : y >= 4 ? dark : fill;
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
    return cv;
  });
}

export { mixCol };
