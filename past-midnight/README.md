# PAST MIDNIGHT

**A game concept for Midnight Arcade Club, by Encore Studio.**
It's 11:57 PM. The city is soaked in rain and neon, and one fennec has three minutes to cross the rooftops and
reach the arcade before the doors close at midnight. Your outfit is your moveset.

> Concept / unofficial. Not affiliated with or endorsed by Midnight Arcade Club. The fennec art and the Midnight
> Arcade Club brand belong to the project ([@MidnightArcadeC](https://x.com/MidnightArcadeC),
> [midnightarcadeclub.com](https://midnightarcadeclub.com)).

| | |
|---|---|
| **Trailer** | [`trailer.mp4`](trailer.mp4): 40 s, 1920x1080, 60 fps, H.264 High + AAC, 82 MB, recorded from the real game |
| **Stills** | [`stills/`](stills): three 1920x1080 frames from the trailer |
| **Playable** | this folder: `npm install && npm run dev` |

## The game

A side-scrolling rooftop runner/platformer at 480x270 (integer-scaled, nearest-neighbour), with a CRT post-process
on top. You run, jump (hold for height), wall-slide and wall-kick, and air-dash. Coyote time and jump buffering
are on.

**Your outfit is your moveset.** Five outfits from the collection, swappable at any time, mid-air included:

| Key | Outfit | Power | What it does |
|---|---|---|---|
| 1 | LEATHER | DASH | Your dash becomes a breaker dash: it kills what it passes through and leaves afterimages |
| 2 | SHADES | REVEAL | Slow-mo that reveals hidden neon platforms over the voids |
| 3 | MASK | PHASE | Phase through red laser grids, coins and beams |
| 4 | PINSTRIPE | CHARGE | Hold, release: a shoulder-bash with a shockwave ring that breaks bouncer bots |
| 5 | PINK SUIT | SHINE | A radial light burst that stuns everything on screen |

Enemies: patrol drones, bouncer bots (armoured: stomping only bounces you off), red laser grids (some pulse on the
beat) and neon signs that snap and fall. Every kill gives a hit-stop freeze, a white hit-flash, screen shake, a
pixel-debris burst and a popping score number. Coins have a magnet pull and sparkle trails, and kills plus coins
build a combo multiplier from x2 to x10.

**THE HOUSE** guards the arcade door: a giant red arcade cabinet with a face screen, INSERT COIN, a health bar
and two attack patterns. The coin barrage fires arcing hot tokens. The laser sweep is a curtain with a gap you can
thread with a jump, or you can PHASE through it. The finishing blow drops into slow-mo, the cabinet explodes into
confetti and a jackpot of coins, and CLEARED stamps the screen. Reach the door before 12:00:00.

### Controls

| | Keys |
|---|---|
| Move | Arrow keys or WASD |
| Jump (hold for height) | Space (also Z or K) |
| Dash (8-way) | Shift (also X or L) |
| Outfit power | E (also C or J) |
| Swap outfit | 1 to 5, Q/Tab to cycle |
| Pause + options | P or Esc |
| Restart | R (on the end screen, or from pause) |

The pause menu toggles every post effect (scanlines, CRT curvature, chromatic aberration, bloom, vignette, film
grain), plus **auto-run** (the optional auto-scrolling mode), music and SFX. Settings persist per browser.

## Run it

Needs Node 20.19+ or 22.12+.

```bash
npm install
```

```bash
npm run dev
```

Open the printed URL (default http://localhost:5173).

| URL | Mode |
|---|---|
| `/` | The playable build |
| `/?demo=1` | Attract mode: a scripted pilot plays the run (this is what the trailer records). Click once for sound |
| `/?crt=0` | Start with every post effect off |
| `/?sheet=1` | Sprite sheet viewer (fennec frames, enemies, sliced brand art) |

Other scripts:

```bash
npm run build
```

```bash
npm run preview
```

```bash
npm run sim
```

`npm run build` type-checks and builds to `dist/`. `npm run sim` runs the attract-mode run headlessly in Node and
prints its timeline against the trailer beat sheet (kills, combo, boss HP, clock, door time).

## Record the trailer

`record.ts` opens the attract mode in headless Chromium at 1920x1080 and captures it deterministically. Every
video frame is exactly one fixed 60 Hz simulation step, so the result does not depend on machine speed. Frames are
read back from the WebGL canvas and streamed over a local HTTP POST straight into ffmpeg. The game's own audio
engine then renders the soundtrack and every SFX offline from the run's event log, so sound is sample-accurate to
the picture. Finally ffmpeg encodes H.264 High, 1080p60, yuv420p (two-pass, 16 Mbps) with 256 kbps AAC.

Requirements: `ffmpeg` on your PATH and a Playwright Chromium:

```bash
npx playwright install chromium
```

```bash
npm run record
```

That writes `trailer.mp4` (about 10 minutes on a 4-core machine without a GPU). Options:

```bash
npx tsx record.ts --frames 600 --out out/first-10s.mp4
```

```bash
npx tsx record.ts --encode-only --bitrate 20M
```

`--encode-only` re-encodes from the intermediate capture in `out/` without recapturing. `--audio-only` re-renders
the soundtrack from the deterministic run (about 20 seconds) and re-encodes, keeping the captured video. Set
`CHROMIUM_PATH` to use a specific Chromium binary.

### Trailer beat sheet (40 s)

| Time | What happens |
|---|---|
| 0-3 s | CRT power-on, the club's red title card, "PAST MIDNIGHT" typed out, glitch-out |
| 3.2 s | The fennec dives onto a rooftop on the music's first downbeat; the clock reads 11:57:00 PM |
| 3-8 s | Running, a drone stomp, coins, an air dash over a gap, "WE DON'T WAIT IN LINE." |
| 8-16 s | Outfit swaps chained mid-combat: PHASE through lasers, CHARGE a bouncer, REVEAL hidden platforms, SHINE a drone swarm, DASH through a bouncer |
| 16-28 s | "HE DOESN'T DRIVE. HE ARRIVES.", a wall-kick climb, a slow-mo dodge under a falling sign, the combo climbs from x1 to x10 as the city gets wilder |
| 28.8-36 s | THE HOUSE: barrage, laser sweep, stun, the slow-mo finishing blow, explosion, CLEARED |
| 36.7 s | The fennec reaches the arcade door at 11:59:58 |
| 37.3 s | Door opens at 11:59:59, white flash on the bar-16 downbeat, end card |

## Deploy

The build uses relative asset paths (`base: "./"`), so `dist/` works from any host or sub-path.

**Vercel.** From this folder, run the Vercel CLI:

```bash
npx vercel
```

Or import the repository in the Vercel dashboard with **Root Directory** set to `past-midnight`. The Vite preset
uses `npm run build` with the output directory `dist`.

**itch.io.**

1. Run `npm run build`.
2. Zip the contents of `dist/`, so that `index.html` sits at the root of the zip.
3. On itch.io, create a project with Kind of project set to **HTML**, upload the zip and tick **This file will be
   played in the browser**.
4. Set the embed size to 960x540 (or 1920x1080) and enable the fullscreen button.

The canvas picks the largest integer scale that fits the window, so pixels stay crisp at any size.

## How it's built

* **Vite + TypeScript + Canvas 2D**, no engine. The game draws a 496x286 world canvas (480x270 plus a margin for
  sub-pixel scrolling and shake) and a 480x270 HUD canvas.
* **WebGL2 post-process** (`src/render/post.ts`): a low-resolution composite feeds a two-level gaussian bloom, then
  a single output-resolution pass handles sub-pixel camera scroll, zoom punches, barrel curvature, chromatic
  aberration (spiking on hits), scanlines, an aperture grille, vignette, grain, flashes, glitch tears and the CRT
  power-on. If WebGL2 is unavailable it falls back to a plain nearest-neighbour blit.
* **Deterministic simulation** (`src/game/`): a fixed 60 Hz timestep and a seeded RNG, with no wall-clock reads. The
  same seed and inputs always produce the same frames, sounds and score; Node (`npm run sim`) and the browser agree
  exactly.
* **Attract mode** (`src/game/demo.ts`): an ordered cue track. Run cues trigger on the fennec's position; boss cues
  trigger on frames since the fight began. It emits the same `InputFrame`s a keyboard does. The level was tuned
  with the simulator so the big moments land on the beat (112.5 BPM, exactly 32 frames per beat).
* **Audio** (`src/audio/audio.ts`): everything is synthesized with the Web Audio API. The soundtrack is A-minor
  synthwave/chiptune at 112.5 BPM: punchy kick, sidechain-pumped bass, arps through a dotted-eighth delay, detuned
  pads, a lead hook, and a darker boss progression. Sections evolve over the run. SFX cover jump, dash, coins, hits,
  outfit swaps, boss hits, victory and more. Music ducks and low-passes on big moments. The same engine drives live
  play (`AudioContext`) and the trailer (`OfflineAudioContext`).
* **Juice**: squash and stretch, landing and run dust, rain splashes, afterimages and speed lines, camera lookahead
  with spring zoom-punches and trauma-based shake, hit-stop, white hit-flashes and impact stars, damage flashing,
  eased UI everywhere, neon that flickers and buzzes, glowing coin trails, slow-mo moments and live puddle
  reflections.

```
src/core      math, seeded RNG, input
src/game      world simulation, player, level, boss, camera, particles, attract pilot, director
src/render    sprites, brand-art slicer, city, scene, HUD, fonts, WebGL post
src/audio     synth engine (music + SFX), WAV encoder
record.ts     trailer recorder
scripts/      sim.ts (headless timeline), shot.ts (review screenshots), playtest.ts (keyboard smoke test)
assets/       Midnight Arcade Club art (see assets/SOURCES.md)
```

## Art and credits

* **Character and brand art: Midnight Arcade Club.** The game loads everything from `assets/` and slices it at
  runtime (`src/render/art.ts`). The NFT busts and outfit images become pixel portraits and outfit cards through a
  box-filter downscale and k-means palette. The club's wordmark, tagline and fennec mark become crisp pixel lettering
  and neon tubes. The running, full-body fennec is drawn procedurally in the same palette (REGULAR 03's fur ramp,
  the logo's swept-back ears), because the collection only has bust portraits. Sources and dates are in
  [`assets/SOURCES.md`](assets/SOURCES.md). The eight clean NFT images on the website refused automated download;
  drop any of them into `assets/nft/` and they are picked up automatically.
* **Font:** Press Start 2P by CodeMan38 (SIL Open Font License), via `@fontsource/press-start-2p`, rasterized at
  load into 1-bit glyphs.
* **Music, SFX, code and procedural art:** Encore Studio.
