"""PROPS_Sunstone: the calibration level's set dressing rebuilt in Blender (one GLB, one root per prop).

Skills: blender-director (brief, budgets) -> prop-artist / environment-artist / vegetation-artist /
procedural-modeling (seeded rocks, metaball canopies, swept ribbed cacti) -> stylized-style (puff shapes,
two-tone tops, round = friendly) -> materials -> asset-optimization (per-prop budgets) -> export-pipeline -> qa-review.

Run:  starter-kit/blender/run.sh starter-kit/blender/assets/props_kit.py
Out:  starter-kit/demo/assets/props_kit.glb, starter-kit/blender/out/props_kit_sheet.png, props_kit_validation.json
Conventions: Blender Z-up, each prop's origin at its base centre, front = -Y; roots named PROP_*.
"""
import json
import math
import os
import sys

import bpy  # first, so bmesh / mathutils register
import bmesh
from mathutils import Matrix, Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import encore_bpy as E  # noqa: E402

KIT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(KIT, "blender", "out")
GLB = os.path.join(KIT, "demo", "assets", "props_kit.glb")
os.makedirs(OUT, exist_ok=True)

BUDGETS = {  # polycount-budgets.md, stylized: trees 200-2k, background props 0.5-5k, hero structures 5-20k
    "PROP_Rock_A": 800, "PROP_Rock_B": 800, "PROP_Rock_C": 800, "PROP_Boulder": 600,
    "PROP_Tree_Round": 4000, "PROP_Tree_Round_B": 4000, "PROP_Tree_Acacia": 3500, "PROP_Tree_Cypress": 2500,
    "PROP_Saguaro": 3000, "PROP_Agave": 2500, "PROP_PricklyPear": 3000, "PROP_Bush_A": 1500, "PROP_Bush_B": 1500,
    "PROP_Tent": 5000, "PROP_Crate": 2500, "PROP_Barrel": 3000, "PROP_ShrinePillar": 5000,
    "PROP_Adobe_A": 12000, "PROP_Adobe_B": 10000, "PROP_Watchtower": 8000, "PROP_Sailboat": 8000, "PROP_Buoy": 2000,
}

E.reset()
ROOTCOL = E.collection("COL_Props_Sunstone")


def mat(name, color, metallic=0.0, roughness=0.7, emission=None, strength=0.0):
    return E.pbr_material(f"MAT_Prop_{name}", color, metallic=metallic, roughness=roughness, emission=emission, emission_strength=strength)


MT = {
    "rockTop": mat("RockTop", "#F3D9B8"), "rockSide": mat("RockSide", "#E2B48E"), "rockDark": mat("RockDark", "#C9946E"),
    "moss": mat("Moss", "#8FCF6A"), "leafA": mat("LeafA", "#86CF63"), "leafB": mat("LeafB", "#6BBE5E"), "leafC": mat("LeafC", "#A6DE73"),
    "leafAcacia": mat("LeafAcacia", "#9BCB66"), "leafCypress": mat("LeafCypress", "#5FA266"), "bark": mat("Bark", "#9A6438"),
    "barkDark": mat("BarkDark", "#7A4C2A"), "fruit": mat("Fruit", "#FF9F43", emission="#B34700", strength=0.1),
    "cactus": mat("Cactus", "#5DB46C"), "cactusRib": mat("CactusRib", "#4A9C5A"), "flowerPink": mat("FlowerPink", "#FF8FB1"),
    "agave": mat("Agave", "#86BFA2"), "agaveTip": mat("AgaveTip", "#C9A35A"), "pear": mat("Pear", "#8CC468"), "pearFruit": mat("PearFruit", "#E8427F"),
    "tentA": mat("TentTeal", "#3CC8B4"), "tentB": mat("TentCream", "#FFF1D6"), "tentC": mat("TentCoral", "#FF7A6B"),
    "wood": mat("Wood", "#C48A55"), "woodLight": mat("WoodLight", "#D8A26A"), "woodDark": mat("WoodDark", "#8E5E36"),
    "iron": mat("Iron", "#4B4560", metallic=0.6, roughness=0.45), "rope": mat("Rope", "#D9B77E"),
    "stone": mat("Stone", "#EADBC2"), "stoneAlt": mat("StoneAlt", "#DCC8A6"), "stoneDark": mat("StoneDark", "#BFA984"),
    "gold": mat("Gold", "#FFD45E", metallic=1.0, roughness=0.3), "plaster": mat("Plaster", "#F4D8B0"), "plasterLight": mat("PlasterLight", "#FAE6C8"),
    "plasterShade": mat("PlasterShade", "#E8C49A"), "teal": mat("Teal", "#3CC8B4"), "doorDark": mat("DoorDark", "#2B2140"),
    "clay": mat("Clay", "#E0874F"), "chili": mat("Chili", "#E63B2E"), "awningA": mat("AwningCoral", "#FF7A6B"),
    "hullWhite": mat("HullWhite", "#FFFFFF"), "hullBlue": mat("HullBlue", "#2E79C6"), "hullRed": mat("HullRed", "#E8574A"),
    "sail": mat("Sail", "#FFF6E6"), "sailStripe": mat("SailStripe", "#FF7A6B"), "flagYellow": mat("FlagYellow", "#FFC93C"),
    "buoyRed": mat("BuoyRed", "#E8574A"), "lamp": mat("Lamp", "#FFE2A0", emission="#FFB347", strength=1.5),
}


# ----------------------------------------------------------------------------------------------
# Generic helpers
# ----------------------------------------------------------------------------------------------
def active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    return obj


def bake(obj):
    active(obj)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return obj


