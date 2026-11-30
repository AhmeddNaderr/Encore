"""Encore helpers for headless Blender (bpy 5.3), following the vendored blender-skills conventions.

The skills in .claude/skills assume a live Blender MCP connection. Here Blender runs headless through
starter-kit/blender/run.sh, so these helpers stand in for the MCP tool calls:

  MCP "create collection / objects"      -> collection(), link(), naming helpers
  MCP "assign materials"                 -> pbr_material() (glTF-safe), toon_lookdev() for Blender renders
  MCP "get_viewport_screenshot"          -> render_still() with WORKBENCH or EEVEE, then open the PNG
  MCP "execute_blender_code" validation  -> validate() (validation-checklist.md as code)
  MCP "export"                           -> export_glb() (+Y up, modifiers applied, for three.js)

Naming follows references/naming-conventions.md: COL_, SM_, MAT_, LGT_, CAM_, EMPTY_.
"""
import bpy
import bmesh
import math
from mathutils import Vector


# ----------------------------------------------------------------------------------------------
# Scene and naming
# ----------------------------------------------------------------------------------------------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def collection(name, parent=None):
    col = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if col.name not in [c.name for c in (parent.children if parent else bpy.context.scene.collection.children)]:
        (parent.children if parent else bpy.context.scene.collection.children).link(col)
    return col


def link(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


def name_obj(obj, name):
    obj.name = name
    if obj.data is not None and hasattr(obj.data, "name"):
        obj.data.name = name
    return obj


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h, a=1.0):
    h = h.lstrip("#")
    r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return (srgb_to_linear(r), srgb_to_linear(g), srgb_to_linear(b), a)


