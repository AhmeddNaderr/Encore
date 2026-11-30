"""SK_Ollo: the hero, rebuilt in Blender (replaces the primitive three.js hero in demo/hero.js).

Skills: blender-director (brief, gate) -> character-artist (proportion blockout, separate clothing meshes,
facial features) -> chibi-style / anime-style / stylized-style (2.9-head proportions, texture eyes, shape
language) -> materials -> rigging (UE-style bone names, auto + manual weights, rigid accessories) ->
animation (idle / run 20f / jump / fall / cheer clips, NLA) -> asset-optimization -> export-pipeline -> qa-review.

Run:  starter-kit/blender/run.sh starter-kit/blender/assets/ollo.py [--no-eevee]
Out:  starter-kit/demo/assets/ollo.glb  +  starter-kit/blender/out/ollo_*.png / ollo_validation.json
Axes: Blender Z-up, character faces -Y (glTF export -> three.js faces +Z), feet at z = 0, ~1.6 m tall.
"""
import json
import math
import os
import sys

import bpy  # must be imported before bmesh / mathutils with Blender-as-a-module
import bmesh
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import encore_bpy as E  # noqa: E402
import ollo_textures as TX  # noqa: E402

KIT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(KIT, "blender", "out")
TEX_DIR = os.path.join(OUT, "ollo_tex")
GLB = os.path.join(KIT, "demo", "assets", "ollo.glb")
os.makedirs(OUT, exist_ok=True)

BRIEF = """## Production Brief: SK_Ollo (hero character)
**Type:** character (player hero)   **Target:** three.js kit (glTF skinned mesh + clips), UE-ready naming
**Style:** stylized game hero (~5.5 heads, owner: "no big heads, like the reference"), simple bean eyes + mouth atlases, ink + 3-band toon
**Poly Budget:** 15-40k tris (hero for the kit's chase camera)   **Texture Budget:** 2k eyes, 1k mouth, 1k poncho
**Export:** GLB, +Y up, skins, 5 animation clips   **Pivot:** between the feet, floor   **Animation:** rigged
### Active Skills
1. blender-director: brief, gate      2. character-artist: blockout, clothing as separate meshes, face
3. stylized-style + cartoon-style: readable silhouette at chase-camera distance, simple face, round = friendly
4. materials: MAT_Ollo_* palette      5. rigging: UE-style names, auto weights (body) + manual (cloth)
6. animation: AN_Ollo_Idle/Run/Jump/Fall/Cheer   7. asset-optimization -> export-pipeline -> qa-review
"""

# ----------------------------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------------------------
def smooth(x):
    x = max(0.0, min(1.0, x))
    return x * x * (3 - 2 * x)


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def active(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    return obj


def apply_mods(obj):
    active(obj)
    for m in list(obj.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)


def new_obj(name, me, col):
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    return ob


def add_prim(op, name, col, mats, smooth_shade=True, **kw):
    getattr(bpy.ops.mesh, op)(**kw)
    ob = bpy.context.active_object
    E.name_obj(ob, name)
    E.link(ob, col)
    for m in (mats if isinstance(mats, (list, tuple)) else [mats]):
        ob.data.materials.append(m)
    if smooth_shade:
        for p in ob.data.polygons:
            p.use_smooth = True
    return ob


def subsurf(obj, levels=1):
    m = obj.modifiers.new("Subsurf", "SUBSURF")
    m.levels = m.render_levels = levels
    return m


def tex_material(name, path, color_hint, roughness=0.8, alpha_clip=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    img = bpy.data.images.load(path)
    img.pack()
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha_clip:
        rnd = nt.nodes.new("ShaderNodeMath")
        rnd.operation = "ROUND"
        nt.links.new(tex.outputs["Alpha"], rnd.inputs[0])
        nt.links.new(rnd.outputs[0], bsdf.inputs["Alpha"])
    mat.diffuse_color = E.hex_rgba(color_hint)
    mat["encore_color"] = color_hint
    return mat


def tapered_tube(name, pts, radii, col, mat, res=4, bevel=1.0):
    """Bezier tube through pts with per-point radius (hair locks, cords). Returns a mesh object."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = bevel
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    cu.resolution_u = 10
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p, r in zip(sp.bezier_points, pts, radii):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
        bp.radius = r
    ob = new_obj(name, cu, col)
    ob.data.materials.append(mat)
    active(ob)
    bpy.ops.object.convert(target="MESH")
    ob = bpy.context.active_object
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def join(objs, name):
    active(objs[0])
    for o in objs[1:]:
        o.select_set(True)
    bpy.ops.object.join()
    ob = bpy.context.active_object
    return E.name_obj(ob, name)


# ----------------------------------------------------------------------------------------------
# Scene, palette, textures
# ----------------------------------------------------------------------------------------------
E.reset()
sc = bpy.context.scene
sc.render.fps = 30
root = E.collection("COL_Char_Ollo")
geo = E.collection("COL_Geo_Ollo", root)
rigc = E.collection("COL_Rig_Ollo", root)
cams = E.collection("COL_Cameras", root)
lights = E.collection("COL_Lights", root)
tex = TX.build_all(TEX_DIR)

C = dict(skin="#FFE0C4", hair="#B5562F", tunic="#FFF1D6", sleeve="#2FA89A", legging="#3B3566", poncho="#6C5CE7",
         ponchoDark="#5546CF", trim="#FFF1D6", scarfA="#FFC93C", scarfB="#FF6F61", leather="#9A6234",
         leatherDark="#6E4224", gold="#FFD45E", iron="#4B4560", boot="#8E5A36", sole="#4A3326", cream="#FFF1D6")
M = {k: E.pbr_material(f"MAT_Ollo_{k[0].upper() + k[1:]}", v, roughness=0.75) for k, v in C.items()}
M["gold"] = E.pbr_material("MAT_Ollo_Gold", C["gold"], metallic=1.0, roughness=0.3)
M["iron"] = E.pbr_material("MAT_Ollo_Iron", C["iron"], metallic=0.6, roughness=0.45)
M["sunstone"] = E.pbr_material("MAT_Ollo_Sunstone", "#FF9A1F", roughness=0.15, emission="#FF6A00", emission_strength=0.6)
M["lamp"] = E.pbr_material("MAT_Ollo_LampCore", "#FFE2A0", roughness=0.3, emission="#FFB347", emission_strength=2.0)
M["ponchoTex"] = tex_material("MAT_Ollo_PonchoWeave", tex["poncho"], C["poncho"])
M["bedroll"] = tex_material("MAT_Ollo_Bedroll", tex["bedroll"], C["sleeve"])
M["eyes"] = tex_material("MAT_Ollo_Eyes", tex["eyes"], C["skin"], roughness=0.9, alpha_clip=True)
M["mouth"] = tex_material("MAT_Ollo_Mouth", tex["mouth"], C["skin"], roughness=0.9, alpha_clip=True)

# ----------------------------------------------------------------------------------------------
# Head: sculpted sphere (cheeks, chin, cranium), smooth
# ----------------------------------------------------------------------------------------------
# Proportions: ~5.5 heads (the owner rejected the big chibi head). K rescales head details authored at R = 0.29.
HEAD_R = 0.152
HEAD = Vector((0.0, 0.0, 1.462))
K = HEAD_R / 0.29


def shape_head(obj):
    for v in obj.data.vertices:
        p = v.co.copy()
        d = p.normalized()
        p.z *= 1.04
        cheek = smooth((0.15 - d.z) / 0.5) * smooth((-d.y - 0.05) / 0.6)
        p.x *= 1 + 0.075 * cheek
        p.y *= 1 + 0.03 * cheek
        chin = clamp((-d.z - 0.52) / 0.48)
        p.x *= 1 - 0.3 * chin ** 1.2
        p.y *= 1 - 0.2 * chin
        p.z -= 0.09 * HEAD_R * chin
        back = smooth((d.y - 0.15) / 0.6) * smooth((d.z + 0.35) / 0.8)
        p.y *= 1 + 0.075 * back
        front = clamp((-d.y - 0.78) / 0.22)
        p.y *= 1 - 0.045 * front
        v.co = p


head = add_prim("primitive_uv_sphere_add", "SM_Ollo_Head", geo, M["skin"], segments=32, ring_count=18, radius=HEAD_R, location=HEAD)
shape_head(head)
subsurf(head, 1)
apply_mods(head)
active(head)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)  # mesh coords == world coords

dg = bpy.context.evaluated_depsgraph_get()
head_bvh = BVHTree.FromObject(head, dg)


def head_point(az, el, lift=0.0):
    """Point on the head surface. az: 0 = front (-Y), +pi/2 = character's left (+X). el: elevation (rad)."""
    d = Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)))
    hit = head_bvh.ray_cast(HEAD + d * 0.6, -d)
    p = hit[0] if hit[0] is not None else HEAD + d * HEAD_R
    return p + d * lift


