// Midnight Arcade Club palette. Brand colors first, then the supporting ramps.

export const P = {
  // brand
  ink0: "#0b0614",
  ink1: "#1a0f2e",
  ink2: "#2d1b4e",
  red: "#ff2a2a",
  redDark: "#c4161c",
  pink: "#ff3fa4",
  yellow: "#ffcc66",
  cyan: "#3ff0ff",
  crt: "#ff3b1f",
  // supporting ramps
  black: "#06030c",
  night0: "#0e0819",
  night1: "#140b24",
  night2: "#211338",
  night3: "#3a2363",
  haze: "#4b2470",
  hazePink: "#7a2a6e",
  wall0: "#120a20",
  wall1: "#1b1030",
  wall2: "#26173f",
  wall3: "#33204f",
  roof: "#2a1a40",
  roofLit: "#3d2a5c",
  roofEdge: "#563b7c",
  steel: "#4a3d66",
  steelLit: "#7d6f9e",
  white: "#fff6ec",
  cream: "#fde7c6",
  windowDim: "#9c6b33",
  windowWarm: "#ff9a3d",
  redDeep: "#6e0a14",
  pinkDeep: "#7a1650",
  cyanDeep: "#0e5964",
  gold: "#ffd34d",
  goldDark: "#c98a1b",
  goldLight: "#fff3b0",
} as const;

/** Fennec fur + skin ramp, matched to the REGULAR 03 pixel NFT. */
export const FUR = {
  outline: "#1d0b12",
  deep: "#7a2f12",
  dark: "#b3501d",
  base: "#e5772d",
  light: "#f5a65a",
  pale: "#ffd29a",
  cream: "#fff0d8",
  earIn: "#f4b39c",
  earInDark: "#c97a6c",
  nose: "#1b0b10",
  eye: "#fff7e6",
  iris: "#3fd0ff",
  tailTip: "#24131a",
} as const;

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, a: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

export function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a), B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
}
