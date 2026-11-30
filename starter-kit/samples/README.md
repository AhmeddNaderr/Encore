# Starter-kit samples: "Sunstone Mesas"

Everything here was rendered by this kit in a cloud container: headless Chromium, SwiftShader, 2× supersampling. The level, hero, copy and music are **original**. The calibration checks the kit against the [reference's](https://x.com/Rubzem/status/2126786146789396689) production tier without borrowing any of its game.

| File | What |
|---|---|
| `sunstone-mesas-calibration.mp4` | 8.5 s gameplay capture, 1920×1080, 60 fps, with an original score and event-synced SFX (no voice). The hero is Ollo the fennec courier, an original mascot SDF-sculpted in Blender as one seamless form (`blender/assets/ollo_fox.py`), with a gait-solved run and procedural ears, tail and scarf. The camera is framed like the reference: wide, with the world dominating. It runs as follows:<br>• opens on a near-frontal close-up of the hero's face at the camp;<br>• cranes out to the wide game camera before the leap;<br>• last-sunstone burst, the shrine braziers ignite, the bridge rebuilds plank by plank (each plank one note higher);<br>• crossing through the arch gate;<br>• reveal and the level-complete card. |
| `stills/*.jpg` | Frames from the capture: opening close-up, title, jump, sunstone burst, braziers in the foreground, bridge crossing, arch gate, level complete |
| `character-sheet.png` | In-engine turnaround of the hero (front, ¾, run, back) |
| `blender/ollo_fox_*` | The hero's brief and compare loop (`ollo_fox_brief.md`), validation JSON, EL4CTEO QA results, and Workbench turnaround and pose sheets |
| `keyart-16x9.png`, `keyart-9x16.png`, `thumbnail-1280x720.jpg` | Key art and thumbnail: the same engine and look, poster camera and lighting, title lockup |
| `vertical-gameplay.jpg`, `vertical-endcard.jpg` | Native 1080×1920 frames (`--vertical`), not crops |
| `preset-golden.jpg`, `preset-night.jpg` | The same moment under the golden-hour and night presets (lamps, point lights, fireflies, bloom) |
| `QUALITY-REPORT.md` | Verification output, detail-pass inventory, side-by-side review notes, scored quality gate |
| `SHA256SUMS` | Checksums for the video, key art and character sheet |

Reproduce:

```bash
cd starter-kit && npm ci
node capture/capture.mjs --page demo/index.html --out out/calibration-video.mp4 --ss 2 --stills 0,30,73,125,175,262,300,500
python3 -I audio/score.py out/calibration-video.events.json out/calibration-audio.wav
ffmpeg -i out/calibration-video.mp4 -i out/calibration-audio.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -ar 48000 -movflags +faststart -shortest out/sunstone-mesas-calibration.mp4
tools/verify.sh out/sunstone-mesas-calibration.mp4
python3 tools/refmatch.py out/sunstone-mesas-calibration.mp4
node capture/capture.mjs --page demo/index.html --query keyart=1 --out out/keyart.mp4 --ss 2 --stills 73 --stills-only
node capture/capture.mjs --page demo/character.html --out out/character.mp4 --ss 2 --stills 0 --stills-only
```