# Face decals: duplicate the front faces, push out 3.5 mm, planar UVs onto atlas cell 0.
def face_decal(name, xr, zr, mat, cols=4, rows=2, push=0.0025):
    bm = bmesh.new()
    bm.from_mesh(head.data)
    keep = []
    for f in bm.faces:
        c = f.calc_center_median()
        m = 0.02 * K
        if c.y < -0.2 * HEAD_R and xr[0] - m < c.x < xr[1] + m and zr[0] - m < c.z < zr[1] + m:
            keep.append(f)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in keep], context="FACES")
    for v in bm.verts:
        v.co += v.normal * push
    for layer in list(bm.loops.layers.uv):  # drop the head sphere's UVs: the exporter would use them
        bm.loops.layers.uv.remove(layer)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for l in f.loops:
            u = (l.vert.co.x - xr[0]) / (xr[1] - xr[0])
            w = (l.vert.co.z - zr[0]) / (zr[1] - zr[0])
            l[uv].uv = (u / cols, 1 - 1 / rows + w / rows)  # cell 0 = top-left
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = new_obj(name, me, geo)
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


EYE_X, EYE_Z = (-0.8 * HEAD_R, 0.8 * HEAD_R), (HEAD.z - 0.42 * HEAD_R, HEAD.z + 0.36 * HEAD_R)   # must match ollo_textures cells
MOUTH_X, MOUTH_Z = (-0.3 * HEAD_R, 0.3 * HEAD_R), (HEAD.z - 0.74 * HEAD_R, HEAD.z - 0.44 * HEAD_R)
eyes = face_decal("SM_Ollo_Eyes", EYE_X, EYE_Z, M["eyes"])
mouth = face_decal("SM_Ollo_Mouth", MOUTH_X, MOUTH_Z, M["mouth"], push=0.0034)  # own layer: no coplanar overlap with the eyes

nose = add_prim("primitive_uv_sphere_add", "SM_Ollo_Nose", geo, M["skin"], segments=16, ring_count=10, radius=0.012,
                location=head_point(0, -0.3, -0.004))
nose.scale = (1.25, 0.85, 0.85)
ears = []
for s in (-1, 1):
    ear = add_prim("primitive_uv_sphere_add", f"SM_Ollo_Ear_{'L' if s > 0 else 'R'}", geo, M["skin"], segments=16, ring_count=10,
                   radius=0.05 * K, location=head_point(s * math.pi / 2 * 1.04, -0.06, -0.012 * K))
    ear.scale = (0.42, 0.75, 1.0)
    ear.rotation_euler = (0, s * 0.15, s * 0.2)
    ears.append(ear)

# ----------------------------------------------------------------------------------------------
# Hair: cap with an azimuth-dependent hairline + tapered locks (bangs, side, back, crown) + ahoge
# ----------------------------------------------------------------------------------------------
capsrc = add_prim("primitive_uv_sphere_add", "CapSrc", geo, M["hair"], segments=40, ring_count=22, radius=HEAD_R, location=HEAD)
shape_head(capsrc)
active(capsrc)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bm = bmesh.new()
bm.from_mesh(capsrc.data)
bpy.data.objects.remove(capsrc)
for v in bm.verts:
    v.co = HEAD + (v.co - HEAD) * 1.065
gone = []
for f in bm.faces:
    d = (f.calc_center_median() - HEAD).normalized()
    az = abs(math.atan2(d.x, -d.y)) / math.pi  # 0 front .. 1 back
    threshold = 0.64 - 1.2 * az ** 1.1
    if d.z < threshold:
        gone.append(f)
bmesh.ops.delete(bm, geom=gone, context="FACES")
me = bpy.data.meshes.new("SM_Ollo_HairCap")
bm.to_mesh(me)
bm.free()
cap = new_obj("SM_Ollo_HairCap", me, geo)
cap.data.materials.append(M["hair"])
for p in cap.data.polygons:
    p.use_smooth = True
sol = cap.modifiers.new("Solidify", "SOLIDIFY")
sol.thickness, sol.offset = 0.022 * K, 1.0
apply_mods(cap)


locks = []


def catmull(pts, n):
    out = []
    P = [pts[0]] + pts + [pts[-1]]
    segs = len(pts) - 1
    for k in range(n + 1):
        u = k / n * segs
        i = min(segs - 1, int(u))
        t = u - i
        p0, p1, p2, p3 = P[i], P[i + 1], P[i + 2], P[i + 3]
        out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                                + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t * t * t) for j in range(len(p1))))
    return out


LOCK_LAYER = [0]


def lock(name, path, widths, lifts, rows=8, thick=0.014):
    """Flat hair clump following the skull: path = [(az, el), ...] control points, widths/lifts per control point.
    Each lock sits on its own 0.7 mm layer so overlapping locks never share a surface (EL4CTEO qa_check z-fighting)."""
    layer = 0.0007 * (LOCK_LAYER[0] % 9)
    LOCK_LAYER[0] += 1
    ctrl = [(az, el, w * K, lf * K + layer) for (az, el), w, lf in zip(path, widths, lifts)]
    thick *= K
    samples = catmull([tuple(c) for c in ctrl], rows)
    bm_ = bmesh.new()
    cols = []
    pts = [head_point(az, el, lf) for az, el, w, lf in samples]
    for k, (az, el, w, lf) in enumerate(samples):
        p = pts[k]
        n = (p - HEAD).normalized()
        t = (pts[min(rows, k + 1)] - pts[max(0, k - 1)]).normalized()
        side = n.cross(t).normalized()
        w = max(0.002 * K, w)
        rd = 0.006 * K
        cols.append((bm_.verts.new(p - side * w / 2 - n * rd), bm_.verts.new(p + n * rd), bm_.verts.new(p + side * w / 2 - n * rd)))
    for k in range(rows):
        a, b = cols[k], cols[k + 1]
        bm_.faces.new((a[0], a[1], b[1], b[0]))
        bm_.faces.new((a[1], a[2], b[2], b[1]))
    me_ = bpy.data.meshes.new(name)
    bm_.to_mesh(me_)
    bm_.free()
    ob = new_obj(name, me_, geo)
    ob.data.materials.append(M["hair"])
    for p in ob.data.polygons:
        p.use_smooth = True
    so = ob.modifiers.new("Solidify", "SOLIDIFY")
    so.thickness, so.offset = thick, 0.0
    subsurf(ob, 1)
    apply_mods(ob)
    locks.append(ob)
    return ob


# bangs: five sweeping locks, centre longest, slight asymmetric swoop to the character's left
for i, az0 in enumerate([-0.78, -0.52, -0.26, 0.0, 0.26, 0.52, 0.78]):
    tip_el = 0.29 + 0.13 * (abs(az0) / 0.78) ** 1.4 + (0.04 if i % 2 else 0.0)
    lock(f"Lock_Bang_{i}", [(az0 * 0.8, 1.18), (az0 * 0.96 + 0.04, 0.78), (az0 * 1.03 + 0.1, tip_el)],
         [0.15, 0.14, 0.004], [0.028, 0.032, 0.01])
