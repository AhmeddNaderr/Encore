# Midnight Arcade Club · Past Midnight

An unofficial Encore Studio pixel game concept built from Midnight Arcade Club's own art. Skip the line across a neon city and reach the arcade doors before 12:00. Your crew of fennecs tags in mid-run, and each outfit is a move: leather dashes, shades reveal hidden platforms, the mask phases through lasers.

## Downloads

- [Main video — 45 seconds, 1920×1080, 60 fps, 47.3 MB](https://github.com/AhmeddNaderr/Encore/raw/refs/heads/main/videos/midnightarcadeclub/MidnightArcadeClub-PastMidnight-main.mp4)
- [Vertical X cut — 15 seconds, 1080×1920, 60 fps, 7.5 MB](https://github.com/AhmeddNaderr/Encore/raw/refs/heads/main/videos/midnightarcadeclub/MidnightArcadeClub-PastMidnight-15s.mp4)
- [Smaller 720p — 45 seconds, 1280×720, 60 fps, 13.6 MB](https://github.com/AhmeddNaderr/Encore/raw/refs/heads/main/videos/midnightarcadeclub/MidnightArcadeClub-PastMidnight-720p.mp4)
- [Source package — pixel engine, extracted art, original score and SFX, research and docs (71.9 MB)](https://github.com/AhmeddNaderr/Encore/raw/refs/heads/main/videos/midnightarcadeclub/MidnightArcadeClub-PastMidnight-sources.zip)

All MP4s are H.264 High, yuv420p, BT.709, with stereo AAC 256 kb/s at 48 kHz and faststart. Exact frame counts (2,700 / 900 / 2,700) and full decodes were verified. Loudness is −14.6 LUFS (main/720p) and −14.8 LUFS (15 s), with true peak at or below −2.3 dBTP. Checksums are in [SHA256SUMS](SHA256SUMS).

## How it's made

The quality bar was the reference pixel metroidvania: 640×360 native pixels scaled 3× to 1080p at 60 fps. Everything here is rendered the same way by a small JavaScript pixel engine, with no sprite sheets and no AI-generated frames. It adds layered parallax, neon with bloom, rain and wet-street reflections, hit-pause and screen-shake, and a 2× pixel-perfect close-up for the ARRIVE super.

- **Their art, on every screen.** HUD and dialogue portraits, the crew select, rooftop billboards, arcade cabinets and posters all show Midnight Arcade Club's own characters, extracted from their posts. The fennec-head logo and the MIDNIGHT / ARCADE / CLUB lockup become the club's neon marquee, a rooftop sign and the red CRT brand card. See [side_by_side.png](side_by_side.png).
- **Their words.** "He doesn't drive. He arrives." "We don't wait in line." "Get in." "Dressed for midnight."
- **The game.** The verbs come from their own copy: skip the line, dress for midnight, arrive. There's a midnight clock, a STYLE meter, flaming-heart lives, a boss (THE HOUSE), a sample WL high-score board, and an arrival card shared to an X post mock-up.
- **Sound.** An original 120 BPM synthwave cue plus every SFX, synthesized from scratch and synced to the engine's own event times. Details in [AUDIO-SOURCES.md](AUDIO-SOURCES.md).

## Review status and credits

This is a review cut. The strict quality gate is **not fully passed**: art fidelity and motion score 8, short of the required 9, and founder confidence is 7 and unverified. The main limit is that in-game character sprites are simplified pixel adaptations at 44 px. [The quality report](quality_report.md) has scores and evidence for every requirement.

The high-score rows are fictional samples. The X post is a mock-up. No mint, price or allocation promise is made.

Original character art, logo and wordmark: [Midnight Arcade Club / @MidnightArcadeC](https://x.com/MidnightArcadeC). Fonts are OFL (licences in the source package).

Unofficial concept by Encore Studio. No affiliation with or endorsement by Midnight Arcade Club is claimed. Midnight Arcade Club characters and art © Midnight Arcade Club. No social post, DM or project contact was made.
