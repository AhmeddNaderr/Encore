"""SK_Ollo (fennec): the hero rebuilt as an SDF-sculpted mascot, replacing the primitive-built human.

Why: the owner judged the human hero "very bad 3d models". The reference's hero is a simple, iconic, polished
mascot: one seamless form, one dominant colour that pops against the world, glossy and readable at gameplay
size. This keeps the courier identity (scarf, satchel, sunstone) but sculpts a fennec fox as ONE smooth
surface, signed-distance blends melted by marching cubes (blender/lib/sdf.py). Nothing is glued together
from intersecting primitives any more.

Skills: blender-director (brief, gate) -> character-artist (blockout as blended volumes, face, accessories)
-> stylized-style / cartoon-style (mascot proportions, shape language: round = friendly, big ears = iconic)
-> materials (vertex-colour fur regions, decal face) -> rigging (UE-style names, auto weights on one clean
mesh, manual weights for the scarf) -> animation (idle / gait-solved run / jump / fall / cheer)
-> asset-optimization -> export-pipeline -> qa-review (+ EL4CTEO qa_check / rig_check / loop_check).

Run:  starter-kit/blender/run.sh starter-kit/blender/assets/ollo_fox.py
Out:  starter-kit/demo/assets/ollo_fox.glb + blender/out/ollo_fox_*.png / ollo_fox_validation.json / ollo_fox.blend
Axes: Blender Z-up, faces -Y, feet on z = 0, about 1.43 m to the ear tips.
"""
import json
import math
import os
import sys

import bpy  # must be imported before bmesh / mathutils with Blender-as-a-module
import bmesh
import numpy as np
from mathutils import Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "lib"))
import encore_bpy as E  # noqa: E402
import ollo_textures as TX  # noqa: E402
import ollo_fox_sculpt as FX  # noqa: E402

KIT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(KIT, "blender", "out")
TEX_DIR = os.path.join(OUT, "ollo_fox_tex")
GLB = os.path.join(KIT, "demo", "assets", "ollo_fox.glb")
os.makedirs(OUT, exist_ok=True)
VOXEL = 0.004        # sculpt resolution (m): thin ear rims stay clean
BODY_TRIS = 29000    # body budget after decimation (total stays under the 40k hero budget)

BRIEF = """## Production Brief: SK_Ollo (fennec courier, hero)
**Type:** character (player hero)   **Target:** three.js kit (glTF skinned mesh + clips), UE-ready naming
**Style:** mascot in the reference's family: one seamless sculpted form, warm dominant colour, big iconic ears,
decal face (bean eyes + brows, 8 expressions), cel + ink in engine
**Poly Budget:** 20-40k tris   **Texture Budget:** 2k eyes atlas, 1k mouth atlas; fur colour is per-vertex
**Export:** GLB, +Y up, skins, 5 clips, gait extras   **Pivot:** between the feet, floor   **Animation:** rigged
### Active Skills
1. blender-director  2. character-artist (SDF blockout)  3. stylized-style + cartoon-style
4. materials  5. rigging  6. animation  7. asset-optimization -> export-pipeline -> qa-review
"""


# ----------------------------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------------------------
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
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    if alpha_clip:
        rnd = nt.nodes.new("ShaderNodeMath")
        rnd.operation = "ROUND"
        nt.links.new(tex.outputs["Alpha"], rnd.inputs[0])
        nt.links.new(rnd.outputs[0], bsdf.inputs["Alpha"])
    mat.diffuse_color = E.hex_rgba(color_hint)
    return mat


