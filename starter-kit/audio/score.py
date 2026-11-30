#!/usr/bin/env python3
"""Original procedural music + event-synced sound effects for an Encore kit capture.

Every sound effect is placed from the game's own event log (jump, land, collect, ...), so audio
lands on the exact frame of the action. The music is an original cue written here as note data
and synthesised with numpy only: no samples, no third-party recordings, nothing to license.

Usage:
  python3 -I audio/score.py out/clip.events.json out/clip-audio.wav [--bpm 120] [--lufs -14.5]
Then mux:
  ffmpeg -i out/clip-video.mp4 -i out/clip-audio.wav -map 0:v -map 1:a -c:v copy \
         -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest out/clip.mp4

Adapting to a new game: edit MUSIC (chords, melody, bass, drum pattern) and SFX_FOR (event -> sound).
"""
import argparse
import json
import subprocess
import sys
import numpy as np

SR = 48000
rng = np.random.default_rng(7)


# ------------------------------------------------------------------------------------------
# Basics
# ------------------------------------------------------------------------------------------
def note_hz(name):
    """'D5' / 'F#4' / 'Bb3' -> Hz."""
    names = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
    n = names[name[0]]
    rest = name[1:]
    if rest and rest[0] in '#b':
        n += 1 if rest[0] == '#' else -1
        rest = rest[1:]
    octave = int(rest)
    midi = 12 * (octave + 1) + n
    return 440.0 * 2 ** ((midi - 69) / 12)


def t_axis(dur):
    return np.arange(int(dur * SR)) / SR


def env_exp(dur, decay, attack=0.004):
    t = t_axis(dur)
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-t / decay)


def fft_filter(x, lo=None, hi=None, slope=1.0):
    """Gentle band filter in the frequency domain (smooth roll-off, no ringing)."""
    n = len(x)
    if n == 0:
        return x
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1 / SR)
    H = np.ones_like(f)
    if lo:
        H *= 1 / (1 + (lo / np.maximum(f, 1)) ** (2 * slope))
    if hi:
        H *= 1 / (1 + (f / hi) ** (2 * slope))
    return np.fft.irfft(X * H, n)


def pan(x, p):
    """p in [-1, 1] -> stereo (constant power)."""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)


def place(buf, sig, t, gain=1.0, p=0.0):
    start = int(round(t * SR))
    if start >= len(buf):
        return
    st = pan(sig * gain, p) if sig.ndim == 1 else sig * gain
    end = min(len(buf), start + len(st))
    if start < 0:
        st = st[-start:]
        start = 0
    buf[start:end] += st[: end - start]