# side locks framing the face
for s in (-1, 1):
    lock(f"Lock_Side_{s}_0", [(s * 1.12, 0.75), (s * 1.28, 0.15), (s * 1.2, -0.45)], [0.14, 0.12, 0.005], [0.022, 0.024, 0.018])
    lock(f"Lock_Side_{s}_1", [(s * 1.55, 0.6), (s * 1.72, 0.0), (s * 1.64, -0.58)], [0.15, 0.12, 0.005], [0.022, 0.028, 0.032])
# back locks flaring out at the nape
for k, daz in enumerate([-0.95, -0.48, 0.0, 0.48, 0.95]):
    lock(f"Lock_Back_{k}", [(math.pi + daz, 0.45), (math.pi + daz * 1.05, -0.2), (math.pi + daz * 1.12, -0.78)],
         [0.15, 0.12, 0.004], [0.02, 0.034, 0.06])
# crown tufts for silhouette
for k, az in enumerate([-2.4, 2.4, math.pi]):
    lock(f"Lock_Crown_{k}", [(az, 1.05), (az * 1.02, 0.8), (az * 1.04, 0.6)], [0.13, 0.1, 0.004], [0.02, 0.04, 0.065])
hair = join([cap] + locks, "SM_Ollo_Hair")

top = head_point(0.0, 1.5, 0.0)  # crown point (bone reference only; no ahoge on the realistic-proportion hero)
clip_c = head_point(1.05, 0.62, 0.035 * K)
bpy.ops.mesh.primitive_cylinder_add(vertices=5, radius=0.036 * K, depth=0.012 * K, location=clip_c)
clip = bpy.context.active_object
E.name_obj(clip, "SM_Ollo_HairClip")
E.link(clip, geo)
clip.data.materials.append(M["gold"])
clip.rotation_euler = (math.pi / 2 - 0.62, 0, 1.05 + math.pi)
gem_c = add_prim("primitive_ico_sphere_add", "SM_Ollo_HairClipGem", geo, M["sunstone"], smooth_shade=False, subdivisions=1, radius=0.016 * K,
                 location=clip_c + (clip_c - HEAD).normalized() * 0.008 * K)

# ----------------------------------------------------------------------------------------------
# Body: skin-modifier skeleton -> smooth quad mesh (torso, arms, legs)
# ----------------------------------------------------------------------------------------------
J = {  # joints (x, y, z) and skin radii (rx, ry)
    "pelvis": ((0, 0, 0.9), (0.122, 0.09)), "spine": ((0, 0, 1.02), (0.11, 0.08)), "chest": ((0, 0, 1.14), (0.13, 0.092)),
    "neck0": ((0, 0, 1.26), (0.05, 0.046)), "neck1": ((0, 0, 1.37), (0.042, 0.04)),
}
for s, tag in ((1, "l"), (-1, "r")):
    J[f"shoulder_{tag}"] = ((s * 0.165, 0, 1.225), (0.055, 0.055))
    J[f"bicep_{tag}"] = ((s * 0.19, 0, 1.1), (0.05, 0.05))
    J[f"elbow_{tag}"] = ((s * 0.215, 0, 0.98), (0.042, 0.042))
    J[f"forearm_{tag}"] = ((s * 0.23, -0.004, 0.88), (0.044, 0.044))
    J[f"wrist_{tag}"] = ((s * 0.245, 0, 0.765), (0.034, 0.034))
    J[f"hip_{tag}"] = ((s * 0.088, 0, 0.86), (0.075, 0.075))
    J[f"thighm_{tag}"] = ((s * 0.092, 0, 0.68), (0.069, 0.069))
    J[f"knee_{tag}"] = ((s * 0.095, 0, 0.48), (0.054, 0.054))
    J[f"calfm_{tag}"] = ((s * 0.097, 0.012, 0.34), (0.059, 0.059))
    J[f"ankle_{tag}"] = ((s * 0.1, 0, 0.13), (0.043, 0.043))
names = list(J.keys())
edges = [("pelvis", "spine"), ("spine", "chest"), ("chest", "neck0"), ("neck0", "neck1")]
for tag in ("l", "r"):
    edges += [("chest", f"shoulder_{tag}"), (f"shoulder_{tag}", f"bicep_{tag}"), (f"bicep_{tag}", f"elbow_{tag}"),
              (f"elbow_{tag}", f"forearm_{tag}"), (f"forearm_{tag}", f"wrist_{tag}"),
              ("pelvis", f"hip_{tag}"), (f"hip_{tag}", f"thighm_{tag}"), (f"thighm_{tag}", f"knee_{tag}"),
              (f"knee_{tag}", f"calfm_{tag}"), (f"calfm_{tag}", f"ankle_{tag}")]
me = bpy.data.meshes.new("SM_Ollo_Body")
me.from_pydata([J[n][0] for n in names], [(names.index(a), names.index(b)) for a, b in edges], [])
body = new_obj("SM_Ollo_Body", me, geo)
body.modifiers.new("Skin", "SKIN")
for i, n in enumerate(names):
    body.data.skin_vertices[0].data[i].radius = J[n][1]
body.data.skin_vertices[0].data[names.index("pelvis")].use_root = True
subsurf(body, 2)
apply_mods(body)
for p in body.data.polygons:
    p.use_smooth = True
for m in (M["tunic"], M["sleeve"], M["legging"]):
    body.data.materials.append(m)
for p in body.data.polygons:
    c = p.center
    if c.z < 0.86 and abs(c.x) > 0.02:
        p.material_index = 2  # leggings
    elif abs(c.x) > 0.145 and c.z > 0.86:
        p.material_index = 1  # sleeves
    else:
        p.material_index = 0  # tunic

# Tunic skirt + belt
SKIRT_TOP, SKIRT_BOT = 1.02, 0.7
skirt = add_prim("primitive_cone_add", "SM_Ollo_TunicSkirt", geo, M["tunic"], vertices=48, radius1=0.205, radius2=0.128,
                 depth=SKIRT_TOP - SKIRT_BOT, location=(0, 0, (SKIRT_TOP + SKIRT_BOT) / 2), end_fill_type="NOTHING")
for v in skirt.data.vertices:  # gentle A-line flare + a slightly longer back hem
    if v.co.z < 0:
        v.co.y *= 0.86
        if v.co.y > 0:
            v.co.z -= 0.02 * (v.co.y / 0.18)
sol = skirt.modifiers.new("Solidify", "SOLIDIFY")
sol.thickness = 0.01
subsurf(skirt, 1)
belt = add_prim("primitive_torus_add", "SM_Ollo_Belt", geo, M["leather"], major_radius=0.122, minor_radius=0.016,
                major_segments=48, minor_segments=8, location=(0, 0, 0.99))
belt.scale = (1.0, 0.84, 1.6)
buckle = add_prim("primitive_cube_add", "SM_Ollo_BeltBuckle", geo, M["gold"], smooth_shade=False, size=1.0, location=(0, -0.108, 0.99))
buckle.scale = (0.05, 0.012, 0.042)

# Hands (mittens with thumbs) and cuffs
hands, cuffs = [], []
for s, tag in ((1, "l"), (-1, "r")):
    w = Vector(J[f"wrist_{tag}"][0])
    e = Vector(J[f"elbow_{tag}"][0])
    axis = (w - e).normalized()
    c = w + axis * 0.05
    palm = add_prim("primitive_uv_sphere_add", f"Palm_{tag}", geo, M["skin"], segments=20, ring_count=12, radius=0.043, location=c)
    palm.scale = (0.82, 0.68, 1.12)
    thumb = add_prim("primitive_uv_sphere_add", f"Thumb_{tag}", geo, M["skin"], segments=12, ring_count=8, radius=0.02,
                     location=c + Vector((-s * 0.028, -0.026, 0.012)))
    thumb.scale = (0.85, 0.85, 1.35)
    thumb.rotation_euler = (0.35, s * 0.25, 0)
    hand = join([palm, thumb], f"SM_Ollo_Hand_{tag.upper()}")
    hand.rotation_euler = (0, 0, 0)
    hands.append(hand)
    cuff = add_prim("primitive_torus_add", f"SM_Ollo_Cuff_{tag.upper()}", geo, M["cream"], major_radius=0.04, minor_radius=0.014,
                    major_segments=24, minor_segments=8, location=w + axis * 0.005)
    cuff.rotation_euler = axis.to_track_quat("Z", "Y").to_euler()
    cuffs.append(cuff)

