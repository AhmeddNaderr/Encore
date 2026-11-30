# Sunstone Mesas: calibration quality report

## Update 2026-11-30 (evening): new hero, Ollo the fennec courier

The owner judged the human heroes "very bad 3d models" and pointed at the reference. Its hero is a simple, iconic,
polished mascot: one seamless form, one dominant colour, readable at gameplay size. The hero was rebuilt that way as an
original design, a fennec fox courier, SDF-sculpted in Blender as **one seamless body**. Details are in
`blender/ollo_fox_brief.md`: technique, compare loop and QA. No voice anywhere: music and SFX only (owner's rule).

**Technical gate** (`tools/verify.sh`): ALL CHECKS PASSED.
- H.264 High, 1920×1080, 60/1 CFR, yuv420p, BT.709, faststart, AAC 48 kHz.
- −14.6 LUFS, −1.3 dBTP.
- 25.3 MB, 23.8 Mbps.
- 95% unique frames (reference: 91%).
- 58 gameplay events, each with a sound effect. The fox takes more, quicker steps than the human did.

**Reference match** (`tools/refmatch.py --ref <reference>`): **8 of 8 bands pass**.

| Metric | This cut | Target |
|---|---|---|
| Motion | 7.21 | 3.45–9.2 (ref 5.75) |
| Static seconds | 12.5% | ≤ 12.6% |
| Motion in second 0 | 13.8 | > 1.0 |
| Loudness / true peak | −14.6 LUFS / −1.3 dBTP | −15.5…−13.5 / ≤ −1.0 |
| Spectral centroid | 1858 Hz | 1190–1982 |
| Onsets per second | 2.24 | 1.94–3.60 |
| Dip before the loudest moment | 11.6 dB | ≥ 6 dB |

**Hero QA:**
- 36,646 tris, validation PASS.
- EL4CTEO `loop_check`: 0 pops, 0 hitches.
- `rig_check`: no errors.
- `qa_check`: only "no UV map" (fur colour is per-vertex) and a near-coplanar mouth decal (alpha-clipped, polygon-offset, invisible).

**Side-by-side** (`tools/compare.sh`, reviewed): the hero reads in every wide shot (bridge, arch, end card), the opening is a
real character close-up, and framing and hero scale now sit in the reference's family.

The gaps that remain:
- one world against seven;
- the reference's richer material variety;
- the far eye foreshortens in strong side views;
- audio and full-speed motion are not yet reviewed by a person.

Scores changed from the previous render:
- **3, hero readability and detail: 9.** A seamless sculpted mascot with an iconic silhouette, an expressive face and 8+8 states, reviewed in engine.
- **5, motion: 8 (provisional).** Gait-solved run, procedural ears, tail and scarf.
- **9, audio: 8 (provisional).**
- **12, technical: 10.**

---

## Earlier render (2026-11-30, morning): human hero, reference framing (superseded)

### (morning) Blender human hero, reference framing, gait-solved run

The owner said "stop with the big heads and try to make it like the original video", so this render
replaces the earlier chibi hero and camera. The previous detail-pass notes below are kept for history; the
hero now in the video is the Blender build, and `demo/hero.js` is only used with `?legacyhero`.

**What changed:**
- **Hero:** the Blender-built Ollo (`blender/assets/ollo.py`).
  - ~5.5-head proportions (was a ~2.9-head chibi), simple bean eyes and brows, no ahoge.
  - Thicker limbs; tunic skinned to the thighs; slimmer capelet; chunky boots.
  - 39,112 tris, budget PASS. EL4CTEO `rig_check`: no errors.
- **Run:** a solved gait, following line-art-animation's gait rules ported to the 3D leg chain.
  - The planted foot pivots on the ball and slides back at ground speed.
  - The hip is solved: lowest at mid-stance, ballistic in flight. Min-jerk swing with a heel kick.
  - The stride, 2.8 m per cycle, is baked into the GLB, so the game moves the hero exactly that far per cycle: no foot skating.
  - Footsteps fire on the real foot strikes. EL4CTEO `loop_check`: 0 pops, 0 hitches.
- **Camera:** framed like the reference.
  - Wide, with the world dominating; the hero stays small but readable.
  - The face close-up the standard requires opens the video as a telephoto shot (28° FOV from 2.6 m), then cranes out to the wide lens before the leap.
- **Score:** straight 8th hats through the groove, a shaker lift into the finish, slightly louder footsteps.

**Technical gate** (`tools/verify.sh samples/sunstone-mesas-calibration.mp4`): ALL CHECKS PASSED.
- H.264 High, 1920×1080, 60/1 CFR, yuv420p, BT.709, faststart, AAC 48 kHz.
- −14.5 LUFS, −1.3 dBTP.
- 26.0 MB, 24.5 Mbps.
- 93% unique frames (reference: 91%).

**Reference match** (`tools/refmatch.py samples/sunstone-mesas-calibration.mp4 --ref <reference>`): **8 of 8 bands pass** (the previous render passed 7 of 8).

| Metric | This cut | Target | |
|---|---|---|---|
| Motion | 6.82 | 3.45–9.2 (ref 5.75) | PASS (previous render: 8.7) |
| Static seconds | 12.5% | ≤ 12.6% | PASS (the 1 s end-card hold) |
| Motion in second 0 | 16.9 | > 1.0 | PASS |
| Loudness | −14.5 LUFS | −15.5…−13.5 | PASS |
| True peak | −1.3 dBTP | ≤ −1.0 | PASS |
| Spectral centroid | 1858 Hz | 1190–1982 (ref 1586) | PASS |
| Onsets per second | 2.35 | 1.94–3.60 (ref 2.77) | PASS (was 1.76, a fail) |
| Dip before the loudest moment | 11.4 dB | ≥ 6 dB | PASS |

**Side-by-side** (`tools/compare.sh`, reviewed, not committed): the framing now matches the reference.
- Wide third-person shots, the world dominating, the hero small but readable, and the HUD fixed across the cut.

The gaps that remain:
- one world against the reference's seven;
- the reference's richer saturation and material variety (metal, crystal, machinery);
- the hair z-fighting flagged by `qa_check` (492 pairs, invisible at this camera distance);
- audio still not reviewed by ear.

---

## Earlier render: detail pass (chibi hero, superseded)

**Scope:** one original level, 8.5 seconds. It proves the starter kit reaches the reference's production tier shot for shot. It also meets the detail-density floors in the standard, which were added after the owner asked for more detail in characters and backgrounds. It is **not** a client trailer, so the variety and client-fidelity criteria don't fully apply (see the end).

**Render:** 510 frames at 2× supersampling (3840×2160 internal), headless Chromium on SwiftShader, about 5.8 s per frame (about 50 min) in a 4-CPU cloud container. Frames are piped losslessly into x264 (CRF 16, preset slow). The audio is generated from the same run's event log.

## What changed in the detail pass

**Hero ("Ollo", `demo/hero.js`):** grew from about 15 primitives to 60+ modelled parts:
- **Face:** sclera, amber iris, pupil and two catch-lights per eye, lids and lashes, brows that lift, smile and open-mouth states, nose, cheeks, bangs and side locks.
- **Expressions:** a blink, an excited face on the leap and pickup, a cheer on completion.
- **Costume:** woven poncho with zigzag and diamond bands and swaying fringe; a striped scarf with two tails whose segments flutter; sleeves with cuffs and mitten hands; boots with soles, cuffs and toe caps.
- **Rucksack:** buckles, pockets, a striped bedroll and a swinging lantern.
- **Pendant:** a sunstone pendant that lights up once all sunstones are found.

**World:**
- **Story structures:** camp (tent, campfire, smoke, crates, barrel, painted signpost); sun shrine whose braziers ignite on the pickup, with a mosaic floor and banners; arch gate with banners and pennant strings; adobe village with vigas, ladders, ristras, blankets and awning; watchtower; sailboat and buoys; dock and rowboat.
- **Sculpted cliffs:** ledges that follow the walls, embedded rock outcrops, hanging vines, grass drips.
- **Vegetation, nine types:** swaying grass tufts, five colours of swaying flowers, bushes, round trees with fruit, acacia, cypress, saguaro, agave, prickly pear with fruit.
- **Life:** gull flocks, butterflies, campfire smoke, waterfall with splash, bobbing boats and buoys, waving banners and pennants.
- **Depth:** foreground framing (braziers, posts, canopies), the midground playfield, and background landmarks (natural stone arch, hazy hills).

**Camera:** opens on a close-up of the hero's face at the camp, swings behind through the leap, and runs the reveal orbit before the payoff so nothing blocks the cheer.

## Technical gate: `tools/verify.sh samples/sunstone-mesas-calibration.mp4`

```
PASS  video codec H.264 High             h264 High
PASS  resolution 1920x1080               1920x1080
PASS  60 fps constant                    r=60/1 avg=60/1
PASS  pixel format yuv420p               yuv420p
PASS  BT.709 colour tags                 ('bt709', 'bt709', 'bt709')
PASS  frame count matches duration       510 frames / 8.500s
INFO  duration / bitrate                 8.500s, 24.1 Mbps, 25.6 MB
PASS  size under GitHub 100 MB limit     25.6 MB
PASS  faststart (moov before mdat)       ftyp moov free mdat
PASS  audio AAC 48 kHz stereo            aac 48000 ch=2
PASS  loudness -14.5 +/- 0.5 LUFS        -14.6 LUFS
PASS  true peak <= -1.0 dBTP             -1.3 dBTP
PASS  full decode without errors
INFO  unique frames (mpdecimate)         498/510 = 98% (reference: 91%)

ALL CHECKS PASSED
```

The bitrate rose from 18.3 to 24.1 Mbps and unique frames from 92% to 98%. Both are measurable signs of the added detail and ambient motion.

Event log: 1 jump, 2 landings, 1 pickup, 1 brazier ignition, 18 plank landings, 26 footsteps, 1 level complete. Every one of them has a sound effect placed on its exact frame.

## Side-by-side review against the reference

`tools/compare.sh` produced 5 evenly spaced pairs plus a 1 fps contact sheet, and I opened and reviewed them. Reference frames are not committed. Regenerate them with `tools/compare.sh samples/sunstone-mesas-calibration.mp4`.

**Now at the reference's tier:** prop and structure density per frame, foreground framing, character readability and personality, ambient motion, ink, cel bands, haze, water, HUD.

**Still behind:**
1. **Worlds.** One world against the reference's seven, by design for a calibration.
2. **Material variety per world.** Stone, plaster, wood, fabric and foliage are covered, but there is nothing like the reference's metal or machinery.
3. **Audio.** Checked by meter and spectrogram only, not by ear.

## Scores (1–10)

| # | Criterion | Score | Evidence |
|---|---:|---:|---|
| 1 | Gameplay authenticity | 9 | Every frame is the engine's output for frame *i*. The autopilot plays through the real physics. Live keyboard play was retested on the detailed level with no errors. |
| 2 | Art direction match and density | 9 | Side-by-side review. Every beat meets the §2.2b floors: 2+ structures, 9 vegetation types, sculpted walls, life, three depth layers. |
| 3 | Hero readability and detail | 8 | 2026-11-30 render: the Blender hero at ~5.5 heads: 70+ modelled parts joined into 33 exported meshes, and a face that blinks, with 8 eye and 8 mouth states, turnaround (`character-sheet.png`). The face reads in the telephoto opening (`stills/01`, `02`). In the wide shots the hero is small by design (reference framing), so costume detail reads mainly in the opening and in key art. Hair still looks helmet-like. |
| 4 | Composition | 9 | Reference-style wide framing: horizon, three depth layers and foreground framing in every shot (`stills/03`–`08`). The world dominates as in the reference. |
| 5 | Motion | 8 (provisional) | 60 fps CFR, 93% unique frames, refmatch motion 6.82 (ref 5.75). Gait-solved run with planted feet; loop_check 0 pops and 0 hitches; damped camera crane-out; secondary motion on scarf, fringe, lantern and banners. A full-speed perceptual review isn't possible here. |
| 6 | HUD and type polish | 9 | `stills/02`, `04`, `08`: painted signboard text matches the type system. |
| 7 | World variety | n/a | Calibration is one world. Golden and night presets show the lighting range. A trailer needs ≥ 4 worlds. |
| 8 | Payoffs | 9 | Pickup burst with ring, the braziers ignite, the bridge rebuilds with a rising scale, flag raise with confetti, the hero cheers to camera. |
| 9 | Audio | 8 (provisional) | Original score plus 51 event-synced sound effects (footsteps on the real foot strikes). −14.5 LUFS / −1.3 dBTP. Every refmatch audio band passes: brightness 1858 Hz, onsets 2.35/s, an 11.4 dB dip before the payoff. **Not reviewed by ear.** |
| 10 | Client fidelity | n/a | Original character. |
| 11 | Originality | 9 | Own hero, world, mechanic, structures, copy and music. Nothing from the reference game is reproduced. |
| 12 | Technical | 10 | `verify.sh` passes every check; `refmatch.py` passes 8 of 8 bands. |

## Verdict

As a calibration, it meets the shot-level bar and now matches the reference's framing and measured motion and audio profile. Every applicable criterion scores ≥ 8 (audio and motion are provisional until reviewed by a person), and the technical score is 10. It does **not** pass the full trailer gate: one world, and full-speed motion and audio haven't been judged by a person.

For a client trailer built on this kit:
- build ≥ 4 worlds, each with its own structures and materials (metal, machinery, crystal, water features);
- keep the §2.2b floors in every beat;
- get a human listen and a full-speed viewing before delivery.