def reverb(stereo, seconds=1.5, mix=0.2, damp=6000):
    """Convolution with a synthetic decaying-noise impulse response (wide, smooth tail)."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = np.zeros_like(stereo)
    for ch in range(2):
        ir = rng.standard_normal(n) * np.exp(-t * 6.5 / seconds)
        ir = fft_filter(ir, lo=180, hi=damp)
        ir[: int(0.012 * SR)] *= np.linspace(0, 1, int(0.012 * SR))  # pre-delay softness
        ir /= np.sqrt(np.sum(ir ** 2)) + 1e-9
        m = len(stereo) + n
        size = 1 << (m - 1).bit_length()
        wet = np.fft.irfft(np.fft.rfft(stereo[:, ch], size) * np.fft.rfft(ir, size), size)[: len(stereo)]
        out[:, ch] = wet
    return stereo * (1 - mix) + out * mix * 1.4


# ------------------------------------------------------------------------------------------
# Instruments (original synthesis)
# ------------------------------------------------------------------------------------------
def marimba(freq, dur=0.6, vel=1.0):
    t = t_axis(dur)
    sig = (np.sin(2 * np.pi * freq * t) * np.exp(-t / 0.42)
           + 0.35 * np.sin(2 * np.pi * freq * 3.93 * t) * np.exp(-t / 0.09)
           + 0.12 * np.sin(2 * np.pi * freq * 9.2 * t) * np.exp(-t / 0.025))
    click = rng.standard_normal(len(t)) * np.exp(-t / 0.002) * 0.15
    a = np.clip(t / 0.002, 0, 1)
    return (sig * a + click) * vel * 0.5


def bell(freq, dur=1.2, vel=1.0, ratio=3.5, index=2.4):
    t = t_axis(dur)
    mod = index * np.exp(-t / 0.25) * np.sin(2 * np.pi * freq * ratio * t)
    sig = np.sin(2 * np.pi * freq * t + mod) * env_exp(dur, 0.45, 0.002)
    return sig * vel * 0.4


def bass(freq, dur=0.5, vel=1.0):
    t = t_axis(dur)
    sig = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 2 * t) + 0.1 * np.sin(2 * np.pi * freq * 3 * t)
    sig = np.tanh(sig * 1.15)
    e = np.clip(t / 0.006, 0, 1) * np.clip((dur - t) / 0.04, 0, 1) * (0.6 + 0.4 * np.exp(-t / 0.12))
    return fft_filter(sig, lo=38) * e * vel * 0.4


def pad(freqs, dur, vel=1.0):
    t = t_axis(dur)
    sig = np.zeros_like(t)
    for f in freqs:
        for det in (-0.12, 0.0, 0.11):
            ff = f * 2 ** (det / 12)
            for h in range(1, 7):
                sig += np.sin(2 * np.pi * ff * h * t + h * 0.7 + det * 9) / (h ** 1.25)
    e = np.clip(t / 0.35, 0, 1) * np.clip((dur - t) / 0.4, 0, 1)
    sig = fft_filter(sig, lo=180, hi=2600)
    return sig * e * vel * 0.045 / max(1, len(freqs))


def kick(vel=1.0):
    dur = 0.45
    t = t_axis(dur)
    f = 48 + 100 * np.exp(-t / 0.035)
    ph = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(ph) * np.exp(-t / 0.18) + rng.standard_normal(len(t)) * np.exp(-t / 0.003) * 0.25
    return np.tanh(sig * 1.6) * vel * 0.85


def clap(vel=1.0):
    dur = 0.3
    t = t_axis(dur)
    noise = fft_filter(rng.standard_normal(len(t)), lo=900, hi=6000)
    e = np.exp(-t / 0.07) * (1 + 0.6 * (np.exp(-((t - 0.012) / 0.003) ** 2) + np.exp(-((t - 0.024) / 0.003) ** 2)))
    tone = np.sin(2 * np.pi * 190 * t) * np.exp(-t / 0.04) * 0.3
    return (noise * e * 0.5 + tone) * vel * 0.7


def hat(vel=1.0, open_=False):
    dur = 0.25 if open_ else 0.06
    t = t_axis(dur)
    noise = fft_filter(rng.standard_normal(len(t)), lo=7000)
    return noise * np.exp(-t / (0.08 if open_ else 0.018)) * vel * 0.32


def shaker(vel=1.0):
    t = t_axis(0.08)
    noise = fft_filter(rng.standard_normal(len(t)), lo=5000, hi=12000)
    return noise * np.clip(t / 0.01, 0, 1) * np.exp(-t / 0.025) * vel * 0.18


def swell(dur=1.0, vel=1.0):
    t = t_axis(dur)
    noise = fft_filter(rng.standard_normal(len(t)), lo=2500, hi=11000)
    return noise * (t / dur) ** 2.5 * np.clip((dur - t) / 0.02, 0, 1) * vel * 0.25


def crash(vel=1.0):
    t = t_axis(1.6)
    noise = fft_filter(rng.standard_normal(len(t)), lo=4000)
    return noise * np.exp(-t / 0.55) * vel * 0.22


# Sound effects -------------------------------------------------------------------------------
def sfx_step(surface='grass'):
    t = t_axis(0.07)
    if surface == 'wood':
        return (np.sin(2 * np.pi * 620 * t) * np.exp(-t / 0.018) + fft_filter(rng.standard_normal(len(t)), lo=600, hi=3000) * np.exp(-t / 0.01) * 0.6) * 0.22
    return fft_filter(rng.standard_normal(len(t)), lo=1500, hi=6000) * np.exp(-t / 0.012) * 0.2


def sfx_jump():
    t = t_axis(0.22)
    f = 260 + 520 * (t / 0.22) ** 0.7
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.09)
    whoosh = fft_filter(rng.standard_normal(len(t)), lo=1200, hi=7000) * np.sin(np.pi * t / 0.22) * 0.35
    return (tone * 0.5 + whoosh) * 0.6


def sfx_land(speed=10):
    t = t_axis(0.3)
    f = 50 + 70 * np.exp(-t / 0.03)
    thump = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.08)
    puff = fft_filter(rng.standard_normal(len(t)), lo=400, hi=3500) * np.exp(-t / 0.05) * 0.5
    return (thump + puff) * min(1.0, 0.45 + speed / 25)


def sfx_collect():
    out = np.zeros(int(1.6 * SR))
    for i, n in enumerate(['D6', 'F#6', 'A6', 'D7']):
        b = bell(note_hz(n), 1.2, 0.9 - i * 0.08, ratio=2.0, index=1.6)
        s = int(i * 0.06 * SR)
        out[s:s + len(b)] += b[: len(out) - s]
    t = t_axis(1.6)
    shimmer = fft_filter(rng.standard_normal(len(t)), lo=6000) * np.exp(-t / 0.35) * 0.12
    return out + shimmer


PENTA = ['D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6', 'A6', 'B6', 'D7']


def sfx_plank(index=0, of=18):
    # Each plank is a wooden "tok" on the next note up the scale: the bridge builds as a rising run.
    k = int(round(index / max(1, of - 1) * (len(PENTA) - 1)))
    f = note_hz(PENTA[k])
    t = t_axis(0.18)
    tok = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.05) + 0.4 * np.sin(2 * np.pi * f * 2.7 * t) * np.exp(-t / 0.015)
    knock = fft_filter(rng.standard_normal(len(t)), lo=500, hi=2500) * np.exp(-t / 0.008) * 0.5
    return (tok + knock) * 0.32


def sfx_complete():
    dur = 2.2
    t = t_axis(dur)
    chord = np.zeros_like(t)
    for n, d in (('D5', 0.0), ('F#5', 0.0), ('A5', 0.0), ('D6', 0.12)):
        f = note_hz(n)
        tt = np.clip(t - d, 0, None)
        for h in range(1, 9):
            chord += np.sin(2 * np.pi * f * h * tt) / h ** 1.1 * (tt > 0)
    chord = fft_filter(chord, hi=4200) * np.clip(t / 0.02, 0, 1) * np.exp(-t / 0.9) * 0.09
    sparkle = np.zeros_like(t)
    for _ in range(26):
        s = rng.uniform(0.05, 1.4)
        b = bell(note_hz(rng.choice(['A6', 'B6', 'D7', 'E7', 'F#7'])), 0.5, rng.uniform(0.15, 0.35), ratio=3.0, index=1.0)
        i0 = int(s * SR)
        sparkle[i0:i0 + len(b)] += b[: len(sparkle) - i0]
    return chord + sparkle * 0.6


def sfx_ignite():
    # Two braziers catching: a low "whoomp" swell, then crackle.
    dur = 1.4
    t = t_axis(dur)
    body = fft_filter(rng.standard_normal(len(t)), lo=120, hi=1800) * (np.clip(t / 0.06, 0, 1) * np.exp(-t / 0.35))
    thump = np.sin(2 * np.pi * np.cumsum(70 + 60 * np.exp(-t / 0.08)) / SR) * np.exp(-t / 0.18) * 0.6
    crackle = np.zeros_like(t)
    for _ in range(40):
        i0 = int(rng.uniform(0.08, dur - 0.05) * SR)
        n = int(0.004 * SR)
        crackle[i0:i0 + n] += rng.standard_normal(n) * np.exp(-np.arange(n) / (0.0012 * SR)) * rng.uniform(0.2, 0.6)
    crackle = fft_filter(crackle, lo=1500) * np.exp(-t / 0.8)
    return (body * 0.5 + thump + crackle * 0.5) * 0.7


SFX_FOR = {
    'ignite': lambda e: (sfx_ignite(), 0.9, 0.0),
    'step': lambda e: (sfx_step(e.get('surface', 'grass')), 0.9, rng.uniform(-0.15, 0.15)),
    'jump': lambda e: (sfx_jump(), 1.0, 0.0),
    'land': lambda e: (sfx_land(e.get('speed', 10)), 1.0, 0.0),
    'collect': lambda e: (sfx_collect(), 1.0, 0.1),
    'plank': lambda e: (sfx_plank(e.get('index', 0), e.get('of', 18)), 1.0, -0.4 + 0.8 * e.get('index', 0) / max(1, e.get('of', 18) - 1)),
    'complete': lambda e: (sfx_complete(), 1.0, 0.0),
}

# ------------------------------------------------------------------------------------------
# Music: original cue in D major, 120 BPM. Beats are quarter notes from t = 0.
# Bar 1 intro (title), bar 2 drop on the pickup, bar 3 lift into the finish, bar 4 resolve (end card).
# ------------------------------------------------------------------------------------------
MUSIC = {
    'chords': [(0, 4, ['D4', 'F#4', 'A4']), (4, 4, ['B3', 'D4', 'F#4']), (8, 2, ['G3', 'B3', 'D4']),
               (10, 2, ['A3', 'C#4', 'E4']), (12, 5, ['D4', 'F#4', 'A4', 'D5'])],
    'melody': [  # (beat, note, beats, velocity)
        (0, 'D5', .5, .45), (.5, 'F#5', .5, .45), (1, 'A5', .5, .5), (1.5, 'D6', .5, .5),
        (2, 'A5', .5, .45), (2.5, 'F#5', .5, .45), (3, 'A5', .5, .5), (3.5, 'D6', .5, .55),
        (4, 'F#6', .75, .9), (4.75, 'E6', .25, .7), (5, 'D6', .5, .8), (5.5, 'B5', .5, .75),
        (6, 'D6', 1, .85), (7, 'F#6', .5, .8), (7.5, 'E6', .5, .75),
        (8, 'D6', .5, .8), (8.5, 'B5', .5, .7), (9, 'G5', .5, .7), (9.5, 'B5', .5, .75),
        (10, 'C#6', .5, .8), (10.5, 'E6', .5, .8), (11, 'A6', .75, .9), (11.75, 'G6', .25, .7),
        (12, 'F#6', 1, .9), (13, 'A6', .5, .8), (13.5, 'F#6', .5, .75), (14, 'D7', 2.5, .85),
    ],
    'bass': [(0, 'D2', 2, .3), (2, 'D2', 2, .3), (4, 'B1', 1.5, .9), (5.5, 'B1', .5, .7), (6, 'B1', 1, .85),
             (7, 'F#2', 1, .75), (8, 'G1', 1.5, .9), (9.5, 'G1', .5, .7), (10, 'A1', 1.5, .9), (11.5, 'A1', .5, .7),
             (12, 'D2', 2, .95), (14, 'D2', 2.5, .7)],
    'kick': [4, 5, 6, 7, 8, 9, 10, 11, 12],
    'clap': [5, 7, 9, 11],
    'hat': [x / 2 for x in range(8, 24)],  # straight 8ths through the groove, beats 4 .. 11.5 (off-beats accented)
    'shaker': [x / 4 for x in range(0, 16)] + [x / 4 for x in range(32, 48)],  # 16ths: intro bar + the lift into the finish
    'fill': [11.5, 11.625, 11.75, 11.875],
    'crash': [12],
    'swell': [(3.0, 1.0)],  # (start beat, beats) noise riser into the drop
}


def render_music(duration, bpm):
    beat = 60.0 / bpm
    size = int(duration * SR) + SR
    bed = np.zeros((size, 2))   # pad + bass: ducks under the kick
    lead = np.zeros((size, 2))
    buf = np.zeros((size, 2))   # drums + fx
    for b0, nb, notes in MUSIC['chords']:
        place(bed, pad([note_hz(n) for n in notes], nb * beat + 0.3), b0 * beat, 1.0, 0.0)
    for b0, n, nb, v in MUSIC['melody']:
        place(lead, marimba(note_hz(n), max(0.35, nb * beat * 1.6), v), b0 * beat, 0.9, 0.18)
        place(lead, marimba(note_hz(n) * 2, 0.25, v * 0.18), b0 * beat + 0.003, 0.9, -0.3)
    for b0, n, nb, v in MUSIC['bass']:
        place(bed, bass(note_hz(n), nb * beat, v), b0 * beat, 1.0, 0.0)
    duck = np.ones(size)
    for b in MUSIC['kick']:
        i0 = int(b * beat * SR)
        k = np.arange(int(0.22 * SR))
        d = 1 - 0.45 * np.exp(-k / (0.07 * SR))
        duck[i0:i0 + len(k)] = np.minimum(duck[i0:i0 + len(k)], d[: size - i0])
    bed *= duck[:, None]
    for b in MUSIC['kick']:
        place(buf, kick(1.0 if b % 4 == 0 else 0.85), b * beat, 1.0, 0.0)
    for b in MUSIC['clap']:
        place(buf, clap(), b * beat, 0.9, 0.05)
    for b in MUSIC['hat']:
        place(buf, hat(0.9 if b % 1 else 0.5), b * beat, 1.0, 0.3)
    for i, b in enumerate(MUSIC['shaker']):
        place(buf, shaker(0.6 + 0.4 * (i % 2 == 0)), b * beat, 1.0, -0.35)
    for i, b in enumerate(MUSIC['fill']):
        place(buf, clap(0.5 + i * 0.15), b * beat, 0.8, -0.1 + i * 0.07)
    for b in MUSIC['crash']:
        place(buf, crash(), b * beat, 1.0, 0.0)
    for b0, nb in MUSIC['swell']:
        place(buf, swell(nb * beat), b0 * beat, 1.0, 0.0)
    # Space on the lead and pad only; drums and bass stay dry and punchy.
    return reverb(lead, seconds=1.6, mix=0.26) + reverb(bed, seconds=1.2, mix=0.12) + buf


def write_wav24(path, stereo):
    import wave
    x = np.clip(stereo, -1, 1)
    ints = (x * 8388607).astype('<i4')
    raw = ints.reshape(-1).view(np.uint8).reshape(-1, 4)[:, :3].tobytes()
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(3)
        w.setframerate(SR)
        w.writeframes(raw)


def loudnorm(src, dst, lufs, tp):
    """Two-pass EBU R128 normalisation with ffmpeg (linear mode, no pumping)."""
    p1 = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', src, '-af', f'loudnorm=I={lufs}:TP={tp}:LRA=11:print_format=json', '-f', 'null', '-'],
                        capture_output=True, text=True)
    txt = p1.stderr
    js = json.loads(txt[txt.rindex('{'):txt.rindex('}') + 1])
    af = (f"loudnorm=I={lufs}:TP={tp}:LRA=11:measured_I={js['input_i']}:measured_TP={js['input_tp']}:"
          f"measured_LRA={js['input_lra']}:measured_thresh={js['input_thresh']}:offset={js['target_offset']}:linear=true")
    subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-af', af + ',aresample=48000', '-c:a', 'pcm_s24le', dst], check=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('events')
    ap.add_argument('out')
    ap.add_argument('--bpm', type=float, default=120)
    ap.add_argument('--lufs', type=float, default=-14.5)
    ap.add_argument('--tp', type=float, default=-1.2)
    ap.add_argument('--music-gain', type=float, default=0.55)
    args = ap.parse_args()
    data = json.load(open(args.events))
    duration = data['duration']
    n = int(duration * SR)
    music = render_music(duration, args.bpm)[:n] * args.music_gain
    sfx = np.zeros((n + SR, 2))
    duck = np.ones(n + SR)
    for e in data['events']:
        make = SFX_FOR.get(e['name'])
        if not make:
            continue
        sig, gain, p = make(e)
        place(sfx, sig, e['t'], gain, p)
        if e['name'] in ('collect', 'complete'):
            i0 = int(e['t'] * SR)
            d = np.ones(int(0.6 * SR))
            d *= 1 - 0.35 * np.exp(-np.arange(len(d)) / (0.18 * SR))
            duck[i0:i0 + len(d)] = np.minimum(duck[i0:i0 + len(d)], d[: len(duck) - i0])
    sfx = reverb(sfx[:n], seconds=0.9, mix=0.12)
    mix = music * duck[:n, None] + sfx
    fade = int(0.6 * SR)
    mix[-fade:] *= np.linspace(1, 0, fade)[:, None] ** 1.5
    mix /= max(1e-6, np.max(np.abs(mix))) / 0.7
    tmp = args.out.replace('.wav', '.premaster.wav')
    write_wav24(tmp, mix)
    loudnorm(tmp, args.out, args.lufs, args.tp)
    print(f'wrote {args.out}  ({duration:.2f}s, {len(data["events"])} events, target {args.lufs} LUFS / {args.tp} dBTP)')


if __name__ == '__main__':
    sys.exit(main())