def from_bm(name, bm, mats, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ROOTCOL.objects.link(ob)
    for m in mats:
        ob.data.materials.append(m)
    for p in ob.data.polygons:
        p.use_smooth = smooth
    return ob


def prim(op, mats, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), smooth=True, bevel=None, sub=0, **kw):
    getattr(bpy.ops.mesh, op)(location=loc, rotation=rot, **kw)
    ob = bpy.context.active_object
    E.link(ob, ROOTCOL)
    ob.scale = scale
    for m in (mats if isinstance(mats, (list, tuple)) else [mats]):
        ob.data.materials.append(m)
    if bevel:
        b = ob.modifiers.new("Bevel", "BEVEL")
        b.width, b.segments = bevel
        b.limit_method = "ANGLE"
    if sub:
        s = ob.modifiers.new("Sub", "SUBSURF")
        s.levels = s.render_levels = sub
    for p in ob.data.polygons:
        p.use_smooth = smooth
    return bake(ob)


def box(mats, loc, size, rot=(0, 0, 0), bevel=(0.01, 1), smooth=False):
    return prim("primitive_cube_add", mats, loc=loc, rot=rot, scale=tuple(s / 2 for s in size), smooth=smooth, bevel=bevel, size=1.0)


def cyl(mats, loc, r, depth, rot=(0, 0, 0), verts=12, r2=None, smooth=True, bevel=None):
    if r2 is None:
        return prim("primitive_cylinder_add", mats, loc=loc, rot=rot, smooth=smooth, bevel=bevel, vertices=verts, radius=r, depth=depth)
    return prim("primitive_cone_add", mats, loc=loc, rot=rot, smooth=smooth, bevel=bevel, vertices=verts, radius1=r, radius2=r2, depth=depth)


def sweep(name, path, radii, mats, profile=12, star=0.0, flat=1.0, cap_end=True, cap_start=True, smooth=True, seg_mat=None):
    """Tube along a polyline. star>0 alternates radius (ribs); flat<1 squashes the profile (leaves)."""
    bm = bmesh.new()
    pts = [Vector(p) for p in path]
    rings = []
    up = Vector((0, 0, 1))
    prev_n = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = (up if abs(t.dot(up)) < 0.95 else Vector((1, 0, 0))).cross(t).normalized() if prev_n is None else (t.cross(prev_n.cross(t))).normalized()
        b = t.cross(n).normalized()
        prev_n = n
        ring = []
        for k in range(profile):
            a = 2 * math.pi * k / profile
            r = radii[i] * (1 - star if (star and k % 2) else 1)
            ring.append(bm.verts.new(p + (n * math.cos(a) * flat + b * math.sin(a)) * r))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for k in range(profile):
            f = bm.faces.new((rings[i][k], rings[i][(k + 1) % profile], rings[i + 1][(k + 1) % profile], rings[i + 1][k]))
            if seg_mat:
                f.material_index = seg_mat(i, k)
    if cap_start:
        bm.faces.new(list(reversed(rings[0])))
    if cap_end:
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return from_bm(name, bm, mats, smooth)


def metaball(name, balls, mats, resolution=0.12, threshold=0.6, decimate=None, smooth=True, bumps=0.0, seed=0):
    mb = bpy.data.metaballs.new(name)
    mb.resolution = resolution
    mb.render_resolution = resolution
    mb.threshold = threshold
    ob = bpy.data.objects.new(name, mb)  # unique base name per call: metaballs merge by name family
    ROOTCOL.objects.link(ob)
    for (x, y, z, r) in balls:
        el = mb.elements.new()
        el.co = (x, y, z)
        el.radius = r
    bpy.context.view_layer.update()
    active(ob)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    if decimate:
        d = ob.modifiers.new("Dec", "DECIMATE")
        d.ratio = decimate
        bake(ob)
    if bumps:
        for v in ob.data.vertices:
            v.co += v.normal * bumps * noise.noise(v.co * 3.1 + Vector((seed, seed * 0.7, seed * 1.3)))
    ob.data.materials.clear()
    for m in mats:
        ob.data.materials.append(m)
    for p in ob.data.polygons:
        p.use_smooth = smooth
    return ob


def two_tone(ob, top_index=1, threshold=0.55):
    """Faces pointing up get the lighter material (stylized sun-kissed tops)."""
    for p in ob.data.polygons:
        if p.normal.z > threshold:
            p.material_index = top_index


def finish(name, parts):
    """Join parts into one mesh per prop under an empty root named PROP_*."""
    parts = [p for p in parts if p is not None]
    active(parts[0])
    for p in parts[1:]:
        p.select_set(True)
    bpy.ops.object.join()
    ob = bpy.context.active_object
    E.name_obj(ob, "SM_" + name[5:])
    root = bpy.data.objects.new(name, None)
    ROOTCOL.objects.link(root)
    ob.parent = root
    return root


# ----------------------------------------------------------------------------------------------
# Rocks (procedural-modeling: seeded icosphere + multi-scale noise, flattened base, chunky facets)
# ----------------------------------------------------------------------------------------------
def rock(name, seed, squash=0.72, moss=False, scale=1.0, sub=2, chunk=0.45):
    ob = prim("primitive_ico_sphere_add", [MT["rockSide"], MT["rockTop"], MT["moss"]], smooth=False, subdivisions=sub, radius=1.0)
    off = Vector((seed * 3.1, seed * 1.7, seed * 2.3))
    for v in ob.data.vertices:
        d = v.co.normalized()
        n = noise.fractal(d * 1.3 + off, 0.6, 2.2, 3)
        v.co = d * (1 + 0.32 * n)
        v.co.z *= squash
    dec = ob.modifiers.new("Dec", "DECIMATE")
    dec.ratio = chunk
    bake(ob)
    zmin = min(v.co.z for v in ob.data.vertices)
    for v in ob.data.vertices:
        v.co.z = max(v.co.z, zmin + 0.18) - (zmin + 0.18)
        v.co *= scale
    ob.data.update()
    two_tone(ob, 1, 0.6)
    if moss:
        for p in ob.data.polygons:
            if p.normal.z > 0.82 and noise.noise(p.center * 2.0 + off) > -0.05:
                p.material_index = 2
    return finish(name, [ob])


