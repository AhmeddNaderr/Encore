# PAST MIDNIGHT — quality report (v2)

Status: all three MP4s are re-exported and technically validated (numbers below). This report does **not** claim the strict master-prompt gate has passed.

## Reference standard

The quality bar is xikhar's pixel metroidvania (x.com/xikhar/status/2127443467651747840). Measured from its 1080p file: 640×360 native pixels at a 3× integer scale, 60 fps. Its look comes from luminous depth fog that structures dissolve into, layered silhouettes, overgrown ledges with hanging strands, cables, light shafts and dark framing foliage. PAST MIDNIGHT v2 rebuilds its environments on those same principles, in Midnight Arcade's palette: moonlit rose-mauve fog, warm amber windows and lanterns, brand-red neon.

## v2 rebuild (after user review)

The v1 cut was rejected: "the world is terrible and has nothing to do with the video I sent… the background and the huge pic of them looks disgusting." Both points were accurate. v1 used flat box buildings with grid windows, and pixelated blow-ups of their portraits (posters, a rooftop billboard, 288 px select cards and a 384 px arrival-card portrait made from 32-colour reductions).

What changed:

1. **New environment toolkit** (`engine/env.mjs`):
   - Posterized depth fog with aerial perspective; three tower layers rising out of the mist; light shafts.
   - A 1,100 px arching rail truss with pillars, hanging cables and a passing lit train.
   - Catenary cables with paper lanterns.
   - Chunky ledges with dentils, puddles and ivy clumps; hanging vines with drips; grass tufts.
   - Facades with big framed windows and curtains that dissolve into the canyon mist.
   - Dark framing silhouettes: rooftop railings, tanks and pipes along the bottom, a drip canopy along the top.
2. **Rooftops, street, club front, arcade hall and boss room re-skinned.** The arcade hall has neon-trimmed columns and arches, glowing cabinet rows in the haze, pendant light cones, sweeping spot beams, a mirror ball and a glossy reflective floor. Its cabinets now run little procedural mini-games instead of pixelated copies of their art.
3. **Full-resolution official portraits** (`tools/prep_hires.py`, `engine/hires.mjs`). The HUD, crew strip, dialogue boxes, crew select, arrival card and X post mock-up now show crisp crops of their post frames. They are composited at 1080p in CRT-style frames with fine scanlines, with no colour quantization. In-world pixel blow-ups were removed. Inside the pixel world their brand appears only as neon: the lockup on the club marquee and arcade hall, the MIDNIGHT rooftop sign, and the fennec-head logo on a tower.
4. **Enemies** changed from generic invaders to static-ghost "glitches" with red eyes.
5. **Layout fixes:** boss title moved clear of the boss marquee; the midnight caption moved clear of the shatter; the arcade sign moved off the area title.

Evidence: [side_by_side.png](side_by_side.png) (official frame, full-res UI portrait, in-game sprite). v2 contact sheets are in the source package under `review/`.

## Earlier loops (v1)

1. Shop band overexposed, limo read as a box: fixed.
2. Monotonous rooftops and blown-out moon: fixed (superseded by v2).
3. HUD overflow, unreadable rule card, boss below the floor, over-bloomed ARRIVE: fixed.
4. Cluttered hook and glow ghosting through walls: fixed with emission occlusion.
5. AAC true peak at +0.8 dBTP, traced to a crushed slash transient: fixed (−2.3 dBTP). Boss bar hidden in the ARRIVE close-up.

## Strict scoring

| Requirement | Score | Evidence / limit |
|---|---:|---|
| Art fidelity | 8 | Every UI portrait is now a crisp full-res crop of their own post frames, and the logo and lockup are their exact shapes. The in-game sprites are still a procedural 44 px adaptation: signature traits are kept, but the sprites are simplified. That is not 9. |
| Originality | 8 | Verbs come from their copy (skip the line, dress for midnight, arrive). Outfit-is-moveset tagging (DASH / REVEAL / PHASE) plus a midnight clock. Platforming abilities on their own are familiar. |
| Hook | 8 | 0–3 s: dash, wall-kick and an on-beat slash in a fog canyon under their MIDNIGHT neon, with a train crossing the arch. No logo, no fade. No cold-audience test. |
| Clarity | 8 | Rule card at 9.5 s. Crew select maps outfit to move with clean portraits. Each ability is shown in isolation. The 15 s cut captions every segment. |
| Motion | 8 provisional | Native 60 fps, deterministic, exactly 2,700 frames. Arcs, hit-pause, ear and tail secondary motion, smoothed camera, swaying vines, a moving train and lights. Reviewed through stills and contact sheets, not real-time playback. |
| Polish | 8 | Environments are rebuilt to the reference's layering and atmosphere; UI portraits are crisp. Limit: the hero is small in wide shots, and some background repetition is visible. |
| Text | 8 | Every word checked in frames. Only their own lines plus game UI labels. |
| Lore respect | 9 | Only their copy and characters. Outfit archetype labels, not invented names. No mint or financial promise. |
| Pitch elements | 8 | Sample WL high-score board, the bots line, arrival card into an X mock-up (labelled), Encore end card. |
| Founder test | 7 provisional | Not seen by the team. The clean portraits and their neon branding are strengths; the simplified sprites remain the risk. |

**Strict gate: NOT FULLY PASSED.** Art fidelity and motion are 8 against a required 9, and founder confidence is unverified. v2 fixes the two problems the user called out (the world and the portraits) but does not change the sprite limitation.

## Technical checks (final files)

| File | Bytes | Video | Frames | Loudness |
|---|---:|---|---|---|
| MidnightArcadeClub-PastMidnight-main.mp4 | 55,707,091 | 1920×1080, 60 fps, H.264 High | 2,700 / 45.000 s | −14.6 LUFS, −2.3 dBTP |
| MidnightArcadeClub-PastMidnight-15s.mp4 | 8,497,080 | 1080×1920, 60 fps, H.264 High | 900 / 15.000 s | −14.8 LUFS, −2.5 dBTP |
| MidnightArcadeClub-PastMidnight-720p.mp4 | 15,712,059 | 1280×720, 60 fps, H.264 High | 2,700 / 45.000 s | −14.6 LUFS, −2.3 dBTP |

All three decode end to end with zero errors and have faststart, BT.709, AAC 256 kb/s stereo 48 kHz.

## Delivery boundary

Files only. No social post, DM or project contact. The X post is a mock-up with a sample handle; the leaderboard rows are fictional samples.
