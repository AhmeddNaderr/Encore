# Sunstone Mesas: calibration quality report (detail pass)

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
| 3 | Hero readability and detail | 9 | 60+ parts, full face with expressions, turnaround sheet (`character-sheet.png`). The face reads in `stills/01` and `08`, and the back (pack, bedroll, lantern, tails) in gameplay stills. |
| 4 | Composition | 8 | Horizon and depth layers in every shot, braziers framing the foreground (`stills/05`). Around 5.3 s the hero is briefly half-hidden by the arch pillar for under 0.2 s. |
| 5 | Motion | 8 (provisional) | 60 fps CFR, 98% unique frames, damped camera, squash and stretch, scarf, fringe, lantern, pompom, banners, pennants, smoke, birds. A full-speed perceptual review isn't possible here. |
| 6 | HUD and type polish | 9 | `stills/02`, `04`, `08`: painted signboard text matches the type system. |
| 7 | World variety | n/a | Calibration is one world. Golden and night presets show the lighting range. A trailer needs ≥ 4 worlds. |
| 8 | Payoffs | 9 | Pickup burst with ring, the braziers ignite, the bridge rebuilds with a rising scale, flag raise with confetti, the hero cheers to camera. |
| 9 | Audio | 7 (provisional) | Original score plus 50 event-synced sound effects (now including a brazier ignition), −14.6 LUFS / −1.3 dBTP. **Not reviewed by ear.** |
| 10 | Client fidelity | n/a | Original character. |
| 11 | Originality | 9 | Own hero, world, mechanic, structures, copy and music. Nothing from the reference game is reproduced. |
| 12 | Technical | 10 | `verify.sh` passes every check. |

## Verdict

As a calibration, it meets the shot-level and detail-density bar. Every applicable criterion scores ≥ 8 except audio (7, not reviewed by ear), and the technical score is 10. It does **not** pass the full trailer gate: one world, and full-speed motion and audio haven't been judged by a person.

For a client trailer built on this kit:
- build ≥ 4 worlds, each with its own structures and materials (metal, machinery, crystal, water features);
- keep the §2.2b floors in every beat;
- get a human listen and a full-speed viewing before delivery.
