# Blender in the starter kit (headless)

Blender 5.3 runs here as a Python module (PyPI `bpy`) with Mesa software OpenGL, so assets can be modeled,
validated, rendered and exported to glTF inside a cloud container. There is no GUI and no MCP bridge.
Asset work follows the vendored **blender-skills** pack (`.claude/skills/`) through the
**`blender-headless`** adapter skill (`.claude/skills/blender-headless/SKILL.md`).

```bash
starter-kit/blender/setup.sh                                      # once per container (~1 min)
starter-kit/blender/run.sh starter-kit/blender/assets/sunstone_relic.py   # build → validate → QA → GLB → key art (~20 s)
node starter-kit/capture/serve.mjs 8080                           # review: /demo/viewer.html?asset=sunstone_relic
                                                                  # in game: /demo/?relic=1
```

| Path | What |
|---|---|
| `setup.sh` | Installs `bpy==5.3.0` into `/opt/blender-venv` (needs CPython 3.13 via uv) and the Mesa EGL/GL libraries |
| `run.sh` | Runs a bpy script headless with `lib/` on the path and known-noise log lines filtered |
| `lib/encore_bpy.py` | Stand-ins for the pack's MCP calls: collections and naming, glTF-safe PBR materials, toon lookdev (Shader to RGB, constant ramp, fresnel rim), Freestyle or inverted-hull ink, lights, cameras, `render_still`, `validate` (validation-checklist as code), `export_glb` |
| `assets/sunstone_relic.py` | Worked example: the calibration level's pickup, built by following blender-director → prop-artist → stylized-style → asset-optimization → export-pipeline → qa-review |
| `out/` | Build output: QA turntables, key art, validation JSON (git-ignored; curated copies live in `../samples/blender/`) |

Reproducibility: re-running a build script gives identical glTF JSON (nodes, materials, counts) and
geometry, but not identical bytes. Blender's multithreaded modifier evaluation can reorder a primitive's
indices and jitter normals by up to about 1e-4. Compare builds by content, not by hash.

Measured in this container: smoke render at 480×360 took about 1.7 s in Cycles (16 samples, CPU) and
about 1.6 s in Workbench. EEVEE's first frame took about 50 s (software GL shader compile). The full
sunstone build, including four QA views and a 1080² EEVEE toon still, took about 20 s.

## The worked example, and what the skills changed

The first build looked finished until the qa-review turntable showed three problems. The skills' rules fixed each one:

| Pass | Gap found (QA sheet / toon still) | Rule applied | Fix |
|---|---|---|---|
| 1 | Spiky rays read as a mine, not a treasure | stylized-style shape language (triangles = danger) | Rounded petal rays and knob claws |
| 1 | Prong tips floated off the stems | asset-pipeline silhouette review | Claws computed from base to tip, so they always attach |
| 1 | Gem facets merged into one tone | visual-match-checklist (≥ 15% value step) | Crown and pavilion materials |
| 2 | 6,222 tris against a 6,000 budget, validation FAIL | polycount-budgets: cut hidden geometry first | Lower-resolution petals (half hidden under the bezel): 4,782 tris, PASS |
| 3 | Gold and crown had the same value in toon | value ladder | Gold light, amber mid, pavilion dark; toon band thresholds retuned |

Remaining (recorded per the three-pass cap): in the EEVEE toon still the crown facets settle into one cel
band. anime-style accepts flat tonal regions, but crease lines on facet edges would add sparkle.
