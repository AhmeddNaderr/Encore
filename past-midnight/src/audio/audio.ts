// All audio is synthesized here. One engine drives both live play (AudioContext) and the trailer's
// deterministic offline render (OfflineAudioContext): same instruments, same patterns, same SFX.
// Music: 112.5 BPM, A minor synthwave/chiptune (kick, pumped bass, arps, pads, lead).

import { RNG } from "../core/rng";
import { BEAT } from "../game/constants";
import type { MusicSection } from "../game/world";

const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12); // midi -> Hz
// chords as midi roots + minor/major flags
type Chord = { root: number; tones: number[] };
const ch = (root: number, quality: "m" | "M" | "dim" = "m"): Chord => ({ root, tones: quality === "m" ? [0, 3, 7] : quality === "M" ? [0, 4, 7] : [0, 3, 6] });
// Am - F - C - G  (i - VI - III - VII)
const PROG_MAIN: Chord[] = [ch(57, "m"), ch(53, "M"), ch(60, "M"), ch(55, "M")];
// boss: Am - Bb - Am - E (menace + dominant pull)
const PROG_BOSS: Chord[] = [ch(57, "m"), ch(58, "M"), ch(57, "m"), ch(52, "M")];
// lead hook (scale degrees in A minor, 16th grid indexes per bar: [step, midi, len])
const HOOK: [number, number, number][][] = [
  [[0, 76, 3], [4, 74, 2], [6, 72, 2], [8, 69, 4], [12, 72, 2], [14, 74, 2]],
  [[0, 72, 3], [4, 69, 2], [6, 72, 2], [8, 77, 6], [14, 76, 2]],
  [[0, 79, 3], [4, 76, 2], [6, 74, 2], [8, 72, 4], [12, 74, 4]],
  [[0, 71, 4], [4, 74, 4], [8, 79, 4], [12, 78, 2], [14, 74, 2]],
];
const BOSS_HOOK: [number, number, number][][] = [
  [[0, 81, 2], [2, 80, 2], [4, 81, 2], [6, 76, 2], [8, 81, 2], [10, 82, 2], [12, 81, 4]],
  [[0, 82, 2], [2, 81, 2], [4, 77, 4], [8, 74, 2], [10, 77, 2], [12, 82, 4]],
  [[0, 81, 2], [2, 80, 2], [4, 81, 2], [6, 84, 2], [8, 88, 4], [12, 84, 4]],
  [[0, 80, 4], [4, 76, 2], [6, 80, 2], [8, 83, 4], [12, 88, 4]],
];

export interface SectionChange { time: number; section: MusicSection }

export class AudioEngine {
  ctx: BaseAudioContext;
  private master: GainNode;
  private comp: DynamicsCompressorNode;
  private musicBus: GainNode;
  private pump: GainNode;
  private duckG: GainNode;
  private lp: BiquadFilterNode;
  private drumBus: GainNode;
  private sfxBus: GainNode;
  private reverb: ConvolverNode;
  private revSend: GainNode;
  private delay: DelayNode;
  private delaySend: GainNode;
  private noise: AudioBuffer;
  private rng = new RNG(0xa0d10);
  private typeCount = 0;
  // sequencer
  musicStart = -1;
  private changes: SectionChange[] = [];
  private nextStep = 0; // 16th index scheduled up to
  private stingDone = new Set<number>();
  musicVolume = 0.62;
  sfxVolume = 0.95;

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const c = ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.76;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -14;
    this.comp.knee.value = 10;
    this.comp.ratio.value = 4;
    this.comp.attack.value = 0.004;
    this.comp.release.value = 0.18;
    // a fast limiter after the glue compressor catches the big transients (boss hits, explosions)
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -3.5;
    lim.knee.value = 0;
    lim.ratio.value = 20;
    lim.attack.value = 0.001;
    lim.release.value = 0.09;
    const trim = c.createGain();
    trim.gain.value = 0.92;
    this.master.connect(this.comp);
    this.comp.connect(lim);
    lim.connect(trim);
    trim.connect(c.destination);