def vcol_material(name, roughness=0.75):
    """Base colour from the 'Col' vertex colours: exported as glTF COLOR_0, read by three.js as vertexColors."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    vc = nt.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Col"
    nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    mat.diffuse_color = E.hex_rgba(FX.PAL["fur"])
    return mat


def tube(name, pts, radius, col, mat, res=3):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = res
    cu.use_fill_caps = True
    cu.resolution_u = 8
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(pts) - 1)
    for bp, p in zip(sp.bezier_points, pts):
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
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
    return E.name_obj(bpy.context.active_object, name)


# ----------------------------------------------------------------------------------------------
# Scene, palette, textures (fox face layout: wider-set eyes above the muzzle)
# ----------------------------------------------------------------------------------------------
E.reset()
sc = bpy.context.scene
sc.render.fps = 30
root = E.collection("COL_Char_Ollo")
geo = E.collection("COL_Geo_Ollo", root)
rigc = E.collection("COL_Rig_Ollo", root)
cams = E.collection("COL_Cameras", root)

EYE_X, EYE_Z = (-0.16, 0.16), (0.945, 1.105)       # eye decal region (must match the atlas layout below)
MOUTH_X, MOUTH_Z = (-0.05, 0.05), (0.85, 0.9)
TX.EYE_U = ((0.086 * -1 - EYE_X[0]) / 0.32, (0.086 - EYE_X[0]) / 0.32)
TX.EYE_Y = 1 - (1.005 - EYE_Z[0]) / 0.16
TX.EYE_W, TX.EYE_H = 0.17, 0.5
TX.BROW_Y, TX.BROW_W = 1 - (1.07 - EYE_Z[0]) / 0.16, 0.15
tex = TX.build_all(TEX_DIR)

C = dict(scarfA="#18B3A3", scarfB="#FFF1D6", leather="#8C5A3A", leatherDark="#5E3B26", gold="#FFD45E",
         nose="#2A1D24", sunstone="#FF9A1F")
M = {}
M["fur"] = vcol_material("MAT_Ollo_Fur")
M["nose"] = E.pbr_material("MAT_Ollo_Nose", C["nose"], roughness=0.18)
M["scarfA"] = E.pbr_material("MAT_Ollo_ScarfA", C["scarfA"], roughness=0.85)
M["scarfB"] = E.pbr_material("MAT_Ollo_ScarfB", C["scarfB"], roughness=0.85)
M["leather"] = E.pbr_material("MAT_Ollo_Leather", C["leather"], roughness=0.6)
M["leatherDark"] = E.pbr_material("MAT_Ollo_LeatherDark", C["leatherDark"], roughness=0.6)
M["gold"] = E.pbr_material("MAT_Ollo_Gold", C["gold"], metallic=1.0, roughness=0.3)
M["sunstone"] = E.pbr_material("MAT_Ollo_Sunstone", C["sunstone"], roughness=0.15, emission="#FF6A00", emission_strength=0.8)
M["eyes"] = tex_material("MAT_Ollo_Eyes", tex["eyes"], FX.PAL["cream"], roughness=0.9, alpha_clip=True)
M["mouth"] = tex_material("MAT_Ollo_Mouth", tex["mouth"], FX.PAL["cream"], roughness=0.9, alpha_clip=True)

# ----------------------------------------------------------------------------------------------
# Body: SDF sculpt -> marching cubes -> smooth -> decimate -> vertex colours
# ----------------------------------------------------------------------------------------------
S = FX.build()
V, F = S.mesh(**FX.BBOX, h=VOXEL)
me = bpy.data.meshes.new("SM_Ollo_Body")
me.from_pydata(V.tolist(), [], F.tolist())
me.update()
body = new_obj("SM_Ollo_Body", me, geo)
sm = body.modifiers.new("Smooth", "SMOOTH")
sm.factor, sm.iterations = 0.5, 2
apply_mods(body)
dec = body.modifiers.new("Decimate", "DECIMATE")
dec.ratio = min(1.0, BODY_TRIS / max(1, len(body.data.polygons)))
apply_mods(body)
for p in body.data.polygons:
    p.use_smooth = True
body.data.materials.append(M["fur"])
cols = S.colors(np.array([v.co for v in body.data.vertices], dtype=np.float32))
attr = body.data.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
attr.data.foreach_set("color", cols.ravel())
body.data.color_attributes.active_color = attr
body.data.color_attributes.render_color_index = body.data.color_attributes.active_color_index
print("body tris", len(body.data.polygons))


def face_decal(name, src, xr, zr, mat, ymax, nmax=-0.2, push=0.0025, cols=4, rows=2):
    """Front-facing faces of src inside the region, pushed out a few mm, planar UVs onto atlas cell 0."""
    bm = bmesh.new()
    bm.from_mesh(src.data)
    m = 0.012
    keep = [f for f in bm.faces if (lambda c: c.y < ymax and f.normal.y < nmax and xr[0] - m < c.x < xr[1] + m
                                    and zr[0] - m < c.z < zr[1] + m)(f.calc_center_median())]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f not in set(keep)], context="FACES")
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * push
    for layer in list(bm.loops.layers.uv):
        bm.loops.layers.uv.remove(layer)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for lp in f.loops:
            u = (lp.vert.co.x - xr[0]) / (xr[1] - xr[0])
            w = (lp.vert.co.z - zr[0]) / (zr[1] - zr[0])
            lp[uv].uv = (u / cols, 1 - 1 / rows + w / rows)
    me_ = bpy.data.meshes.new(name)
    bm.to_mesh(me_)
    bm.free()
    for a in list(me_.color_attributes):  # a decal must not inherit the fur colours (three.js would tint it)
        me_.color_attributes.remove(a)
    ob = new_obj(name, me_, geo)
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


eyes = face_decal("SM_Ollo_Eyes", body, EYE_X, EYE_Z, M["eyes"], ymax=-0.09)
mouth = face_decal("SM_Ollo_Mouth", body, MOUTH_X, MOUTH_Z, M["mouth"], ymax=-0.17, push=0.0045)
nose = add_prim("primitive_uv_sphere_add", "SM_Ollo_Nose", geo, M["nose"], segments=20, ring_count=12, radius=0.028,
                location=FX.NOSE_C)
nose.scale = (1.3, 0.95, 0.85)

# ----------------------------------------------------------------------------------------------
# Accessories: striped scarf (ring, knot, two pennant tails), sunstone pendant, satchel + strap
# ----------------------------------------------------------------------------------------------
ring = add_prim("primitive_torus_add", "SM_Ollo_ScarfRing", geo, [M["scarfA"], M["scarfB"]], major_radius=0.096, minor_radius=0.033,
                major_segments=48, minor_segments=10, location=(0, -0.004, 0.802))
ring.scale = (1.0, 0.94, 0.82)
ring.rotation_euler = (0.16, 0, 0)
for p in ring.data.polygons:
    a = math.atan2(p.center.y, p.center.x)
    p.material_index = int((a + math.pi) / (2 * math.pi) * 10) % 2
KNOT = Vector((0.045, -0.098, 0.775))
knot = add_prim("primitive_uv_sphere_add", "ScarfKnot", geo, M["scarfB"], segments=16, ring_count=10, radius=0.034, location=KNOT)
knot.scale = (1.1, 0.8, 0.9)
scarf = join([ring, knot], "SM_Ollo_Scarf")
pend = add_prim("primitive_ico_sphere_add", "SM_Ollo_Pendant", geo, M["sunstone"], smooth_shade=False, subdivisions=1, radius=0.02,
                location=KNOT + Vector((0.0, -0.03, -0.006)))
pend.scale = (0.85, 0.6, 1.15)

TAILS = {"a": [KNOT + Vector(d) for d in ((0.006, -0.012, -0.012), (0.016, -0.04, -0.06), (0.026, -0.055, -0.12))],
         "b": [KNOT + Vector(d) for d in ((-0.014, -0.02, -0.014), (-0.02, -0.05, -0.055), (-0.018, -0.066, -0.108))]}


def ribbon(name, pts, w0, w1):
    bm_ = bmesh.new()
    n = 8
    vs = []
    for i in range(n + 1):
        t = i / n
        # quadratic through the 3 control points
        a, b, c = pts
        p = a * (1 - t) ** 2 + b * 2 * t * (1 - t) + c * t * t
        side = Vector((1, 0.15, 0)).normalized()
        w = w0 + (w1 - w0) * t
        vs.append((bm_.verts.new(p - side * w / 2), bm_.verts.new(p + side * w / 2)))
    for i in range(n):
        bm_.faces.new((vs[i][0], vs[i][1], vs[i + 1][1], vs[i + 1][0]))
    me_ = bpy.data.meshes.new(name)
    bm_.to_mesh(me_)
    bm_.free()
    ob = new_obj(name, me_, geo)
    ob.data.materials.append(M["scarfA"])
    ob.data.materials.append(M["scarfB"])
    for i, p in enumerate(ob.data.polygons):
        p.material_index = (i // 2) % 2
        p.use_smooth = True
    so = ob.modifiers.new("Solidify", "SOLIDIFY")
    so.thickness = 0.007
    apply_mods(ob)
    return ob


tail_a = ribbon("SM_Ollo_ScarfTail_A", TAILS["a"], 0.05, 0.04)
tail_b = ribbon("SM_Ollo_ScarfTail_B", TAILS["b"], 0.046, 0.036)


def on_surface(c, d, offset):
    """Ray from inside point c along d to the sculpt surface, pushed out by offset."""
    d = np.array(d, np.float32)
    d /= np.linalg.norm(d)
    rs = np.linspace(0.0, 0.45, 400, dtype=np.float32)
    P = np.array(c, np.float32)[None, :] + rs[:, None] * d[None, :]
    f = S.field(P)
    i = int(np.argmax(f > 0))
    return Vector((P[i] + d * offset).tolist())


# satchel on the back-right hip (the chase camera sees the back), strap over the left shoulder
BAG = Vector((0.105, 0.152, 0.5))
bagb = add_prim("primitive_cube_add", "BagBody", geo, M["leather"], size=1.0, location=BAG)
bagb.scale = (0.125, 0.055, 0.1)
bv = bagb.modifiers.new("Bevel", "BEVEL")
bv.width, bv.segments = 0.018, 3
apply_mods(bagb)
flap = add_prim("primitive_cube_add", "BagFlap", geo, M["leatherDark"], size=1.0, location=BAG + Vector((0, 0.006, 0.026)))
flap.scale = (0.131, 0.064, 0.058)
bv = flap.modifiers.new("Bevel", "BEVEL")
bv.width, bv.segments = 0.014, 3
apply_mods(flap)
gem = add_prim("primitive_ico_sphere_add", "BagGem", geo, M["sunstone"], smooth_shade=False, subdivisions=1, radius=0.019,
               location=BAG + Vector((0, 0.04, 0.018)))
gem.scale = (1.0, 0.55, 1.0)
setting = add_prim("primitive_torus_add", "BagGemSetting", geo, M["gold"], major_radius=0.02, minor_radius=0.004,
                   major_segments=20, minor_segments=6, location=BAG + Vector((0, 0.036, 0.018)))
setting.rotation_euler = (math.pi / 2, 0, 0)
satchel = join([bagb, flap, gem, setting], "SM_Ollo_Satchel")

centre = np.array((0.0, 0.004, 0.64), np.float32)
dvec = np.array((-0.23, 0.0, 0.26), np.float32)
dvec /= np.linalg.norm(dvec)
yv = np.array((0.0, 1.0, 0.0), np.float32)
loop = [on_surface(centre, math.cos(t) * yv + math.sin(t) * dvec, 0.011) for t in np.linspace(0, 2 * math.pi, 26)[:-1]]
strap = tube("SM_Ollo_Strap", loop + [loop[0]], 0.0105, geo, M["leatherDark"])

for o in [o for o in bpy.data.objects if o.type == "MESH"]:
    apply_mods(o)
    active(o)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# ----------------------------------------------------------------------------------------------
# Armature (A-pose rest; UE-mannequin-style names) + weights
# ----------------------------------------------------------------------------------------------
arm_data = bpy.data.armatures.new("ARM_Ollo")
arm = new_obj("SK_Ollo", arm_data, rigc)
active(arm)
bpy.ops.object.mode_set(mode="EDIT")
eb = arm_data.edit_bones


def bone(name, h, t, parent=None, deform=True):
    b = eb.new(name)
    b.head, b.tail = h, t
    if parent:
        b.parent = eb[parent]
    b.use_deform = deform
    return b


def mir(p, s):
    return (s * p[0], p[1], p[2])


bone("root", (0, 0, 0), (0, 0.15, 0), deform=False)
bone("pelvis", (0, 0.012, 0.42), (0, 0.012, 0.53), "root")
bone("spine_01", (0, 0.012, 0.53), (0, 0.004, 0.64), "pelvis")
bone("spine_02", (0, 0.004, 0.64), (0, -0.002, 0.76), "spine_01")
bone("neck_01", (0, -0.002, 0.76), (0, -0.004, 0.87), "spine_02")
bone("head", (0, -0.004, 0.87), (0, 0.0, 1.13), "neck_01")
for s, tag in ((1, "l"), (-1, "r")):
    base, tip = Vector(mir(FX.EAR["base"], s)), Vector(mir(FX.EAR["tip"], s))
    mid = base.lerp(tip, 0.5)
    bone(f"ear_{tag}_01", tuple(base), tuple(mid), "head")
    bone(f"ear_{tag}_02", tuple(mid), tuple(tip), f"ear_{tag}_01")
    bone(f"clavicle_{tag}", (s * 0.03, 0, 0.73), mir(FX.SHOULDER, s), "spine_02")
    bone(f"upperarm_{tag}", mir(FX.SHOULDER, s), mir(FX.ELBOW, s), f"clavicle_{tag}")
    bone(f"lowerarm_{tag}", mir(FX.ELBOW, s), mir(FX.WRIST, s), f"upperarm_{tag}")
    w = Vector(mir(FX.WRIST, s))
    bone(f"hand_{tag}", tuple(w), tuple(w + (Vector(mir(FX.PAW, s)) - w) * 1.8), f"lowerarm_{tag}")
    bone(f"thigh_{tag}", mir(FX.HIP, s), mir(FX.KNEE, s), "pelvis")
    bone(f"calf_{tag}", mir(FX.KNEE, s), mir(FX.ANKLE, s), f"thigh_{tag}")
    bone(f"foot_{tag}", mir(FX.ANKLE, s), (s * 0.094, -0.13, 0.025), f"calf_{tag}")
T = FX.TAIL
bone("tail_01", T[0], T[1], "pelvis")
bone("tail_02", T[1], T[2], "tail_01")
bone("tail_03", T[2], T[3], "tail_02")
bone("tail_04", T[3], T[5], "tail_03")
for nm, pts in TAILS.items():
    prev = "neck_01"
    for k in range(2):
        prev = bone(f"scarf_{nm}_{k + 1:02d}", tuple(pts[k]), tuple(pts[k + 1]), prev, deform=False).name
bpy.ops.object.mode_set(mode="OBJECT")

active(body)
arm.select_set(True)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.parent_set(type="ARMATURE_AUTO")
with bpy.context.temp_override(object=body, active_object=body, selected_objects=[body], selected_editable_objects=[body]):
    bpy.ops.object.vertex_group_limit_total(group_select_mode="ALL", limit=4)
    bpy.ops.object.vertex_group_normalize_all(group_select_mode="ALL", lock_active=False)
for b in arm_data.bones:
    if b.name.startswith("scarf_"):
        b.use_deform = True


def skin_manual(ob, weights_fn):
    groups = {}
    for v in ob.data.vertices:
        for bname, wv in weights_fn(ob.matrix_world @ v.co).items():
            if wv <= 1e-4:
                continue
            g = groups.get(bname) or ob.vertex_groups.new(name=bname)
            groups[bname] = g
            g.add([v.index], wv, "REPLACE")
    mod = ob.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    ob.parent = arm
    ob.matrix_parent_inverse = arm.matrix_world.inverted()


def scarf_w(nm):
    def fn(p):
        a, b, c = TAILS[nm]
        t = clamp((a.z - p.z) / max(1e-4, a.z - c.z))
        if t < 0.15:
            return {"neck_01": 1.0}
        if t < 0.5:
            return {f"scarf_{nm}_01": 1.0}
        return {f"scarf_{nm}_01": 0.3, f"scarf_{nm}_02": 0.7}
    return fn


skin_manual(tail_a, scarf_w("a"))
skin_manual(tail_b, scarf_w("b"))
RIGID = {"head": [eyes, mouth, nose], "neck_01": [scarf, pend], "spine_02": [strap], "pelvis": [satchel]}
bpy.context.view_layer.update()
for bname, objs in RIGID.items():
    for ob in objs:
        world = ob.matrix_world.copy()
        ob.parent = arm
        ob.parent_type = "BONE"
        ob.parent_bone = bname
        bpy.context.view_layer.update()
        ob.matrix_world = world

# ----------------------------------------------------------------------------------------------
# Clips (body bones; ears, tail and scarf are procedural in the engine)
# ----------------------------------------------------------------------------------------------
BODY = ["pelvis", "spine_01", "spine_02", "neck_01", "head"] + [f"{b}_{t}" for t in ("l", "r") for b in
                                                                 ("clavicle", "upperarm", "lowerarm", "hand", "thigh", "calf", "foot")]
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
for name in BODY:
    arm.pose.bones[name].rotation_mode = "QUATERNION"


def q_world(pb, axis, deg):
    R = pb.bone.matrix_local.to_3x3()
    return (R.inverted() @ Quaternion(Vector(axis), math.radians(deg)).to_matrix() @ R).to_quaternion()


def pose(spec):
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


def fwd(name, deg):
    b = arm_data.bones[name]
    up = (b.tail_local - b.head_local).z >= 0
    return (X, deg if up else -deg)


def side_raise(name, deg):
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


ARMS_DOWN = 34  # A-pose rest -> relaxed arms


def arms(spec, lower=ARMS_DOWN, swing_l=0.0, swing_r=0.0, elbow=14.0, elbow_l=None, elbow_r=None):
    for tag, sw, el in (("l", swing_l, elbow_l), ("r", swing_r, elbow_r)):
        spec[f"upperarm_{tag}"] = [side_raise(f"upperarm_{tag}", -lower), fwd(f"upperarm_{tag}", sw)]
        spec[f"lowerarm_{tag}"] = [fwd(f"lowerarm_{tag}", elbow if el is None else el)]
    return spec


def idle(f):
    p = 2 * math.pi * (f - 1) / 60
    spec = {"spine_02": [fwd("spine_02", -1.5 * math.sin(p)), ("loc", (0, 0, 0.004 * (1 - math.cos(p))))],
            "head": [(Y, 3 * math.sin(p * 0.5)), fwd("head", 1.5 * math.sin(p))]}
    return arms(spec, lower=ARMS_DOWN + 1.5 * math.sin(p), swing_l=4, swing_r=4)


# gait-solved run (line-art-animation rules; see assets/ollo.py for the derivation)
GAIT = dict(N=20, duty=0.18, contact=0.4, lift=0.15, kick=0.05, compress=0.012, flight=0.022, reach=0.97,
            heel=0.35, heel_deg=26.0, start=0.85)
STRIDE = GAIT["contact"] / GAIT["duty"]
STRIKE_CYCLE = (1.0 - GAIT["start"]) % 1.0
BALL = (0.088, -0.072)


def _min_jerk(x):
    return x * x * x * (10 - 15 * x + 6 * x * x)


def _leg(tag):
    hip = arm_data.bones[f"thigh_{tag}"].head_local
    knee = arm_data.bones[f"calf_{tag}"].head_local
    ank = arm_data.bones[f"foot_{tag}"].head_local
    return hip, (knee - hip).length, (ank - knee).length, ank.z


def _foot(ph, ank_z):
    d, c = GAIT["duty"], GAIT["contact"]
    u0 = c / 2
    if ph < d:
        x = ph / d
        a = math.radians(GAIT["heel_deg"]) * max(0.0, (x - (1 - GAIT["heel"])) / GAIT["heel"]) ** 1.5
        ball_u, ball_z = u0 - c * x + BALL[0], ank_z + BALL[1]
        bu, bz = -BALL[0], -BALL[1]
        return (ball_u + bu * math.cos(a) + bz * math.sin(a), ball_z - bu * math.sin(a) + bz * math.cos(a), -math.degrees(a), True)
    x = (ph - d) / (1 - d)
    u = (u0 - c) + c * _min_jerk(x) - GAIT["kick"] * math.sin(math.pi * x) * (1 - x)
    z = ank_z + GAIT["lift"] * math.sin(math.pi * min(1.0, x * 1.03)) ** 1.4 * (1 - 0.3 * x)
    pitch = -GAIT["heel_deg"] * (1 - x) ** 3 + 14 * math.sin(math.pi * x) ** 2 * x
    return u, z, pitch, False


def _hip_curve(M=240):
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


HIP_H = _hip_curve()


def _ik(du, dz, L1, L2):
    d = min(math.hypot(du, dz), L1 + L2 - 1e-4)
    a = math.atan2(du, -dz)
    b = math.acos(max(-1.0, min(1.0, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))))
    g = math.acos(max(-1.0, min(1.0, (L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2))))
    return math.degrees(a + b), math.degrees(math.pi - g)


def run(f):
    ph_l = ((f - 1) / GAIT["N"] + GAIT["start"]) % 1
    p = 2 * math.pi * ph_l
    h = HIP_H[int(round(ph_l * len(HIP_H))) % len(HIP_H)]
    yaw = -6 * math.cos(p)
    rest_hip_z = arm_data.bones["thigh_l"].head_local.z
    spec = {"pelvis": [("loc", (0, 0, h - rest_hip_z)), (Z, yaw)],
            "spine_01": [fwd("spine_01", 10)], "spine_02": [(Z, 8 * math.cos(p)), fwd("spine_02", 3)],
            "head": [fwd("head", -9), (Z, -2 * math.cos(p))]}
    for tag, off in (("l", 0.0), ("r", 0.5)):
        hip, L1, L2, ank_z = _leg(tag)
        u, z, pitch, _ = _foot((ph_l + off) % 1, ank_z)
        u_hip = -hip.x * math.sin(math.radians(yaw))
        th, kn = _ik(u - u_hip, z - h, L1, L2)
        spec[f"thigh_{tag}"] = [fwd(f"thigh_{tag}", th)]
        spec[f"calf_{tag}"] = [fwd(f"calf_{tag}", -kn)]
        spec[f"foot_{tag}"] = [fwd(f"foot_{tag}", pitch - (th - kn))]
    c = math.cos(p)
    return arms(spec, lower=ARMS_DOWN - 6, swing_l=-42 * c, swing_r=42 * c, elbow_l=70 + 16 * max(0.0, c),
                elbow_r=70 + 16 * max(0.0, -c))


def jump(f):
    w = math.sin(2 * math.pi * (f - 1) / 20)
    spec = {"spine_01": [fwd("spine_01", -4)], "head": [fwd("head", -8)],
            "thigh_l": [fwd("thigh_l", 64)], "calf_l": [fwd("calf_l", -92)], "foot_l": [fwd("foot_l", 30)],
            "thigh_r": [fwd("thigh_r", 22)], "calf_r": [fwd("calf_r", -50)], "foot_r": [fwd("foot_r", 14)]}
    return arms(spec, lower=-28 - 4 * w, swing_l=-24, swing_r=-24, elbow=30)


def fall(f):
    w = math.sin(2 * math.pi * (f - 1) / 12)
    spec = {"spine_01": [fwd("spine_01", 3)], "head": [fwd("head", 5)],
            "thigh_l": [fwd("thigh_l", 24)], "calf_l": [fwd("calf_l", -32)], "foot_l": [fwd("foot_l", 8)],
            "thigh_r": [fwd("thigh_r", -6)], "calf_r": [fwd("calf_r", -14)], "foot_r": [fwd("foot_r", 4)]}
    return arms(spec, lower=-40 - 8 * w, elbow=18)


def cheer(f):
    p = 2 * math.pi * (f - 1) / 30
    spec = {"pelvis": [("loc", (0, 0, 0.03 * max(0.0, math.sin(2 * p))))], "spine_01": [fwd("spine_01", -6)],
            "head": [fwd("head", -10), (Y, 6 * math.sin(p))],
            "thigh_l": [fwd("thigh_l", 6)], "thigh_r": [fwd("thigh_r", -4)]}
    return arms(spec, lower=-92, swing_l=16, swing_r=16, elbow_l=18 + 20 * math.sin(2 * p), elbow_r=18 + 20 * math.sin(2 * p + 1.2))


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
arm["ollo_run_stride_m"] = round(STRIDE, 4)
arm["ollo_run_strike_cycle"] = round(STRIKE_CYCLE, 4)
arm["ollo_face_height_m"] = round(FX.HEAD_C[2], 4)  # the engine aims the opening face close-up here
print("run stride per cycle (m):", round(STRIDE, 4))
pose({})
arm.animation_data.action = None

# ----------------------------------------------------------------------------------------------
# Validation, export, .blend for QA
# ----------------------------------------------------------------------------------------------
meshes = [o for o in bpy.data.objects if o.type == "MESH"]
report = E.validate(meshes, budget_tris=40000)
report["bones"] = len(arm_data.bones)
report["actions"] = sorted(a.name for a in bpy.data.actions)
print(BRIEF)
print(json.dumps({k: v for k, v in report.items() if k != "objects"}, indent=1))
with open(os.path.join(OUT, "ollo_fox_validation.json"), "w") as fh:
    json.dump(report, fh, indent=1)
active(arm)
for o in meshes:
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=GLB, export_format="GLB", use_selection=True, export_apply=False, export_yup=True,
                          export_animations=True, export_animation_mode="ACTIONS", export_skins=True, export_def_bones=False,
                          export_anim_slide_to_zero=True, export_force_sampling=True, export_cameras=False, export_lights=False,
                          export_extras=True)
print("exported", GLB, os.path.getsize(GLB), "bytes")
BLEND = os.path.join(OUT, "ollo_fox.blend")
bpy.ops.wm.save_as_mainfile(filepath=BLEND, copy=True)
print("saved", BLEND)

# ----------------------------------------------------------------------------------------------
# QA sheets (Workbench, vertex colours)
# ----------------------------------------------------------------------------------------------
sh = sc.display.shading
sc.render.engine = "BLENDER_WORKBENCH"
sh.light = "STUDIO"
sh.show_cavity = True
sh.show_object_outline = True
E.world_color("#DCD6F7", 1.0)


def rs(path, res):
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.filepath = path
    sh.color_type = "VERTEX"
    bpy.ops.render.render(write_still=True)
    return path


for tr in arm.animation_data.nla_tracks:
    tr.mute = tr.name != "AN_Ollo_Idle"
sc.frame_set(1)
cam, tgt = E.look_camera("CAM_Ollo_Turntable", (0, -4.0, 0.95), (0, 0, 0.72), lens=50, col=cams)
sc.camera = cam
views = []
for k, deg in enumerate([0, 45, 90, 180]):
    a = math.radians(deg)
    cam.location = (4.0 * math.sin(a), -4.0 * math.cos(a), 0.95)
    views.append(rs(os.path.join(OUT, f"ollo_fox_turn_{k}.png"), (520, 720)))
ad = arm.animation_data
cam.location = (2.6, -2.8, 0.95)
poses = []
for k, (aname, frame) in enumerate([("AN_Ollo_Run", 1), ("AN_Ollo_Run", 6), ("AN_Ollo_Jump", 1), ("AN_Ollo_Fall", 1), ("AN_Ollo_Cheer", 5)]):
    for tr in ad.nla_tracks:
        tr.mute = tr.name != aname
    sc.frame_set(frame)
    poses.append(rs(os.path.join(OUT, f"ollo_fox_pose_{k}.png"), (420, 600)))
from PIL import Image  # noqa: E402
for name, paths, w in (("turn", views, 520), ("pose", poses, 420)):
    ims = [Image.open(p).convert("RGB") for p in paths]
    sheet = Image.new("RGB", (w * len(ims), ims[0].height))
    for i, im in enumerate(ims):
        sheet.paste(im, (i * w, 0))
    sheet.save(os.path.join(OUT, f"ollo_fox_{name}_sheet.png"))
for tr in ad.nla_tracks:
    tr.mute = True
print("done")
