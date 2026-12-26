# The thought bubble in Blender (increment_52b30a0321b6, ADR-0045): a soft white cloud of a thought, with two puffs trailing
# down to whoever thinks it, and in it one big picture of what is wanted: a clump of grass, a drop of water, or an empty bowl.
#   pnpm art make thought blender
# The same parts, sizes and colours as make.sculta, in cells. Each is laid out upright, facing +X, and then leans back by
# LEAN, the camera's height over the forest, so that turned to the camera it is square to it (thought.test.ts holds that).
# Nobody ever sees its back, so each part is only its front half, and its faces go to the outline.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["hunger-thought"]
LEAN = lf.tilt((0, 1, 0), -50)

# The cloud: a broad middle and seven lobes round it (across, up, how wide, how tall), and the two puffs below.
CLOUD = (
    (0, 0.50, 0.17, 0.13),
    (-0.165, 0.43, 0.088, 0.084),
    (-0.19, 0.55, 0.084, 0.084),
    (-0.075, 0.645, 0.098, 0.088),
    (0.085, 0.65, 0.092, 0.084),
    (0.195, 0.55, 0.080, 0.084),
    (0.17, 0.43, 0.088, 0.084),
    (0, 0.375, 0.10, 0.08),
)
PUFFS = ((-0.035, 0.195, 0.056, 0.048), (-0.075, 0.078, 0.036, 0.032))
# Its edge, a quiet line of shade round it, this much wider all round and this far behind.
EDGE = 0.022
BEHIND = -0.03


def cut(shape, at, normal):
    """The part of a shape behind a plane, its cut left open: it is out of sight."""
    bm = bmesh.new()
    bm.from_mesh(shape.data)
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=at, plane_no=normal, clear_outer=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    # Its faces are counted against the ceiling as triangles.
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(shape.data)
    bm.free()


def place(model, shape, paint):
    """A shape laid out upright, leant back with the bubble and joined to it."""
    shape.data.transform(LEAN.to_matrix().to_4x4())
    shape.data.transform(model._transform())
    model.details.append((shape, paint))


def fused(name, faces, blobs):
    """Blobs fused into the front half of one soft shape, of about this many faces."""
    own = lf.Model(name, resolution=0.012, **SIZE)
    for k, (centre, radii) in enumerate(blobs):
        own.part(f"{name}{k}", centre, radii, "shine")
    own.fuse()
    skin = own.skin
    skin.data.transform(own._transform().inverted())
    cut(skin, (blobs[0][0][0], 0, 0), (-1, 0, 0))
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / len(skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")
    return skin


def oval(model, centre, radii, paint, segments=20, rings=4, half=False):
    """The front of a round shape, or the lower half of that."""
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=1, calc_uvs=False)
    shape = bpy.context.active_object
    shape.data.transform(lf.tilt((0, 1, 0), 90).to_matrix().to_4x4())
    cut(shape, (0, 0, 0), (-1, 0, 0))
    if half:
        cut(shape, (0, 0, 0), (0, 0, 1))
    shape.data.transform(lf.Matrix.Translation(centre) @ lf.Matrix.Diagonal((*radii, 1)))
    place(model, shape, paint)


def bubble(state):
    """The cloud, its edge and its puffs, for a picture to go in."""
    model = lf.Model(state, **SIZE)
    model.part("cloud", (0, 0, 0), (1, 1, 1), "shine")
    model.skin = fused(f"{state}cloud", 300, [((0, y, z), (0.085, wide, tall)) for y, z, wide, tall in CLOUD])
    model.skin.data.transform(LEAN.to_matrix().to_4x4())
    place(model, fused(f"{state}edge", 190, [((BEHIND, y, z), (0.03, wide + EDGE, tall + EDGE)) for y, z, wide, tall in CLOUD]), "cloud-shade")
    for y, z, wide, tall in PUFFS:
        oval(model, (0, y, z), (tall, wide, tall), "shine", segments=16)
        oval(model, (BEHIND, y, z), (0.01, wide + EDGE * 0.8, tall + EDGE * 0.8), "cloud-shade", segments=16, rings=2)
    return model


# A blade's slices, from its foot to its tip: how far up each is, and how much of its breadth it has.
CUTS = ((0, 0.75), (0.2, 1), (0.4, 1), (0.6, 0.85), (0.8, 0.55), (1, 0.04))


def blade(model, foot, tall, bow, half, paint, front):
    """A leaf of grass lofted over its slices, ridged down its middle, rising from its foot and bowing over to one side."""
    points = []
    for up, broad in CUTS:
        y = foot + bow * up * up
        points += [(front + 0.018, y, 0.385 + tall * up), (front, y - half * broad, 0.385 + tall * up), (front, y + half * broad, 0.385 + tall * up)]
    faces = []
    for k in range(0, len(points) - 3, 3):
        for a, b in ((k + 1, k), (k, k + 2)):
            faces += [(a, b, b + 3), (a, b + 3, a + 3)]
    mesh = bpy.data.meshes.new("blade")
    mesh.from_pydata(points, [], faces)
    shape = bpy.data.objects.new("blade", mesh)
    bpy.context.scene.collection.objects.link(shape)
    place(model, shape, paint)


def finish(model):
    model.paint()
    return model.finish()


# Grass: five fat blades side by side in a clump, the middle one tall, the outer ones bowing over.
grass = bubble("grass")
for foot, tall, bow, half, paint, front in (
    (-0.035, 0.27, -0.075, 0.036, "leaf-deep", 0.09),
    (0.045, 0.25, 0.09, 0.036, "leaf-deep", 0.09),
    (0.005, 0.31, 0.03, 0.038, "leaf", 0.11),
    (-0.075, 0.17, -0.11, 0.036, "leaf", 0.115),
    (0.08, 0.15, 0.115, 0.036, "leaf", 0.115),
):
    blade(grass, foot, tall, bow, half, paint, front)

# Water: one fat drop with a glint in it.
water = bubble("water")
place(water, fused("drop", 176, [
    ((0.08, 0, 0.455), (0.06, 0.108, 0.10)),
    ((0.08, 0, 0.535), (0.05, 0.072, 0.075)),
    ((0.08, 0, 0.605), (0.035, 0.038, 0.06)),
    ((0.08, 0, 0.655), (0.02, 0.014, 0.045)),
]), "ground-water")
oval(water, (0.145, -0.045, 0.455), (0.012, 0.018, 0.032), "shine", segments=12)

# The empty bowl, seen from a little above: a round wooden bowl, its pale rim, and nothing in the dark of it.
bowl = bubble("bowl")
oval(bowl, (0.075, 0, 0.535), (0.05, 0.165, 0.155), "bark", rings=8, half=True)
oval(bowl, (0.09, 0, 0.535), (0.045, 0.178, 0.062), "cut-wood", segments=24)
oval(bowl, (0.13, 0, 0.537), (0.03, 0.143, 0.041), "bark-dark", segments=24)

lf.export(lf.out_path("thought.glb"), {"grass": finish(grass), "water": finish(water), "bowl": finish(bowl)})
