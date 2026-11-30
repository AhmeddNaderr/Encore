# Encore video & art standard

**Applies to:** every game video, trailer, gameplay clip, key art, thumbnail, poster and in-game art produced in this repo.

**Reference (the quality bar):** [Rubzem on X, 28 Nov 2026](https://x.com/Rubzem/status/2126786146789396689). It's a 40-second gameplay montage of a cel-shaded 3D physics platformer, built and played in the browser. The author describes it as procedural, ~250 KB, 34 levels, made with AI in about 90 minutes, and played by ~4,000 people.

> The bar is **real, polished, playable-looking 3D gameplay**, captured at 1080p60. Our earlier concept videos (2D cut-out art, slideshow pans, restrained motion) are below this bar. The standard replaces them.

We match the reference's **quality, production values and aesthetic family**. We never copy its game: no water-shapeshifting hero, no lighthouse-reef level set, no level names, captions or HUD copied 1:1. Every game we build is original, built around the client's IP and lore.

---

## 1. Measured breakdown of the reference

Measured from the 1080p source with ffprobe/ffmpeg (scene detection, mpdecimate, ebur128) and frame inspection. Re-run with `starter-kit/tools/fetch-reference.sh`.

| Property | Reference |
|---|---|
| Container | MP4, H.264 + AAC |
| Resolution / rate | 1920×1080, **60 fps** (2,398 frames in 39.97 s) |
| Video bitrate | ~9 Mbps |
| Audio | AAC stereo, 44.1 kHz, 128 kbps; **−15.1 LUFS** integrated, LRA 3.1 LU, true peak −1.4 dBTP |
| Motion | ~91% of frames are unique (mpdecimate kept 2,172 of 2,398); the rest are holds on the end card. True 60 fps gameplay motion, no motion blur, no camera shake. |
| Shots | 10 shots: cuts at 1.77, 10.30, 14.53, 18.67, 23.10, 26.70, 28.33, 30.10, 35.70 s. Average 4 s, longest 8.5 s (a climb), shortest ~1.7 s. |
| Opening | Starts **mid-gameplay at frame 0**. No logo, no title card. |
| Ending | Level-complete card over live gameplay: headline line, stats pill, CTA pill. Held ~4 s. |
| Worlds shown | 7 distinct biomes, each with its own palette and lighting: tropical midday reef, golden-hour orchard, violet crystal mine, sunset harbour, pastel terraced falls, volcanic night, moonlit finale. |

### Visual language

- **Geometry:** low-poly, chunky, readable shapes; props everywhere (plants, rocks, machinery, signage). No empty planes.
- **Shading:** cel shading with 2–3 light bands. Cast shadows are soft-edged and **tinted** (cool or violet, never black). Bright sky ambient, high-key overall.
- **Ink:** dark navy/plum outlines, ~2–3 px at 1080p, on silhouettes **and** creases. They thin and fade with distance. Texture-level line detail (brick courses, plank seams, rope twists) is painted into the surfaces.
- **Textures:** procedural, hand-made look: two-tone soft blotches on grass and stone, speckles on sand, Voronoi-cracked lava and water tiles.
- **Water:** turquoise shallows fading to deep blue, animated Voronoi cell lines, twinkling white surface dashes, white foam hugging every shoreline.
- **Atmosphere:** strong aerial perspective. Distant islands go pale toward the horizon colour, and the horizon is in frame most of the time.
- **Sky:** clean gradient with soft, painterly, flat-bottomed clouds.
- **FX:** chunky low-poly particle spheres (lava, steam, splashes), lightning polylines, sparkles, drifting leaves, light beams. **Bloom only on emissive things** (lava, beacons, sparks, pickups).
- **Hero:** always the most readable thing on screen: saturated, glossy or rim-lit, centred-ish in a third-person chase view.

### Measured palettes (dominant colours per world)

Use these as calibration targets for value and saturation, not as colours to copy.

| World | Dominant colours |
|---|---|
| Tropical midday | `#50BDCF` `#76D6DD` `#91ECDA` `#D8FDF9` · ink `#534E66` |
| Golden-hour orchard | `#FAD897` `#FBE3AB` `#E2CCA6` `#49623E` `#9A4938` `#523938` |
| Crystal mine | `#352778` `#3D347E` `#5C538C` `#533E66` · cyan accent `#88B0B1` |
| Sunset harbour | `#EDD9AF` `#838DB1` `#A58A76` `#7D474A` `#402D51` |
| Pastel falls | `#E3DBAD` `#EFEAC1` `#A8C286` `#A3E194` `#76A272` |
| Volcanic night | `#1E0F22` `#271229` `#682F25` `#CA7D3C` |
| Moonlit finale | `#273373` `#2D4390` `#3B4E9F` `#838F8F` |

Takeaway: day worlds are **high-key and airy**, with large light areas and mid-saturation hues. Night worlds keep strong local colour and use emissive accents, not a grey wash.

### HUD and typography (measured at 1080p)

| Element | Spec |
|---|---|
| Collectible counter | Top-left at (32, 30). Cream pill ~116×46 px, 3 px ink outline, hard dark drop shadow ~4 px. Icon plus "5 / 5" in heavy rounded sans ~24 px. |
| Level tag | Under the counter at y≈88. Pill ~36 px tall: "18 · Level Name", ~16 px bold. |
| Form / ability bar | Bottom centre, bottom edge ~34 px from the frame edge. 6–7 keycap pills ~128×58 px, 16 px gaps. Bold caps label ~18 px plus key hint ~13 px. Coloured accent stripe per ability. **Active state raised ~12 px, larger, tinted fill.** |
| Caption | Lower-centre pill at y≈890, ~50 px tall, ~21 px semibold. One short, poetic, lore-carrying line of ≤ 8 words. |
| Level title | Big white display type with a dark outline and drop shadow, upper third (y≈150–200, ~56–76 px). Fades in with a slight rise. |
| End card | Headline (~56–70 px white, outlined) at the top, then a stats pill ("5 / 5 · 2:46 · R to replay"), then a **yellow CTA pill** ("ENTER — next: …"). |

---

## 2. The Encore standard (non-negotiable)

### 2.1 Gameplay authenticity

1. **Every shot is captured from a real game we built**: browser, Three.js (the starter kit), procedural, deterministic, playable with keyboard. Trailer moves are *played* (scripted input track or autopilot through the real physics) and captured frame by frame.
2. **Never** substitute a slideshow, Ken Burns pans over stills, 2D cut-out puppetry, a fake fly-through, or AI-generated video clips for gameplay.
3. **Every shot shows the signature mechanic and ends on a payoff** (pickup burst, structure assembling, door opening, transformation, level complete). No shot is just "walking around".
4. **Variety:** a 30–45 s main cut shows **≥ 4 distinct worlds or set-pieces**, each with its own lighting preset and palette (target 6–7 like the reference). A 15 s cut shows ≥ 2.

### 2.2 Art direction

1. Stylised low-poly 3D, **cel-shaded** (2–3 bands, tinted shadows), **ink outlines on silhouettes and creases** (≈ 2–3 px at 1080p, fading with distance), procedural hand-made textures.
2. High-key, airy daylight palettes. Saturated hero and pickups. Night and cave worlds lit by emissive accents plus bloom.
3. **Aerial perspective** (fog to the horizon colour) and the horizon in frame for most outdoor shots.
4. **Dense set dressing:** props on every surface, story props (dock, boat, machines, signs). No bare primitives, no empty floors.
5. **Hero readability first:** a rim light or saturation contrast against every background. The silhouette reads at 1080p from the chase camera (hero ≈ 10–20% of frame height).
6. **Client IP:** translate the client's characters and world faithfully into this style. Preserve silhouette, palette, signature features and accessories. Verify side by side with the original art (keep `art/side_by_side.png`). Where exact art is required (portraits, logos), use the original files in UI and end cards.
7. **Key art, thumbnails and posters** are rendered from the same engine and presets at 2× supersampling, with the hero in an action pose. Never switch to a different illustration style for marketing art.

### 2.2a Character modelling (owner feedback: the primitive-built heroes were "very bad 3d models")

Detail count is not quality. The reference's hero is a simple, iconic, polished mascot: one seamless form, one dominant colour that pops against the world, a clean readable silhouette at gameplay size, and an expressive face.

- **Build:** sculpt characters as **one seamless surface** with signed-distance blending (`starter-kit/blender/lib/sdf.py`).
  - Smooth-blended volumes are melted by marching cubes.
  - Colour regions are soft vertex-colour paint.
  - Accessories are separate meshes.
  - Never assemble a body from intersecting spheres, cones and tubes.
- **Design:** an original mascot in the reference's family. A signature silhouette feature (Ollo's fennec ears and tail), mascot proportions, a decal face with 8 eye and 8 mouth states.
- **Proof before video:** an in-engine character sheet and the opening face close-up, reviewed at full size, plus EL4CTEO `qa_check`, `rig_check` and `loop_check`.