# Boots: rounded shell, sole, folded cuff, strap + buckle
boots = []
for s, tag in ((1, "l"), (-1, "r")):
    ax, _, _ = J[f"ankle_{tag}"][0]
    shell = add_prim("primitive_cube_add", f"Boot_{tag}", geo, M["boot"], size=1.0, location=(ax, -0.025, 0.068))
    shell.scale = (0.115, 0.185, 0.128)
    bev = shell.modifiers.new("Bevel", "BEVEL")
    bev.width, bev.segments = 0.03, 3
    subsurf(shell, 1)
    apply_mods(shell)
    for v in shell.data.vertices:  # toe up, heel round
        if v.co.y < -0.06:
            v.co.z += 0.18 * (-v.co.y - 0.06) * max(0.0, v.co.z - 0.0)
    sole = add_prim("primitive_cube_add", f"Sole_{tag}", geo, M["sole"], size=1.0, location=(ax, -0.025, 0.012))
    sole.scale = (0.125, 0.196, 0.028)
    b2 = sole.modifiers.new("Bevel", "BEVEL")
    b2.width, b2.segments = 0.008, 2
    apply_mods(sole)
    bcuff = add_prim("primitive_torus_add", f"BootCuff_{tag}", geo, M["cream"], major_radius=0.054, minor_radius=0.02,
                     major_segments=28, minor_segments=8, location=(ax, -0.008, 0.135))
    strap = add_prim("primitive_torus_add", f"BootStrap_{tag}", geo, M["leatherDark"], major_radius=0.064, minor_radius=0.009,
                     major_segments=28, minor_segments=6, location=(ax, -0.03, 0.08))
    strap.scale = (1.0, 1.35, 1.0)
    strap.rotation_euler = (0.35, 0, 0)
    bbk = add_prim("primitive_cube_add", f"BootBuckle_{tag}", geo, M["gold"], smooth_shade=False, size=1.0, location=(ax + s * 0.062, -0.035, 0.082))
    bbk.scale = (0.008, 0.028, 0.022)
    boots.append(join([shell, sole, bcuff, strap, bbk], f"SM_Ollo_Boot_{tag.upper()}"))

# ----------------------------------------------------------------------------------------------
# Capelet poncho with woven bands, side slits for the arms, fringe; collar; hood down
# ----------------------------------------------------------------------------------------------
P_TOP, P_HEM = 1.305, 1.045


def poncho_r(t, th):
    return 0.072 + 0.2 * (1 - (1 - t) ** 4) + 0.012 * math.sin(6 * th) * t ** 3


def poncho_xyz(th, t, extra=0.0):
    r = poncho_r(t, th) + extra
    sy = 0.74 + 0.06 * math.cos(th)
    return Vector((r * math.sin(th), -r * math.cos(th) * sy, P_TOP - (P_TOP - P_HEM) * t - 0.012 * t * t))


N, R = 64, 12
bm = bmesh.new()
grid = [[bm.verts.new(poncho_xyz(2 * math.pi * i / N, j / R)) for i in range(N + 1)] for j in range(R + 1)]
uvl = bm.loops.layers.uv.new("UVMap")
slit = math.sin(math.radians(64))
for j in range(R):
    for i in range(N):
        th = 2 * math.pi * (i + 0.5) / N
        if j / R > 0.3 and abs(math.sin(th)) > slit:
            continue
        f = bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
        for l, (ii, jj) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
            l[uvl].uv = (ii / N, 1 - jj / R)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
me = bpy.data.meshes.new("SM_Ollo_Poncho")
bm.to_mesh(me)
bm.free()
poncho = new_obj("SM_Ollo_Poncho", me, geo)
poncho.data.materials.append(M["ponchoTex"])
for p in poncho.data.polygons:
    p.use_smooth = True
if sum(1 for p in poncho.data.polygons if (p.center.normalized().dot(p.normal)) < 0) > len(poncho.data.polygons) / 2:
    active(poncho)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.flip_normals()
    bpy.ops.object.mode_set(mode="OBJECT")
sol = poncho.modifiers.new("Solidify", "SOLIDIFY")
sol.thickness, sol.offset = 0.012, 1.0
apply_mods(poncho)

collar = add_prim("primitive_torus_add", "SM_Ollo_Collar", geo, M["ponchoDark"], major_radius=0.078, minor_radius=0.02,
                  major_segments=32, minor_segments=8, location=(0, 0, P_TOP + 0.005))
collar.scale = (1.0, 0.86, 1.0)

fr = []
for k in range(64):
    th = 2 * math.pi * (k + 0.5) / 64
    if abs(math.sin(th)) > slit:
        continue
    p = poncho_xyz(th, 1.0, 0.004)
    bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.011, radius2=0.004, depth=0.045, location=p - Vector((0, 0, 0.022)))
    f = bpy.context.active_object
    f.data.materials.append(M["scarfA"] if k % 2 else M["cream"])
    fr.append(f)
fringe = join(fr, "SM_Ollo_Fringe")

hood = add_prim("primitive_uv_sphere_add", "SM_Ollo_Hood", geo, M["poncho"], segments=24, ring_count=12, radius=0.13, location=(0, 0, 0))
bm = bmesh.new()
bm.from_mesh(hood.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().y < 0.0], context="FACES")
bm.to_mesh(hood.data)
bm.free()
sol = hood.modifiers.new("Solidify", "SOLIDIFY")
sol.thickness = 0.014
apply_mods(hood)
hood.scale = (1.2, 0.62, 0.78)
hood.rotation_euler = (0.45, 0, 0)
hood.location = (0, 0.1, 1.29)
hood_tip = add_prim("primitive_cone_add", "HoodTip", geo, M["poncho"], vertices=16, radius1=0.05, radius2=0.012, depth=0.14,
                    location=(0, 0.2, 1.22))
hood_tip.rotation_euler = (-2.3, 0, 0)
pom = add_prim("primitive_ico_sphere_add", "HoodPom", geo, M["scarfA"], subdivisions=2, radius=0.03, location=(0, 0.24, 1.16))
hood = join([hood, hood_tip, pom], "SM_Ollo_Hood")

# ----------------------------------------------------------------------------------------------
# Scarf: striped ring, knot, two ribbon tails over the capelet
# ----------------------------------------------------------------------------------------------
ring = add_prim("primitive_torus_add", "SM_Ollo_ScarfRing", geo, [M["scarfA"], M["scarfB"]], major_radius=0.074, minor_radius=0.03,
                major_segments=48, minor_segments=10, location=(0, 0, 1.322))
ring.scale = (1.0, 0.92, 0.82)
ring.rotation_euler = (0.14, 0, 0)
for p in ring.data.polygons:
    a = math.atan2(p.center.y, p.center.x)
    p.material_index = int((a + math.pi) / (2 * math.pi) * 10) % 2
knot = add_prim("primitive_uv_sphere_add", "ScarfKnot", geo, M["scarfB"], segments=16, ring_count=10, radius=0.032,
                location=(0.045, -0.088, 1.285))
knot.scale = (1.1, 0.8, 0.9)