rock("PROP_Rock_A", 1, moss=True)
rock("PROP_Rock_B", 2, squash=0.95)
rock("PROP_Rock_C", 3, squash=0.6, moss=True)
rock("PROP_Boulder", 4, squash=0.8, scale=0.5, sub=2, chunk=0.4)


# ----------------------------------------------------------------------------------------------
# Trees (vegetation-artist + stylized-style: puff canopies from metaballs, curved trunks with branches)
# ----------------------------------------------------------------------------------------------
def trunk_branch(name, base, top, r0, r1, bend=(0.0, 0.0), segs=6):
    path, radii = [], []
    for i in range(segs + 1):
        t = i / segs
        p = Vector(base).lerp(Vector(top), t)
        p.x += bend[0] * math.sin(math.pi * t)
        p.y += bend[1] * math.sin(math.pi * t)
        path.append(p)
        radii.append(r0 + (r1 - r0) * t)
    return sweep(name, path, radii, [MT["bark"]], profile=9)


def round_tree(name, seed, height=2.4, puffs=7):
    import random
    rnd = random.Random(seed)
    parts = [trunk_branch(name + "Trunk", (0, 0, -0.05), (0.05, 0.02, height * 0.62), 0.17, 0.09, bend=(0.12, -0.05))]
    for k in range(3):
        a = k * 2.1 + rnd.random()
        parts.append(trunk_branch(name + f"Br{k}", (0.04, 0.0, height * 0.5), (0.55 * math.cos(a), 0.55 * math.sin(a), height * 0.78), 0.07, 0.03))
    balls = [(0, 0, height * 0.9, 0.85)]
    for k in range(puffs):
        a = k / puffs * 2 * math.pi + rnd.random() * 0.4
        rr = 0.55 + rnd.random() * 0.25
        balls.append((rr * math.cos(a), rr * math.sin(a), height * (0.78 + rnd.random() * 0.22), 0.55 + rnd.random() * 0.2))
    balls.append((0.1, -0.05, height * 1.12, 0.6))
    can = metaball(name.replace("PROP_", "MB"), balls, [MT["leafB"], MT["leafA"], MT["leafC"]], resolution=0.16, decimate=0.5,
                   bumps=0.05, seed=seed)
    two_tone(can, 1, 0.35)
    for p in can.data.polygons:
        if p.normal.z > 0.8:
            p.material_index = 2
    fruit = []
    for k in range(7):
        a = rnd.random() * 2 * math.pi
        e = rnd.uniform(-0.2, 0.6)
        b = balls[1 + k % puffs]
        c = Vector(b[:3]) + Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) * b[3] * 0.92
        fruit.append(prim("primitive_ico_sphere_add", MT["fruit"], loc=tuple(c), subdivisions=1, radius=0.065))
    return finish(name, parts + [can] + fruit)


round_tree("PROP_Tree_Round", 11)
round_tree("PROP_Tree_Round_B", 23, height=2.1, puffs=6)


def acacia(name, seed=5):
    parts = [trunk_branch(name + "Trunk", (0, 0, -0.05), (0.1, 0, 1.25), 0.13, 0.08, bend=(0.15, 0.0))]
    parts.append(trunk_branch(name + "B1", (0.08, 0, 1.1), (-0.75, 0.15, 2.0), 0.07, 0.035, bend=(0.0, 0.1)))
    parts.append(trunk_branch(name + "B2", (0.1, 0, 1.15), (0.85, -0.2, 2.1), 0.07, 0.035, bend=(0.0, -0.1)))
    parts.append(trunk_branch(name + "B3", (0.1, 0, 1.2), (0.05, 0.6, 2.25), 0.06, 0.03))
    balls = []
    for (cx, cy, cz, w) in ((-0.8, 0.15, 2.05, 1.0), (0.85, -0.2, 2.15, 1.05), (0.05, 0.55, 2.3, 0.9), (0.0, 0.0, 2.25, 0.9)):
        for k in range(5):
            a = k / 5 * 2 * math.pi
            balls.append((cx + 0.45 * w * math.cos(a), cy + 0.45 * w * math.sin(a), cz + 0.05 * math.sin(3 * a), 0.42 * w))
    can = metaball(name.replace("PROP_", "MB"), balls, [MT["leafAcacia"], MT["leafC"]], resolution=0.13, threshold=0.7, decimate=0.5, bumps=0.03, seed=seed)
    for v in can.data.vertices:  # flatten into an umbrella
        v.co.z = 2.2 + (v.co.z - 2.2) * 0.45
    two_tone(can, 1, 0.6)
    return finish(name, parts + [can])


acacia("PROP_Tree_Acacia")


def cypress(name, seed=7):
    tr = trunk_branch(name + "Trunk", (0, 0, -0.05), (0, 0, 0.5), 0.09, 0.06)
    balls = [(0, 0, 0.55 + i * 0.32, 0.5 - i * 0.065) for i in range(7)]
    can = metaball(name.replace("PROP_", "MB"), balls, [MT["leafCypress"], MT["leafB"]], resolution=0.11, decimate=0.5, bumps=0.035, seed=seed)
    two_tone(can, 1, 0.55)
    return finish(name, [tr, can])


