"""SM_Pickup_Sunstone: the calibration level's pickup rebuilt in Blender, following blender-skills.

Skills used: blender-director (brief, pipeline, validation) -> prop-artist / hard-surface (silhouette
tiers, bevels) -> materials (MAT_ palette) -> stylized-style + anime-style (NPR lookdev) ->
asset-optimization (budget, validation) -> export-pipeline (glTF +Y up) -> qa-review (turntable sheet).

Run:  starter-kit/blender/run.sh starter-kit/blender/assets/sunstone_relic.py [--no-eevee]
Out:  starter-kit/demo/assets/sunstone_relic.glb   (loaded by demo/viewer.html and demo ?relic=1)
      starter-kit/blender/out/sunstone_relic_*.png  (QA turntable + toon key-art still)
"""
import json
import math
import os
import sys

import bpy  # must come first: with Blender-as-a-module, bpy registers bmesh/mathutils on import
import bmesh

import encore_bpy as E

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(KIT, "blender", "out")
GLB = os.path.join(KIT, "demo", "assets", "sunstone_relic.glb")
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.dirname(GLB), exist_ok=True)

BRIEF = """## Production Brief: SM_Pickup_Sunstone
**Type:** prop (collectible pickup)   **Target:** three.js starter kit (glTF) + Blender key-art still
**Style:** stylized cel / ink (stylized-style, anime-style)   **Poly Budget:** 6,000 tris (hero pickup seen close)
**Texture Budget:** none (flat palette materials)   **Export:** GLB, +Y up, modifiers applied
**Pivot:** gem centre (spins and bobs in-game)   **Animation:** none (spin/bob driven by the game)
### Active Skills
1. blender-director: brief, pipeline order, validation gate
2. prop-artist / hard-surface: tier 1 silhouette, tier 2 bezel and petal rays, tier 3 claws and drop
3. materials: MAT_Sunstone_Amber (crown), MAT_Sunstone_AmberDeep (pavilion), MAT_Gold_Polished
   stylized-style shape language: friendly pickup, so rounded petals and knobs, no spikes
4. stylized-style / anime-style: 3-band toon ramp, fresnel rim, Freestyle ink for the Blender still
5. asset-optimization -> export-pipeline -> qa-review: budget check, GLB, turntable sheet
"""

E.reset()
sc = bpy.context.scene
root = E.collection("COL_Pickup_Sunstone")
geo = E.collection("COL_Geo_Hero", root)
cams = E.collection("COL_Cameras", root)
lights = E.collection("COL_Lights", root)

# Value contrast (visual-match-checklist: light/dark panel contrast): bright crown facets, deep pavilion.
# Value ladder gold (light) > crown (mid) > pavilion (dark), >=15% luminance steps between neighbours.
amber = E.pbr_material("MAT_Sunstone_Amber", "#FF9A1F", roughness=0.12, emission="#FF6A00", emission_strength=0.15)
amber_deep = E.pbr_material("MAT_Sunstone_AmberDeep", "#D24A17", roughness=0.15, emission="#8A2A00", emission_strength=0.12)
gold = E.pbr_material("MAT_Gold_Polished", "#FFE07A", metallic=1.0, roughness=0.28)

# ---- Tier 1: silhouette, a brilliant-cut gem (table, crown, girdle, two-step pavilion, culet) ----
R, CROWN_H, PAV_H, N = 0.32, 0.14, 0.4, 8
bm = bmesh.new()
ring = lambda n, r, z, off=0.0: [bm.verts.new((r * math.cos(2 * math.pi * i / n + off), r * math.sin(2 * math.pi * i / n + off), z)) for i in range(n)]
table = ring(N, R * 0.55, CROWN_H)
g_top = ring(2 * N, R, 0.018)
g_bot = ring(2 * N, R, -0.018)
mid = ring(N, R * 0.5, -PAV_H * 0.55)
culet = bm.verts.new((0, 0, -PAV_H))
bm.faces.new(table)
for i in range(N):
    t0, t1 = table[i], table[(i + 1) % N]
    a, b, c = g_top[2 * i], g_top[2 * i + 1], g_top[(2 * i + 2) % (2 * N)]
    bm.faces.new((t0, a, b)); bm.faces.new((t0, b, t1)); bm.faces.new((t1, b, c))
    m0, m1 = mid[i], mid[(i + 1) % N]
    a, b, c = g_bot[2 * i], g_bot[2 * i + 1], g_bot[(2 * i + 2) % (2 * N)]
    bm.faces.new((m0, b, a)); bm.faces.new((m0, m1, b)); bm.faces.new((m1, c, b))
    bm.faces.new((m0, culet, m1))