def ribbon(name, th0, w, length_t, z_drop, lean):
    """Flat striped ribbon from the knot down over the capelet, then hanging free below the hem."""
    rows = 10
    bm = bmesh.new()
    vs = []
    for r in range(rows + 1):
        s = r / rows
        t = min(1.0, 0.12 + s * length_t)
        p = poncho_xyz(th0 + lean * s, t, 0.012)
        if s * length_t + 0.12 > 1.0:  # below the hem: hang down
            p = poncho_xyz(th0 + lean * s, 1.0, 0.014)
            p.z -= (s * length_t + 0.12 - 1.0) * z_drop
        side = Vector((math.cos(th0), math.sin(th0) * 0.8, 0)).normalized()
        ww = w * (1 - 0.15 * s)
        vs.append((bm.verts.new(p - side * ww / 2), bm.verts.new(p + side * ww / 2)))
    faces = []
    for r in range(rows):
        faces.append(bm.faces.new((vs[r][0], vs[r][1], vs[r + 1][1], vs[r + 1][0])))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = new_obj(name, me, geo)
    ob.data.materials.append(M["scarfA"])
    ob.data.materials.append(M["scarfB"])
    for i, p in enumerate(ob.data.polygons):
        p.material_index = (i // 2) % 2
        p.use_smooth = True
    sol = ob.modifiers.new("Solidify", "SOLIDIFY")
    sol.thickness = 0.008
    apply_mods(ob)
    return ob


tail_a = ribbon("SM_Ollo_ScarfTail_A", 0.34, 0.07, 1.25, 0.22, 0.12)
tail_b = ribbon("SM_Ollo_ScarfTail_B", 0.2, 0.062, 1.05, 0.22, 0.05)
scarf = join([ring, knot], "SM_Ollo_Scarf")

# ----------------------------------------------------------------------------------------------
# Backpack with flap, buckle, pockets, bedroll, lantern; shoulder straps; pendant on a cord
# ----------------------------------------------------------------------------------------------
pack_c = poncho_xyz(math.pi, 0.55, 0.0) + Vector((0, 0.072, -0.03))
packs = []
body_box = add_prim("primitive_cube_add", "PackBody", geo, M["leather"], size=1.0, location=pack_c)
body_box.scale = (0.25, 0.13, 0.27)
b = body_box.modifiers.new("Bevel", "BEVEL")
b.width, b.segments = 0.04, 3
subsurf(body_box, 1)
apply_mods(body_box)
packs.append(body_box)
flap = add_prim("primitive_cube_add", "PackFlap", geo, M["leatherDark"], size=1.0, location=pack_c + Vector((0, 0.012, 0.1)))
flap.scale = (0.262, 0.15, 0.1)
b = flap.modifiers.new("Bevel", "BEVEL")
b.width, b.segments = 0.03, 3
apply_mods(flap)
packs.append(flap)
pb_ = add_prim("primitive_cube_add", "PackBuckle", geo, M["gold"], smooth_shade=False, size=1.0, location=pack_c + Vector((0, 0.088, 0.05)))
pb_.scale = (0.05, 0.012, 0.04)
packs.append(pb_)
for s in (-1, 1):
    pk = add_prim("primitive_cube_add", f"PackPocket_{s}", geo, M["leatherDark"], size=1.0, location=pack_c + Vector((s * 0.135, 0.0, -0.04)))
    pk.scale = (0.05, 0.1, 0.13)
    b = pk.modifiers.new("Bevel", "BEVEL")
    b.width, b.segments = 0.018, 2
    apply_mods(pk)
    packs.append(pk)
roll = add_prim("primitive_cylinder_add", "Bedroll", geo, M["bedroll"], vertices=24, radius=0.052, depth=0.32,
                location=pack_c + Vector((0, 0.0, 0.18)))
roll.rotation_euler = (0, math.pi / 2, 0)
packs.append(roll)
for s in (-1, 1):
    band = add_prim("primitive_torus_add", f"RollBand_{s}", geo, M["leatherDark"], major_radius=0.055, minor_radius=0.007,
                    major_segments=24, minor_segments=6, location=pack_c + Vector((s * 0.1, 0.0, 0.18)))
    band.rotation_euler = (0, math.pi / 2, 0)
    packs.append(band)
backpack = join(packs, "SM_Ollo_Backpack")

hook = pack_c + Vector((0.15, 0.03, -0.06))
lp = []
ringh = add_prim("primitive_torus_add", "LampRing", geo, M["iron"], major_radius=0.018, minor_radius=0.004, major_segments=16,
                 minor_segments=6, location=hook)
ringh.rotation_euler = (math.pi / 2, 0, 0)
lp.append(ringh)
capl = add_prim("primitive_cylinder_add", "LampCap", geo, M["iron"], vertices=8, radius=0.03, depth=0.022, location=hook - Vector((0, 0, 0.03)))
lp.append(capl)
basel = add_prim("primitive_cylinder_add", "LampBase", geo, M["iron"], vertices=8, radius=0.034, depth=0.016, location=hook - Vector((0, 0, 0.13)))
lp.append(basel)
for k in range(4):
    a = k / 4 * 2 * math.pi + 0.4
    bar = add_prim("primitive_cylinder_add", f"LampBar_{k}", geo, M["iron"], vertices=5, radius=0.004, depth=0.09,
                   location=hook - Vector((0, 0, 0.08)) + Vector((math.cos(a) * 0.029, math.sin(a) * 0.029, 0)))
    lp.append(bar)
lantern = join(lp, "SM_Ollo_Lantern")
lamp_core = add_prim("primitive_uv_sphere_add", "SM_Ollo_LanternCore", geo, M["lamp"], segments=12, ring_count=8, radius=0.022,
                     location=hook - Vector((0, 0, 0.08)))

straps = []
for s in (-1, 1):
    pts = [poncho_xyz(math.pi - s * 0.42, 0.3, 0.014), poncho_xyz(math.pi - s * 0.9, 0.06, 0.02), poncho_xyz(s * (math.pi / 2 + 0.2), 0.02, 0.022),
           poncho_xyz(s * 0.55, 0.22, 0.016), poncho_xyz(s * 0.62, 0.62, 0.014), poncho_xyz(s * 0.66, 0.92, 0.012)]
    st = tapered_tube(f"Strap_{s}", pts, [1] * len(pts), geo, M["leatherDark"], res=1, bevel=0.012)
    st.scale = (1, 1, 1)
    straps.append(st)
    sb = add_prim("primitive_cube_add", f"StrapBuckle_{s}", geo, M["gold"], smooth_shade=False, size=1.0, location=poncho_xyz(s * 0.6, 0.45, 0.024))
    sb.scale = (0.03, 0.01, 0.024)
    sb.rotation_euler = (0.5, 0, -s * 0.55)
    straps.append(sb)
strap_obj = join(straps, "SM_Ollo_Straps")

pend_c = poncho_xyz(0.0, 0.42, 0.016)
cord = tapered_tube("SM_Ollo_PendantCord", [Vector((0.055, -0.068, 1.285)), pend_c + Vector((0.012, 0.0, 0.035)), pend_c + Vector((0, 0, 0.02)),
                                            pend_c + Vector((-0.012, 0.0, 0.035)), Vector((-0.055, -0.068, 1.285))], [1] * 5, geo, M["leatherDark"], res=1, bevel=0.0035)
pg = add_prim("primitive_ico_sphere_add", "SM_Ollo_Pendant", geo, M["sunstone"], smooth_shade=False, subdivisions=1, radius=0.026, location=pend_c)
pg.scale = (0.8, 0.55, 1.15)
pset = add_prim("primitive_torus_add", "SM_Ollo_PendantSetting", geo, M["gold"], major_radius=0.025, minor_radius=0.005, major_segments=20,
                minor_segments=6, location=pend_c)
pset.rotation_euler = (math.pi / 2, 0, 0)
pset.scale = (0.85, 1.2, 1)

for o in [o for o in bpy.data.objects if o.type == "MESH"]:
    apply_mods(o)
    active(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ----------------------------------------------------------------------------------------------
# Armature (UE-mannequin-style names: pelvis, spine_01, upperarm_l, calf_r, ...)
# ----------------------------------------------------------------------------------------------
arm_data = bpy.data.armatures.new("ARM_Ollo")
arm = new_obj("SK_Ollo", arm_data, rigc)
active(arm)
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones


def bone(name, head_, tail_, parent=None, deform=True):
    b = eb.new(name)
    b.head, b.tail = head_, tail_
    if parent:
        b.parent = eb[parent]
    b.use_deform = deform
    return b


bone("root", (0, 0, 0), (0, 0.15, 0), deform=False)
bone("pelvis", (0, 0, 0.86), (0, 0, 0.98), "root")
bone("spine_01", (0, 0, 0.98), (0, 0, 1.1), "pelvis")
bone("spine_02", (0, 0, 1.1), (0, 0, 1.25), "spine_01")
bone("neck_01", (0, 0, 1.25), (0, 0, 1.36), "spine_02")
bone("head", (0, 0, 1.36), (0, 0, 1.64), "neck_01")
for s, tag in ((1, "l"), (-1, "r")):
    bone(f"clavicle_{tag}", (s * 0.03, 0, 1.23), J[f"shoulder_{tag}"][0], "spine_02")
    bone(f"upperarm_{tag}", J[f"shoulder_{tag}"][0], J[f"elbow_{tag}"][0], f"clavicle_{tag}")
    bone(f"lowerarm_{tag}", J[f"elbow_{tag}"][0], J[f"wrist_{tag}"][0], f"upperarm_{tag}")
    w = Vector(J[f"wrist_{tag}"][0])
    bone(f"hand_{tag}", tuple(w), tuple(w + (w - Vector(J[f"elbow_{tag}"][0])).normalized() * 0.09), f"lowerarm_{tag}")
    bone(f"thigh_{tag}", J[f"hip_{tag}"][0], J[f"knee_{tag}"][0], "pelvis")
    bone(f"calf_{tag}", J[f"knee_{tag}"][0], J[f"ankle_{tag}"][0], f"thigh_{tag}")
    a = Vector(J[f"ankle_{tag}"][0])
    bone(f"foot_{tag}", tuple(a), tuple(a + Vector((0, -0.12, -0.07))), f"calf_{tag}")
bone("poncho_f", (0, -0.16, 1.22), (0, -0.25, 1.04), "spine_02", deform=False)
bone("poncho_b", (0, 0.14, 1.22), (0, 0.22, 1.04), "spine_02", deform=False)
bone("pack", tuple(pack_c + Vector((0, -0.04, 0.12))), tuple(pack_c + Vector((0, -0.04, -0.06))), "spine_02", deform=False)
bone("lantern", tuple(hook), tuple(hook - Vector((0, 0, 0.12))), "pack", deform=False)
for tail_name, tob, th0, lean, lt in (("a", tail_a, 0.34, 0.12, 1.25), ("b", tail_b, 0.2, 0.05, 1.05)):
    prev = "neck_01"
    ys = [v.co for v in tob.data.vertices]
    zt, zb = max(c.z for c in ys), min(c.z for c in ys)
    for k in range(3):
        z0, z1 = zt - (zt - zb) * k / 3, zt - (zt - zb) * (k + 1) / 3
        c0 = sum((c for c in ys if abs(c.z - z0) < 0.03), Vector()) / max(1, sum(1 for c in ys if abs(c.z - z0) < 0.03))
        c1 = sum((c for c in ys if abs(c.z - z1) < 0.03), Vector()) / max(1, sum(1 for c in ys if abs(c.z - z1) < 0.03))
        prev = bone(f"scarf_{tail_name}_{k + 1:02d}", tuple(c0), tuple(c1), prev, deform=False).name
bpy.ops.object.mode_set(mode="OBJECT")

# Body: automatic (heat) weights over the deform bones only
active(body)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
with bpy.context.temp_override(object=body, active_object=body, selected_objects=[body], selected_editable_objects=[body]):
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
for b in arm_data.bones:  # cloth/accessory bones deform their own meshes from here on
    if b.name.startswith(("poncho_", "scarf_")):
        b.use_deform = True


def skin_manual(ob, weights_fn):
    """Bind ob to the armature with weights from weights_fn(world_co) -> {bone: w}."""
    groups = {}
    for v in ob.data.vertices:
        for bname, w in weights_fn(ob.matrix_world @ v.co).items():
            if w <= 1e-4:
                continue
            g = groups.get(bname) or ob.vertex_groups.new(name=bname)
            groups[bname] = g
            g.add([v.index], w, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm
    ob.matrix_parent_inverse = arm.matrix_world.inverted()


def poncho_w(p):
    t = clamp((P_TOP - p.z) / (P_TOP - P_HEM + 0.05))
    panel = smooth((t - 0.25) / 0.7)
    side = "poncho_f" if p.y < 0 else "poncho_b"
    return {"spine_02": 1 - panel, side: panel}


skin_manual(poncho, poncho_w)
skin_manual(fringe, poncho_w)


def skirt_w(p):
    t = clamp((SKIRT_TOP - 0.05 - p.z) / (SKIRT_TOP - 0.05 - SKIRT_BOT)) ** 1.15
    front = 1.0 if p.y < 0 else 0.8  # the front panel rides the forward thigh
    wl = 0.88 * front * t * clamp(0.5 + p.x / 0.14)
    wr = 0.88 * front * t * clamp(0.5 - p.x / 0.14)
    return {"pelvis": 1 - wl - wr, "thigh_l": wl, "thigh_r": wr}


skin_manual(skirt, skirt_w)


def tail_w(name):
    def fn(p):
        ys = [b for b in arm_data.bones if b.name.startswith(f"scarf_{name}_")]
        zt = ys[0].head_local.z
        zb = ys[-1].tail_local.z
        s = clamp((zt - p.z) / (zt - zb)) * 3
        k = min(2, int(s))
        f = s - k
        out = {f"scarf_{name}_{k + 1:02d}": 1 - f * 0.5}
        if k < 2:
            out[f"scarf_{name}_{k + 2:02d}"] = f * 0.5
        else:
            out[f"scarf_{name}_03"] = 1.0
        if s < 0.6:
            out = {"neck_01": 1 - s / 0.6, f"scarf_{name}_01": s / 0.6}
        return out
    return fn


skin_manual(tail_a, tail_w("a"))
skin_manual(tail_b, tail_w("b"))

# Rigid accessories: bone-parented (glTF children of the joint)
RIGID = {"head": [head, eyes, mouth, nose, ears[0], ears[1], hair, clip, gem_c],
         "hand_l": [hands[0]], "hand_r": [hands[1]], "lowerarm_l": [cuffs[0]], "lowerarm_r": [cuffs[1]],
         "foot_l": [boots[0]], "foot_r": [boots[1]], "neck_01": [scarf, collar],
         "spine_02": [hood, strap_obj, cord, pg, pset], "pelvis": [belt, buckle],
         "pack": [backpack], "lantern": [lantern, lamp_core]}
bpy.context.view_layer.update()
for bname, objs in RIGID.items():
    for ob in objs:
        apply_mods(ob)
        world = ob.matrix_world.copy()
        ob.parent = arm
        ob.parent_type = "BONE"
        ob.parent_bone = bname
        bpy.context.view_layer.update()
        ob.matrix_world = world

# ----------------------------------------------------------------------------------------------
# Animation clips (body bones only; cloth/hair/lantern bones are driven procedurally in engine)
# ----------------------------------------------------------------------------------------------
BODY = ["pelvis", "spine_01", "spine_02", "neck_01", "head"] + [f"{b}_{t}" for t in ("l", "r") for b in
                                                               ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot")]
for pb in arm.pose.bones:
    pb.rotation_mode = "QUATERNION"


def q_world(pb, axis, deg):
    """Rotation of deg about an armature-space axis, expressed in the bone's local rest frame."""
    R = pb.bone.matrix_local.to_3x3()
    return (R.inverted() @ Quaternion(Vector(axis), math.radians(deg)).to_matrix() @ R).to_quaternion()


def pose(spec):
    """spec: {bone: [(axis, deg), ...] or ('loc', (x,y,z))}. Unspecified body bones return to rest."""
    for name in BODY:
        pb = arm.pose.bones[name]
        q = Quaternion()
        loc = Vector()
        for item in spec.get(name, []):
            if item[0] == "loc":
                loc = pb.bone.matrix_local.to_3x3().inverted() @ Vector(item[1])
            else:
                q = q_world(pb, *item) @ q
        pb.rotation_quaternion = q
        pb.location = loc


def key(frame):
    for name in BODY:
        pb = arm.pose.bones[name]
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        pb.keyframe_insert("location", frame=frame)


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def fwd(name, deg):
    """Swing so the bone's tail moves toward -Y (forward)."""
    b = arm_data.bones[name]
    up = (b.tail_local - b.head_local).z >= 0
    return (X, deg if up else -deg)


def side_raise(name, deg):
    """Raise an arm outward (away from the body) by deg."""
    return (Y, -deg if name.endswith("_l") else deg)


def make_action(name, frames, fn):
    ad = arm.animation_data_create()
    act = bpy.data.actions.new(name)
    ad.action = act
    for f in frames:
        pose(fn(f))
        key(f)
    tr = ad.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, int(frames[0]), act)
    ad.action = None
    return act


def idle(f):
    p = 2 * math.pi * (f - 1) / 60
    return {"spine_02": [fwd("spine_02", -1.5 * math.sin(p)), ("loc", (0, 0, 0.004 * (1 - math.cos(p))))],
            "head": [(Y, 2.5 * math.sin(p * 0.5)), fwd("head", 1.0 * math.sin(p))],
            "upperarm_l": [side_raise("upperarm_l", 7 + 1.5 * math.sin(p)), fwd("upperarm_l", 3)],
            "upperarm_r": [side_raise("upperarm_r", 7 + 1.5 * math.sin(p + 0.4)), fwd("upperarm_r", 3)],
            "lowerarm_l": [fwd("lowerarm_l", 14)], "lowerarm_r": [fwd("lowerarm_r", 14)]}


# Run: a solved gait (line-art-animation lib/gait.ts rules, ported to the 3D leg chain).
#  1. The stance foot is planted: it slides back under the hip at exactly the ground speed, so moving the
#     hero by STRIDE metres per cycle keeps it still on the ground (the engine reads STRIDE from the GLB).
#  2. The swing foot follows a minimum-jerk path with an early heel kick and a high lift.
#  3. The heel peels off before the swing (the foot pivots on the toe).
#  4. Hip height is solved: compressed over the planted foot, highest in flight. No sine bobbing.
GAIT = dict(N=20, duty=0.2, contact=0.56, lift=0.30, kick=0.10, compress=0.01, flight=0.025, reach=0.975,
            heel=0.35, heel_deg=28.0, start=0.85)
STRIDE = GAIT["contact"] / GAIT["duty"]  # ground metres per full cycle (two steps)
STRIKE_CYCLE = (1.0 - GAIT["start"]) % 1.0  # clip cycle fraction where the left foot strikes (engine footstep timing)
BALL = (0.085, -0.12)  # ball of the foot from the ankle (forward, down): the heel-off pivot


def _min_jerk(x):
    return x * x * x * (10 - 15 * x + 6 * x * x)


def _leg(tag):
    hip = arm_data.bones[f"thigh_{tag}"].head_local
    knee = arm_data.bones[f"calf_{tag}"].head_local
    ank = arm_data.bones[f"foot_{tag}"].head_local
    return hip, (knee - hip).length, (ank - knee).length, ank.z


def _foot(ph, ank_z):
    """Ankle target (u = forward of the hip, z), world foot pitch (deg, + toe up), planted? ph = 0 at strike."""
    d, c = GAIT["duty"], GAIT["contact"]
    u0 = c / 2
    if ph < d:  # stance: the ball of the foot is planted and slides back at exactly the ground speed
        x = ph / d
        a = math.radians(GAIT["heel_deg"]) * max(0.0, (x - (1 - GAIT["heel"])) / GAIT["heel"]) ** 1.5
        ball_u, ball_z = u0 - c * x + BALL[0], ank_z + BALL[1]
        bu, bz = -BALL[0], -BALL[1]  # ankle from the ball, rotated by the heel lift
        return (ball_u + bu * math.cos(a) + bz * math.sin(a), ball_z - bu * math.sin(a) + bz * math.cos(a),
                -math.degrees(a), True)
    x = (ph - d) / (1 - d)  # swing: min-jerk forward, early heel kick, high lift
    u = (u0 - c) + c * _min_jerk(x) - GAIT["kick"] * math.sin(math.pi * x) * (1 - x)
    z = ank_z + GAIT["lift"] * math.sin(math.pi * min(1.0, x * 1.03)) ** 1.4 * (1 - 0.3 * x)
    pitch = -GAIT["heel_deg"] * (1 - x) ** 3 + 14 * math.sin(math.pi * x) ** 2 * x
    return u, z, pitch, False


def _hip_curve(M=240):
    """Hip height over one cycle (ph_l = i / M): lowest mid-stance, ballistic in flight, circularly smoothed."""
    _, L1, L2, ank_z = _leg("l")
    strike = ank_z + math.sqrt(max(0.0, (GAIT["reach"] * (L1 + L2)) ** 2 - (GAIT["contact"] / 2) ** 2))
    h = [None] * M
    for i in range(M):
        for off in (0.0, 0.5):
            ph = (i / M + off) % 1
            if ph < GAIT["duty"]:
                h[i] = strike - GAIT["compress"] * math.sin(math.pi * ph / GAIT["duty"])
    known = [i for i in range(M) if h[i] is not None]
    for k, i in enumerate(known):
        j = known[(k + 1) % len(known)]
        gap = (j - i) % M
        for g in range(1, gap):
            t = g / gap
            h[(i + g) % M] = h[i] + (h[j] - h[i]) * t + 4 * GAIT["flight"] * t * (1 - t)
    for _ in range(3):
        h = [(h[i - 1] + 2 * h[i] + h[(i + 1) % M]) / 4 for i in range(M)]
    return h


HIP_H = None


def _ik(du, dz, L1, L2):
    """Planar two-bone IK, knee forward. Returns (thigh angle, knee flexion) in degrees from straight down."""
    d = min(math.hypot(du, dz), L1 + L2 - 1e-4)
    a = math.atan2(du, -dz)
    b = math.acos(max(-1.0, min(1.0, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))))
    g = math.acos(max(-1.0, min(1.0, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))))
    return math.degrees(a + b), math.degrees(math.pi - g)


def run(f):
    global HIP_H
    if HIP_H is None:
        HIP_H = _hip_curve()
    ph_l = ((f - 1) / GAIT["N"] + GAIT["start"]) % 1  # the loop seam sits in mid-flight, where motion is smooth
    p = 2 * math.pi * ph_l
    h = HIP_H[int(round(ph_l * len(HIP_H))) % len(HIP_H)]
    yaw = -7 * math.cos(p)
    rest_hip_z = arm_data.bones["thigh_l"].head_local.z
    out = {"pelvis": [("loc", (0, 0, h - rest_hip_z)), (Z, yaw)],
           "spine_01": [fwd("spine_01", 9)], "spine_02": [(Z, 9 * math.cos(p)), fwd("spine_02", 3)],
           "head": [fwd("head", -7), (Z, -2 * math.cos(p))]}
    for tag, off in (("l", 0.0), ("r", 0.5)):
        hip, L1, L2, ank_z = _leg(tag)
        u, z, pitch, _ = _foot((ph_l + off) % 1, ank_z)
        u_hip = -hip.x * math.sin(math.radians(yaw))  # pelvis yaw swings the hip joint fore/aft
        th, kn = _ik(u - u_hip, z - h, L1, L2)
        out[f"thigh_{tag}"] = [fwd(f"thigh_{tag}", th)]
        out[f"calf_{tag}"] = [fwd(f"calf_{tag}", -kn)]
        out[f"foot_{tag}"] = [fwd(f"foot_{tag}", pitch - (th - kn))]
        c = math.cos(p + 2 * math.pi * off)
        out[f"upperarm_{tag}"] = [fwd(f"upperarm_{tag}", -40 * c), side_raise(f"upperarm_{tag}", 10)]
        out[f"lowerarm_{tag}"] = [fwd(f"lowerarm_{tag}", 66 + 16 * max(0.0, -c))]
    return out


def jump(f):
    w = math.sin(2 * math.pi * (f - 1) / 20)
    return {"spine_01": [fwd("spine_01", -4)], "head": [fwd("head", -6)],
            "thigh_l": [fwd("thigh_l", 62)], "calf_l": [fwd("calf_l", -88)], "foot_l": [fwd("foot_l", 30)],
            "thigh_r": [fwd("thigh_r", 18)], "calf_r": [fwd("calf_r", -46)], "foot_r": [fwd("foot_r", 15)],
            "upperarm_l": [side_raise("upperarm_l", 75 + 4 * w), fwd("upperarm_l", -20)], "lowerarm_l": [fwd("lowerarm_l", 35)],
            "upperarm_r": [side_raise("upperarm_r", 75 - 4 * w), fwd("upperarm_r", -20)], "lowerarm_r": [fwd("lowerarm_r", 35)]}


def fall(f):
    w = math.sin(2 * math.pi * (f - 1) / 12)
    return {"spine_01": [fwd("spine_01", 3)], "head": [fwd("head", 4)],
            "thigh_l": [fwd("thigh_l", 22)], "calf_l": [fwd("calf_l", -30)], "foot_l": [fwd("foot_l", 8)],
            "thigh_r": [fwd("thigh_r", -6)], "calf_r": [fwd("calf_r", -14)], "foot_r": [fwd("foot_r", 4)],
            "upperarm_l": [side_raise("upperarm_l", 95 + 8 * w)], "lowerarm_l": [fwd("lowerarm_l", 20)],
            "upperarm_r": [side_raise("upperarm_r", 95 - 8 * w)], "lowerarm_r": [fwd("lowerarm_r", 20)]}


def cheer(f):
    p = 2 * math.pi * (f - 1) / 30
    return {"pelvis": [("loc", (0, 0, 0.03 * max(0.0, math.sin(2 * p))))], "spine_01": [fwd("spine_01", -5)],
            "head": [fwd("head", -9), (Y, 6 * math.sin(p))],
            "upperarm_l": [side_raise("upperarm_l", 128), fwd("upperarm_l", 18)], "lowerarm_l": [side_raise("lowerarm_l", 18 + 22 * math.sin(2 * p))],
            "upperarm_r": [side_raise("upperarm_r", 128), fwd("upperarm_r", 18)], "lowerarm_r": [side_raise("lowerarm_r", 18 + 22 * math.sin(2 * p + 1.2))],
            "thigh_l": [fwd("thigh_l", 6)], "thigh_r": [fwd("thigh_r", -4)]}


make_action("AN_Ollo_Idle", list(range(1, 62, 5)), idle)
make_action("AN_Ollo_Run", list(range(1, GAIT["N"] + 2)), run)
make_action("AN_Ollo_Jump", list(range(1, 22, 5)), jump)
make_action("AN_Ollo_Fall", list(range(1, 14, 2)), fall)
make_action("AN_Ollo_Cheer", list(range(1, 32, 2)), cheer)
from bpy_extras import anim_utils  # noqa: E402
for act in (bpy.data.actions["AN_Ollo_Idle"], bpy.data.actions["AN_Ollo_Run"]):
    for slot in act.slots:
        cb = anim_utils.action_get_channelbag_for_slot(act, slot)
        for fc in (cb.fcurves if cb else []):
            if not any(m.type == "CYCLES" for m in fc.modifiers):
                fc.modifiers.new("CYCLES")
            for kp in fc.keyframe_points:
                kp.handle_left_type = kp.handle_right_type = "AUTO_CLAMPED"
            fc.update()
arm["ollo_run_stride_m"] = round(STRIDE, 4)  # exported as node extras -> three.js userData (planted feet in game)
arm["ollo_run_strike_cycle"] = round(STRIKE_CYCLE, 4)  # cycle fraction of the left foot strike (footstep SFX timing)
print("run stride per cycle (m):", round(STRIDE, 4))
pose({})
arm.animation_data.action = None

# ----------------------------------------------------------------------------------------------
# Validation, export
# ----------------------------------------------------------------------------------------------
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
report = E.validate(meshes, budget_tris=40000)
report["bones"] = len(arm_data.bones)
report["actions"] = sorted(a.name for a in bpy.data.actions)
print(BRIEF)
print(json.dumps({k: v for k, v in report.items() if k != "objects"}, indent=1))
with open(os.path.join(OUT, "ollo_validation.json"), "w") as f:
    json.dump(report, f, indent=1)
active(arm)
for o in meshes:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_apply=False, export_yup=True,
                          export_animations=True, export_animation_mode="ACTIONS", export_skins=True, export_def_bones=False,
                          export_anim_slide_to_zero=True, export_force_sampling=True, export_cameras=False, export_lights=False,
                          export_extras=True)
