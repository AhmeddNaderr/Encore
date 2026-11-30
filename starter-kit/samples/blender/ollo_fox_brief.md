# SK_Ollo: the fennec courier (hero), production brief and QA

**Why it was rebuilt:** the owner judged the earlier heroes "very bad 3d models":
- the chibi human;
- then the ~5.5-head human.

Both were assembled from intersecting primitives: sphere head, skin-modifier tubes, cone and cube clothes.

The reference's hero shows what quality means here: one simple, iconic, polished form, one dominant colour that pops against the world, readable at gameplay size.

| | |
|---|---|
| Type | Player hero, original mascot (fennec fox courier) in the reference's aesthetic family; not its water-sprite concept |
| Build | `blender/assets/ollo_fox_sculpt.py` (SDF sculpt) + `blender/assets/ollo_fox.py` (mesh, face, accessories, rig, clips, export, QA) |
| Technique | Signed-distance sculpting (`blender/lib/sdf.py`). About 30 blended volumes are melted into **one seamless body** by marching cubes (4 mm voxels), then smoothed and decimated. Fur regions are soft vertex-colour paint. Arms are in their own blend groups, joined by shoulder fillets |
| Signature | Giant cupped ears, pointed muzzle, cheek fluff, bushy dark-tipped tail; rich orange against the world's greens and blues |
| Face | Decal eyes, brows and mouth on 4×2 atlases (8 eye and 8 mouth states, blink); glossy nose |
| Accessories | Striped scarf (ring, knot, 2 pennant tails), sunstone pendant, satchel with a glowing sunstone clasp, crossbody strap traced on the body surface |
| Budget | 36,646 tris of 40,000 (validation PASS); body 29,000 |
| Rig | UE-mannequin-style names, A-pose rest. Auto weights on the single body mesh, limited to 4 and normalised. Manual weights on the scarf tails |
| Clips | AN_Ollo_Idle, AN_Ollo_Run (gait-solved: planted feet, stride 2.22 m per cycle baked into the GLB), AN_Ollo_Jump, AN_Ollo_Fall, AN_Ollo_Cheer |
| Engine | `demo/hero-glb.js`: clips sampled deterministically; procedural ears (speed lean, air flop, idle twitch), tail (stream, stride sway) and scarf; toon materials with vertex colours, rim light and a gloss band |

## Compare loop (3 passes, Workbench previews plus in-engine sheets)

1. **Pass 1.**
   - Ears pointed down (a local-frame handedness bug), so they read as side flaps.
   - The chest fluff read as a necktie.
   - Colours didn't show in the preview: the render helper forced material colours.
2. **Pass 2.**
   - Ears fixed but paper-thin. Made broader, thicker, round-tipped and cupped.
   - Belly rounded into a pear shape. Legs, arms and paws thickened.
3. **Pass 3** (in engine).
   - Cheek spikes read as a moustache, so softened into downward fluff.
   - Fur deepened from sand to rich orange; rim light toned down.
   - Eyes 12% larger.
   - The opening close-up re-aimed at the baked face height, near-frontal, with open eyes. From the side, the flat-projected eye smeared.

## QA (EL4CTEO scripts, `ollo_fox_el4cteo_qa.json`)

- `loop_check`: Idle and Run loop with 0 pops and 0 hitches.
- `rig_check` (unreal profile): no errors. Warning: spine_03, ball_l and ball_r are missing for the UE IK Retargeter.
- `qa_check`:
  - "no UV map" on the body and scarf tails: by design, the fur colour is per-vertex.
  - The mouth decal is flagged as near-coplanar with the muzzle. It is alpha-clipped and drawn with a polygon offset, so it is invisible in engine.

## Gaps that remain

- In a strong side view, the far eye foreshortens to a slit; it is a planar decal on a round head.
- Legs are a little long for a mascot. They are kept for the run's stride.
- No glide or dash clips yet; the calibration level doesn't use them.
- Full-speed motion has not been reviewed by a person.
