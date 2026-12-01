// Crisp bitmap fonts. Press Start 2P is rasterized once at 8x size and sampled on its
// 8-unit design grid, giving perfect 1-bit 8x8 glyphs with no canvas anti-aliasing.
// A hand-made 3x5 micro font covers tiny labels.

import fontUrl from "@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2?url";

const FIRST = 32, LAST = 126, COUNT = LAST - FIRST + 1;
let glyphs: Uint8Array[] = [];
const atlasCache = new Map<string, HTMLCanvasElement>();

export async function initFont(): Promise<void> {
  const face = new FontFace("PressStart2P", `url(${fontUrl})`);
  await face.load();
  document.fonts.add(face);
  const S = 64; // 8 px per design unit
  const c = document.createElement("canvas");
  c.width = S * 2;
  c.height = S * 2;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.font = `${S}px PressStart2P`;
  ctx.textBaseline = "top";
  // find the vertical offset of the design grid using a full-height glyph
  ctx.fillStyle = "#fff";
  ctx.fillText("M", 0, 0);
  let top = 0;
  {
    const d = ctx.getImageData(0, 0, S, S * 2).data;
    outer: for (let y = 0; y < S * 2; y++)
      for (let x = 0; x < S; x++)
        if (d[(y * S + x) * 4 + 3] > 128) {
          top = y;
          break outer;
        }
  }
  // Sample a 10-row window starting one design row above the top of 'M', then keep the
  // 8 rows that glyphs actually use. This anchors the 8x8 cell on the font's real grid.
  const ROWS = 10;
  const raw: Uint8Array[] = [];
  let minRow = ROWS;
  for (let i = 0; i < COUNT; i++) {
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillText(String.fromCharCode(FIRST + i), 0, 0);
    const d = ctx.getImageData(0, 0, S, S * 2).data;
    const g = new Uint8Array(8 * ROWS);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < 8; x++) {
        const sx = x * 8 + 4, sy = top - 8 + y * 8 + 4;
        if (sy >= 0 && sy < S * 2 && d[(sy * S + sx) * 4 + 3] > 128) {
          g[y * 8 + x] = 1;
          if (y < minRow) minRow = y;
        }
      }
    raw.push(g);
  }
  const start = Math.min(minRow, ROWS - 8);
  glyphs = raw.map((g) => g.slice(start * 8, start * 8 + 64));
}

function atlas(color: string): HTMLCanvasElement {
  let a = atlasCache.get(color);
  if (a) return a;
  a = document.createElement("canvas");
  a.width = COUNT * 8;
  a.height = 8;
  const ctx = a.getContext("2d")!;
  const img = ctx.createImageData(a.width, 8);
  const n = parseInt(color.slice(1), 16);
  const r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255;
  for (let i = 0; i < COUNT; i++) {
    const g = glyphs[i];
    for (let p = 0; p < 64; p++)
      if (g[p]) {
        const x = i * 8 + (p & 7), y = p >> 3;
        const o = (y * a.width + x) * 4;
        img.data[o] = r; img.data[o + 1] = gg; img.data[o + 2] = b; img.data[o + 3] = 255;
      }
  }
  ctx.putImageData(img, 0, 0);
  atlasCache.set(color, a);
  return a;
}

export interface TextOpts {
  scale?: number;
  align?: "left" | "center" | "right";
  shadow?: string;
  shadowOffset?: number;
  outline?: string;
  spacing?: number; // extra px between glyphs (can be negative)
  alpha?: number;
}

export function textWidth(s: string, scale = 1, spacing = 0): number {
  if (!s.length) return 0;
  return (s.length * (7 + spacing) + 1) * scale - spacing * scale;
}

function rawText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, scale: number, spacing: number) {
  const a = atlas(color);
  let cx = x;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code >= FIRST && code <= LAST && code !== 32)
      ctx.drawImage(a, (code - FIRST) * 8, 0, 8, 8, Math.round(cx), Math.round(y), 8 * scale, 8 * scale);
    cx += (7 + spacing) * scale;
  }
}

