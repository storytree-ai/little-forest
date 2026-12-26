# The flowering shrub in Blender, remade for the 5.6 art pass (increment_7a1e0f09dd13, ADR-0045): sprout, young and grown.
# One low, round cushion of broad soft leaves, laid over one another in tiers like petals down to the ground, so its edge
# is a clean scallop where the painted bushes' is a fuzz of small leaves; and on it a few big open pink blossoms with
# golden middles, which no painted bush has. The young one holds them as closed buds; the sprout is its first leaves.
#   pnpm art make shrub blender
# The same parts, sizes and colours as make.sculta. Each soft piece is fused as a small model of its own here.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["shrub"]
UP, SIDE = (0, 0, 1), (0, 1, 0)


def fewer(skin, faces):
    """Decimate a skin to this many faces."""
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")


class Shrub:
    """One state: the round body in the shade of its leaves, then the leaves and blossoms joined to it."""

    def __init__(self, name, height, faces, paint, blobs, sways):
        self.height, self.sways, self.count = height, sways, 0
        self.model = lf.Model(name, cells=height, along=SIZE["along"], resolution=0.02 * height + 0.004)
        for k, (centre, radii) in enumerate(blobs):
            self.model.part(f"body{k}", centre, radii, paint)
        self.model.fuse()
        fewer(self.model.skin, faces)

    def join(self, shape, paint, turn, at):
        """Turn and move a shape made about the middle, and join it on."""
        shape.data.transform(self.model._transform() @ lf.Matrix.Translation(at) @ turn.to_matrix().to_4x4())
        self.model.details.append((shape, paint))

    def soft(self, faces, paint, radii, turn, at):
        """A soft round shape of this many faces."""
        self.count += 1
        piece = lf.Model(f"{self.model.name}-{self.count}", resolution=0.008, **SIZE)
        piece.part("blob", (0, 0, 0), radii, paint)
        piece.fuse()
        piece.skin.data.transform(piece._transform().inverted())
        fewer(piece.skin, faces)
        self.join(piece.skin, paint, turn, at)

    def pad(self, corners, paint, radii, turn, at):
        """A thin round leaf or petal: an oval with this many corners round its rim, rising a little to its middle."""
        bpy.ops.mesh.primitive_cone_add(vertices=corners, radius1=1, radius2=0, depth=1, end_fill_type="NGON", calc_uvs=False)
        shape = bpy.context.active_object
        shape.data.transform(lf.Matrix.Diagonal((*radii, 1)))
        self.join(shape, paint, turn, at)

    def tier(self, count, start, out, z, droop, long, wide, paint):
        """A ring of broad leaves pointing out all round, each hanging this far down from level."""
        for k in range(count):
            turn = lf.tilt(UP, start + 360 * k / count)
            self.pad(12, paint, (long, wide, 0.3 * wide), turn @ lf.tilt(SIDE, droop), turn @ lf.Vector((out, 0, z)))

    def blossom(self, around, lean, out, z, size):
        """An open blossom of five round petals in a shallow cup, a golden middle in it, facing out as it leans."""
        turn = lf.tilt(UP, around)
        face, at = turn @ lf.tilt(SIDE, lean), turn @ lf.Vector((out, 0, z))
        for k in range(5):
            petal = face @ lf.tilt(UP, 72 * k)
            self.pad(8, "petal-pink", (0.46 * size, 0.42 * size, 0.12 * size), petal @ lf.tilt(SIDE, -20), at + petal @ lf.Vector((0.56 * size, 0, 0.14 * size)))
        self.pad(8, "bloom-centre", (0.30 * size, 0.30 * size, 0.24 * size), face, at + face @ lf.Vector((0, 0, 0.18 * size)))

    def bud(self, around, lean, out, z, size):
        """A closed bud, pointing out as it leans."""
        turn = lf.tilt(UP, around)
        self.soft(32, "petal-pink", (0.72 * size, 0.72 * size, size), turn @ lf.tilt(SIDE, lean), turn @ lf.Vector((out, 0, z)))

    def finish(self):
        self.model.paint()
        return self.model.finish(sway=lambda part, point: self.sways * max(0.0, point.z) / self.height)


# Sprout: its first four broad leaves, opening round the point of the next.
sprout = Shrub("sprout", 0.2, 40, "leaf-deep", [((0, 0, 0.05), (0.022, 0.022, 0.06))], 1.0)
sprout.tier(4, 20, 0.066, 0.105, -28, 0.078, 0.054, "spirit-leaf")
sprout.soft(28, "spirit-leaf", (0.028, 0.028, 0.055), lf.tilt(UP, 0), (0, 0, 0.145))

# Young: the same cushion, smaller, its buds showing pink.
young = Shrub("young", 0.45, 60, "kit-pine-light", [((0, 0, 0.18), (0.14, 0.14, 0.17))], 0.7)
young.tier(6, 0, 0.165, 0.09, 26, 0.12, 0.105, "kit-pine-light")
young.tier(5, 36, 0.125, 0.235, 32, 0.125, 0.110, "leaf-deep")
young.tier(3, 10, 0.070, 0.335, 26, 0.120, 0.110, "leaf")
for around, lean, out, z in ((10, 12, 0.02, 0.40), (50, 42, 0.15, 0.315), (170, 42, 0.15, 0.315), (290, 42, 0.15, 0.315)):
    young.bud(around, lean, out, z, 0.056)

# Grown: three tiers of leaves over the round of it, and blossoms open to every side, each sitting on a leaf, so some
# face her always.
grown = Shrub("grown", SIZE["cells"], 60, "kit-pine-light", [((0, 0, 0.32), (0.26, 0.26, 0.31))], 0.5)
grown.tier(8, 27, 0.310, 0.16, 32, 0.205, 0.170, "kit-pine-light")
grown.tier(6, 50, 0.250, 0.40, 38, 0.215, 0.185, "leaf-deep")
grown.tier(4, 50, 0.135, 0.585, 30, 0.205, 0.180, "leaf")
grown.blossom(200, 14, 0.02, 0.705, 0.135)
for k in range(4):
    grown.blossom(90 * k + 50, 42 if k % 2 else 50, 0.265 if k % 2 else 0.350, 0.545 if k % 2 else 0.355, 0.13)

lf.export(lf.out_path("shrub.glb"), {"sprout": sprout.finish(), "young": young.finish(), "grown": grown.finish()})