### 2.2b Detail density (minimums; the owner asked for more detail in characters and backgrounds)

"Readable" is not enough. Every frame should reward a pause. Treat these as floors, not targets. Model them on `starter-kit/demo/hero.js` and `starter-kit/demo/props.js`.

**Hero (and any featured character):**
- 40+ distinct modelled parts. Primitive blobs alone do not pass.
- A full face:
  - sclera, coloured iris and pupil, two catch-lights and lids;
  - brows that move;
  - two or more mouth states (smile and open);
  - nose, cheeks and hair.
- A blink and expression changes driven by gameplay: excited on pickups and jumps, cheering on completion.
- Layered costume with real pattern work (woven bands, stripes, trims, stitching), plus three or more accessories that tell who the character is (pack, lantern, pendant, tools).
- Three or more secondary-motion elements (scarf tails, pompom, fringe, lantern, cloth).
- Hands and feet modelled (cuffs, mittens or fingers, boots with soles).
- Readable from behind as well, since the gameplay camera mostly sees the back.
- Ship a **turnaround sheet** (front, ¾, side, back) rendered in-engine. See `starter-kit/samples/character-sheet.png`.

**World, per beat or world:**
- **Two or more story structures** that explain the place: camp, shrine, gate, village, tower, dock, boats.
- **Six or more vegetation and prop types** in layers:
  - ground cover (grass tufts and flowers that sway);
  - shrubs;
  - two or more tree species;
  - succulents or rocks;
  - fruit and flowers for colour accents.
