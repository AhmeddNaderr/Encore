// Headless attract-mode simulation. Prints the run's timeline against the trailer beat sheet so the
// level and the pilot's cues can be tuned without a browser.  Usage: npm run sim [-- --quiet]

import { World } from "../src/game/world";
import { Director, TRAILER } from "../src/game/director";
import { DemoPilot, DEMO_CUES } from "../src/game/demo";
import { FRAMES_PER_BEAT } from "../src/game/constants";

const quiet = process.argv.includes("--quiet");
const SEED = 0xc0ffee;
const W = new World(SEED, { demo: true });
const D = new Director(W, "demo");
const pilot = new DemoPilot(W, DEMO_CUES);

const T = (f: number) => (f / 60).toFixed(2).padStart(6);
const beatStr = (f: number) => {
  if (W.musicStartFrame < 0) return "  --  ";
  const b = (f - W.musicStartFrame) / FRAMES_PER_BEAT;
  const bar = Math.floor(b / 4), beat = b - bar * 4;
  return `${String(bar).padStart(2)}.${beat.toFixed(2)}`;
};
const lines: string[] = [];
const log = (f: number, msg: string) => lines.push(`${String(f).padStart(5)} ${T(f)}s ${beatStr(f)}  x=${W.player.cx.toFixed(0).padStart(5)} y=${W.player.feet.toFixed(0).padStart(4)}  ${msg}`);

const LOUD = new Set(["swap", "kill", "hurt", "fall", "bossHit", "bossDown", "bigExplosion", "cleared", "door", "victory", "drop", "reveal", "phase", "shine", "bash", "dashBig", "nearmiss", "comboMax", "walljump", "crash", "bossIntro", "dash"]);
let phase = W.phase, mult = 1, hp = W.boss.hp, bossState = W.boss.state;
let doorFrame = -1, clockAtDoor = 0, endFrame = -1;
const multAt: Record<number, number> = {};
for (let f = 0; f < TRAILER.frames; f++) {
  D.beforeStep();
  const inp = pilot.sample();
  W.step(inp);
  for (const n of pilot.log.splice(0)) log(W.frame, `cue: ${n.note}`);
  for (const e of W.events) {
    if (e.type === "sfx" && LOUD.has(e.name)) log(W.frame, `sfx ${e.name}`);
    else if (e.type === "music") log(W.frame, `MUSIC -> ${e.section}`);
  }
  W.events.length = 0;
  if (W.phase !== phase) {
    log(W.frame, `PHASE ${phase} -> ${W.phase}`);
    if (W.phase === "entering") {
      doorFrame = W.frame;
      clockAtDoor = W.clock;
    }
    if (W.phase === "end") endFrame = W.frame;
    phase = W.phase;
  }
  if (W.mult !== mult) {
    log(W.frame, `combo x${W.mult}`);
    mult = W.mult;
  }
  if (W.boss.hp !== hp) {
    log(W.frame, `BOSS HP ${W.boss.hp}/${W.boss.maxHp}`);
    hp = W.boss.hp;
  }
  if (W.boss.state !== bossState) {
    log(W.frame, `boss ${bossState} -> ${W.boss.state}`);
    bossState = W.boss.state;
  }
  if (W.musicStartFrame >= 0 && (W.frame - W.musicStartFrame) % (FRAMES_PER_BEAT * 4) === 0) {
    const bar = (W.frame - W.musicStartFrame) / (FRAMES_PER_BEAT * 4);
    multAt[bar] = W.mult;
    log(W.frame, `---- bar ${bar}  clock ${clockStr(W.clock)}  combo x${W.mult}  score ${W.score}`);
  }
}

function clockStr(c: number) {
  const s = Math.floor(c);
  const m = 57 + Math.floor(s / 60), ss = s % 60;
  return `11:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")} PM`;
}

if (!quiet) console.log(lines.join("\n"));
console.log("\n==== SUMMARY");
console.log(`kills ${W.stats.kills}  maxCombo x${W.maxMult}  nearMiss ${W.stats.nearMiss}  damage ${W.stats.damage}  falls ${W.stats.falls}`);
console.log(`boss hp ${W.boss.hp}/${W.boss.maxHp} state ${W.boss.state}  bossTime ${W.stats.bossTime.toFixed(2)}s`);
console.log(`door frame ${doorFrame} (${(doorFrame / 60).toFixed(2)}s) clock at door ${clockStr(clockAtDoor)} (${clockAtDoor.toFixed(2)})`);
console.log(`end frame ${endFrame} (${(endFrame / 60).toFixed(2)}s)  target flash ${TRAILER.flash}`);
console.log(`final phase ${W.phase}  coins ${W.coinCount}  score ${W.score}  pilot done ${pilot.done}`);
