# Encore Studio: working rules

This repo holds Encore Studio's game concept videos (`videos/<project>/`), the production standard (`standards/`), and the starter kit used to build and capture games (`starter-kit/`).

## Standing instruction: game videos and game art

The owner's standing instruction: whenever you build a **video for a game** (trailer, gameplay clip, teaser, vertical cut) **or art for a game** (in-game art, key art, thumbnails, posters), it must match the quality, style and effort of this reference:
https://x.com/Rubzem/status/2126786146789396689 (40 s of real cel-shaded 3D platformer gameplay, 1080p60).

Read `standards/VIDEO-AND-ART-STANDARD.md` before starting. It holds the measured breakdown, the full spec and the quality gate. The short version:

1. **Real gameplay only.** Build an actual playable browser game (start from `starter-kit/`) and capture it deterministically at 1920×1080 / 60 fps. Never ship slideshows, Ken Burns pans, 2D cut-out puppetry, fake fly-throughs, or AI-generated clips standing in for gameplay.
2. **Art direction:** stylised low-poly 3D, cel shading (2–3 bands, tinted shadows), ink outlines on silhouettes and creases, procedural hand-made textures, high-key airy palettes, aerial haze with the horizon in frame, dense set dressing, a rim-lit readable hero, bloom only on emissive things.
3. **Every shot shows the signature mechanic and ends on a payoff.** The main cut (30–45 s) opens on gameplay at frame 0 (no logo intro) and has 6–9 beats of 3–6 s across ≥ 4 distinct worlds, each with its own lighting preset. It ends on a level-complete card: headline, stats pill, CTA pill.
4. **HUD in the game itself:** collectible counter, level tag, ability bar with a live active state, ≤ 8-word lore captions, outlined level titles. Heavy rounded type (Rubik), cream pills with ink borders.
5. **Audio:** original music that builds, drops on the first payoff and resolves on the end card, plus a sound effect for every action from the game's event log. Master to −14.5 LUFS, ≤ −1 dBTP, 48 kHz.
   **Never use voice** (owner's rule): no voice-over, narration, dialogue, character voices, vocal samples or AI/TTS voices. Do this even when a skill pack offers narration (anidoodle `narrate`, animate `voice.mjs`). Audio is music plus SFX only, like the reference.
6. **Delivery spec:** H.264 High, yuv420p, CRF ≤ 18, BT.709 tags, faststart, 2× supersampled render, AAC 256 kbps. `starter-kit/tools/verify.sh` must pass.
7. **Detail density** (the owner pushed for this explicitly). Heroes need 40+ modelled parts:
   - a full expressive face that blinks;
   - patterned layered costume, 3+ accessories and 3+ secondary-motion pieces;
   - a turnaround sheet.

   Every world beat needs:
   - 2+ story structures and 6+ layered vegetation and prop types;
   - sculpted cliffs (ledges, outcrops, vines);
   - ambient life;
   - foreground, midground and background layers;
   - a payoff the world reacts to.

   Open on a close shot of the hero's face. See standard §2.2b, `starter-kit/blender/assets/ollo_fox.py` and `props.js`.
7b. **Character models** (owner: the primitive-built heroes were "very bad 3d models"). Build every character the way the reference's hero is built:
   - **One seamless sculpted form.** Use SDF sculpting (`starter-kit/blender/lib/sdf.py`): blended volumes melted into one mesh, fur and skin regions as soft vertex-colour paint. Never assemble a character from intersecting primitives.
   - **An iconic silhouette with one dominant colour** that contrasts with the world and reads at 40 px.
   - **Mascot-style shape language** in the reference's family: big readable features, a simple decal face with expressions.
   - **Proof:** review the character in the real engine (character sheet plus the opening close-up) before any video render, and pass EL4CTEO `qa_check`, `rig_check` and `loop_check`.
8. **Art** (key art, thumbnails, posters, character sheets) is rendered from the same engine and presets at 2× SS. Never a different style.
9. **Originality:** match the reference's quality and aesthetic family; never copy its game (hero concept, levels, names, copy). Translate the client's IP faithfully and prove it with a side-by-side against their original art.
10. **Quality gate before delivery:**
    - run verify.sh;
    - run `starter-kit/tools/refmatch.py` (measured match to the reference: motion, static seconds, loudness, true peak, brightness, onsets, silence before the payoff). Every band must pass;
    - make contact sheets and build reference side-by-sides (`starter-kit/tools/compare.sh`);
    - score the 12 criteria in the standard (pass = all ≥ 8, technical = 10);
    - state anything unverified plainly.

## Blender skills (installed in `.claude/skills/`)

The **blender-skills** pack (94 skills, MIT, vendored from arjun988/blender-skills; see `.claude/skills/BLENDER-SKILLS-SOURCE.md`) is installed as project skills. Use it for every 3D asset.

- **Route every asset task through `blender-director` first.** Write the Production Brief, then the discipline skill (`character-artist`, `prop-artist`, `hard-surface`, `environment-artist`, `vegetation-artist`), then the style skill (`stylized-style`, `anime-style`, `cartoon-style`, `chibi-style`, `comic-book-style`), then `materials` and `lighting`, then `asset-optimization`, then `export-pipeline`, then `qa-review`. Characters add `rigging` and `animation` (walk 16–24 frames, stylized).
- **There is no Blender MCP here.** Follow `.claude/skills/blender-headless/SKILL.md`: headless Blender 5.3 via `starter-kit/blender/setup.sh` and `run.sh`, one reproducible bpy script per asset in `starter-kit/blender/assets/`, helpers in `starter-kit/blender/lib/encore_bpy.py`.
- **Every Blender asset ships with:**
  - the brief;
  - a validation JSON with PASS within the polycount budget (never raise the budget to pass);
  - a QA turntable sheet;
  - a compare loop of at most three passes, with the gaps that remain stated;
  - a GLB in `starter-kit/demo/assets/`;
  - a review in the real engine (`demo/viewer.html?asset=<name>`, toon materials rebuilt by `engine/gltf.js toonify()`).
- **Use Blender** for hero characters, hero props, pickups and modular structures, plus key art and character sheets that need Cycles or EEVEE quality. **Keep in three.js code** procedural scatter, terrain, water, sky, particles and anything animated per frame.
- Ignore the pack's `.mcp.json` setup steps (Windows GUI bridge). They don't apply in cloud sessions.

## Video and animation skill packs (installed in `.claude/skills/`)

Six more packs are installed. Provenance, licences and routing: `.claude/skills/VIDEO-SKILLS-SOURCES.md`; measured evaluation: `standards/SKILL-PACKS-EVALUATION.md`. In short:

- **Measure** every cut against the reference with `starter-kit/tools/refmatch.py`, built on animate's shot log (`animate/tools/measure/shotlog.py`).
- **Music and SFX** come from the `anidoodle` engine: a composed score with a plan (build, silence, payoff, resolve) that passes `music.mjs check`, and SFX from its kit driven by `events.json`. Run the engine from a scratch copy (`npm ci --omit=optional`), never inside the skill folder.
- **Animation mechanics** follow `line-art-animation` motion rules ported to the 3D rig: planted feet with the stride from Blender, solved hip height, min-jerk swing, springs for cloth and props, idle life.
- **Blender gates:** every asset also passes the EL4CTEO scripts (`blender-asset-qa` `qa_check`, `blender-character-rigging` `rig_check` and `stress_poses`, `blender-animation` `loop_check`). Import them as modules under `starter-kit/blender/run.sh`.
- **Edit grammar:** `animate/craft.md` and `anidoodle/references/storytelling.md`. One device, something new every 2–4 s, silence before the payoff and loudest on it, the end returns to the start changed.
- **Remotion** (`remotion-motion-graphics`) is only for social cut-downs, captions and 9:16 re-layouts over captured gameplay. The main cut's HUD and end card stay in-game. No grain, vignette or Ken Burns.
- **Manim** is only for "how to play" or devlog explainers, never inside a gameplay trailer.

## Starter kit quick reference

```bash
cd starter-kit && npm ci                                   # three.js + Rubik (pinned)
node capture/serve.mjs 8080                                # play: http://localhost:8080/demo/
node capture/capture.mjs --page demo/index.html --out out/clip-video.mp4 --ss 2      # 1080p60 capture + events.json
python3 -I audio/score.py out/clip-video.events.json out/clip-audio.wav              # music + synced SFX, mastered
ffmpeg -i out/clip-video.mp4 -i out/clip-audio.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest out/clip.mp4
tools/verify.sh out/clip.mp4                               # technical gate
python3 tools/refmatch.py out/clip.mp4                     # measured match to the reference (exit 1 on a failed band)
```

- `starter-kit/engine/`: renderer and deterministic clock (`core.js`), cel materials, rim light, seam fix (`toon.js`), ink outline pass (`ink.js`), post stack (`post.js`), water, sky, particles, HUD, chase camera.
- `starter-kit/demo/`: "Sunstone Mesas", the calibration level. Copy it as the template for a new game; replace the world, hero, mechanic and copy.
  - Hero: Ollo the fennec courier, SDF-sculpted in Blender (`blender/assets/ollo_fox.py` + `ollo_fox_sculpt.py` → `demo/assets/ollo_fox.glb`), driven by `hero-glb.js` (clips, face atlas, ears, tail, scarf). `hero.js` is the legacy primitive hero (`?legacyhero`).
  - `props.js`: structures, vegetation, life and landmarks.
  - `character.html`: the turnaround sheet.
- `starter-kit/engine/build.js`: `MergeBuilder` (static detail, one mesh per material) and `Instancer` (thousands of props). `toon.js` has `addSway()` for overlay foliage.
- Determinism rules: seeded RNG only (`mulberry32`), fixed-step simulation, `render()` must not mutate state, all HUD animation driven from the frame clock. Headless Chromium renders through SwiftShader: roughly 1.4 s per frame at 1×, 4.5 s per frame at 2× SS. Run long captures in the background.

## Repo conventions

- Deliverables go in `videos/<project>/`: MP4s (≤ 100 MB each for GitHub), README with download links and specs, SHA256SUMS, quality report, audio sources and licences, a source package ZIP.
- Unofficial client concepts carry the "Unofficial concept by Encore Studio, not affiliated" notice. Never claim endorsement, allocations or player numbers.
- Don't commit `node_modules/` or `starter-kit/out/`.