print("exported", GLB, os.path.getsize(GLB), "bytes")
# Working .blend for QA (EL4CTEO blender-asset-qa / rig_check / loop_check / stress_poses) and the UE FBX export.
BLEND = os.path.join(OUT, "ollo.blend")
bpy.ops.wm.save_as_mainfile(filepath=BLEND, copy=True)
print("saved", BLEND)

# ----------------------------------------------------------------------------------------------
# QA (qa-review): Workbench turntable + pose sheet; EEVEE toon portrait
# ----------------------------------------------------------------------------------------------
for tr in arm.animation_data.nla_tracks:  # turntable in the idle pose, not a blend of every clip
    tr.mute = tr.name != "AN_Ollo_Idle"
sc.frame_set(1)
cam, tgt = E.look_camera("CAM_Ollo_Turntable", (0, -4.6, 1.1), (0, 0, 0.84), lens=50, col=cams)
E.world_color("#EAE4FF", 1.0)
views = []
for k, deg in enumerate([0, 45, 90, 180]):
    a = math.radians(deg)
    cam.location = (4.6 * math.sin(a), -4.6 * math.cos(a), 1.1)
    views.append(E.render_still(os.path.join(OUT, f"ollo_turn_{k}.png"), "BLENDER_WORKBENCH", res=(520, 720)))
