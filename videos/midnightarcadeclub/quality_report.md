# PAST MIDNIGHT — quality report

Status: all three MP4s are exported and technically validated (numbers below). This report does **not** claim the strict master-prompt gate has passed.

## Reference standard

The quality bar was xikhar's pixel metroidvania (x.com/xikhar/status/2127443467651747840). Measured from its 1080p file: 640×360 native pixels at a 3× integer scale, 60 fps, layered parallax with atmospheric haze, a HUD, area title cards and a boss bar. PAST MIDNIGHT matches that native resolution, scale and frame rate. It adds neon emission with bloom, rain, wet-street reflections, hit-pause and screen-shake juice, a 2× pixel-perfect super close-up, and a synced original score. Every frame is drawn procedurally by the engine; there are no sprite sheets.

## Review loops

1. **First stills:** shop band overexposed, limo read as a box, facade hid the skyline. Darkened the windows, raised the signs, redrew the limo profile, varied facade heights.
2. **Rooftops:** monotonous window grids, blown-out moon, tiny enemies, cold purple palette. Varied the facades with depth fade, retextured the moon, doubled glitch size, shifted to MAC reds and golds.
3. **Full-timeline stills:** STYLE label and clock overflowed the HUD; rule card unreadable over the red marquee; combo counter collided with titles; boss drew below the floor while rising; ARRIVE text over-bloomed. Re-laid out the HUD, made the rule band opaque, clipped the boss to the floor, and turned ARRIVE into a crisp 2× close-up.
4. **First full render:** hook staging cluttered (slash on top of the red letters), so the MIDNIGHT sign moved onto a scaffold backdrop, the hook glitch was enlarged, and speed lines and a hit-flash were added. Shop-sign glow ghosted through the club wall: added emission occlusion. Removed the redundant area title from the line shot. Added a logo blimp and foreground silhouettes for depth.
5. **Delivery checks:** AAC true peak hit +0.8 dBTP. Traced it to the bit-crushed layer of the slash hit at 1.509 s, smoothed it, and re-limited to −2.3 dBTP. A boss-bar sliver appeared in the ARRIVE close-up; it is now hidden during the freeze.

Evidence: [side_by_side.png](side_by_side.png) (official frame vs extracted portrait vs in-game sprite). Contact sheets of the final encodes are in the source package under `review/`.

## Strict scoring

| Requirement | Score | Evidence / limit |
|---|---:|---|
| Art fidelity | 8 | Every portrait, poster, billboard, arcade-screen image, the fennec logo and the MIDNIGHT ARCADE CLUB lockup are extracted from their own posts and avatar (side-by-side). In-game sprites are a procedural pixel adaptation. Each keeps its signature traits (white spikes and leather, red lenses, black mask with red eyes, pinstripes, pink round glasses, fur coat and red curls) but is simplified at 44 px. That is not 9. |
| Originality | 8 | The verbs come from their copy: skip the line, dress for midnight, arrive. Outfit-is-moveset crew tagging (DASH / REVEAL / PHASE) plus a midnight clock only works with a dressed-up collection. Platforming abilities on their own are familiar. |
| Hook | 8 | 0–3 s: mid-run dash with afterimages, wall-kick, a big glitch slashed on the beat at 1.50 s under their MIDNIGHT sign and moon. No logo, no fade. Not tested on a cold audience. |
| Clarity | 8 | Rule card at 9.5 s ("SKIP THE LINE. / BEAT MIDNIGHT."). Crew select maps outfit to move. Reveal, phase and dash each shown in isolation. The 15 s cut captions every segment for sound-off. |
| Motion | 8 provisional | Native 60 fps, deterministic frame-by-frame render, exactly 2,700 frames. Physically shaped arcs, hit-pause (4 frames, intentional), ear and tail secondary motion, smoothed camera. Reviewed through stills and contact sheets, not continuous real-time playback, so 9 is unverified. |
| Polish | 8 | Bloom, rain, reflections, an elevated train, a working HUD, area titles, dialogue boxes with official portraits, SFX for every action. Weak spots: the hero is small in the limo shot, and HUD text is small on a phone. |
| Text | 8 | Every word checked in frames. Their exact lines: "He doesn't drive." "He arrives." "We don't wait in line." "Get in." "Dressed for midnight." "3,333 fennecs." "Coming to Robinhood." No garbled text. Tiny HUD labels are secondary. |
| Lore respect | 9 | Only their own copy and characters. Labels are outfit archetypes (LEATHER, SHADES, MASK, PINSTRIPE, PINK SUIT), not invented names. No mint, price, allocation or financial promise. Robinhood line quoted from their end screen. |
| Pitch elements | 8 | WL high-score board with sample handles marked SAMPLE; the bots line ("Bots can like a post. They can't dress for midnight."); arrival card into an X post mock-up labelled MOCK-UP; Encore end card. |
| Founder test | 7 provisional | Not seen by the team. Their lockup in neon, their portraits on every screen and their lines are strengths. The simplified in-game sprites are the risk. No repost likelihood is asserted. |

**Strict gate: NOT FULLY PASSED.** It needs every score at 8+ with art fidelity and motion at 9+. Art fidelity and motion are 8, and founder confidence is 7 and unverified. Delivered after five loops with these limits stated.

## Technical checks (final files)

| File | Size | Video | Frames | Audio |
|---|---|---|---|---|
| MidnightArcadeClub-PastMidnight-main.mp4 | 47,327,171 B | 1920×1080, 60 fps, H.264 High, yuv420p, BT.709 | 2,700 / 45.000 s | AAC 256k stereo 48 kHz |
| MidnightArcadeClub-PastMidnight-15s.mp4 | 7,512,703 B | 1080×1920, 60 fps, H.264 High | 900 / 15.000 s | AAC 256k stereo 48 kHz |
| MidnightArcadeClub-PastMidnight-720p.mp4 | 13,636,476 B | 1280×720, 60 fps, H.264 High | 2,700 / 45.000 s | AAC 256k stereo 48 kHz |

All three decode end to end with zero errors and have faststart (moov before mdat). Loudness after encoding: main and 720p −14.6 LUFS / −2.3 dBTP, 15 s −14.8 LUFS / −2.5 dBTP.

## Delivery boundary

Files only. No social post, DM or contact with the project was made. The X post is a mock-up with a sample handle. The leaderboard rows are fictional samples.