cypress("PROP_Tree_Cypress")


# ----------------------------------------------------------------------------------------------
# Desert plants (ribbed saguaro, agave rosette, prickly pear pads), bushes
# ----------------------------------------------------------------------------------------------
def saguaro(name):
    rib = lambda i, k: 1 if k % 2 else 0
    trunk = sweep(name + "Trunk", [(0, 0, -0.05), (0, 0, 0.5), (0, 0, 1.0), (0, 0, 1.25), (0, 0, 1.36)], [0.17, 0.17, 0.16, 0.12, 0.04],
                  [MT["cactus"], MT["cactusRib"]], profile=16, star=0.14, seg_mat=rib)
    arms = []
    for s, h, ln in ((1, 0.55, 0.55), (-1, 0.75, 0.4)):
        path = [(0, 0, h), (s * 0.22, 0, h + 0.02), (s * 0.3, 0, h + 0.12), (s * 0.31, 0, h + 0.12 + ln * 0.6), (s * 0.31, 0, h + 0.12 + ln), (s * 0.31, 0, h + 0.17 + ln)]
        arms.append(sweep(name + f"Arm{s}", path, [0.1, 0.1, 0.1, 0.095, 0.075, 0.025], [MT["cactus"], MT["cactusRib"]], profile=12, star=0.14, seg_mat=rib))
    fl = [prim("primitive_ico_sphere_add", MT["flowerPink"], loc=(0.04 * math.cos(a), 0.04 * math.sin(a), 1.37), subdivisions=1, radius=0.035)
          for a in (0.3, 2.4, 4.4)]
    return finish(name, [trunk] + arms + fl)


saguaro("PROP_Saguaro")


def agave(name):
    import random
    rnd = random.Random(9)
    leaves = []
    for k in range(13):
        a = k / 13 * 2 * math.pi + rnd.random() * 0.2
        tilt = 0.35 + rnd.random() * 0.5
        ln = 0.42 + rnd.random() * 0.22
        path = []
        for i in range(6):
            t = i / 5
            reach = ln * t
            path.append((math.cos(a) * reach * (0.4 + tilt * 0.9), math.sin(a) * reach * (0.4 + tilt * 0.9), reach * (1.1 - tilt * 0.9) - 0.25 * t * t * tilt))
        leaves.append(sweep(name + f"L{k}", path, [0.06, 0.07, 0.065, 0.05, 0.03, 0.004], [MT["agave"], MT["agaveTip"]], profile=6, flat=0.35,
                            seg_mat=lambda i, kk: 1 if i >= 4 else 0))
    core = prim("primitive_cone_add", MT["agave"], loc=(0, 0, 0.12), vertices=8, radius1=0.08, radius2=0.0, depth=0.3)
    return finish(name, leaves + [core])


agave("PROP_Agave")


def prickly(name):
    pads = []
    spec = [((0, 0, 0.18), 0.0, 1.0), ((0.12, 0.0, 0.46), 0.5, 0.85), ((-0.1, 0.02, 0.44), -0.45, 0.8), ((0.2, -0.02, 0.68), 0.9, 0.7), ((-0.02, 0.0, 0.7), 0.1, 0.7)]
    for i, (c, rz, s) in enumerate(spec):
        pads.append(prim("primitive_uv_sphere_add", MT["pear"], loc=c, rot=(0, rz, 0.3 * i), scale=(0.16 * s, 0.05 * s, 0.2 * s), segments=16, ring_count=10))
    fruit = [prim("primitive_uv_sphere_add", MT["pearFruit"], loc=(x, 0.0, z), scale=(0.04, 0.04, 0.05), segments=10, ring_count=6)
             for (x, z) in ((0.27, 0.84), (0.14, 0.9), (-0.06, 0.88), (-0.2, 0.6))]
    return finish(name, pads + fruit)


prickly("PROP_PricklyPear")


def bush(name, seed, n=6, size=0.42):
    import random
    rnd = random.Random(seed)
    balls = [(rnd.uniform(-1, 1) * size * 0.7, rnd.uniform(-1, 1) * size * 0.7, size * (0.45 + rnd.random() * 0.35), size * (0.55 + rnd.random() * 0.3)) for _ in range(n)]
    ob = metaball(name.replace("PROP_", "MB"), balls, [MT["leafB"], MT["leafA"], MT["leafC"]], resolution=0.07, decimate=0.5, bumps=0.025, seed=seed)
    zmin = min(v.co.z for v in ob.data.vertices)
    for v in ob.data.vertices:
        v.co.z -= zmin + 0.02
    two_tone(ob, 1, 0.3)
    for p in ob.data.polygons:
        if p.normal.z > 0.8:
            p.material_index = 2
    return finish(name, [ob])


bush("PROP_Bush_A", 31)
bush("PROP_Bush_B", 47, n=5, size=0.34)


