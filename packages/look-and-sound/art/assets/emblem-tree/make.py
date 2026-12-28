# The emblem tree in Blender, remade for the 5.6 art pass (increment_c02b71c8e685, ADR-0045): the one tree a parent points
# at to ask what the meadow needs. An old, broad tree, twice as tall as those that grow in the meadow: a stout trunk
# standing on spread roots, five boughs held up and out all round, and a high crown over them.
#   pnpm art make emblem-tree blender
# How it tells the forest's health is the game's (src/emblem-tree.ts), and the shapes here are made for it: each bough is a
# moving part, jointed at the trunk, so it can bow; and each leaf is a closed shape of its own, touching no other's corners,
# so the game can dry it, let it hang and draw it in to nothing about its own stalk, leaving the twigs under it bare. Every
# second leaf stays, and curls up into a small soft clump: that one is a ball pressed flat, which the game rounds out again.
# The same parts, sizes and colours as make.sculta.
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["emblem-tree"]
UP, SIDE = (0, 0, 1), (0, 1, 0)
tree = lf.Model("emblem-tree", resolution=0.035, **SIZE)


def limb(name, start, end, thick, thin):
    for k in range(8):
        r = thick + (thin - thick) * k / 7
        tree.part(f"{name}{k}", lf.Vector(start).lerp(lf.Vector(end), k / 7), (r, r, r), "bark")


def fewer(skin, faces):
    """Decimate a skin to this many faces."""
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")


# The wood that stands still: the trunk, a little bent, on four roots.
limb("trunk", (0, 0, 0.10), (0.05, 0.02, 0.70), 0.27, 0.19)
limb("neck", (0.05, 0.02, 0.70), (0, 0, 1.42), 0.19, 0.12)
for k, turn in enumerate((20, 115, 200, 290)):
    x, y = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    limb(f"root{k}", (0.10 * x, 0.10 * y, 0.16), (0.44 * x, 0.44 * y, 0.05), 0.12, 0.06)
tree.fuse()
fewer(tree.skin, 96)


def join(part, shape, paint, matrix):
    shape.data.transform(tree._transform() @ matrix)
    tree.moving.setdefault(part, []).append((shape, paint))


def cone(corners, wide, narrow, deep):
    bpy.ops.mesh.primitive_cone_add(vertices=corners, radius1=wide, radius2=narrow, depth=deep, end_fill_type="NGON", calc_uvs=False)
    return bpy.context.active_object


def wood(part, start, end, corners, thick, thin):
    """A tapering limb or twig."""
    start, end = lf.Vector(start), lf.Vector(end)
    along = end - start
    turn = lf.Vector(UP).rotation_difference(along).to_matrix().to_4x4()
    join(part, cone(corners, thick, thin, along.length), "bark", lf.Matrix.Translation((start + end) / 2) @ turn)


def leaf(part, k, middle, paint, around, out, z, droop, long, wide):
    """A part's k-th leaf: thin and round, pointing out from a cloud's middle, hanging this far down from level.

    Every second one is a flattened ball, the game's to round out into a clump (STAY_OF in src/emblem-tree.ts); the others
    have a face raised a little, and only draw in.
    """
    if k % 2:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, calc_uvs=False)
        shape = bpy.context.active_object
        shape.data.transform(lf.Matrix.Diagonal((long, wide, 0.16 * wide, 1)))
    else:
        shape = cone(9, 1, 0, 1)
        shape.data.transform(lf.Matrix.Diagonal((long, wide, 0.32 * wide, 1)))
    turn = lf.tilt(UP, around)
    at = lf.Vector(middle) + turn @ lf.Vector((out, 0, z))
    join(part, shape, paint, lf.Matrix.Translation(at) @ (turn @ lf.tilt(SIDE, droop)).to_matrix().to_4x4())


# Five boughs all round: which way each goes (degrees), how high it leaves the trunk, how far out and how high its cloud
# is, and how big that is. Each has four leaves hanging round its outer edge and two over its top.
BOUGHS = {
    "bougha": (-20, 0.98, 0.70, 1.52, 0.62),
    "boughb": (52, 1.16, 0.64, 1.86, 0.60),
    "boughc": (124, 1.02, 0.70, 1.58, 0.62),
    "boughd": (196, 1.18, 0.64, 1.84, 0.60),
    "boughe": (268, 0.94, 0.70, 1.48, 0.62),
}
for part, (turn, foot, out, high, r) in BOUGHS.items():
    aim = lf.tilt(UP, turn)
    middle = aim @ lf.Vector((out, 0, high))
    wood(part, aim @ lf.Vector((0.02, 0, foot - 0.02)), aim @ lf.Vector((out, 0, high)), 4, 0.085, 0.035)
    wood(part, aim @ lf.Vector((0.6 * out, 0, foot + 0.6 * (high - foot))), middle + aim @ lf.Vector((0.05, 0.30, 0.10)), 3, 0.035, 0)
    wood(part, aim @ lf.Vector((0.75 * out, 0, foot + 0.75 * (high - foot))), middle + aim @ lf.Vector((0.10, -0.30, 0.04)), 3, 0.035, 0)
    for k, around in enumerate((-96, -32, 32, 96)):
        leaf(part, k, middle, "kit-grass-deep", turn + around, 0.56 * r, 0.0, 38, 0.56 * r, 0.50 * r)
    for k, around in enumerate((-60, 50)):
        leaf(part, k, middle, "leaf", turn + around, 0.30 * r, (0.36 + 0.06 * k) * r, 22, 0.56 * r, 0.52 * r)

# The high crown, over them all.
middle = lf.Vector((0.0, 0.0, 2.36))
wood("crown", (0, 0, 1.28), middle, 4, 0.095, 0.03)
wood("crown", (0, 0, 1.80), middle + lf.Vector((0.32, 0.10, 0.05)), 3, 0.035, 0)
wood("crown", (0, 0, 1.90), middle + lf.Vector((-0.28, -0.16, 0.10)), 3, 0.035, 0)
for k in range(5):
    leaf("crown", k, middle, "leaf-deep", 72 * k + 10, 0.42, 0.0, 38, 0.41, 0.40)
for k in range(3):
    leaf("crown", 5 + k, middle, "spirit-leaf", 120 * k + 45, 0.24, 0.26 + 0.04 * k, 22, 0.39, 0.37)

tree.paint()
print("TRIANGLES", sum(sum(len(p.vertices) - 2 for p in shape.data.polygons) for shape, _ in tree._all_details()) + len(tree.skin.data.polygons))
made = tree.finish(sway=lambda part, point: max(0.0, point.z - 0.8) / 2.2)
for part, (turn, foot, *_) in BOUGHS.items():
    print("JOINT", part, [round(v, 3) for v in tree._transform() @ lf.Vector((0, 0, foot))])
print("JOINT crown", [round(v, 3) for v in tree._transform() @ lf.Vector((0, 0, 1.36))])
lf.export(lf.out_path("emblem-tree.glb"), {"default": made})