    this.lp = c.createBiquadFilter();
    this.lp.type = "lowpass";
    this.lp.frequency.value = 20000;
    this.lp.Q.value = 0.8;
    this.duckG = c.createGain();
    this.musicBus = c.createGain();
    this.musicBus.gain.value = this.musicVolume;
    this.pump = c.createGain();
    this.drumBus = c.createGain();
    this.drumBus.gain.value = 1;
    this.pump.connect(this.lp);
    this.drumBus.connect(this.lp);
    this.lp.connect(this.duckG);
    this.duckG.connect(this.musicBus);
    this.musicBus.connect(this.master);
    this.sfxBus = c.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);

    // deterministic white noise
    const len = Math.floor(c.sampleRate * 2);
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    const nr = new RNG(1234);
    for (let i = 0; i < len; i++) d[i] = nr.next() * 2 - 1;

    // reverb (generated impulse) + dotted-eighth delay
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.impulse(2.4, 2.8);
    this.revSend = c.createGain();
    this.revSend.gain.value = 0.32;
    this.revSend.connect(this.reverb);
    this.reverb.connect(this.lp);
    this.delay = c.createDelay(2);
    this.delay.delayTime.value = BEAT * 0.75;
    const fb = c.createGain();
    fb.gain.value = 0.36;
    const dlp = c.createBiquadFilter();
    dlp.type = "lowpass";
    dlp.frequency.value = 2600;
    this.delaySend = c.createGain();
    this.delaySend.gain.value = 0.3;
    this.delaySend.connect(this.delay);
    this.delay.connect(dlp);
    dlp.connect(fb);
    fb.connect(this.delay);
    dlp.connect(this.lp);
  }

  private impulse(sec: number, decay: number): AudioBuffer {
    const c = this.ctx;
    const len = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, len, c.sampleRate);
    const r = new RNG(99);
    for (let ch2 = 0; ch2 < 2; ch2++) {
      const d = b.getChannelData(ch2);
      for (let i = 0; i < len; i++) d[i] = (r.next() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return b;
  }

  setVolumes(music: number, sfx: number) {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    this.musicBus.gain.value = music;
    this.sfxBus.gain.value = sfx;
  }

  // ------------------------------------------------------------------ primitives
  private env(g: AudioParam, t: number, a: number, peak: number, d: number, sustain = 0, rel = 0.05, hold = 0) {
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(peak, t + a);
    if (sustain > 0) {
      g.setTargetAtTime(peak * sustain, t + a, d / 3);
      g.setValueAtTime(peak * sustain, t + a + hold);
      g.linearRampToValueAtTime(0, t + a + hold + rel);
    } else {
      g.exponentialRampToValueAtTime(0.0008, t + a + d);
      g.linearRampToValueAtTime(0, t + a + d + 0.01);
    }
  }

  private osc(type: OscillatorType, f0: number, f1: number, t: number, dur: number, vol: number, dest: AudioNode, a = 0.003, curve: "exp" | "lin" = "exp", detune = 0) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = type;
    o.detune.value = detune;
    o.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) {
      if (curve === "exp") o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      else o.frequency.linearRampToValueAtTime(Math.max(20, f1), t + dur);
    }
    const g = c.createGain();
    this.env(g.gain, t, a, vol, dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + a + dur + 0.05);
    return g;
  }

  private noiseHit(t: number, dur: number, vol: number, dest: AudioNode, type: BiquadFilterType, f0: number, f1 = f0, q = 1, a = 0.002, offset = 0) {
    const c = this.ctx;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    this.env(g.gain, t, a, vol, dur);
    s.connect(f);
    f.connect(g);
    g.connect(dest);
    s.start(t, (offset + this.rng.next() * 1.5) % 1.8);
    s.stop(t + a + dur + 0.05);
    return g;
  }

  // ------------------------------------------------------------------ instruments
  private kick(t: number, vol = 1) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = "sine";
    o.frequency.setValueAtTime(165, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.4);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1.0 * vol, t + 0.003);
    g.gain.setTargetAtTime(0.0001, t + 0.06, 0.11);
    o.connect(g);
    g.connect(this.drumBus);
    o.start(t);
    o.stop(t + 0.6);
    this.osc("square", 1600, 400, t, 0.012, 0.18 * vol, this.drumBus, 0.0005);
    // sidechain pump on everything melodic
    const p = this.pump.gain;
    p.cancelScheduledValues(t);
    p.setValueAtTime(0.35, t);
    p.linearRampToValueAtTime(1, t + BEAT * 0.55);
  }
  private snare(t: number, vol = 1) {
    this.noiseHit(t, 0.17, 0.5 * vol, this.drumBus, "bandpass", 2200, 1400, 0.9);
    this.osc("triangle", 220, 160, t, 0.09, 0.32 * vol, this.drumBus);
    const s = this.noiseHit(t, 0.22, 0.22 * vol, this.revSend, "bandpass", 1800, 1200, 1);
    void s;
  }
  private clap(t: number, vol = 1) {
    for (let k = 0; k < 3; k++) this.noiseHit(t + k * 0.011, 0.05, 0.28 * vol, this.drumBus, "bandpass", 1400, 1200, 1.4);
    this.noiseHit(t + 0.033, 0.2, 0.3 * vol, this.revSend, "bandpass", 1300, 900, 1);
  }
  private hat(t: number, open: boolean, vol = 1) {
    this.noiseHit(t, open ? 0.22 : 0.035, (open ? 0.16 : 0.13) * vol, this.drumBus, "highpass", 7600, 7000, 0.7);
  }
  private crash(t: number, vol = 1) {
    this.noiseHit(t, 1.6, 0.22 * vol, this.drumBus, "highpass", 5200, 3000, 0.5);
    this.noiseHit(t, 1.2, 0.12 * vol, this.revSend, "highpass", 4000, 2500, 0.5);
  }
  private tom(t: number, f: number, vol = 1) {
    this.osc("sine", f * 1.6, f, t, 0.22, 0.55 * vol, this.drumBus);
  }
  private bass(t: number, midi: number, dur: number, vol = 1, square = false) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = square ? "square" : "sawtooth";
    o.frequency.value = NOTE(midi);
    const o2 = c.createOscillator();
    o2.type = "square";
    o2.frequency.value = NOTE(midi - 12);
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 6;
    f.frequency.setValueAtTime(260, t);
    f.frequency.exponentialRampToValueAtTime(square ? 1800 : 1300, t + 0.02);
    f.frequency.exponentialRampToValueAtTime(380, t + dur * 0.9);
    const g = c.createGain();
    this.env(g.gain, t, 0.004, 0.32 * vol, dur, 0.6, 0.04, dur * 0.85);
    const g2 = c.createGain();
    g2.gain.value = 0.35;
    o.connect(f);
    o2.connect(g2);
    g2.connect(f);
    f.connect(g);
    g.connect(this.pump);
    o.start(t);
    o2.start(t);
    o.stop(t + dur + 0.1);
    o2.stop(t + dur + 0.1);
  }
  private arp(t: number, midi: number, vol = 1, dur = 0.12) {
    const g = this.osc("square", NOTE(midi), NOTE(midi), t, dur, 0.075 * vol, this.pump, 0.002);
    g.connect(this.delaySend);
  }
  private pad(t: number, chord: Chord, dur: number, vol = 1, oct = 0) {
    const c = this.ctx;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(700, t);
    f.frequency.linearRampToValueAtTime(1900, t + dur * 0.5);
    f.frequency.linearRampToValueAtTime(900, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.055 * vol, t + 0.35);
    g.gain.setValueAtTime(0.055 * vol, t + dur - 0.2);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.25);
    f.connect(g);
    g.connect(this.pump);
    g.connect(this.revSend);
    for (const tn of chord.tones) {
      for (const det of [-9, 9]) {
        const o = c.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = NOTE(chord.root + tn + 12 + oct);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.4);
      }
    }
  }
  private lead(t: number, midi: number, dur: number, vol = 1, boss = false) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = boss ? "sawtooth" : "square";
    o.frequency.value = NOTE(midi);
    const lfo = c.createOscillator();
    lfo.frequency.value = 5.5;
    const lg = c.createGain();
    lg.gain.setValueAtTime(0, t);
    lg.gain.linearRampToValueAtTime(NOTE(midi) * 0.012, t + 0.18);
    lfo.connect(lg);
    lg.connect(o.frequency);
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = boss ? 2600 : 3200;
    const g = c.createGain();
    this.env(g.gain, t, 0.01, 0.085 * vol, dur, 0.75, 0.08, dur * 0.8);
    o.connect(f);
    f.connect(g);
    g.connect(this.pump);
    g.connect(this.delaySend);
    g.connect(this.revSend);
    o.start(t);
    lfo.start(t);
    o.stop(t + dur + 0.2);
    lfo.stop(t + dur + 0.2);
  }

  // ------------------------------------------------------------------ sequencer
  startMusic(t: number, section: MusicSection) {
    this.musicStart = t;
    this.changes = [{ time: t, section }];
    this.nextStep = 0;
  }
  /** Section requests take effect on the next bar line (stingers play right away). */
  requestSection(section: MusicSection, at: number) {
    if (this.musicStart < 0) return;
    const bar = BEAT * 4;
    const rel = Math.max(0, at - this.musicStart);
    const next = this.musicStart + Math.ceil(rel / bar - 1e-6) * bar;
    if (section === "victory" || section === "end") {
      this.sting(section, at);
      this.changes.push({ time: section === "end" ? at : next, section });
    } else this.changes.push({ time: next, section });
    this.changes.sort((a, b) => a.time - b.time);
  }
  private sectionAt(t: number): MusicSection {
    let s: MusicSection = "groove";
    for (const c of this.changes) if (c.time <= t + 1e-6) s = c.section;
    return s;
  }
  private sectionStart(t: number): number {
    let s = this.musicStart;
    let cur: MusicSection | null = null;
    for (const c of this.changes)
      if (c.time <= t + 1e-6) {
        if (c.section !== cur) s = c.time;
        cur = c.section;
      }
    return s;
  }

  /** Schedule all 16th-steps whose start falls in [t0, t1). */
  schedule(t0: number, t1: number) {
    if (this.musicStart < 0) return;
    const step = BEAT / 4;
    while (true) {
      const t = this.musicStart + this.nextStep * step;
      if (t >= t1) break;
      if (t >= t0 - 0.05) this.playStep(this.nextStep, t);
      this.nextStep++;
    }
  }

  private playStep(i: number, t: number) {
    const sec = this.sectionAt(t);
    if (sec === "end" || sec === "title") return;
    const s16 = i % 16;
    const bar = Math.floor(i / 16);
    const secBar = Math.floor((t - this.sectionStart(t) + 1e-6) / (BEAT * 4));
    const boss = sec === "boss";
    const victory = sec === "victory";
    const prog = boss ? PROG_BOSS : PROG_MAIN;
    const chord = prog[bar % 4];
    const energy = sec === "groove" ? (bar < 2 ? 0 : bar < 4 ? 1 : 2) : sec === "build" ? 2 : sec === "peak" ? 3 : boss ? 3 : 1;

    if (victory) {
      // after the boss: big open chords + soft arps until the door
      if (s16 === 0) this.pad(t, ch(57, "M"), BEAT * 4, 1.3, 0);
      if (s16 % 2 === 0) this.arp(t, 69 + [0, 4, 7, 12, 16, 12, 7, 4][(s16 / 2) % 8], 0.7);
      if (s16 === 0) this.kick(t, 0.7);
      return;
    }
    // drums
    if (s16 % 4 === 0) this.kick(t, s16 === 0 ? 1 : 0.92);
    if (boss && (s16 === 10 || s16 === 14) && bar % 2 === 1) this.kick(t, 0.7);
    if (energy >= 1 && (s16 === 4 || s16 === 12)) {
      this.snare(t, boss ? 1.1 : 1);
      if (energy >= 2) this.clap(t, 0.7);
    }
    if (s16 % 4 === 2) this.hat(t, energy >= 2 && s16 === 14, 1);
    if (energy >= 2 && s16 % 2 === 1) this.hat(t, false, 0.55);
    if (energy >= 3 && s16 % 4 === 3) this.hat(t, false, 0.4);
    // fills at the end of 4-bar phrases
    if (secBar % 4 === 3 && s16 >= 12 && energy >= 1) {
      if (boss) this.tom(t, [196, 165, 147, 123][s16 - 12], 0.9);
      else if (s16 % 2 === 0) this.snare(t, 0.55);
    }
    if (s16 === 0 && secBar % 4 === 0 && energy >= 2 && bar > 0) this.crash(t, 0.9);
    // bass: driving 8ths, octave jumps
    if (s16 % 2 === 0) {
      const oct = s16 % 4 === 2 ? 12 : 0;
      this.bass(t, chord.root - 24 + oct, BEAT * 0.45, 1, boss);
    }
    // arp: chord tones in 16ths
    const pat = boss ? [0, 1, 2, 3, 2, 1, 0, 3] : [0, 1, 2, 1, 3, 2, 1, 2];
    const tones = [...chord.tones.map((x) => chord.root + x + 12), chord.root + 24];
    const n = tones[pat[s16 % 8] % tones.length];
    this.arp(t, n + (boss && s16 % 8 >= 4 ? 12 : 0), energy === 0 ? 0.75 : 1);
    // pad on the bar
    if (s16 === 0 && energy >= 1) this.pad(t, chord, BEAT * 4, boss ? 0.9 : 1, boss ? -12 : 0);
    // lead hook
    const hookOn = boss || sec === "peak" || (sec === "build" && secBar % 2 === 1) || (sec === "groove" && bar >= 4 && bar % 2 === 1);
    if (hookOn) {
      const H = (boss ? BOSS_HOOK : HOOK)[bar % 4];
      for (const [st, m, len] of H) if (st === s16) this.lead(t, m - (boss ? 12 : 0), (BEAT / 4) * len, boss ? 0.9 : 1, boss);
    }
  }

  private sting(kind: MusicSection, t: number) {
    const k = Math.round(t * 1000);
    if (this.stingDone.has(k)) return;
    this.stingDone.add(k);
    if (kind === "victory") {
      this.crash(t, 1.2);
      const notes = [69, 73, 76, 81, 85, 88];
      notes.forEach((n, i) => this.lead(t + 0.25 + i * 0.07, n, 0.5, 1));
      this.pad(t + 0.25, ch(57, "M"), 2.4, 1.4, 0);
    } else if (kind === "end") {
      this.crash(t, 1.3);
      this.osc("sine", 110, 55, t, 1.6, 0.6, this.sfxBus);
      this.pad(t, ch(57, "M"), 2.8, 1.6, 12);
      [81, 85, 88, 93].forEach((n, i) => this.lead(t + i * 0.09, n, 1.2, 0.9));
    }
  }

  duck(amount: number, dur: number, t: number) {
    const g = this.duckG.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(1 - amount, t + 0.03);
    g.setValueAtTime(1 - amount, t + 0.03 + dur * 0.4);
    g.linearRampToValueAtTime(1, t + dur + 0.25);
  }
  lowpass(dur: number, t: number) {
    const f = this.lp.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(20000, t);
    f.exponentialRampToValueAtTime(650, t + 0.12);
    f.setValueAtTime(650, t + dur);
    f.exponentialRampToValueAtTime(20000, t + dur + 0.35);
  }

  // ------------------------------------------------------------------ SFX
  sfx(name: string, t: number, vol = 1, pitch = 1) {
    const S = this.sfxBus;
    const v = vol;
    const p = pitch;
    switch (name) {
      case "jump":
        this.osc("square", 330 * p, 700 * p, t, 0.08, 0.14 * v, S, 0.002);
        this.noiseHit(t, 0.06, 0.08 * v, S, "highpass", 3000);
        break;
      case "walljump":
        this.osc("square", 420, 860, t, 0.07, 0.13 * v, S);
        this.noiseHit(t, 0.03, 0.14 * v, S, "bandpass", 2500, 2500, 2);
        break;
      case "land":
        this.osc("sine", 140, 50, t, 0.09, 0.4 * v, S);
        this.noiseHit(t, 0.07, 0.12 * v, S, "lowpass", 900, 300);
        break;
      case "dash":
        this.noiseHit(t, 0.2, 0.3 * v, S, "bandpass", 3200, 700, 1.2);
        this.osc("sine", 520, 160, t, 0.16, 0.18 * v, S);
        break;
      case "dashBig":
        this.noiseHit(t, 0.24, 0.4 * v, S, "bandpass", 4200, 500, 1.1);
        this.osc("sawtooth", 220, 70, t, 0.2, 0.16 * v, S);
        this.osc("square", 900, 300, t, 0.08, 0.08 * v, S);
        break;
      case "swap":
        [0, 4, 7, 12, 16].forEach((st, i) => this.osc("square", NOTE(84 + st) * p, NOTE(84 + st) * p, t + i * 0.028, 0.06, 0.07 * v, S));
        this.noiseHit(t, 0.25, 0.16 * v, S, "highpass", 6000, 2500);
        this.osc("sine", 300, 900, t, 0.15, 0.12 * v, S);
        break;
      case "coin":
        this.osc("square", 988 * p, 988 * p, t, 0.045, 0.09 * v, S, 0.001);
        this.osc("square", 1319 * p, 1319 * p, t + 0.05, 0.09, 0.09 * v, S, 0.001);
        break;
      case "kill":
        this.noiseHit(t, 0.16, 0.42 * v, S, "lowpass", 3400, 500);
        this.osc("square", 700 * p, 70, t, 0.14, 0.2 * v, S);
        this.osc("sine", 160, 40, t, 0.18, 0.5 * v, S);
        this.noiseHit(t, 0.02, 0.3 * v, S, "highpass", 5000);
        break;
      case "stomp":
        this.osc("sine", 260, 90, t, 0.1, 0.3 * v, S);
        break;
      case "clank":
        this.osc("square", 880, 860, t, 0.12, 0.08 * v, S);
        this.osc("square", 1318, 1300, t, 0.1, 0.06 * v, S);
        this.noiseHit(t, 0.05, 0.15 * v, S, "highpass", 4000);
        break;
      case "hurt":
        this.osc("sawtooth", 360, 90, t, 0.28, 0.25 * v, S);
        this.noiseHit(t, 0.22, 0.3 * v, S, "bandpass", 1200, 400, 0.8);
        break;
      case "fall":
        this.osc("sine", 900, 160, t, 0.5, 0.2 * v, S, 0.01);
        break;
      case "phase":
        this.noiseHit(t, 0.35, 0.18 * v, S, "bandpass", 600, 5000, 2);
        for (const d of [-14, 0, 14]) this.osc("sawtooth", 440, 880, t, 0.3, 0.035 * v, S, 0.05, "exp", d);
        break;
      case "reveal":
        this.osc("sine", 70, 140, t, 0.9, 0.5 * v, S, 0.05);
        this.noiseHit(t, 1.1, 0.12 * v, S, "bandpass", 400, 6000, 3, 0.2);
        [0, 7, 12, 19].forEach((st, i) => this.osc("triangle", NOTE(76 + st), NOTE(76 + st), t + 0.05 + i * 0.07, 0.5, 0.05 * v, S, 0.02));
        break;
      case "charge":
        this.osc("sawtooth", 160, 640, t, 0.5, 0.11 * v, S, 0.02);
        this.osc("square", 80, 320, t, 0.5, 0.06 * v, S, 0.02);
        break;
      case "bash":
        this.noiseHit(t, 0.26, 0.4 * v, S, "bandpass", 1600, 300, 0.9);
        this.osc("sawtooth", 180, 60, t, 0.22, 0.2 * v, S);
        break;
      case "shockwave":
        this.osc("sine", 120, 35, t, 0.45, 0.65 * v, S);
        this.noiseHit(t, 0.35, 0.35 * v, S, "lowpass", 2400, 150);
        break;
      case "shine":
        [76, 83, 88, 95].forEach((n, i) => this.osc("triangle", NOTE(n), NOTE(n), t + i * 0.015, 0.7, 0.07 * v, S, 0.005));
        this.noiseHit(t, 0.5, 0.14 * v, S, "highpass", 8000, 5000);
        this.osc("sine", 1200, 2400, t, 0.3, 0.06 * v, S);
        break;
      case "creak":
        this.osc("sawtooth", 140, 95, t, 0.22, 0.09 * v, S, 0.02, "lin");
        this.osc("sawtooth", 147, 90, t + 0.03, 0.2, 0.06 * v, S, 0.02, "lin");
        break;
      case "snap":
        this.noiseHit(t, 0.04, 0.4 * v, S, "highpass", 2500);
        this.osc("square", 1500, 400, t, 0.03, 0.12 * v, S);
        break;
      case "crash":
        this.noiseHit(t, 0.6, 0.38 * v, S, "highpass", 3000, 1800, 0.7);
        this.noiseHit(t, 0.3, 0.32 * v, S, "bandpass", 900, 300, 1);
        this.osc("sine", 120, 40, t, 0.25, 0.45 * v, S);
        for (let k = 0; k < 5; k++) this.osc("square", 2000 + k * 370, 1800 + k * 300, t + 0.03 + k * 0.035, 0.04, 0.03 * v, S);
        break;
      case "nearmiss":
        this.noiseHit(t, 0.18, 0.18 * v, S, "bandpass", 1200, 4000, 2);
        this.osc("sine", NOTE(93), NOTE(93), t + 0.05, 0.3, 0.08 * v, S);
        break;
      case "thunder":
        this.noiseHit(t, 2.2, 0.42 * v, S, "lowpass", 380, 90, 0.7, 0.05);
        this.noiseHit(t, 0.4, 0.16 * v, S, "lowpass", 2500, 400, 0.7);
        break;
      case "drop":
        this.osc("sine", 140, 30, t, 0.9, 0.9 * v, S, 0.002);
        this.noiseHit(t, 0.5, 0.45 * v, S, "lowpass", 4000, 200);
        this.noiseHit(t, 1.4, 0.2 * v, S, "highpass", 5000, 3000, 0.5);
        break;
      case "bossIntro":
        for (let k = 0; k < 4; k++) this.osc("square", k % 2 ? 660 : 880, k % 2 ? 660 : 880, t + k * 0.16, 0.14, 0.09 * v, S);
        this.osc("sine", 90, 35, t, 0.9, 0.7 * v, S);
        break;
      case "bossCharge":
        this.osc("square", 300 * p, 900 * p, t, 0.36, 0.08 * v, S, 0.01);
        this.osc("sawtooth", 150 * p, 450 * p, t, 0.36, 0.06 * v, S, 0.01);
        break;
      case "bossCoin":
        this.osc("square", 620 * p, 300 * p, t, 0.07, 0.08 * v, S);
        this.noiseHit(t, 0.03, 0.1 * v, S, "highpass", 3000);
        break;
      case "bossLaser":
        this.osc("sawtooth", 1400, 180, t, 0.5, 0.16 * v, S);
        this.noiseHit(t, 1.2, 0.1 * v, S, "bandpass", 2000, 1600, 4, 0.02);
        break;
      case "buzz":
        this.osc("sawtooth", 120, 118, t, 0.18, 0.05 * v, S, 0.005);
        this.osc("square", 60, 60, t, 0.12, 0.04 * v, S, 0.005);
        for (let k = 0; k < 4; k++) this.noiseHit(t + k * 0.035, 0.015, 0.12 * v, S, "highpass", 4500, 4500, 1);
        break;
      case "tink":
        this.osc("square", 2200, 2100, t, 0.04, 0.05 * v, S);
        break;
      case "bossHit":
        this.noiseHit(t, 0.25, 0.5 * v, S, "lowpass", 3800, 300);
        this.osc("sine", 120 * p, 38, t, 0.4, 0.7 * v, S);
        this.osc("square", 1100, 950, t, 0.12, 0.08 * v, S);
        this.osc("square", 1650, 1500, t, 0.1, 0.06 * v, S);
        break;
      case "bossDown":
        this.osc("sine", 160, 25, t, 1.4, 0.9 * v, S);
        this.noiseHit(t, 0.8, 0.5 * v, S, "lowpass", 5000, 120);
        this.noiseHit(t, 1.2, 0.2 * v, S, "bandpass", 300, 3000, 2, 0.6);
        break;
      case "pop":
        this.noiseHit(t, 0.12, 0.25 * v, S, "lowpass", 2500 * p, 300);
        this.osc("sine", 180 * p, 60, t, 0.1, 0.25 * v, S);
        break;
      case "bigExplosion":
        this.noiseHit(t, 1.8, 0.75 * v, S, "lowpass", 6000, 140, 0.7);
        this.osc("sine", 90, 22, t, 1.6, 1.0 * v, S);
        this.noiseHit(t, 2.4, 0.22 * v, S, "highpass", 4000, 2000, 0.5, 0.05);
        break;
      case "cleared":
        this.osc("sine", 70, 40, t + 0.35, 0.3, 0.6 * v, S);
        this.noiseHit(t + 0.35, 0.12, 0.35 * v, S, "lowpass", 1500, 300);
        break;
      case "door":
        this.noiseHit(t, 0.5, 0.2 * v, S, "bandpass", 500, 1500, 1);
        [88, 93].forEach((n, i) => this.osc("triangle", NOTE(n), NOTE(n), t + 0.12 + i * 0.12, 0.6, 0.09 * v, S));
        break;
      case "victory":
        break; // handled by the music sting
      case "combo":
        this.osc("square", NOTE(76) * p, NOTE(83) * p, t, 0.07, 0.07 * v, S);
        break;
      case "comboMax":
        [76, 80, 83, 88, 92, 95].forEach((n, i) => this.osc("square", NOTE(n), NOTE(n), t + i * 0.035, 0.08, 0.07 * v, S));
        this.noiseHit(t, 0.4, 0.12 * v, S, "highpass", 7000);
        break;
      case "powerOn":
        this.osc("sine", 50, 60, t, 0.5, 0.35 * v, S, 0.01);
        this.noiseHit(t, 0.12, 0.35 * v, S, "highpass", 1500);
        this.osc("sine", 7800, 7600, t + 0.05, 0.8, 0.02 * v, S, 0.05);
        this.noiseHit(t + 0.08, 0.5, 0.14 * v, S, "bandpass", 3000, 1200, 0.8);
        break;
      case "type": {
        const f = 1100 + ((this.typeCount++ * 137) % 7) * 40;
        this.osc("square", f, f, t, 0.025, 0.06 * v, S, 0.001);
        break;
      }
      case "glitch":
        for (let k = 0; k < 6; k++) this.noiseHit(t + k * 0.03, 0.025, 0.2 * v, S, k % 2 ? "highpass" : "bandpass", 1200 + k * 900, 1200 + k * 900, 3);
        this.osc("square", 80, 1600, t, 0.15, 0.05 * v, S, 0.001, "lin");
        break;
      case "riser":
        this.noiseHit(t, 2.6, 0.22 * v, S, "bandpass", 300, 7000, 3, 2.3);
        this.osc("sawtooth", 110, 880, t, 2.6, 0.05 * v, S, 2.3);
        break;
    }
  }

  /** Offline render of a whole event log (trailer). Events: {t seconds, ...}. */
  static async renderOffline(events: { t: number; type: string; name?: string; section?: MusicSection; vol?: number; pitch?: number; amount?: number; dur?: number }[], duration: number, sampleRate = 48000): Promise<AudioBuffer> {
    const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);
    const A = new AudioEngine(ctx);
    for (const e of events) {
      if (e.type === "musicStart") A.startMusic(e.t, e.section ?? "groove");
      else if (e.type === "music") A.requestSection(e.section!, e.t);
    }
    A.schedule(0, duration);
    for (const e of events) {
      if (e.type === "sfx") A.sfx(e.name!, e.t, e.vol ?? 1, e.pitch ?? 1);
      else if (e.type === "duck") A.duck(e.amount ?? 0.4, e.dur ?? 0.3, e.t);
      else if (e.type === "lowpass") A.lowpass(e.dur ?? 0.5, e.t);
    }
    return ctx.startRendering();
  }
}

/** 16-bit PCM WAV encoder. */
export function encodeWav(buf: AudioBuffer): ArrayBuffer {
  const ch = buf.numberOfChannels, sr = buf.sampleRate, n = buf.length;
  const out = new ArrayBuffer(44 + n * ch * 2);
  const v = new DataView(out);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * ch * 2, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, "data");
  v.setUint32(40, n * ch * 2, true);
  const data = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < n; i++)
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  return out;
}
