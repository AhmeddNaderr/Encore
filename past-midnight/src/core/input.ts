// Input is sampled once per fixed step into an InputFrame. Keyboard (live play) and the
// scripted attract-mode track both produce the same structure, so the game cannot tell them apart.

export interface InputFrame {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  dash: boolean;
  power: boolean;
  /** 1..5 to swap outfit this frame, 0 for none. */
  swap: number;
  /** Any key pressed this frame (used for title / restart). */
  start: boolean;
}

export const emptyInput = (): InputFrame => ({
  left: false, right: false, up: false, down: false,
  jump: false, dash: false, power: false, swap: 0, start: false,
});

/** Edge detection over consecutive frames. */
export class InputState {
  cur: InputFrame = emptyInput();
  prev: InputFrame = emptyInput();
  push(f: InputFrame) {
    this.prev = this.cur;
    this.cur = f;
  }
  pressed(k: "jump" | "dash" | "power" | "up" | "down" | "left" | "right") {
    return this.cur[k] && !this.prev[k];
  }
  released(k: "jump" | "dash" | "power") {
    return !this.cur[k] && this.prev[k];
  }
}

export interface InputSource {
  sample(frame: number): InputFrame;
}

const KEYMAP: Record<string, keyof InputFrame | `swap${number}`> = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  Space: "jump", KeyZ: "jump", KeyK: "jump",
  ShiftLeft: "dash", ShiftRight: "dash", KeyX: "dash", KeyL: "dash",
  KeyE: "power", KeyC: "power", KeyJ: "power",
  Digit1: "swap1", Digit2: "swap2", Digit3: "swap3", Digit4: "swap4", Digit5: "swap5",
  Numpad1: "swap1", Numpad2: "swap2", Numpad3: "swap3", Numpad4: "swap4", Numpad5: "swap5",
};

/** Live keyboard input. Key presses between steps are latched so short taps are never lost. */
export class KeyboardSource implements InputSource {
  private down = new Set<string>();
  private latched = new Set<string>();
  private swapQueued = 0;
  private cycleQueued = 0;
  private anyPressed = false;
  onToggle: ((code: string) => void) | null = null;

  constructor(target: Window = window) {
    target.addEventListener("keydown", (e) => {
      const m = KEYMAP[e.code];
      if (m || e.code === "Tab" || e.code === "KeyQ") e.preventDefault();
      if (e.repeat) return;
      this.anyPressed = true;
      if (m && m.startsWith("swap")) this.swapQueued = Number(m.slice(4));
      else if (m) {
        this.down.add(m);
        this.latched.add(m);
      }
      if (e.code === "Tab" || e.code === "KeyQ") this.cycleQueued = 1;
      if (this.onToggle) this.onToggle(e.code);
    });
    target.addEventListener("keyup", (e) => {
      const m = KEYMAP[e.code];
      if (m && !m.startsWith("swap")) this.down.delete(m);
    });
    target.addEventListener("blur", () => this.down.clear());
  }

  /** Outfit cycling needs to know the current outfit, so the game resolves it. */
  takeCycle(): boolean {
    const c = this.cycleQueued > 0;
    this.cycleQueued = 0;
    return c;
  }

  sample(): InputFrame {
    const f = emptyInput();
    const has = (k: string) => this.down.has(k) || this.latched.has(k);
    f.left = has("left");
    f.right = has("right");
    f.up = has("up");
    f.down = has("down");
    f.jump = has("jump");
    f.dash = has("dash");
    f.power = has("power");
    f.swap = this.swapQueued;
    f.start = this.anyPressed;
    this.swapQueued = 0;
    this.anyPressed = false;
    this.latched.clear();
    return f;
  }
}
