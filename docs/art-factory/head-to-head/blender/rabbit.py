# A soft, fluffy low-poly rabbit made headless in Blender, for the art head-to-head (increment_6f64174993cf).
# blender -b --factory-startup --python rabbit.py -- <out.glb>
# Body parts are metaballs, so they melt into one soft shape; a little noise roughs the fur before the mesh is
# decimated to a low-poly count, then every face takes one flat colour from the part it lies on.
import math
import sys

import bmesh
import bpy
from mathutils import Vector, noise

out = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "rabbit.glb"

FAWN = (0.784, 0.635, 0.486)
CREAM = (0.953, 0.902, 0.827)
EAR_PINK = (0.949, 0.655, 0.627)
NOSE = (0.906, 0.518, 0.541)
EYE = (0.20, 0.14, 0.13)
SHINE = (1.0, 1.0, 1.0)

bpy.ops.wm.read_factory_settings(use_empty=True)

# The rabbit faces +X (three.js +X after export), sitting on the ground at z = 0, about 0.75 long.
meta = bpy.data.metaballs.new("rabbit")
meta.resolution = 0.018
meta.render_resolution = 0.018
meta.threshold = 0.6
parts = []  # (name, centre, radii, colour) used to colour faces afterwards


def blob(name, centre, radii, colour, kind="ELLIPSOID", stiffness=2.0, rotation=None):
    element = meta.elements.new(type=kind)
    element.co = centre
    # A lone element's surface sits at about 0.6 of radius x size at this threshold, so 1.65 brings each part out
    # to the radii asked for once its neighbours' fields add in.
    element.radius = max(radii) * 1.65
    if kind == "ELLIPSOID":
        element.size_x, element.size_y, element.size_z = (r / max(radii) for r in radii)
    element.stiffness = stiffness
    if rotation is not None:
        element.rotation = rotation
    parts.append((name, Vector(centre), Vector(radii), colour))


def tilt(axis, degrees):
    from mathutils import Quaternion

    return Quaternion(axis, math.radians(degrees))


blob("body", (-0.06, 0, 0.20), (0.27, 0.21, 0.21), FAWN)
blob("belly", (0.04, 0, 0.15), (0.17, 0.15, 0.14), CREAM)
blob("haunch_l", (-0.13, 0.12, 0.13), (0.15, 0.09, 0.12), FAWN)
blob("haunch_r", (-0.13, -0.12, 0.13), (0.15, 0.09, 0.12), FAWN)
blob("head", (0.19, 0, 0.38), (0.17, 0.16, 0.15), FAWN)
blob("cheek_l", (0.25, 0.07, 0.34), (0.08, 0.07, 0.065), CREAM)
blob("cheek_r", (0.25, -0.07, 0.34), (0.08, 0.07, 0.065), CREAM)
blob("foot_l", (0.14, 0.07, 0.03), (0.08, 0.045, 0.04), CREAM)
blob("foot_r", (0.14, -0.07, 0.03), (0.08, 0.045, 0.04), CREAM)
blob("hind_l", (-0.06, 0.13, 0.03), (0.13, 0.055, 0.04), CREAM)
blob("hind_r", (-0.06, -0.13, 0.03), (0.13, 0.055, 0.04), CREAM)
blob("ear_l", (0.12, 0.065, 0.62), (0.05, 0.035, 0.17), FAWN, rotation=tilt((1, 0, 0), -14) @ tilt((0, 1, 0), -18))
blob("ear_r", (0.12, -0.065, 0.62), (0.05, 0.035, 0.17), FAWN, rotation=tilt((1, 0, 0), 14) @ tilt((0, 1, 0), -18))
blob("tail", (-0.33, 0, 0.24), (0.085, 0.085, 0.085), CREAM, kind="BALL", stiffness=3.0)

holder = bpy.data.objects.new("rabbit_meta", meta)
bpy.context.scene.collection.objects.link(holder)
bpy.context.view_layer.objects.active = holder
holder.select_set(True)
bpy.ops.object.convert(target="MESH")
rabbit = bpy.context.active_object
rabbit.name = "rabbit"

# Fur: push every vertex out or in a little by noise, strongest on the cheeks, chest and tail, then decimate so the
# roughness becomes a few soft tufts in the silhouette rather than a thousand bumps.
mesh = rabbit.data
fluffy = {"tail": 0.030, "cheek_l": 0.014, "cheek_r": 0.014, "belly": 0.012}


def nearest_part(point):
    best, best_d = parts[0], 1e9
    for part in parts:
        _, centre, radii, _ = part
        d = Vector(((point.x - centre.x) / radii.x, (point.y - centre.y) / radii.y, (point.z - centre.z) / radii.z)).length
        if d < best_d:
            best, best_d = part, d
    return best


for vertex in mesh.vertices:
    part = nearest_part(vertex.co)
    amount = fluffy.get(part[0], 0.006)
    n = noise.noise(vertex.co * 22.0)
    vertex.co += vertex.normal * n * amount

decimate = rabbit.modifiers.new("lowpoly", "DECIMATE")
decimate.ratio = 1.0
bpy.ops.object.modifier_apply(modifier="lowpoly")
target_triangles = 1100
decimate = rabbit.modifiers.new("lowpoly", "DECIMATE")
decimate.ratio = min(1.0, target_triangles / max(1, sum(len(p.vertices) - 2 for p in mesh.polygons)))
bpy.ops.object.modifier_apply(modifier="lowpoly")

# Eyes, eye shines and nose are small separate shapes, joined into the one mesh so the rabbit stays one draw.
extras = []


def sphere(name, location, scale, colour, subdivisions=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=subdivisions, radius=1, location=location)
    obj = bpy.context.active_object
    obj.scale = scale
    obj.name = name
    extras.append((obj, colour))
    return obj


for side in (1, -1):
    sphere("eye", (0.305, 0.085 * side, 0.415), (0.022, 0.03, 0.036), EYE)
    sphere("shine", (0.323, 0.088 * side, 0.43), (0.008, 0.009, 0.009), SHINE, subdivisions=1)
sphere("nose", (0.355, 0, 0.36), (0.02, 0.026, 0.018), NOSE, subdivisions=1)

# Colour every face of the body by the part its centre lies nearest; the front of each ear goes pink.
colour_layer = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
for poly in mesh.polygons:
    centre = poly.center
    name, part_centre, _, colour = nearest_part(centre)
    if name.startswith("ear") and poly.normal.x > 0.35 and centre.z > 0.52:
        colour = EAR_PINK
    for loop in poly.loop_indices:
        colour_layer.data[loop].color_srgb = (*colour, 1.0)

for obj, colour in extras:
    layer = obj.data.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
    for loop in layer.data:
        loop.color_srgb = (*colour, 1.0)

bpy.ops.object.select_all(action="DESELECT")
for obj, _ in extras:
    obj.select_set(True)
rabbit.select_set(True)
bpy.context.view_layer.objects.active = rabbit
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# Flat faces: one normal per face, the low-poly look three.js draws with flat shading.
for poly in rabbit.data.polygons:
    poly.use_smooth = False

material = bpy.data.materials.new("fur")
rabbit.data.materials.append(material)

bm = bmesh.new()
bm.from_mesh(rabbit.data)
bmesh.ops.triangulate(bm, faces=bm.faces)
bm.to_mesh(rabbit.data)
print("RABBIT_TRIANGLES", len(bm.faces))
bm.free()

bpy.ops.export_scene.gltf(
    filepath=out,
    export_format="GLB",
    use_selection=True,
    export_vertex_color="ACTIVE",
    export_normals=True,
    export_materials="EXPORT",
)
