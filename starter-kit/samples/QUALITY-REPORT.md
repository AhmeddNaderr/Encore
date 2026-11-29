# Sunstone Mesas: calibration quality report

**Scope:** one original level, 8.5 seconds. It exists to prove the starter kit reaches the reference's production tier shot for shot. It is **not** a client trailer, so the variety and client-fidelity criteria don't fully apply (see the end).

**Render:** 510 frames at 2× supersampling (3840×2160 internal), headless Chromium on SwiftShader, about 4.5 s per frame (38 min) in a 4-CPU cloud container. Frames are piped losslessly into x264 (CRF 16, preset slow). The audio is generated from the same run's event log.

## Technical gate: `tools/verify.sh samples/sunstone-mesas-calibration.mp4`

```
PASS  video codec H.264 High             h264 High
PASS  resolution 1920x1080               1920x1080
PASS  60 fps constant                    r=60/1 avg=60/1
PASS  pixel format yuv420p               yuv420p
PASS  BT.709 colour tags                 ('bt709', 'bt709', 'bt709')
PASS  frame count matches duration       510 frames / 8.500s
INFO  duration / bitrate                 8.500s, 18.3 Mbps, 19.4 MB
PASS  size under GitHub 100 MB limit     19.4 MB
PASS  faststart (moov before mdat)       ftyp moov free mdat
PASS  audio AAC 48 kHz stereo            aac 48000 ch=2
PASS  loudness -14.5 +/- 0.5 LUFS        -14.5 LUFS
PASS  true peak <= -1.0 dBTP             -1.1 dBTP
PASS  full decode without errors
INFO  unique frames (mpdecimate)         469/510 = 92% (reference: 91%)

ALL CHECKS PASSED
```

Event log from the capture: 1 jump, 2 landings (the leap and the celebration hop), 1 pickup, 18 plank landings, 26 footsteps, 1 level complete. Every one of them has a sound effect placed on its exact frame.

## Side-by-side review against the reference

`tools/compare.sh` produced 5 evenly spaced pairs (ours | reference) plus a 1 fps contact sheet, and I opened them and reviewed them. They aren't committed because the reference frames belong to their author. Regenerate them with `tools/compare.sh samples/sunstone-mesas-calibration.mp4`.

**Same tier:**
- ink weight with crease lines;
- 2–3 band cel shading with tinted shadows;
- aerial haze with the horizon in frame;
- Voronoi water with shoreline foam;
- painted clouds;
- HUD pills, type, captions and end card;
- payoff FX with bloom.

**Gaps:**
1. **Material variety.** The reference changes surface language constantly: brick, planks, striped towers, coral, machinery. This world is mesas, grass, rock, trees and one rope bridge.
2. **Palette.** Our grass and terracotta run more saturated and slightly darker than the reference's pastel, high-key look. Fix for the next world: lift the grass value about 10%, desaturate about 15%, lighter strata bands.
3. **One world** against the reference's seven. That is by design for a calibration.
4. **Hero view.** During gameplay the hero is seen from behind (as in the reference), so the face only reads on the end card and in the key art.

## Scores (1–10)

| # | Criterion | Score | Evidence |
|---|---|---:|---|
| 1 | Gameplay authenticity | 9 | Every frame is the engine's output for frame *i*. The route is played by an autopilot through the real physics (gravity, ground checks, jump zone), and live keyboard play was tested with no errors. |
| 2 | Art direction match | 8 | Side-by-side review. Material variety and palette gaps listed above. |
| 3 | Hero readability | 8 | Violet poncho with rim light against terracotta, green and turquoise in every still. Seen from behind in gameplay. |
| 4 | Composition | 8 | Horizon and 3 depth layers in every shot. A tree on mesa B crowds the right third around 2.9–3.3 s (`stills/04-planks-fly-in.jpg`). |
| 5 | Motion | 8 (provisional) | 60 fps CFR, 92% unique frames, damped camera, squash and stretch, secondary motion on scarf, cloth, foam and planks. A full-speed perceptual review isn't possible in this environment. |
| 6 | HUD and type polish | 9 | `stills/01`, `03`, `06`: live ability state, counter pop, ≤ 8-word caption, outlined title, end card. |
| 7 | World variety | n/a | Calibration is one level. The golden and night presets show the lighting range. A trailer made with the kit needs ≥ 4 worlds. |
| 8 | Payoffs | 9 | Pickup burst with ring and bloom (`03`). The bridge rebuilds plank by plank with a rising scale (`04`). Flag raise, confetti, cheer and end card (`06`). |
| 9 | Audio | 7 (provisional) | Original numpy-synthesised score plus 49 event-synced sound effects, −14.5 LUFS / −1.1 dBTP. Checked with a loudness meter and spectrogram, **not by ear**. The synthesised instruments are simpler than a produced track. |
| 10 | Client fidelity | n/a | Original character. |
| 11 | Originality | 9 | Own hero, world, mechanic (the bridge rebuilds itself), copy and music. Nothing from the reference game is reproduced. |
| 12 | Technical | 10 | `verify.sh` passes every check. |

## Verdict

As a calibration, it meets the shot-level bar it was built to prove. Every applicable criterion scores ≥ 8 except audio (7, not reviewed by ear), and the technical score is 10. It does **not** pass the full trailer gate: one world, and full-speed motion and audio haven't been judged by a person.

For a client trailer built on this kit:
- build ≥ 4 worlds with distinct presets;
- widen the material language per world;
- apply the palette correction above;
- get a human listen and a full-speed viewing before delivery.
