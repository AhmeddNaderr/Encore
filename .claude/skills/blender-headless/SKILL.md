---
name: blender-headless
description: "Use whenever a blender-skills skill (blender-director, prop-artist, character-artist, stylized-style, anime-style, export-pipeline, qa-review, ...) is applied in this repo, or when a game asset, character, prop or structure should be modeled in Blender. Adapts the MCP-first pack to Encore's headless Blender 5.3 (bpy) setup and to the three.js starter kit: brief, bpy build script, validation JSON, QA turntable, glTF export, toon review in the real engine."
license: MIT
metadata:
  author: Encore Studio
  version: "1.0.0"
  domain: blender
  role: adapter
  triggers: Blender, bpy, GLB, glTF, model, hero prop, character model, turntable, key art, asset pipeline
  related-skills: blender-director, prop-artist, hard-surface, character-artist, stylized-style, anime-style, export-pipeline, asset-optimization, qa-review
---

# Blender Headless (Encore adapter)

The vendored blender-skills pack assumes **Blender MCP**, a socket bridge to a running Blender GUI. Its
`.mcp.json` is Windows-only. In Encore sessions, Blender runs **headless as a Python module**, so every
"execute via MCP" step becomes a bpy script run through `starter-kit/blender/run.sh`. The skills'
*judgement* (briefs, shape language, silhouette tiers, budgets, naming, validation, compare loops) applies
unchanged. Only the transport differs.

## Setup (idempotent, about 1 minute)

```bash
starter-kit/blender/setup.sh       # bpy 5.3 (PyPI) in /opt/blender-venv + Mesa software GL
starter-kit/blender/run.sh starter-kit/blender/assets/<asset>.py
```

`download.blender.org` is blocked in cloud sessions, so use PyPI `bpy`. Import `bpy` **before** `bmesh` or
`mathutils`. Engines: `CYCLES` (CPU, fast), `BLENDER_WORKBENCH` (QA turntables), `BLENDER_EEVEE`
(software GL, slower first frame; use it for NPR key-art stills). No Draco or meshopt in the wheel, so
export uncompressed.

## MCP → headless mapping

| Pack instruction | Do this here (`starter-kit/blender/lib/encore_bpy.py`) |
|---|---|
| "Check MCP / query scene state" | Print state from the script; read the validation JSON |
| Create collections (`COL_`) / objects | `E.collection()`, `E.link()`, `E.name_obj()` (`SM_`, `MAT_`, `CAM_`, `LGT_`, `EMPTY_`) |
| Assign materials | `E.pbr_material()` (glTF-safe Principled BSDF, palette hex in sRGB) |
| NPR / toon / outline (stylized, anime, comic) | `E.toon_lookdev()` + `E.freestyle()` or `E.add_inverted_hull()`, **Blender stills only** |
| `get_viewport_screenshot` | `E.render_still()` (Workbench turntable or EEVEE toon), then **open the PNG and look** |
| `execute_blender_code` validation | `E.validate(objs, budget_tris)` (validation-checklist as code: tris, loose verts, scale, prefixes) |
| Export (export-pipeline) | `E.export_glb()` (+Y up, modifiers applied, selection only) into `starter-kit/demo/assets/` |
| Review in target engine | `starter-kit/demo/viewer.html?asset=<name>`, the kit's real toon, ink and bloom |

## Encore asset workflow (follow blender-director, then this)

1. **Brief first.** Use the blender-director Production Brief template (type, style, budget, pivot, export,
   active skills). Print it from the build script so it lands in the log.
2. **One reproducible script per asset**: `starter-kit/blender/assets/<asset>.py`. No hand edits, no
   `.blend` as source of truth. Everything comes from code and seeds, matching the kit's determinism rules.
3. **Silhouette tiers** (reference-image-match): tier 1 masses, then tier 2 breaks (bezels, belts, panels), then
   tier 3 detail. Apply **stylized-style shape language**: friendly means circles and rounded forms, danger
   means triangles and spikes. Pickups and heroes stay friendly.
4. **Value ladder:** adjacent parts at least 15% apart in luminance (visual-match-checklist). Check in the toon
   render, not only PBR.
5. **Validate** against polycount-budgets (stylized hero prop up to about 6k, hero character 15–40k for the
   kit's chase camera, background props 0.5–5k). A FAIL means fix the geometry (cut hidden faces first);
   never raise the budget to pass.
6. **QA turntable** (qa-review): four Workbench angles in one sheet. Look for floating parts, intersections
   and unreadable silhouettes.
7. **Compare loop, three passes maximum:** render, write a gap list, fix, re-render. Record gaps that remain.
8. **Export GLB, then review in `viewer.html`.** `engine/gltf.js` `toonify()` rebuilds materials as the kit's
   cel material with rim light. The ink pass adds lines. glTF cannot carry Blender toon node graphs, so the
   engine re-creates the look.
9. **Ship in game** behind a query flag first (e.g. `?relic=1`), check stills at the moments it is on
   screen, then make it the default and re-render the trailer.
10. **Evidence:** keep `<asset>_validation.json`, the QA sheet and the key-art still with the delivery
    (`starter-kit/samples/blender/`).

## When to use Blender vs three.js code

| Use Blender (this skill + pack) | Keep in three.js code (`demo/props.js` style) |
|---|---|
| Hero characters (topology, faces, rigs, walk cycles via rigging and animation skills) | Procedural scatter (grass, flowers, rocks): instancing is cheaper |
| Hero props and pickups with bevels, booleans, faceting | Terrain, water, sky, particles, shaders |
| Structures with modular kits (environment-artist) | Anything that must react per frame (cloth flags, flames) |
| Key art and character sheets needing Cycles or EEVEE quality | HUD and type |

## Constraints

### MUST DO
- Run blender-director's brief and the relevant discipline and style skills before modeling
- Keep assets reproducible from `starter-kit/blender/assets/*.py`
- Use `View Transform = Standard` for stills compared with the kit (it uses NoToneMapping)
- Validate (PASS) before export; look at the QA sheet and the toon review
- Name everything with the pack's prefixes

### MUST NOT DO
- Configure or wait for Blender MCP in cloud sessions (no GUI; the pack's `.mcp.json` is Windows-only)
- Ship Blender toon node graphs expecting glTF to carry them
- Raise a polycount budget to make validation pass
- Copy reference-game assets: Blender work follows the same originality rule as the rest of the standard