# ----------------------------------------------------------------------------------------------
# Camp: striped A-frame tent with sag and an open flap, crate, barrel
# ----------------------------------------------------------------------------------------------
def tent(name):
    parts = []
    W, D, H = 2.1, 2.3, 1.55
    for side in (-1, 1):  # two sagging, striped roof panels
        bm = bmesh.new()
        nu, nv = 10, 8
        g = []
        for j in range(nv + 1):
            row = []
            for i in range(nu + 1):
                u, v = i / nu, j / nv
                x = side * (W / 2) * (1 - v)
                z = H * v
                y = (u - 0.5) * D
                sag = 0.06 * math.sin(math.pi * u) * math.sin(math.pi * v)
                row.append(bm.verts.new((x - side * sag, y, z - sag * 0.3)))
            g.append(row)
        for j in range(nv):
            for i in range(nu):
                f = bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]) if side > 0 else (g[j][i], g[j + 1][i], g[j + 1][i + 1], g[j][i + 1]))
                f.material_index = 1 if (i // 2) % 2 else 0
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = from_bm(name + f"Panel{side}", bm, [MT["tentA"], MT["tentB"]])
        s = ob.modifiers.new("Sol", "SOLIDIFY")
        s.thickness = 0.02
        parts.append(bake(ob))
    # back wall + front flaps folded open
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in ((-W / 2, D / 2, 0), (W / 2, D / 2, 0), (0, D / 2, H))]
    bm.faces.new(vs)
    parts.append(bake(from_bm(name + "Back", bm, [MT["tentB"]], smooth=False)))
    for s in (-1, 1):
        bm = bmesh.new()
        vs = [bm.verts.new(p) for p in ((0, -D / 2, H), (s * W / 2, -D / 2, 0), (s * (W / 2 + 0.35), -D / 2 - 0.45, 0.05))]
        bm.faces.new(vs)
        fl = from_bm(name + f"Flap{s}", bm, [MT["tentC"]], smooth=False)
        so = fl.modifiers.new("Sol", "SOLIDIFY")
        so.thickness = 0.02
        parts.append(bake(fl))
    parts.append(cyl(MT["woodDark"], (0, 0, H + 0.02), 0.03, D + 0.4, rot=(math.pi / 2, 0, 0), verts=8))
    for y in (-D / 2 - 0.1, D / 2 + 0.1):
        parts.append(cyl(MT["woodDark"], (0, y, H / 2 + 0.1), 0.03, H + 0.25, verts=8))
    parts.append(prim("primitive_cone_add", MT["tentC"], loc=(0, -D / 2 - 0.1, H + 0.38), rot=(0, math.pi / 2, 0), vertices=3, radius1=0.12, radius2=0.0, depth=0.42))
    for sx in (-1, 1):
        for y in (-0.7, 0.7):
            a = Vector((sx * 0.25, y, H * 0.85))
            b = Vector((sx * (W / 2 + 0.55), y, 0.0))
            parts.append(sweep(name + f"Rope{sx}{y}", [a, a.lerp(b, 0.5) - Vector((0, 0, 0.05)), b], [0.012] * 3, [MT["rope"]], profile=5))
            parts.append(cyl(MT["woodDark"], tuple(b), 0.025, 0.16, verts=6))
    return finish(name, parts)


tent("PROP_Tent")


def crate(name, s=0.62):
    parts = []
    t = 0.045
    for axis in range(3):  # frame edges
        for a in (-1, 1):
            for b in (-1, 1):
                p = [0, 0, 0]
                size = [t, t, t]
                size[axis] = s
                p[(axis + 1) % 3] = a * (s - t) / 2
                p[(axis + 2) % 3] = b * (s - t) / 2
                p[2] += s / 2
                parts.append(box([MT["woodDark"]], tuple(p), tuple(size), bevel=(0.006, 1)))
    for face in range(5):  # planks on 4 sides + top
        for k in range(3):
            off = (k - 1) * (s - 2 * t) / 3
            w = (s - 2 * t) / 3 - 0.012
            if face < 4:
                ang = face * math.pi / 2
                n = Vector((math.cos(ang), math.sin(ang), 0))
                tv = Vector((-math.sin(ang), math.cos(ang), 0))
                c = n * (s / 2 - t * 0.35) + Vector((0, 0, s / 2 + off))
                parts.append(box([MT["wood"] if k % 2 else MT["woodLight"]], tuple(c), (abs(tv.x) * (s - 2 * t) + abs(n.x) * 0.02 + 0.001,
                                  abs(tv.y) * (s - 2 * t) + abs(n.y) * 0.02 + 0.001, w), bevel=(0.004, 1)))
            else:
                parts.append(box([MT["woodLight"] if k % 2 else MT["wood"]], (off, 0, s - t * 0.35), (w, s - 2 * t, 0.02), bevel=(0.004, 1)))
    for face in range(4):  # diagonal braces
        ang = face * math.pi / 2
        n = Vector((math.cos(ang), math.sin(ang), 0))
        c = n * (s / 2 - t * 0.1) + Vector((0, 0, s / 2))
        parts.append(box([MT["woodDark"]], tuple(c), (0.035 if abs(n.x) < 0.5 else 0.02, 0.035 if abs(n.y) < 0.5 else 0.02, s * 1.2),
                         rot=(math.pi / 4 * (1 if abs(n.x) > 0.5 else 0), math.pi / 4 * (1 if abs(n.y) > 0.5 else 0), 0), bevel=(0.004, 1)))
    return finish(name, parts)


crate("PROP_Crate")


