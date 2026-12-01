// Directs the run: the attract-mode trailer timeline (?demo=1) or the normal title -> play -> end flow.

import { CLOCK_RATE_PLAY, STEP } from "./constants";
import type { World } from "./world";

/** Trailer beat sheet in frames (60 fps). Music bar 0 starts on the landing. */
export const TRAILER = {
  frames: 2400, // 40.0 s
  titleGlitch: 132, // the title card starts tearing
  landing: 192, // 3.2 s: the fennec hits the roof on the downbeat
  flash: 2240, // 37.33 s: white flash on the bar-16 downbeat
};

/** Clock-seconds per world-second in attract mode, tuned so the door opens at 11:59:58. */
export const DEMO_CLOCK_RATE = 6.25;

export class Director {
  introFrame: number;
  private enterSet = false;
  constructor(private W: World, public mode: "demo" | "play") {
    // the dive speed is fixed, so the start frame that lands on TRAILER.landing is exact
    const s = W.level.spawn;
    const floor = W.floorBelow(s.x, -400);
    const frames = Math.ceil((floor - s.y) / (560 * STEP));
    this.introFrame = TRAILER.landing - frames + 1;
    W.clockRate = mode === "demo" ? DEMO_CLOCK_RATE : CLOCK_RATE_PLAY;
  }

  /** Called before each world step with the upcoming frame index. */
  beforeStep() {
    const W = this.W;
    if (this.mode === "demo") {
      if (W.phase === "title" && W.frame + 1 >= this.introFrame) W.startIntro();
      if (W.phase === "entering") {
        // hold the walk-in so the white flash lands on the bar line
        if (!this.enterSet) {
          this.enterSet = true;
          W.enterDur = Math.max(0.6, (TRAILER.flash - W.frame + 1) * STEP);
        }
        W.clock = Math.max(W.clock, 178.2);
      }
      if (W.phase === "end") W.clock = 179.4;
    }
  }
}