ad = arm.animation_data
cam.location = (2.9, -3.2, 1.05)
poses = []
for k, (aname, frame) in enumerate([("AN_Ollo_Run", 1), ("AN_Ollo_Run", 6), ("AN_Ollo_Jump", 1), ("AN_Ollo_Fall", 1), ("AN_Ollo_Cheer", 5)]):
    for tr in ad.nla_tracks:
        tr.mute = tr.name != aname
    sc.frame_set(frame)
    poses.append(E.render_still(os.path.join(OUT, f"ollo_pose_{k}.png"), "BLENDER_WORKBENCH", res=(420, 600)))
for tr in ad.nla_tracks:
    tr.mute = tr.name != "AN_Ollo_Cheer"
sc.frame_set(5)
print("cheer hand_l head (world):", tuple(round(c, 3) for c in arm.matrix_world @ arm.pose.bones["hand_l"].head))
for tr in ad.nla_tracks:
    tr.mute = True
sc.frame_set(1)
if "--no-eevee" not in sys.argv:
    E.toon_lookdev([m for m in bpy.data.materials if m.name.startswith("MAT_Ollo_") and not m.name.endswith(("Eyes", "Mouth"))])
    E.freestyle(sc, thickness=1.6)
    E.light("LGT_Key_Sun", "SUN", 2.0, "#FFF4DE", rotation=(math.radians(52), 0, math.radians(-30)), col=lights)
    E.light("LGT_Rim_Back", "AREA", 120, "#D9D0FF", location=(-1.2, 1.8, 1.9), rotation=(math.radians(-50), 0, math.radians(-150)), size=1.5, col=lights)
    E.world_color("#B9AEF5", 0.9)
    cam.location = (0.8, -2.4, 1.55)
    tgt.location = (0, 0, 1.38)
    cam.data.lens = 60
    E.render_still(os.path.join(OUT, "ollo_portrait.png"), "BLENDER_EEVEE", res=(1080, 1080), samples=16)
print("done")