def barrel(name, h=0.72, r=0.27, staves=16):
    bm = bmesh.new()
    rows = 8
    rings = []
    for j in range(rows + 1):
        z = h * j / rows
        bulge = r * (0.88 + 0.12 * math.sin(math.pi * j / rows))
        rings.append([bm.verts.new((bulge * math.cos(2 * math.pi * i / (staves * 2)), bulge * math.sin(2 * math.pi * i / (staves * 2)), z)) for i in range(staves * 2)])
    for j in range(rows):
        for i in range(staves * 2):
            f = bm.faces.new((rings[j][i], rings[j][(i + 1) % (staves * 2)], rings[j + 1][(i + 1) % (staves * 2)], rings[j + 1][i]))
            f.material_index = (i // 2) % 2
    lid = bm.faces.new(rings[-1])
    lid.material_index = 2
    bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = from_bm(name + "Body", bm, [MT["wood"], MT["woodLight"], MT["woodDark"]])
    parts = [ob]
    for hz in (0.12, 0.6):
        rr = r * (0.88 + 0.12 * math.sin(math.pi * hz / h)) + 0.008
        parts.append(prim("primitive_torus_add", MT["iron"], loc=(0, 0, hz), major_radius=rr, minor_radius=0.014, major_segments=32, minor_segments=6))
    return finish(name, parts)


barrel("PROP_Barrel")


# ----------------------------------------------------------------------------------------------
# Shrine pillar with brazier (fluted column, plinth, capital, bowl, gold ring)
# ----------------------------------------------------------------------------------------------
def shrine_pillar(name, height=1.25):
    parts = [box([MT["stoneDark"]], (0, 0, 0.06), (0.9, 0.9, 0.12), bevel=(0.02, 2)), box([MT["stone"]], (0, 0, 0.18), (0.78, 0.78, 0.12), bevel=(0.02, 2))]
    shaft = sweep(name + "Shaft", [(0, 0, 0.22), (0, 0, 0.24 + height * 0.5), (0, 0, 0.24 + height)], [0.31, 0.29, 0.28], [MT["stone"], MT["stoneAlt"]],
                  profile=24, star=0.07, seg_mat=lambda i, k: k % 2)
    parts.append(shaft)
    parts.append(prim("primitive_torus_add", MT["gold"], loc=(0, 0, 0.24 + height * 0.62), major_radius=0.3, minor_radius=0.025, major_segments=32, minor_segments=6))
    parts.append(box([MT["stone"]], (0, 0, 0.3 + height), (0.74, 0.74, 0.14), bevel=(0.025, 2)))
    bowl = prim("primitive_uv_sphere_add", MT["stoneDark"], loc=(0, 0, 0.42 + height), segments=20, ring_count=10, radius=0.36)
    bm = bmesh.new()
    bm.from_mesh(bowl.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 0.42 + height + 0.02], context="VERTS")
    bm.to_mesh(bowl.data)
    bm.free()
    so = bowl.modifiers.new("Sol", "SOLIDIFY")
    so.thickness = 0.04
    bowl.scale = (1, 1, 0.55)
    parts.append(bake(bowl))
    parts.append(prim("primitive_torus_add", MT["gold"], loc=(0, 0, 0.435 + height), major_radius=0.36, minor_radius=0.03, major_segments=32, minor_segments=6))
    parts.append(prim("primitive_uv_sphere_add", MT["woodDark"], loc=(0, 0, 0.38 + height), scale=(0.24, 0.24, 0.07), segments=12, ring_count=6))
    return finish(name, parts)


shrine_pillar("PROP_ShrinePillar")


# ----------------------------------------------------------------------------------------------
# Adobe houses (soft plaster forms, vigas, recessed door/windows with teal trim, ladder, pots, ristras)
# ----------------------------------------------------------------------------------------------
def adobe(name, w=2.3, h=1.7, d=1.9, storey2=True):
    parts = [box([MT["plaster"], MT["plasterLight"]], (0, 0, h / 2), (w, d, h), bevel=(0.12, 3), smooth=True)]
    parts.append(box([MT["plasterLight"]], (0, 0, h + 0.02), (w + 0.06, d + 0.06, 0.16), bevel=(0.05, 2), smooth=True))
    for i in range(5):
        parts.append(cyl(MT["bark"], (-w / 2 + 0.25 + i * (w - 0.5) / 4, -d / 2 - 0.12, h - 0.22), 0.05, 0.42, rot=(math.pi / 2, 0, 0), verts=8))
    dx = w * 0.15
    parts.append(box([MT["doorDark"]], (dx, -d / 2 - 0.005, 0.45), (0.52, 0.06, 0.9), bevel=(0.01, 1)))
    for k in range(3):
        parts.append(box([MT["woodDark"]], (dx - 0.16 + k * 0.16, -d / 2 - 0.03, 0.43), (0.13, 0.02, 0.82), bevel=(0.005, 1)))
    parts.append(box([MT["teal"]], (dx, -d / 2 - 0.04, 0.93), (0.66, 0.09, 0.08), bevel=(0.01, 1)))
    for s in (-1, 1):
        parts.append(box([MT["teal"]], (dx + s * 0.3, -d / 2 - 0.04, 0.46), (0.07, 0.09, 0.92), bevel=(0.01, 1)))
    for (wx, wy, wz, ry) in ((-w * 0.28, -d / 2 - 0.01, h * 0.58, 0), (w / 2 + 0.01, 0, h * 0.58, math.pi / 2)):
        parts.append(box([MT["doorDark"]], (wx, wy, wz), (0.36, 0.05, 0.36), rot=(0, 0, ry), bevel=(0.01, 1)))
        parts.append(box([MT["teal"]], (wx + (0.03 if ry else 0), wy - (0 if ry else 0.03), wz - 0.21), (0.46, 0.08, 0.06), rot=(0, 0, ry), bevel=(0.01, 1)))
        parts.append(box([MT["teal"]], (wx + (0.03 if ry else 0), wy - (0 if ry else 0.03), wz), (0.04, 0.07, 0.36), rot=(0, 0, ry), bevel=(0.005, 1)))
    lx = -w / 2 - 0.28
    for s in (-1, 1):
        parts.append(cyl(MT["wood"], (lx, s * 0.22, (h + 0.7) / 2 - 0.05), 0.03, h + 0.7, rot=(0, -0.18, 0), verts=6))
    for i in range(6):
        parts.append(cyl(MT["wood"], (lx + 0.03 + i * 0.065, 0, 0.25 + i * 0.33), 0.02, 0.48, rot=(math.pi / 2, 0, 0), verts=6))
    pot = lambda c, sc: prim("primitive_uv_sphere_add", MT["clay"], loc=c, scale=(0.2 * sc, 0.2 * sc, 0.22 * sc), segments=14, ring_count=8)
    parts += [pot((w * 0.45, -d / 2 - 0.32, 0.2), 1.0), pot((w * 0.45 + 0.34, -d / 2 - 0.24, 0.15), 0.72)]
    for vx in (-w / 2 + 0.25, w / 2 - 0.25):
        for k in range(6):
            parts.append(prim("primitive_cone_add", MT["chili"], loc=(vx + math.sin(k * 2.1) * 0.03, -d / 2 - 0.3, h - 0.4 - k * 0.1), rot=(math.pi, 0, 0),
                              vertices=6, radius1=0.045, radius2=0.0, depth=0.13))
    if storey2:
        w2, h2, d2 = w * 0.62, h * 0.8, d * 0.6
        parts.append(box([MT["plasterLight"]], (-w * 0.12, d * 0.15, h + 0.1 + h2 / 2), (w2, d2, h2), bevel=(0.1, 3), smooth=True))
        parts.append(box([MT["plaster"]], (-w * 0.12, d * 0.15, h + 0.1 + h2 + 0.02), (w2 + 0.06, d2 + 0.06, 0.14), bevel=(0.04, 2), smooth=True))
        parts.append(box([MT["doorDark"]], (-w * 0.12, d * 0.15 - d2 / 2 - 0.01, h + 0.1 + h2 * 0.55), (0.3, 0.05, 0.3), bevel=(0.01, 1)))
        for i in range(3):
            parts.append(cyl(MT["bark"], (-w * 0.12 - w2 / 2 + 0.2 + i * (w2 - 0.4) / 2, d * 0.15 - d2 / 2 - 0.1, h + 0.1 + h2 - 0.18), 0.045, 0.36,
                             rot=(math.pi / 2, 0, 0), verts=8))
    else:
        bm = bmesh.new()
        nu = 8
        g = [[bm.verts.new((dx - 0.65 + 1.3 * i / nu, -d / 2 - 0.05 - 0.9 * j, 1.32 - 0.25 * j)) for i in range(nu + 1)] for j in (0, 1)]
        for i in range(nu):
            f = bm.faces.new((g[0][i], g[0][i + 1], g[1][i + 1], g[1][i]))
            f.material_index = i % 2
        aw = from_bm(name + "Awning", bm, [MT["awningA"], MT["tentB"]], smooth=False)
        so = aw.modifiers.new("Sol", "SOLIDIFY")
        so.thickness = 0.02
        parts.append(bake(aw))
        for s in (-1, 1):
            parts.append(cyl(MT["wood"], (dx + s * 0.6, -d / 2 - 0.9, 0.53), 0.03, 1.1, verts=6))
    return finish(name, parts)