for j in range(2 * N):
    k = (j + 1) % (2 * N)
    bm.faces.new((g_top[j], g_bot[j], g_bot[k], g_top[k]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
gem_mesh = bpy.data.meshes.new("SM_Pickup_Sunstone_Gem")
bm.to_mesh(gem_mesh)
bm.free()
gem = bpy.data.objects.new("SM_Pickup_Sunstone_Gem", gem_mesh)
geo.objects.link(gem)
gem.data.materials.append(amber)
gem.data.materials.append(amber_deep)
for p in gem.data.polygons:
    p.use_smooth = False  # faceted gem: flat normals survive glTF export
    p.material_index = 1 if p.center.z < -0.02 else 0  # pavilion gets the deep amber

# ---- Tier 2: gold sun crown, a bezel hugging the girdle plus alternating rays ----
def bevel(obj, width=0.006, segments=2):
    m = obj.modifiers.new("Bevel", "BEVEL")
    m.width, m.segments, m.limit_method = width, segments, "ANGLE"
    obj.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    return m

bpy.ops.mesh.primitive_torus_add(major_radius=R * 1.04, minor_radius=0.03, major_segments=64, minor_segments=12)
bezel = E.name_obj(bpy.context.active_object, "SM_Pickup_Sunstone_Bezel")
E.link(bezel, geo)
bezel.data.materials.append(gold)
bpy.ops.object.shade_smooth()

rays = []
from mathutils import Vector
for i in range(12):
    ang = 2 * math.pi * i / 12
    long = i % 2 == 0
    length = 0.2 if long else 0.13
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=1.0)  # half the petal hides under the bezel
    ray = bpy.context.active_object
    ray.scale = (length / 2, 0.052 if long else 0.044, 0.022)  # flattened ellipsoid petal (local X = length)
    rr = R * 1.04 + length / 2 - 0.01  # root tucked under the bezel
    lift = math.radians(10)
    ray.location = (rr * math.cos(ang), rr * math.sin(ang), math.sin(lift) * length / 2)
    ray.rotation_euler = (0, -lift, ang)
    bpy.ops.object.shade_smooth()
    E.name_obj(ray, f"SM_Pickup_Sunstone_Ray_{i + 1:02d}")
    E.link(ray, geo)
    ray.data.materials.append(gold)
    rays.append(ray)

# ---- Tier 3: four prongs clasping the crown, plus a gold drop under the culet ----
prongs = []
for i in range(4):
    ang = 2 * math.pi * i / 4 + math.pi / 4
    base = Vector((R * 1.04 * math.cos(ang), R * 1.04 * math.sin(ang), 0.0))
    tip = Vector((R * 0.8 * math.cos(ang), R * 0.8 * math.sin(ang), CROWN_H * 0.62))
    mid_pt, d = (base + tip) / 2, tip - base
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.019, depth=d.length)
    claw = bpy.context.active_object
    claw.location = mid_pt
    claw.rotation_mode = "QUATERNION"
    claw.rotation_quaternion = d.to_track_quat("Z", "Y")
    claw.rotation_mode = "XYZ"
    E.name_obj(claw, f"SM_Pickup_Sunstone_Claw_{i + 1:02d}")
    E.link(claw, geo)
    claw.data.materials.append(gold)
    bpy.ops.object.shade_smooth()
    prongs.append(claw)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.027, location=tip)
    knob = bpy.context.active_object
    E.name_obj(knob, f"SM_Pickup_Sunstone_ClawTip_{i + 1:02d}")
    E.link(knob, geo)
    knob.data.materials.append(gold)
    bpy.ops.object.shade_smooth()
    prongs.append(knob)
bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.05, location=(0, 0, -PAV_H - 0.045))
drop = E.name_obj(bpy.context.active_object, "SM_Pickup_Sunstone_Drop")
E.link(drop, geo)
drop.data.materials.append(gold)
bpy.ops.object.shade_smooth()

bevel(drop, 0.004, 1)
parts = [gem, bezel, drop] + rays + prongs
E.apply_transforms(parts)

# ---- Validation (asset-optimization / validation-checklist) and export (export-pipeline) ----
report = E.validate(parts, budget_tris=6000)
print(BRIEF)
print(json.dumps({k: v for k, v in report.items() if k != "objects"}, indent=1))
E.export_glb(GLB, parts)
print("exported", GLB, os.path.getsize(GLB), "bytes")
with open(os.path.join(OUT, "sunstone_relic_validation.json"), "w") as f:
    json.dump(report, f, indent=1)

# ---- QA turntable (qa-review): Workbench views from four angles ----
cam, tgt = E.look_camera("CAM_Pickup_Turntable", (0, -2.1, 0.7), (0, 0, -0.06), lens=60, col=cams)
E.world_color("#EAE4FF", 1.0)
for k, deg in enumerate([0, 45, 90, 200]):
    a = math.radians(deg)
    cam.location = (2.1 * math.sin(a), -2.1 * math.cos(a), 0.7)
    E.render_still(os.path.join(OUT, f"sunstone_relic_turntable_{k}.png"), "BLENDER_WORKBENCH", res=(640, 640))

# ---- Key-art still: toon lookdev + Freestyle ink + rim, EEVEE (stylized-style / rendering) ----
if "--no-eevee" not in sys.argv:
    E.toon_lookdev([amber, amber_deep, gold], bands=(0.42, 0.72, 1.0))
    E.freestyle(sc, thickness=2.2)
    E.light("LGT_Key_Sun", "SUN", 2.1, "#FFF4DE", rotation=(math.radians(58), 0, math.radians(25)), col=lights)
    E.light("LGT_Rim_Back", "AREA", 160, "#CFC4FF", location=(-1.2, 1.6, 1.4), rotation=(math.radians(-55), 0, math.radians(-145)), size=1.5, col=lights)
    E.world_color("#2E2770", 0.6)
    cam.location = (1.3, -1.65, 0.62)  # 3/4, low enough for the pavilion silhouette, high enough for the table
    cam.data.lens = 72
    E.render_still(os.path.join(OUT, "sunstone_relic_keyart.png"), "BLENDER_EEVEE", res=(1080, 1080), samples=16)
print("done")
