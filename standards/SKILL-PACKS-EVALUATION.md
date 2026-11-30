# Video and animation skill packs: evaluation against the reference

Date: 2026-11-30. Goal reference: https://x.com/Rubzem/status/2126786146789396689 (40 s, 1080p60, real cel-shaded
3D platformer gameplay). Installed packs and their provenance: `.claude/skills/VIDEO-SKILLS-SOURCES.md`.
Every result below was run in this container. Nothing is quoted from the packs' READMEs without being tried.

## 1. Verdict per pack

| Pack | Verdict for game videos | Tried here | Biggest win |
|---|---|---|---|
| **animate** (cth9191) | **Use** for measurement and edit grammar | `shotlog.py` on the reference and on three of our videos | A per-second shot log of the reference (cuts, motion, loudness, onsets, brightness). It became `starter-kit/tools/refmatch.py` |
| **anidoodle** (alexgreensh) | **Use** for music, SFX and delivered-file QA | Engine installed, `cinematicAwe` rendered (16 s in 8.6 s, −16 LUFS, −3.6 dBTP); the SFX kit's 14 effects rendered and audited; all our videos metered | A composed, mastered score engine (21 vocabularies incl. `playful`, `orchestral`, `cinematic`) and an SFX kit with ducking and harshness checks. Far beyond our `audio/score.py` synth |
| **blender-skills** (EL4CTEO) | **Use** as the asset gate, alongside the arjun988 pack | `qa_check`, `rig_check`, `loop_check`, `stress_poses` run on the Ollo hero | Found 6 real defects our own validation passed (§3) |
| **line-art-animation** (JDhruv14) | **Use the motion rules**; its 2D SVG style is not for game footage | Its planted-foot rule measured on our run clip | Found foot sliding: the run cycles 14% too fast for the ground speed (§3) |
| **remotion-motion-graphics** (haidrrrry) | **Partial**: social cut-downs, captions and 9:16 re-layouts | Remotion 4.0.522 end card composited over our gameplay (4.5 s 1080p60 rendered in 49 s) | Spring/stagger motion rules. The main cut's HUD and end card stay in-game. Remotion needs a company licence above 3 people |
| **manim_skill** (adithya-s-k) | **Partial**: mechanic explainers for devlogs and pitch decks only | ManimCE 0.19 jump→glide→dash diagram, 2.8 s 1080p60 rendered in 4.7 s | Clean animated diagrams. Never inside a gameplay trailer |

## 2. Measured: the reference vs our videos (`tools/refmatch.py`)

Same method for every file: frame differences on a 270×270 grey proxy, ebur128 loudness, and 100 ms
onsets plus spectral centroid. Bands are relative to the reference; loudness and true peak follow the delivery spec.

| Metric | Reference | Sunstone calibration (8.5 s) | StonkRobbers (45 s) | Cloverheads (42 s) |
|---|---|---|---|---|
| Motion (median frame diff / s) | 5.75 | 8.7 ✅ | 0.98 ❌ | 0.54 ❌ |
| Static seconds | 2.6% | 12.5% ✅ | 51% ❌ | 90.5% ❌ |
| Opens on gameplay (motion in second 0) | 9.2 | 9.0 ✅ | 1.4 ✅ | 0.6 ❌ |
| Integrated loudness | −15.1 LUFS | −14.6 ✅ | −15.7 ❌ | −17.9 ❌ |
| True peak | −1.4 dBTP | −1.3 ✅ | −0.8 ❌ (over spec) | −1.8 ✅ |
| Brightness (spectral centroid) | 1586 Hz | 1823 ✅ | 1023 ❌ | 918 ❌ |
| Onsets per second | 2.77 | 1.76 ❌ | 2.22 ✅ | 2.76 ✅ |
| Dip before the loudest moment | 14.9 dB | 12.8 ✅ | 3.9 ❌ | 5.0 ❌ |
| Frame rate | 60 | 60 | **30** ❌ | 60 |

What the reference does, measured (shot log plus frame strips):
- **Long continuous takes.** About 9 cuts in 40 s, mostly hard cuts between worlds. Each cut is preceded by a
  0.3–0.5 s settle or hold (14–15 s: the windmill holds, then cut to the crystal mine).
- **The camera never stops.** Only about 3% of seconds are static, and those are the end-card hold.
- **The HUD stays fixed across cuts**: counter, level tag, ability bar. That is what makes 6 worlds feel like one game.
- **Sound arc.** The mix drops to −24…−31 dB at 24 s and 27 s, then the loudest hit lands at 29.3 s (silence
  before the payoff, loudest on it). It ends quiet, under the end card (−36 dB in the last second).

Reading: the starter-kit calibration level already moves like the reference. The two client videos made
earlier (StonkRobbers, Cloverheads) do not. They are mostly static frames, quieter and duller, with no
dynamic arc, and StonkRobbers is 30 fps with a true peak over spec. Both should be rebuilt as real-gameplay captures
under the current standard.

## 3. Defects found in the Ollo hero by the new tools

