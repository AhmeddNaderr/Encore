# Encore starter kit

A small, tested toolkit for building **real, playable browser games** in the Encore house style and **capturing them as 1080p60 trailers**. It meets the bar in [`../standards/VIDEO-AND-ART-STANDARD.md`](../standards/VIDEO-AND-ART-STANDARD.md).

It gives you:

- **The look:** cel-shaded materials with tinted shadows, an ink-outline pass for silhouettes and creases, stylised Voronoi water with shoreline foam, a gradient sky with painted clouds, aerial haze, bloom on emissive things, a rim light for heroes, and procedural hand-made textures.
- **The feel:** a fixed-step deterministic simulation, a chase camera on critically damped springs, deterministic instanced particles, and squash-and-stretch hooks.
- **The HUD:** collectible counter, level tag, ability bar with a live active state, captions, outlined level titles and a level-complete end card. All DOM/CSS, animated from the frame clock.
- **The pipeline:** headless capture at 2× supersampling, piped to H.264 1080p60 (BT.709, faststart). A gameplay event log drives an original procedural score and synced sound effects, mastered to −14.5 LUFS. A verification script covers every technical requirement.

## Setup

```bash
npm ci        # three@0.187.0 and @fontsource/rubik@5.3.0 (pinned)
```

You also need Node 18+, ffmpeg, Python 3 with numpy, and Playwright with Chromium. Cloud sessions have all of these preinstalled.

## Play it

```bash
node capture/serve.mjs 8080
# open http://localhost:8080/demo/              WASD / arrows + Space take over from the autopilot
#      http://localhost:8080/demo/?preset=golden    (or ?preset=night)
```

## Capture a trailer

```bash
# 1. Video: every frame rendered deterministically, 2x supersampled, piped to x264. Also writes <out>.events.json.
node capture/capture.mjs --page demo/index.html --out out/clip-video.mp4 --ss 2 --stills 30,125,500
# Quick look first: --ss 1 --stills 0,120,240 --stills-only    (PNG stills only)
# Event log only (fast, no rendering): --events-only

# 2. Audio: original score + an SFX for every gameplay event, two-pass loudness normalised.
python3 -I audio/score.py out/clip-video.events.json out/clip-audio.wav

# 3. Mux and verify.
ffmpeg -i out/clip-video.mp4 -i out/clip-audio.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest out/clip.mp4
tools/verify.sh out/clip.mp4
tools/compare.sh out/clip.mp4          # side-by-side against the reference + contact sheets
```

Speed in a cloud container (SwiftShader, 4 CPUs) with the full-detail calibration scene: about **1.9 s per frame at `--ss 1`** and **about 6 s per frame at `--ss 2`**. A 40 s main cut (2,400 frames) at 2× takes about 4 hours, so run it in the background and preview at 1× first. On a machine with a real GPU it's much faster.

## Build a new game from the template

