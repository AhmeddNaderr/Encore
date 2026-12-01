// Tuning constants. Units: pixels, seconds. Internal resolution is 480x270.

export const VIEW_W = 480;
export const VIEW_H = 270;
/** World canvas margin used for sub-pixel camera offset and shake in the post pass. */
export const MARGIN = 8;
export const STEP = 1 / 60;
export const FPS = 60;

/** Music tempo: 112.5 BPM gives exactly 32 frames per beat at 60 fps. */
export const BPM = 112.5;
export const FRAMES_PER_BEAT = 32;
export const BEAT = FRAMES_PER_BEAT / FPS; // 0.5333 s
export const BAR = BEAT * 4; // 2.1333 s

export const PHYS = {
  runMax: 170,
  runAccel: 1700,
  runDecel: 1900,
  airAccel: 1100,
  airDecel: 520,
  gravity: 1080,
  fallMult: 1.28,
  maxFall: 440,
  jumpV: 352,
  jumpCut: 0.42,
  apexThreshold: 48,
  apexGravityMult: 0.55,
  coyote: 0.1,
  buffer: 0.12,
  wallSlideMax: 72,
  wallJumpVX: 140,
  wallJumpVY: 352,
  wallJumpLock: 0.085,
  dashSpeed: 430,
  dashTime: 0.15,
  dashCarry: 0.62,
  leatherDashSpeed: 480,
  leatherDashTime: 0.17,
  stompBounce: 330,
  stompBounceHeld: 400,
  hurtInvuln: 1.25,
  w: 10,
  h: 22,
};

export enum Outfit {
  Leather = 0,
  Shades = 1,
  Mask = 2,
  Pinstripe = 3,
  PinkSuit = 4,
}

export interface OutfitInfo {
  id: Outfit;
  name: string;
  power: string;
  key: string;
  color: string;
  accent: string;
  asset: string;
  blurb: string;
}

export const OUTFITS: OutfitInfo[] = [
  { id: Outfit.Leather, name: "LEATHER", power: "DASH", key: "1", color: "#ff2a2a", accent: "#ffd0c0", asset: "leather", blurb: "BREAKS THROUGH" },
  { id: Outfit.Shades, name: "SHADES", power: "REVEAL", key: "2", color: "#3ff0ff", accent: "#d8fbff", asset: "shades", blurb: "SEE WHAT'S HIDDEN" },
  { id: Outfit.Mask, name: "MASK", power: "PHASE", key: "3", color: "#b46bff", accent: "#ead6ff", asset: "mask", blurb: "LASERS CAN'T TOUCH YOU" },
  { id: Outfit.Pinstripe, name: "PINSTRIPE", power: "CHARGE", key: "4", color: "#ffcc66", accent: "#fff2cc", asset: "pinstripe", blurb: "SHOULDER FIRST" },
  { id: Outfit.PinkSuit, name: "PINK SUIT", power: "SHINE", key: "5", color: "#ff3fa4", accent: "#ffd6ec", asset: "pinksuit", blurb: "STUN THE ROOM" },
];

export const POWER = {
  revealDuration: 2.6, // real seconds
  revealFade: 0.7,
  revealWorldScale: 0.35,
  revealPlayerScale: 0.75,
  phaseDuration: 0.95,
  phaseCooldown: 0.35,
  chargeMax: 0.5,
  chargeMin: 0.12,
  bashSpeed: 390,
  bashTime: 0.3,
  shineRadius: 300,
  shineStun: 3.0,
  shineCooldown: 2.0,
};

export const COMBO = {
  window: 1.4,
  coinStep: 0.2,
  max: 10,
};

/** Clock: seconds after 11:57:00 PM. Midnight = 180. */
export const CLOCK_START = 0;
export const CLOCK_MIDNIGHT = 180;
/** Live play: clock runs this many clock-seconds per real second. */
export const CLOCK_RATE_PLAY = 2.0;

export const WORLD_BOTTOM = 560;
export const KILL_Y = 420;