# ----------------------------------------------------------------------------------------------
# Materials
# ----------------------------------------------------------------------------------------------
def pbr_material(name, color, metallic=0.0, roughness=0.5, emission=None, emission_strength=0.0):
    """Principled BSDF only: exports cleanly to glTF (three.js reads color, metal/rough, emissive)."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(emission)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    mat.diffuse_color = hex_rgba(color)  # viewport display colour: Workbench QA renders show the palette
    mat.metallic, mat.roughness = metallic, roughness
    mat["encore_color"] = color
    return mat


def toon_lookdev(materials, bands=(0.36, 0.7, 1.0), rim=("#FFF3D6", 0.35)):
    """NPR pass for Blender renders (stylized-style/npr-shaders.md, rendering/npr-rendering.md):
    Principled -> Shader to RGB -> constant ColorRamp (2-3 bands) x base colour, plus a fresnel rim.
    Only for Blender stills: glTF cannot carry this graph, three.js rebuilds it with toon()."""
    for mat in materials:
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        out = nt.nodes.get("Material Output")
        base = bsdf.inputs["Base Color"].default_value[:]
        emis = bsdf.inputs["Emission Color"].default_value[:]
        emis_s = bsdf.inputs["Emission Strength"].default_value
        diffuse = nt.nodes.new("ShaderNodeBsdfDiffuse")
        diffuse.inputs["Color"].default_value = (1, 1, 1, 1)
        to_rgb = nt.nodes.new("ShaderNodeShaderToRGB")
        ramp = nt.nodes.new("ShaderNodeValToRGB")
        ramp.color_ramp.interpolation = "CONSTANT"
        els = ramp.color_ramp.elements
        els[0].position, els[0].color = 0.0, (bands[0],) * 3 + (1,)
        els[1].position, els[1].color = 0.22, (bands[1],) * 3 + (1,)
        e3 = els.new(0.62)
        e3.color = (bands[2],) * 3 + (1,)
        mul = nt.nodes.new("ShaderNodeMix")
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.inputs["Factor"].default_value = 1.0
        mul.inputs[7].default_value = base  # B colour input
        fres = nt.nodes.new("ShaderNodeFresnel")
        fres.inputs["IOR"].default_value = 1.6
        rim_ramp = nt.nodes.new("ShaderNodeValToRGB")
        rim_ramp.color_ramp.interpolation = "CONSTANT"
        rim_ramp.color_ramp.elements[0].position = 0.0
        rim_ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
        rim_ramp.color_ramp.elements[1].position = 0.62
        rc = hex_rgba(rim[0])
        rim_ramp.color_ramp.elements[1].color = (rc[0] * rim[1], rc[1] * rim[1], rc[2] * rim[1], 1)
        emit = nt.nodes.new("ShaderNodeEmission")
        add = nt.nodes.new("ShaderNodeMix")
        add.data_type = "RGBA"
        add.blend_type = "ADD"
        add.inputs["Factor"].default_value = 1.0
        glow = nt.nodes.new("ShaderNodeMix")
        glow.data_type = "RGBA"
        glow.blend_type = "ADD"
        glow.inputs["Factor"].default_value = 1.0
        glow.inputs[7].default_value = tuple(c * emis_s for c in emis[:3]) + (1,)
        nt.links.new(diffuse.outputs["BSDF"], to_rgb.inputs["Shader"])
        nt.links.new(to_rgb.outputs["Color"], ramp.inputs["Fac"])
        nt.links.new(ramp.outputs["Color"], mul.inputs[6])
        nt.links.new(mul.outputs[2], add.inputs[6])
        nt.links.new(fres.outputs["Fac"], rim_ramp.inputs["Fac"])
        nt.links.new(rim_ramp.outputs["Color"], add.inputs[7])
        nt.links.new(add.outputs[2], glow.inputs[6])
        nt.links.new(glow.outputs[2], emit.inputs["Color"])
        nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])


def outline_material(color="#1E1A33"):
    mat = bpy.data.materials.get("MAT_Ink_Outline") or bpy.data.materials.new("MAT_Ink_Outline")
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        if n.type != "OUTPUT_MATERIAL":
            nt.nodes.remove(n)
    emit = nt.nodes.new("ShaderNodeEmission")
    emit.inputs["Color"].default_value = hex_rgba(color)
    nt.links.new(emit.outputs["Emission"], nt.nodes["Material Output"].inputs["Surface"])
    mat.use_backface_culling = True
    return mat


def add_inverted_hull(obj, thickness=0.01, color="#1E1A33"):
    """Inverted-hull outline (npr-shaders.md): solidify with flipped normals + backface-culled ink."""
    ink = outline_material(color)
    obj.data.materials.append(ink)
    mod = obj.modifiers.new("Outline_InvertedHull", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = 1.0
    mod.use_flip_normals = True
    mod.use_rim = False
    mod.material_offset = len(obj.data.materials) - 1
    return mod


def freestyle(scene, thickness=1.4, color="#1E1A33", crease_deg=134):
    """Freestyle contour lines (best control per rendering/npr-rendering.md)."""
    scene.render.use_freestyle = True
    scene.render.line_thickness_mode = "ABSOLUTE"
    scene.render.line_thickness = thickness
    vl = scene.view_layers[0]
    vl.use_freestyle = True
    fs = vl.freestyle_settings
    fs.crease_angle = math.radians(crease_deg)
    ls = fs.linesets[0] if fs.linesets else fs.linesets.new("LS_Ink")
    ls.select_by_visibility = True
    ls.select_silhouette = True
    ls.select_border = True
    ls.select_crease = True
    if ls.linestyle is None:  # a fresh factory scene has no line style yet
        ls.linestyle = bpy.data.linestyles.new("LS_Encore_Ink")
    lst = ls.linestyle
    lst.color = hex_rgba(color)[:3]
    lst.thickness = thickness


# ----------------------------------------------------------------------------------------------
# Lights, camera, world, render
# ----------------------------------------------------------------------------------------------
def light(name, kind, energy, color="#FFFFFF", location=(0, 0, 5), rotation=(0, 0, 0), size=0.5, col=None):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = hex_rgba(color)[:3]
    if kind == "SUN":
        data.angle = math.radians(1.5)
    elif hasattr(data, "size"):
        data.size = size
    obj = bpy.data.objects.new(name, data)
    obj.location, obj.rotation_euler = location, rotation
    (col or bpy.context.scene.collection).objects.link(obj)
    return obj


def look_camera(name, location, target=(0, 0, 0), lens=50, col=None):
    cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
    cam.data.lens = lens
    cam.location = location
    tgt = bpy.data.objects.new("EMPTY_CamTarget_" + name.replace("CAM_", ""), None)
    tgt.location = target
    c = col or bpy.context.scene.collection
    c.objects.link(cam)
    c.objects.link(tgt)
    con = cam.constraints.new("TRACK_TO")
    con.target = tgt
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    bpy.context.scene.camera = cam
    return cam, tgt


def world_color(hex_color, strength=1.0):
    w = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
    bpy.context.scene.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = hex_rgba(hex_color)
    bg.inputs["Strength"].default_value = strength
    return w


def render_still(path, engine="BLENDER_WORKBENCH", res=(1280, 720), samples=32, transparent=False, view="Standard"):
    """Our stand-in for get_viewport_screenshot: render, then open the PNG and look at it."""
    sc = bpy.context.scene
    sc.render.engine = engine
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = transparent
    sc.view_settings.view_transform = view  # Standard keeps palette hex values exact (matches three.js NoToneMapping)
    if engine == "CYCLES":
        sc.cycles.samples = samples
        sc.cycles.device = "CPU"
        sc.cycles.use_denoising = True
    elif engine == "BLENDER_EEVEE":
        sc.eevee.taa_render_samples = samples
    elif engine == "BLENDER_WORKBENCH":
        sh = sc.display.shading
        sh.light = "STUDIO"
        sh.color_type = "MATERIAL"
        sh.background_type = "WORLD"
        sh.show_object_outline = True
        sh.show_cavity = True
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


# ----------------------------------------------------------------------------------------------
# Validation (references/validation-checklist.md as code) and export
# ----------------------------------------------------------------------------------------------
def validate(objs, budget_tris, prefix="SM_"):
    report = {"objects": [], "issues": [], "tris": 0}
    deps = bpy.context.evaluated_depsgraph_get()
    mats = set()
    for o in objs:
        if o.type != "MESH":
            continue
        ev = o.evaluated_get(deps)
        me = ev.to_mesh()
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        bm = bmesh.new()
        bm.from_mesh(o.data)
        non_manifold = sum(1 for e in bm.edges if not e.is_manifold and not e.is_boundary)
        loose = sum(1 for v in bm.verts if not v.link_edges)
        bm.free()
        ev.to_mesh_clear()
        scale_ok = all(abs(s - 1) < 1e-4 for s in o.scale)
        for slot in o.material_slots:
            if slot.material:
                mats.add(slot.material.name)
        report["objects"].append({"name": o.name, "tris": tris, "non_manifold": non_manifold, "loose_verts": loose, "scale_applied": scale_ok})
        report["tris"] += tris
        if not o.name.startswith(prefix):
            report["issues"].append(f"{o.name}: missing {prefix} prefix")
        if loose:
            report["issues"].append(f"{o.name}: {loose} loose vertices")
        if not scale_ok:
            report["issues"].append(f"{o.name}: unapplied scale {tuple(round(s, 3) for s in o.scale)}")
    bad_mats = [m for m in mats if not m.startswith("MAT_")]
    report["materials"] = sorted(mats)
    if bad_mats:
        report["issues"].append(f"materials without MAT_ prefix: {bad_mats}")
    if report["tris"] > budget_tris:
        report["issues"].append(f"over budget: {report['tris']} tris > {budget_tris}")
    report["status"] = "PASS" if not report["issues"] else "FAIL"
    report["budget_tris"] = budget_tris
    return report


def apply_transforms(objs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


def export_glb(path, objs):
    """glTF for the three.js kit: +Y up, modifiers applied, selection only, no compression."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True,
                              export_yup=True, export_materials="EXPORT", export_cameras=False, export_lights=False)
    return path