adobe("PROP_Adobe_A", storey2=True)
adobe("PROP_Adobe_B", w=1.8, h=1.45, d=1.6, storey2=False)


# ----------------------------------------------------------------------------------------------
# Watchtower, sailboat, buoy
# ----------------------------------------------------------------------------------------------
def watchtower(name, h=3.0):
    parts = []
    s2 = 0.75
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        parts.append(cyl(MT["bark"], (sx * s2 * 1.05, sy * s2 * 1.05, h / 2), 0.08, h, rot=(sy * 0.04, -sx * 0.04, 0), verts=8, r2=0.065))
    for sy in (-1, 1):
        parts.append(box([MT["wood"]], (0, sy * s2, h * 0.45), (0.06, 0.06, 2.3), rot=(0, 0.6, 0)))
        parts.append(box([MT["wood"]], (0, sy * s2, h * 0.45), (0.06, 0.06, 2.3), rot=(0, -0.6, 0)))
    for k in range(7):
        parts.append(box([MT["woodLight"] if k % 2 else MT["wood"]], (-0.9 + k * 0.3, 0, h), (0.28, 2.0, 0.08), bevel=(0.006, 1)))
    for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        parts.append(cyl(MT["wood"], (sx * 0.92, sy * 0.92, h + 0.7), 0.04, 1.4, verts=6))
    for (rx, ry, rr) in ((0, -0.95, 0), (0, 0.95, 0), (-0.95, 0, math.pi / 2), (0.95, 0, math.pi / 2)):
        parts.append(box([MT["wood"]], (rx, ry, h + 0.55), (1.9, 0.06, 0.06), rot=(0, 0, rr)))
    roof = prim("primitive_cone_add", [MT["awningA"], MT["tentB"]], loc=(0, 0, h + 1.9), rot=(0, 0, math.pi / 4), smooth=False, vertices=8, radius1=1.6,
                radius2=0.05, depth=1.0)
    for i, p in enumerate(roof.data.polygons):
        p.material_index = i % 2
    parts.append(roof)
    parts.append(cyl(MT["woodDark"], (0, 0, h + 2.75), 0.025, 0.9, verts=6))
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in ((0.02, 0, h + 3.18), (0.62, 0, h + 3.05), (0.02, 0, h + 2.88))]
    bm.faces.new(vs)
    parts.append(bake(from_bm(name + "Flag", bm, [MT["teal"]], smooth=False)))
    return finish(name, parts)


watchtower("PROP_Watchtower")