- **Sculpted terrain:** walls with ledges, rock outcrops, hanging vines and grass drips. No smooth extruded shapes.
- **Ambient life:** birds, insects, smoke, falling water, bobbing boats or flags. Something moves in every shot besides the hero.
- **Three depth layers:**
  - foreground framing (props passing the lens, flames, posts);
  - midground playfield;
  - background landmarks (natural arch, distant hills) softened by haze.
- **A payoff the world reacts to.** In the calibration level, braziers ignite, the bridge rebuilds and confetti fires.
- **Character intro:** open on, or reach within the first two seconds, a close shot that shows the hero's face. Then pull into the gameplay camera.

### 2.2c Asset production in Blender

Hero characters, hero props, pickups and modular structures are modeled in **Blender** following the installed blender-skills pack, via the `blender-headless` adapter. Primitive-only assembly in code is for scatter and set dressing.

Each Blender asset ships with:

1. A **production brief** (blender-director template): type, style, triangle budget, pivot, export, active skills.
2. A **reproducible bpy build script** in `starter-kit/blender/assets/`. The `.blend` file is not the source of truth.
3. **Validation PASS** (`encore_bpy.validate`, which encodes the pack's validation-checklist) within `polycount-budgets`:

   | Asset | Triangle budget |
   |---|---|
   | Stylized hero prop or pickup | ≤ 6k |
   | Hero character for the kit camera | 15–40k |
   | Background prop | 0.5–5k |

4. A **QA turntable sheet** (four angles) and a **toon key-art still**. The look must hold up in both.
5. Shape language consistent with role (stylized-style: friendly is round, danger is angular) and a **value ladder** of at least 15% between adjacent parts.
6. **GLB export, reviewed in the real engine** (`demo/viewer.html`), then in game at every on-screen moment.

See `starter-kit/samples/blender/` for the worked example (sunstone relic: three compare passes, 4,782 tris).

### 2.3 Camera and motion

1. Third-person chase camera on critically damped springs (no jitter). Trailer offsets (intro swoop, reveal orbit, low-angle climbs) are layered on top of the follow, not cut to fake cameras.
2. Native 60 fps simulation and capture. No duplicated or dropped frames in motion. No motion blur. No shake except a deliberate small impact kick.
3. Squash and stretch on jumps and landings. Anticipation and follow-through on the hero. Secondary motion (scarf, cloth, foliage, water).

### 2.4 HUD, text and story

1. HUD always on during gameplay: collectible counter, level tag, ability/form bar with a live active state, and captions. Built in DOM/CSS in the game itself, not composited in an editor.
2. **Captions:** ≤ 8 words, lore-carrying, one per world beat. Level titles fade in at the start of a world.
3. **End on a level-complete card:** headline line, stats pill, CTA pill with the next step (next level, play link or project CTA). Brand mark small, bottom right.
4. Typography: heavy rounded sans (Rubik in the kit). White display type with an ink outline and drop shadow. Cream pills with a 3 px ink border and hard shadow.

### 2.5 Pacing and edit

| Cut | Length | Structure |
|---|---|---|
| Main | 30–45 s | Gameplay at frame 0 → 6–9 beats of 3–6 s (one world or set-piece each, payoff at the end of each) → level-complete card held 3–4 s |
| Short | 15 s | Hook payoff in the first 2 s → 2–3 beats → end card |
| Vertical | 1080×1920, 15–30 s | Re-framed from the same captures (render at 1080×1920 directly, don't crop the 16:9 file) |

Cut on action, not mid-move. Hard cuts between worlds are fine (the reference uses them). Optionally whip in on a sound cue.

### 2.6 Audio

**No voice, ever** (owner's rule): no voice-over, narration, dialogue, character voices, vocal samples or AI/TTS voices. The reference carries everything with music and SFX, and so do we.

1. Original music only, composed for the piece. It builds, drops on the first payoff, and resolves on the end card.
2. **A sound effect for every action**, placed from the game's event log (jump, land, pickup, build, complete, footsteps), so sync is frame-exact.
3. Duck the music under big payoffs. Keep the low end dry and punchy.
4. Master: **−14.5 LUFS ± 0.5 integrated, true peak ≤ −1.0 dBTP**. 48 kHz stereo, AAC 256 kbps in the MP4, 24-bit WAV kept in sources.

### 2.7 Technical spec for deliverables

| Item | Spec |
|---|---|
| Video | H.264 High @ L4.2, yuv420p, **1920×1080, 60 fps CFR**, CRF ≤ 18 (kit default 16), BT.709 primaries/transfer/matrix tagged, `+faststart`, GOP 2 s |
| Render | 2× supersampled (`--ss 2`), Lanczos-downsampled, PNG frames piped straight to x264 (no lossy intermediates) |
| Audio | AAC-LC 256 kbps, 48 kHz stereo |
| Verification | `starter-kit/tools/verify.sh file.mp4` passes every check |
| Files | `videos/<project>/` with README (download links, length, specs), SHA256SUMS, quality report, audio sources/licences, source package |

---

## 3. Quality gate

Before delivering, do all of the following:

1. Run `starter-kit/tools/verify.sh` on every MP4. All technical checks must pass.
1b. Run `python3 starter-kit/tools/refmatch.py <cut.mp4>` (or `--ref <reference.mp4>` when the reference is downloaded).
    It measures the cut the same way as the reference. Every band must pass:
    - motion 0.6–1.6× the reference;
    - static seconds ≤ reference + 10 points;
    - gameplay motion in second 0;
    - −15.5…−13.5 LUFS and ≤ −1 dBTP after encode;
    - spectral centroid within ±25% of the reference;
    - onsets per second within ±30% of the reference;
    - a dip of ≥ 6 dB in the 3 s before the loudest moment.
    The reference baseline: motion 5.75, 2.6% static, −15.1 LUFS, 1586 Hz, 2.77 onsets/s, a 14.9 dB dip before the 29.3 s hit.
    See `standards/SKILL-PACKS-EVALUATION.md`.
2. Make 1 fps contact sheets of the cut, and build side-by-side frames against the reference with `starter-kit/tools/compare.sh`. Open them and look.
3. Score each line 1–10 with evidence (frame numbers, files). **Pass = every line ≥ 8 and technical = 10.** If something can't be verified (for example, perceptual review of full-speed motion), say so; don't round up.

| # | Criterion | What a 9 looks like |
|---|---|---|
| 1 | Gameplay authenticity | Every frame comes from the real game. The mechanic is visible in every shot. |
| 2 | Art direction match and density | Side by side with the reference, it reads as the same production tier: cel bands, tinted shadows, ink lines, haze. The world meets the §2.2b detail floors in every beat. |
| 3 | Hero readability and detail | The hero is found instantly in every frame. The face, costume and accessories meet the §2.2b floors, and a turnaround sheet exists. |
| 4 | Composition | Horizon and depth layers, clean foreground, no prop blocking the action. |
| 5 | Motion | 60 fps, smooth camera, squash and stretch, secondary motion, no pops. |
| 6 | HUD and type polish | Pixel-clean pills, live states, captions ≤ 8 words, outlined titles, end card. |
| 7 | World variety | ≥ 4 worlds (main cut), each with a distinct preset. |
| 8 | Payoffs | Every shot ends on a visible payoff. |
| 9 | Audio | Original music, synced SFX, −14.5 LUFS / ≤ −1 dBTP. |
| 10 | Client fidelity | Side-by-side with the client's original art proves the features are preserved. |
| 11 | Originality | No reference-game elements copied. Concept, levels and copy are our own. |
| 12 | Technical | verify.sh passes. Specs in the README match the file. Every Blender asset has a validation PASS JSON and a QA sheet. |

## 4. Don'ts

- Don't open on a logo or title card. Open on gameplay.
- Don't use 30 fps, 720p masters, letterboxing, or crops of a 16:9 render for vertical.
- Don't use black shadows, untextured primitives, pure-black ink, or bloom on everything.
- Don't use walls of text, captions longer than one line, or unreadable small type.
- Don't use stock music, unlicensed samples, or a silent video.
- Don't claim "AAA", founder approval, or player numbers we don't have.
