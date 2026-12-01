# Art-director review log

Every milestone was screenshotted with Playwright (`scripts/shot.ts`) or pulled from a test encode, then
critiqued for what looked cheap. Each round lists what was wrong and what changed.

## Milestone reviews

**Sprite sheet v1.** The ears merged into one tall orange column and read as rabbit ears. The face was tiny and
the cream cheek read as a beard. The idle tail lay on the ground like a separate log.
*Fix:* two broad, swept-back triangle ears with pink inners, matching the club's logo profile. A bigger head with
a long muzzle, a small chest tuft, and a shorter tail rooted at the lower back that curls at rest and streams back
when running.

**First full frames.** The bloom was sampled upside down, which mirrored a ghost "MIDNIGHT" under the title card
and left white blobs at the bottom of every frame. The bloom radius smeared neon into blobs, and the HUD portrait
bled an orange smudge. Chromatic aberration at rest softened all text. The club billboard sat right behind the
fennec. Rooftops did not separate from the city, the drone was nearly invisible, and the portraits and icons were
unreadable.
*Fix:* corrected the bloom orientation. Raised the threshold and lowered the weights, kept the HUD mostly out of
the bloom, cut resting aberration to the edges only, and softened the scanlines. Added atmospheric haze per layer,
dimmed and raised the billboard, and darkened the facades under a bright two-pixel roof lip with wet neon sheen.
Gave the drone rim lights and an eye glow, built the outfit icons from the crisp in-game sprite, used the full
outfit images for the portraits, and compacted the dialogue box.

**Near-layer slabs.** Moving the near layer up turned it into black slabs that competed with the walkable roofs.
*Fix:* lighter, hazier, shorter near buildings with dimmer windows, plus a faint outfit-coloured backlight behind
the fennec.

**Recorder test clip.** The club billboard repeated three times in a row.
*Fix:* at most one billboard every 900 px of layer.

## Polish pass 1: lighting, colour, readability (trailer v1 review)

* The run was samey: purple everywhere, with no bold light near the action. Added **rooftop neon letter signs** on
  steel scaffolds (24 HR, DINER, LAUNDRY, OPEN, VIDEO, MOTEL, ARCADE). They use tube lettering with hot white cores
  and per-letter flicker, and throw coloured light pools across the wet roofs.
* Popups piled up ("PHASED PHASED", REVEAL twice, "+900 +800 +1000"). Score popups now merge into the fresh one
  nearby, PHASED credits once per window, the duplicate REVEAL popup is gone, and every popup is clamped on screen.
* HUD elements crowded the curved CRT corners, so the HUD moved inward.
* Swap cards collided with THE HOUSE's marquee, so they shift left during the fight.
* The end card had dead space. It now has a bigger title, the REGULAR 03 bust, a 2x fennec cycling through all
  five outfits, a copy column with the club's tagline, and a boxed disclaimer. The micro font gained `@ ( ) & #`.

## Polish pass 2: juice

* White **impact stars** on every kill and boss hit, aged in real time so they read during hit-stop.
* **Speed lines** stream past during dashes.
* A **ring burst** behind the COMBO counter on every increase.
* **Neon buzz**: an electrical crackle when a nearby rooftop sign drops out, using the same noise function the
  renderer uses to flicker it.
* A "!" telegraph over bouncer bots once they spot you.
* A micro hit-stop on outfit swaps was tried and rejected. Ten swaps added about 0.3 s and broke the beat-synced
  run, and the swap already has a flash, burst, zoom-punch and label.

## Polish pass 3: readability

* Sign letters sat at the fennec's head height, so the hero kept overlapping bright letters. They now stand on
  taller scaffolds, above ear height.
* THE HOUSE's hit flash was a solid white rectangle. It is now a white flash in the cabinet's own silhouette.
* The CLEARED stamp collided with the arcade's neon wordmark when the camera panned. The camera now stays locked
  through the outro (the door is already in frame) and the stamp sits upper-left, clear of the sign.
* The COMBO pop scale is capped so the number never swells past four times the base size.
* The third line, "DRESSED FOR MIDNIGHT.", now types out with the REGULAR 03 portrait at the finishing blow.
* On the playable title screen, the controls moved to the top strip and the prompt sits clear of the running
  fennec, which now loops through all five outfits.

## Final review (trailer v2 and still candidates)

* THE HOUSE's title card lingered over the first PHASE card. It is now 1.3 s instead of 1.9 s.
* The MOTEL sign's buzzing T went fully dark often enough to read "MO EL" in stills. Unlit tubes now keep a faint
  glass colour, and the buzz happens about half as often.
* Two popups clamped to the same screen edge could still overlap, because clamping happened after stacking.
  Popups are now clamped when created, then stacked.
* In the arena the COMBO counter sat on top of the arcade's neon wordmark. It moves to the open left side during
  the fight and hides during the walk-in.
* The boss hit flash was still a white block (the cabinet is a box). The cabinet now overexposes additively and
  keeps its face screen and INSERT COIN visible.
* The hit-time chromatic aberration was strong and long enough to smear the HUD. It now has lower gain, a cap and
  a faster decay.
* The ARCADE blade sign cut through the wordmark's "H". It moved right of the wordmark.
* The final mix clipped on nine samples (a boss bash, the finisher, the explosion). A fast limiter now sits after
  the glue compressor, with a small gain trim. The soundtrack was re-rendered with `record.ts --audio-only`,
  which replays the deterministic run without recapturing video: 0 clipped samples, -1.4 dBFS peak, -13 dBFS RMS.

## Verification

* `npm run sim` and the browser recorder produce the identical run: 18 kills, x10 max combo, 0 damage, 0 falls,
  door at 11:59:58 (36.7 s), white flash on frame 2240 (the bar-16 downbeat).
* Kick onsets in the rendered soundtrack land on the 32-frame beat grid from the 3.2 s drop.
* Keyboard smoke test (`npm run playtest`) at 1280x720: title, start, run, jump, swap, dash and pause menu, with no
  console errors and a crisp 2x integer canvas scale.
* Final `trailer.mp4`: all 2400 frames decode without errors (`ffmpeg -v error -f null`); H.264 High@4.2, yuv420p,
  BT.709-tagged, 1920x1080 at 60 fps, 40.000 s, 16.4 Mbps, AAC 48 kHz stereo, 82.1 MB. The audio onsets of the
  landing drop (3.20 s) and the end-card sting (37.34 s) match their video frames (192 and 2240).
  SHA-256: `62fa7df4c7e6460b540fdfb95531020d458b96d08f4babece46cb8e4de6e05bd`.