def sailboat(name):
    bm = bmesh.new()
    L, B, Hh = 3.8, 1.5, 0.62
    stations = 12
    prof = 8
    rings = []
    for i in range(stations + 1):
        u = i / stations
        y = (u - 0.5) * L
        width = B / 2 * math.sin(math.pi * min(1.0, u * 1.15)) ** 0.7 + 0.01
        ring = []
        for k in range(prof + 1):
            a = math.pi * k / prof
            x = -math.cos(a) * width
            z = Hh - math.sin(a) * Hh * (0.9 + 0.1 * math.sin(math.pi * u)) + 0.18 * (u - 0.4) ** 2 * 3
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for i in range(stations):
        for k in range(prof):
            f = bm.faces.new((rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]))
            zc = (rings[i][k].co.z + rings[i + 1][k + 1].co.z) / 2
            f.material_index = 2 if zc < 0.22 else (1 if 0.42 < zc < 0.5 else 0)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    hull = from_bm(name + "Hull", bm, [MT["hullWhite"], MT["hullBlue"], MT["hullRed"]])
    so = hull.modifiers.new("Sol", "SOLIDIFY")
    so.thickness = 0.04
    parts = [bake(hull)]
    for k in range(5):
        parts.append(box([MT["wood"] if k % 2 else MT["woodLight"]], (-0.5 + k * 0.25, 0.1, Hh - 0.03), (0.23, L * 0.7, 0.04), bevel=(0.004, 1)))
    parts.append(box([MT["woodDark"]], (0, -0.9, Hh + 0.15), (0.7, 0.9, 0.35), bevel=(0.03, 2)))
    parts.append(cyl(MT["woodDark"], (0, 0.4, Hh + 1.85), 0.05, 3.7, verts=10, r2=0.035))
    parts.append(cyl(MT["woodDark"], (0, -0.45, Hh + 0.45), 0.035, 1.75, rot=(math.pi / 2, 0, 0), verts=8))
    bm = bmesh.new()
    nu, nv = 6, 8
    g = []
    for j in range(nv + 1):
        row = []
        for i in range(nu + 1):
            u, v = i / nu, j / nv
            yy = 0.38 - u * (1 - v) * 1.75
            zz = Hh + 0.45 + v * 3.2
            belly = 0.22 * math.sin(math.pi * u) * math.sin(math.pi * min(1, v * 1.1)) * (1 - v * 0.6)
            row.append(bm.verts.new((belly, yy, zz)))
        g.append(row)
    for j in range(nv):
        for i in range(nu):
            f = bm.faces.new((g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]))
            f.material_index = 1 if j == 1 else 0
    sail = from_bm(name + "Sail", bm, [MT["sail"], MT["sailStripe"]])
    so = sail.modifiers.new("Sol", "SOLIDIFY")
    so.thickness = 0.015
    parts.append(bake(sail))
    parts.append(prim("primitive_torus_add", MT["tentB"], loc=(0.78, 0.6, 0.42), rot=(0, math.pi / 2, 0), major_radius=0.24, minor_radius=0.05, major_segments=20, minor_segments=8))
    return finish(name, parts)


sailboat("PROP_Sailboat")


def buoy(name):
    ob = prim("primitive_uv_sphere_add", [MT["buoyRed"], MT["hullWhite"]], loc=(0, 0, 0.12), segments=20, ring_count=12, radius=0.34)
    for p in ob.data.polygons:
        p.material_index = int((p.center.z + 0.3) / 0.15) % 2
    parts = [ob, cyl(MT["iron"], (0, 0, 0.6), 0.05, 0.5, verts=8, r2=0.035)]
    for k in range(4):
        a = k * math.pi / 2
        parts.append(cyl(MT["iron"], (0.09 * math.cos(a), 0.09 * math.sin(a), 0.62), 0.012, 0.42, rot=(0.25 * math.sin(a), -0.25 * math.cos(a), 0), verts=5))
    parts.append(prim("primitive_uv_sphere_add", MT["lamp"], loc=(0, 0, 0.9), segments=10, ring_count=6, radius=0.07))
    return finish(name, parts)


buoy("PROP_Buoy")

# ----------------------------------------------------------------------------------------------
# Validation per prop, export, QA sheet
# ----------------------------------------------------------------------------------------------
roots = sorted([o for o in bpy.data.objects if o.name.startswith("PROP_")], key=lambda o: o.name)
report = {"props": {}, "status": "PASS", "issues": []}
for r in roots:
    meshes = [c for c in r.children if c.type == "MESH"]
    rep = E.validate(meshes, BUDGETS.get(r.name, 5000))
    report["props"][r.name] = {"tris": rep["tris"], "budget": rep["budget_tris"], "materials": len(rep["materials"]), "status": rep["status"], "issues": rep["issues"]}
    if rep["status"] != "PASS":
        report["status"] = "FAIL"
        report["issues"] += [f"{r.name}: {i}" for i in rep["issues"]]
report["total_tris"] = sum(p["tris"] for p in report["props"].values())
print(json.dumps({k: v for k, v in report.items() if k != "props"}, indent=1))
for n, p in report["props"].items():
    print(f"  {n:22s} {p['tris']:6d} / {p['budget']:6d}  {p['status']}")
with open(os.path.join(OUT, "props_kit_validation.json"), "w") as f:
    json.dump(report, f, indent=1)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                          export_cameras=False, export_lights=False, export_animations=False)
print("exported", GLB, os.path.getsize(GLB), "bytes")

# Contact sheet: lay the props out in a grid and render once (Workbench, material colours).
cols = 6
for i, r in enumerate(roots):
    r.location = ((i % cols) * 4.2, -(i // cols) * 4.6, 0)
cam, tgt = E.look_camera("CAM_Props_Sheet", (10.5, -24.0, 15.0), (10.5, -6.8, 0.8), lens=36)
E.world_color("#EAE4FF", 1.0)
E.render_still(os.path.join(OUT, "props_kit_sheet.png"), "BLENDER_WORKBENCH", res=(1600, 1000))
print("done")
