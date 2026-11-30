# Midnight Arcade Club · Past Midnight

An unofficial Encore Studio pixel game concept built from Midnight Arcade Club's own art. Skip the line across a fog-drowned neon city and reach the arcade doors before 12:00. Your crew of fennecs tags in mid-run, and each outfit is a move: leather dashes, shades reveal hidden platforms, the mask phases through lasers.

## Downloads

- [Main video — 45 seconds, 1920×1080, 60 fps, 55.7 MB](https://github.com/AhmeddNaderr/Encore/raw/refs/heads/main/videos/midnightarcadeclub/MidnightArcadeClub-PastMidnight-main.mp4)
- [Vertical X cut — 15 seconds, 1080×1920, 60 fps, 8.5 MB](https://github.com/AhmeddNaderr/Encore/raw/refs/heads/main/videos/midnightarcadeclub/MidnightArcadeClub-PastMidnight-15s.mp4)
- [Smaller 720p — 45 seconds, 1280×720, 60 fps, 15.7 MB](https://github.com/AhmeddNaderr/Encore/raw/refs/heads/main/videos/midnightarcadeclub/MidnightArcadeClub-PastMidnight-720p.mp4)
- [Source package — pixel engine, extracted art, original score and SFX, research and docs (86.8 MB)](https://github.com/AhmeddNaderr/Encore/raw/refs/heads/main/videos/midnightarcadeclub/MidnightArcadeClub-PastMidnight-sources.zip)

All MP4s are H.264 High, yuv420p, BT.709, with stereo AAC 256 kb/s at 48 kHz and faststart. Exact frame counts (2,700 / 900 / 2,700) and full decodes were verified. Loudness is −14.6 LUFS (main/720p) and −14.8 LUFS (15 s), with true peak at or below −2.3 dBTP. Checksums are in [SHA256SUMS](SHA256SUMS).

## How it's made

The quality bar was the reference pixel metroidvania: 640×360 native pixels scaled 3× to 1080p at 60 fps. Every frame of gameplay is rendered the same way by a small JavaScript pixel engine, with no sprite sheets and no AI-generated frames.

- **World (v2).** Rebuilt on the reference's principles in Midnight Arcade's palette:
  - moonlit rose-mauve depth fog that the towers dissolve into
  - a huge rail truss arching through the mist with a passing lit train
  - cables strung with lanterns
  - ivy spilling over chunky ledges
  - light shafts
  - dark framing silhouettes
  - an arcade hall of neon-trimmed columns, glowing cabinet rows and a glossy floor
- **Their art, clean.** HUD, dialogue, crew select and the arrival card show crisp full-resolution crops of their own post frames in CRT-style frames. There are no pixelated blow-ups. Inside the game world their fennec-head logo and MIDNIGHT / ARCADE / CLUB lockup appear as neon signs. See [side_by_side.png](side_by_side.png).
- **Their words.** "He doesn't drive. He arrives." "We don't wait in line." "Get in." "Dressed for midnight."
- **The game.** A midnight clock, a STYLE meter, flaming-heart lives, a boss (THE HOUSE), a sample WL high-score board, and an arrival card shared to an X post mock-up.
- **Sound.** An original 120 BPM synthwave cue plus every SFX, synthesized from scratch and synced to the engine's own event times. Details in [AUDIO-SOURCES.md](AUDIO-SOURCES.md).

## Review status and credits

This is a review cut. The strict quality gate is **not fully passed**: art fidelity and motion score 8, short of the required 9. The main remaining limit is that in-game character sprites are simplified 44 px pixel adaptations. [The quality report](quality_report.md) has the v2 changes, scores and evidence.

The high-score rows are fictional samples. The X post is a mock-up. No mint, price or allocation promise is made.

Original character art, logo and wordmark: [Midnight Arcade Club / @MidnightArcadeC](https://x.com/MidnightArcadeC). Fonts are OFL (licences in the source package).

Unofficial concept by Encore Studio. No affiliation with or endorsement by Midnight Arcade Club is claimed. Midnight Arcade Club characters and art © Midnight Arcade Club. No social post, DM or project contact was made.