1. Copy `demo/` to `games/<project>/` and keep the import map in `index.html`.
2. Replace the world (layout, props, textures), the hero (translate the client's character: silhouette, palette, signature features), the **signature mechanic** and its payoffs, and the HUD copy (counter icon, level names, captions of ≤ 8 words, end card).
3. Give each world a preset (`PRESETS` in `main.js`: sky, fog, sun, hemisphere light, water colours, ink, bloom, grade). The standard asks for ≥ 4 distinct worlds in a main cut.
4. Script the trailer as gameplay: waypoints and jump zones for the autopilot (or a recorded input track), camera offsets as functions of time, and HUD beats keyed to events. Emit an event for every action that needs a sound: `window.__encore.emit(name, t, data)`.
5. Capture each beat as its own page or query (`--query "world=2"`), score it, then edit with hard cuts on action. Keep every master at 1080p60.

### Determinism rules (captures must be reproducible)

- Use the seeded `mulberry32` everywhere. Never use `Math.random()`, `Date.now()` or `performance.now()` in game logic.
- Simulation state changes only in `step(dt, t)`, which runs at a fixed 120 Hz. `render(t)` reads state and sets transforms, uniforms and HUD, and must not mutate history.
- Ambient animation (clouds, water, motes) must be a pure function of `t`.
- Pass `fonts: HUD_FONTS` to `run()` so frame 0 never renders in a fallback font.
- Canvas text (sign boards) must be redrawn after fonts load: call `texture.redraw()` on the first render.
- Foliage sway (`addSway`) belongs on the overlay layer only. The ink pass renders un-swayed normals, so swaying inked objects would get drifting lines.
- Keep the camera's path clear of tall props (lintels, roofs). Check stills at the moments where the chase camera passes over structures.

### Render layers (ink pass)

| Layer | Use | Inked |
|---|---|---|
| `LAYER_SOLID` (0) | terrain, props, characters, water surface | yes |
| `LAYER_OVERLAY` (1) | particles, glows, foam, translucent bodies, eye highlights | no (drawn after inking, depth-tested) |
| `LAYER_SKY` (2) | sky dome, clouds | no |

Lights must have `light.layers.enableAll()` so overlay particles are lit. Use `fixSeams(geometry)` on cylinders and lathes so the ink pass doesn't draw a false line down the UV seam.

## Files

| Path | What |
|---|---|
| `engine/core.js` | Stage (fixed 1920×1080), renderer, seeded RNG, easing, fixed-step `run()`, event log, capture hooks |
| `engine/toon.js` | `toon()` cel material, `addRim()`, `fixSeams()`, `flat()`, `mesh()` |
| `engine/ink.js` | `InkPass`: normals + depth → ink lines, plus the overlay layer |
| `engine/post.js` | Ink → bloom → grade → sRGB output |
| `engine/water.js`, `engine/sky.js` | Stylised water, sky dome, cloud sprites |
| `engine/textures.js` | Procedural blotch, strata, plank, rope, cloud and glow textures |
| `engine/particles.js` | Deterministic instanced puffs, sparks, shards |
| `engine/hud.js` | HUD components and outlined display type |
| `engine/camera.js` | Chase camera on critically damped springs. Per-frame offsets cover yaw, distance, height, look-ahead and stiffness; `snap()` handles the first frame and hard cuts. |
| `engine/build.js` | `MergeBuilder` (static detail merged per material) and `Instancer` (repeated props) |
| `demo/` | "Sunstone Mesas" calibration level (original): collect the last sunstone and the braziers ignite while the bridge rebuilds itself |
| `demo/hero.js` | "Ollo", the detailed hero rig. 60+ parts: full face with blink and expressions, woven poncho with fringe, striped scarf, rucksack with bedroll and lantern, pendant, boots, secondary motion. |
| `demo/props.js` | Camp, sun shrine, arch gate with pennants, adobe houses, watchtower, sailboat, buoys, waterfall, birds, butterflies, smoke, stone arch, hills, vegetation geometries |
| `demo/character.html` | Turnaround character sheet rendered in-engine (`--page demo/character.html --stills 0 --stills-only`) |
| `capture/capture.mjs`, `capture/serve.mjs` | Headless capture to MP4 / stills / events, and a static dev server |
| `audio/score.py` | Original procedural music and event-synced SFX, two-pass loudnorm |
| `tools/verify.sh`, `tools/compare.sh`, `tools/fetch-reference.sh` | Technical gate, reference side-by-sides, reference download (kept outside the repo) |
| `engine/gltf.js` | `loadGLB()`, `toonify()` (glTF PBR materials to the kit's cel material with rim light), `describe()` |
| `demo/viewer.html` | Reviews a Blender GLB in the shipping look: turntable plus two fixed angles, with tri and material counts |
| `blender/` | Headless Blender 5.3 pipeline (`setup.sh`, `run.sh`, `lib/encore_bpy.py`, `assets/*.py`). See `blender/README.md` |
| `samples/` | The calibration render and stills from this kit; `samples/blender/` holds the relic's QA, key art, validation and in-game proof |