export function drawText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, o: TextOpts = {}) {
  const scale = o.scale ?? 1, spacing = o.spacing ?? 0;
  const w = textWidth(s, scale, spacing);
  if (o.align === "center") x -= Math.round(w / 2);
  else if (o.align === "right") x -= w;
  x = Math.round(x);
  y = Math.round(y);
  const prevAlpha = ctx.globalAlpha;
  if (o.alpha !== undefined) ctx.globalAlpha = prevAlpha * o.alpha;
  if (o.outline) {
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        if (dx || dy) rawText(ctx, s, x + dx * scale, y + dy * scale, o.outline, scale, spacing);
  }
  if (o.shadow) {
    const so = (o.shadowOffset ?? 1) * scale;
    rawText(ctx, s, x + so, y + so, o.shadow, scale, spacing);
  }
  rawText(ctx, s, x, y, color, scale, spacing);
  ctx.globalAlpha = prevAlpha;
}

const deadCache = new Map<string, string>();
/** an unlit neon tube still shows its glass colour faintly, so the word stays legible */
function deadColor(color: string): string {
  let d = deadCache.get(color);
  if (!d) {
    const n = parseInt(color.slice(1), 16);
    const mix = (v: number, b: number) => Math.round(v * 0.32 + b * 0.68);
    const r = mix((n >> 16) & 255, 0x24), g = mix((n >> 8) & 255, 0x16), b = mix(n & 255, 0x3e);
    d = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
    deadCache.set(color, d);
  }
  return d;
}

/** Neon-tube lettering: each glyph pixel becomes a scale x scale block with a hot core pixel.
 *  `off(i)` returns true for letters that are flickered out (drawn as dead dark tubes). */
export function drawNeonText(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, core: string, scale = 2, off?: (i: number) => boolean) {
  x = Math.round(x);
  y = Math.round(y);
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code < FIRST || code > LAST || code === 32) continue;
    const g = glyphs[code - FIRST];
    const dead = off ? off(i) : false;
    for (let p = 0; p < 64; p++) {
      if (!g[p]) continue;
      const px = x + (i * 7 + (p & 7)) * scale, py = y + (p >> 3) * scale;
      ctx.fillStyle = dead ? deadColor(color) : color;
      ctx.fillRect(px, py, scale, scale);
      if (!dead && scale >= 2) {
        ctx.fillStyle = core;
        ctx.fillRect(px, py, 1, 1);
      }
    }
  }
}

// ---------------------------------------------------------------- 3x5 micro font
const MICRO: Record<string, string> = {
  "0": "111101101101111", "1": "010110010010111", "2": "111001111100111", "3": "111001011001111",
  "4": "101101111001001", "5": "111100111001111", "6": "111100111101111", "7": "111001010010010",
  "8": "111101111101111", "9": "111101111001111", A: "010101111101101", B: "110101110101110",
  C: "011100100100011", D: "110101101101110", E: "111100110100111", F: "111100110100100",
  G: "011100101101011", H: "101101111101101", I: "111010010010111", J: "001001001101010",
  K: "101101110101101", L: "100100100100111", M: "101111111101101", N: "110101101101101",
  O: "010101101101010", P: "110101110100100", Q: "010101101110011", R: "110101110101101",
  S: "011100010001110", T: "111010010010010", U: "101101101101111", V: "101101101101010",
  W: "101101111111101", X: "101101010101101", Y: "101101010010010", Z: "111001010100111",
  "+": "000010111010000", "-": "000000111000000", x: "000101010101000", ":": "000010000010000",
  ".": "000000000000010", "!": "010010010000010", "/": "001001010100100", "%": "101001010100101",
  "?": "110001010000010", "'": "010010000000000", ",": "000000000010100", " ": "000000000000000",
  "@": "010101111100011", "(": "010100100100010", ")": "010001001001010", "&": "010101010101011", "#": "101111101111101",
};

export function microWidth(s: string, scale = 1) {
  return Math.max(0, s.length * 4 - 1) * scale;
}

export function drawMicro(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, scale = 1, align: "left" | "center" | "right" = "left", shadow?: string) {
  const w = microWidth(s, scale);
  if (align === "center") x -= Math.round(w / 2);
  else if (align === "right") x -= w;
  x = Math.round(x);
  y = Math.round(y);
  const draw = (ox: number, oy: number, c: string) => {
    ctx.fillStyle = c;
    for (let i = 0; i < s.length; i++) {
      const g = MICRO[s[i]] ?? MICRO[s[i].toUpperCase()];
      if (!g) continue;
      for (let p = 0; p < 15; p++)
        if (g[p] === "1") ctx.fillRect(x + ox + (i * 4 + (p % 3)) * scale, y + oy + Math.floor(p / 3) * scale, scale, scale);
    }
  };
  if (shadow) draw(scale, scale, shadow);
  draw(0, 0, color);
}
