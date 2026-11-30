# Video and animation skill packs (vendored)

Six open-source skill packs, installed 2026-11-30 so game videos and their art can hit the reference bar
(https://x.com/Rubzem/status/2126786146789396689). All 35 SKILL.md files parse with a strict YAML loader, and
each skill name matches its folder. None of them collides with the arjun988 Blender pack (`BLENDER-SKILLS-SOURCE.md`).
Each installed folder keeps its upstream licence file.

| Pack | Upstream (commit, date) | Licence | Installed as |
|---|---|---|---|
| anidoodle | github.com/alexgreensh/anidoodle `4ae27d2c` (2026-11-05) | Apache-2.0 (+ NOTICE) | `anidoodle/` (the skill folder: engine, references, styles, example) |
| line-art-animation | github.com/JDhruv14/line-art-animation `f9be4688` (2026-11-28) | MIT | `line-art-animation/` (kit root: lib, references, scripts, examples) |
| blender-skills (EL4CTEO) | github.com/EL4CTEO/blender-skills `ab601e27` (2026-11-27) | MIT | 28 `blender-*` folders (`blender-core` ... `blender-workflow-recipes`) |
| claude-remotion-skill | github.com/haidrrrry/claude-remotion-skill `1dcbe5e3` (2026-08-12) | MIT | `remotion-motion-graphics/` (+ `examples/` sources, no rendered videos) |
| animate | github.com/cth9191/animate `7e5eb56f` (2026-10-05) | MIT | `animate/` |
| manim_skill | github.com/adithya-s-k/manim_skill `cef04501` (2026-01-24) | MIT | `manim-composer/`, `manimce-best-practices/`, `manimgl-best-practices/` |

## What was left out, and why

- Plugin manifests (`.claude-plugin/`, `.codex-plugin/`, `.cursor-plugin/`, `.grok-plugin/`, `gemini-extension.json`).
  The skill folders are copied directly, so none of the packs registers hooks, commands or agents here.
- The line-art-animation MCP server (`mcp/`). It only lists and reads the kit's own files, which are on disk here anyway.
- Demo media: README GIFs and MP4s, the line-art `media/` folder and the Remotion `examples/videos/`.
- The one local edit is in `line-art-animation/SKILL.md`. Upstream, its path note pointed "two directories above
  this skill file". Here the skill folder *is* the kit root, so the note says that instead.

## Security review (done before install)

- No npm lifecycle scripts, no hooks and no settings files.
- Network access is opt-in only:
  - anidoodle `soundfetch.mjs get` downloads the CC0 VCSL samples (and CC BY 4.0 OpenAIR rooms). Its skill says to ask first.
  - anidoodle narration can call a text-to-speech provider. It is the person's choice and needs their key.
  - animate `voice.mjs` uses an ElevenLabs connector, if one is connected.
- Everything else runs offline. Downloaded reference media stays out of git, as both packs require.

## How Encore uses them for game videos (routing)

The standard (`standards/VIDEO-AND-ART-STANDARD.md`) still decides what ships. Real gameplay only: no
slideshows, no Ken Burns, no 2D stand-ins for the game. These packs are tools inside that standard.

| Job | Use | Not for |
|---|---|---|
| Measure the reference and our cut (cuts, motion, loudness arc, brightness) | `animate/tools/measure/shotlog.py` through `starter-kit/tools/refmatch.py` | |
| Music: compose a score that builds, drops and resolves; check it (key, loudness, masking, novelty) | `anidoodle` music engine (`engine/tools/music.mjs`), `playful` / `orchestral` / `cinematic` vocabularies | |
| SFX for game events (whoosh, impact, chime, splash, riser + one impact per film) | `anidoodle` `sfx.mjs` kit, plus its ducking and harshness audit | |
| Delivered-file QA (A/V sync, true peak after encode, text held long enough) | `anidoodle` `verify-export.mjs`, `framecheck.mjs` ideas; `animate/tools/review.mjs` | |
| Story and edit grammar (one payoff, silence before it, loudest on it, end returns to start changed) | `animate/craft.md`, `animate/grammar/STORY.md`, `anidoodle/references/storytelling.md` + `workflows/launch-video.md` | |
| Animation mechanics: planted feet, solved hip height, min-jerk swing, springs for cloth and props, idle life | `line-art-animation/references/motion.md`, `lib/gait.ts`, `lib/motion.ts` (port the rules to the 3D rig) | 2D line art in a 3D game video |
| Blender asset gates: QA (z-fighting, floating parts, weights), rig check, loop check, deformation stress poses | EL4CTEO `blender-asset-qa`, `blender-character-rigging`, `blender-animation` scripts (import `run(**kw)` in our bpy venv) | |
| Blender authoring: face shape keys (ARKit/visemes), clothing that follows the body, hair cards, toon/NPR, time of day | EL4CTEO `blender-facial-shapekeys`, `blender-clothing`, `blender-hair-grooming`, `blender-stylized-npr`, `blender-time-of-day` | |
| Post overlays for social cut-downs: captions, 9:16 re-layouts, spring-animated pills | `remotion-motion-graphics` (motion rules), with the game capture via `<OffthreadVideo>` | The main cut's HUD and end card: those stay in-game |
| "How to play" or mechanic explainer diagrams for devlogs and pitch decks | `manim-composer` + `manimce-best-practices` (ManimCE 0.19 works here once pango/cairo dev libs are installed) | The gameplay trailer itself |

House-style overrides when using these packs:
- The Remotion skill's "grain + vignette on every scene" and "Ken Burns on every still" rules do not apply to
  game videos: the reference look is clean cel shading, and stills are banned.
- anidoodle/animate styles (watercolour, riso, cut paper ...) are for explainers and art pieces, never as a
  stand-in for the game's own engine render.

## Running notes (verified in this container)

- **EL4CTEO scripts:** run under `starter-kit/blender/run.sh` by importing them (`sys.path.insert(0, <skill>/scripts)`,
  then `qa_check.run(...)`). There is no `blender` binary, so their `run_in_blender.py` wrapper is not used.
- **anidoodle engine:** copy `anidoodle/engine` to a scratch folder and run `npm ci --omit=optional`. Never install into
  the skill folder.
- **Remotion:** pin `remotion@4.0.522` and `@remotion/cli@4.0.522`. Render with
  `--browser-executable=/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell`.
  Remotion's own licence is free for individuals and companies of up to 3 people; larger companies need a paid
  Remotion company licence.
- **Manim:** `apt-get install -y libpango1.0-dev libcairo2-dev pkg-config`, then `uv pip install manim==0.19.0` in a venv.
  There is no LaTeX here, so use `Text`, not `MathTex`.

To update a pack: re-copy its folder from a newer checkout, re-run the strict front-matter check, and refresh this file.
