# PAST MIDNIGHT — audio sources

## Original music

**"Doors at Midnight"** is an original synthwave cue written and synthesized for this concept trailer: 120 BPM, A minor, Am–F–C–G. It uses a pulsing octave bass, detuned saw pads, a gated snare, a 16th-note arp with ping-pong delay and a saw lead hook. There are no third-party songs, loops, samples, sample packs or SoundFonts. Every sound is generated in `audio/compose.py` from oscillators (saw, square, triangle, sine) and seeded noise, then shaped with Butterworth filters and synthetic-impulse reverbs.

Arrangement follows the cut. Full groove from frame 1. A breakdown under the limo. A filtered build on the crew select. Chorus over the rooftops. A tape-stop into the boss, a reverse swell on ARRIVE, the final hit on the slash at 30.5 s, synthesized midnight bells, then a light results groove and an outro chord.

## Original effects

All synthesized in `audio/compose.py` and placed from the engine's cue list (`out/cues.json`), so each one lines up with its on-screen event: dash, jump, land, token, slash/hit, crew tag, shades reveal shimmer, phase in/out, limo engine, brake squeal, door, footstep, caption slams, dialogue blips, UI select/cursor/confirm, glitch spawn, power-down, boss rumble and power-up, coin barrage, big hit, final slash, screen shatter, bells, high-score ticks, button press, post whoosh, CRT power-on. Rain and crowd beds are filtered noise.

## Master

The music bus has kick sidechain, section gain automation and ducking under story hits. A soft clip feeds two-pass linear EBU R128 normalization to −14 LUFS integrated / −1.2 dBTP. Delivery is stereo AAC 256 kb/s at 48 kHz. No attribution is required: every sound was made for this project.