| Found by | Defect | Effect on screen | Status (re-checked) |
|---|---|---|---|
| EL4CTEO `loop_check` | Run loop hitch: calf_l 17.2°/frame into the seam vs 2.9° out (also calf_r, foot_l, foot_r) | A visible stutter once per stride | **Fixed.** The run is now a solved gait with its seam in mid-flight. `loop_check`: Run and Idle loop with 0 pops and 0 hitches |
| line-art `gait` rule 1, measured in bpy | The run clip covered 3.27 m of ground per cycle; `main.js` advanced the phase for 2.86 m | Feet skated 14% | **Fixed.** The stride (2.8 m per cycle) is baked into the GLB as node extras, and the game advances the phase by speed / stride. The stance foot moves 0.139 m/frame, about 2.78 m per cycle. Footsteps fire on the real foot strikes |
| Same measurement | Stance foot planted only 2 of 20 frames | Floaty, weightless run | **Fixed.** Planted for 4 frames plus a heel-off pivot on the ball of the foot; hip solved lowest at mid-stance (−3.5 cm), ballistic in flight; knee 28° at strike, 114° in swing |
| EL4CTEO `rig_check` / `qa_check` | 56 body verts with >4 influences; 1028 not normalised | glTF drops influences silently, so joints twitch slightly | **Fixed.** Limited to 4 and normalised after auto-weights: 0 / 0 |
| EL4CTEO `stress_poses` | The tunic doesn't follow a 120° knee raise or a crouch | Clipping on extreme poses | **Improved.** Stronger, front-aware thigh weights. Still clips past ~90° of hip flex, which the game clips never reach (run ≤ 57°, jump 62°) |
| EL4CTEO `qa_check` | 501 coplanar overlapping tris in the hair; eye and mouth decals overlap | Possible ink-pass flicker on the hair | **Open.** Per-lock 0.7 mm layers and a separate mouth decal layer did not clear the tool's 2 mm tolerance (492 hair pairs remain: locks against the cap). The decals are alpha-clipped and their opaque texels don't overlap, so they are invisible in practice |
| EL4CTEO `rig_check` (unreal profile) | Missing spine_03, ball_l, ball_r | UE IK Retargeter needs manual chains | **Open.** Planned with the UE export |

## 4. Upgrades to the game-video pipeline, in order of impact

1. **Measure before and after every cut.** `tools/refmatch.py <cut.mp4> [--ref reference.mp4]` is now part of the
   quality gate. A cut that fails a band is not delivered.
2. **Audio.**
   - Replace the `audio/score.py` synth bed with an anidoodle-composed score.
     - Plan: build, then a 0.5–2 s near-silence held on picture, then the loudest hit on the first payoff, then a resolve under the end card.
     - Vocabulary `playful` (marimba, pizzicato, bouncy kit, 100–150 bpm) or `orchestral` for heroic worlds.
     - Must pass `music.mjs check` before mastering to −14.5 LUFS.
   - SFX from the anidoodle kit, driven by `events.json`:
     - jump `whoosh:fast`, land `impact:soft`, collect `chime:glint` or `chime:sparkle`, water `bubble:splash`, UI `pop`;
     - exactly one `riser` and one `impact:bloom` per film.
     - Target: onsets/s inside the reference band.
3. **Animation.** Port the line-art motion rules to the 3D rig:
   - gait-solved run with planted feet, a stride exported from Blender and solved hip height;
   - fixed-step springs and pendulums for scarf, lantern, poncho and hair, replacing free sines;
   - randomised idle life.
   - Gate every clip with EL4CTEO `loop_check` and `stress_poses`.
4. **Asset gates.** Run EL4CTEO `qa_check` (game profile) and `rig_check` on every Blender asset, next to our budget validation.
5. **Edit grammar** (animate `craft.md`, anidoodle `storytelling.md` and `launch-video.md`):
   - one device you can say in a sentence;
   - something new every 2–4 s;
   - hard cuts land on finished frames;
   - the first frame is the thumbnail;
   - the end returns to the opening image, changed.
6. **Delivered-file QA:**
   - true peak re-measured after the AAC encode (StonkRobbers failed exactly here);
   - A/V sync;
   - captions held at least 1.25 s.
7. **Social cut-downs:** Remotion for 9:16 re-layouts, safe zones and captions over the captured gameplay, using the
   spring, stagger and fast-exit rules. Never grain or vignettes on our clean cel look.
8. **Explainers:** Manim, only for "how to play" or devlog segments.
9. **Candidate, not adopted yet: motion blur by sub-frame accumulation** (anidoodle `render.mjs --blur auto` averages
   sub-frames in linear light with a 180° shutter). It needs the engine to render fractional frames, costs 2–4× capture
   time, and must first be checked against the reference, which looks crisp.

## 5. Proposed combined skill: `game-video-director`

One entry point that routes a game-video request through the right tools in order, with a gate at each step.

1. **Brief.** Hero, mechanic, 4+ worlds, beat table with the sound role per beat (animate `STORY.md` format).
2. **Game.** Starter kit: worlds, HUD and mechanic, with deterministic capture.
3. **Assets.** arjun988 brief → Blender (headless) → EL4CTEO `qa_check`, `rig_check`, `loop_check`, `stress_poses` → GLB → engine review.
4. **Animation.** Gait-solved locomotion, springs for secondary motion, face states.
5. **Capture.** 1080p60 at 2× supersampling, plus `events.json`.
6. **Score and SFX.** anidoodle: music plan, `music.mjs check`, SFX from events, master.
7. **Edit and overlays.** In-engine HUD and end card. Remotion only for cut-downs.
8. **Gate.**
   - `verify.sh` and `refmatch.py` against the reference;
   - contact sheets and a reference side-by-side;
   - a fresh-critic review, at most 3 rounds (anidoodle `review.md` pattern).
