# The growing tree in Blender, remade for the 5.6 art pass (increment_e50757c36ea0, ADR-0045): sapling, young and grown.
# A little spreading tree: a trunk that flares at its foot and forks into limbs, each limb holding up its own soft cloud
# of broad round leaves, with light and air between them, where the pines are one dark spike and the shrub sits on the
# ground. It gains a cloud and thicker limbs as it grows; the sapling is a slim stem with its first leaves in pairs.
#   pnpm art make round-tree blender
# The same parts, sizes and colours as make.sculta. Each soft piece is fused as a small model of its own here.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["tree"]
UP, SIDE = (0, 0, 1), (0, 1, 0)


def fewer(skin, faces):
    """Decimate a skin to this many faces."""
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")


class Tree:
    """One state: its wood, fused into one skin, then the leaves joined to it."""

    def __init__(self, name, height, faces, limbs, sway_from):
        self.height, self.sway_from, self.count = height, sway_from, 0
        self.model = lf.Model(name, cells=height, along=SIZE["along"], resolution=0.012 * height + 0.002)
        for limb, (start, end, thick, thin) in enumerate(limbs):
            for k in range(7):
                t = k / 6
                r = thick + (thin - thick) * t
                self.model.part(f"limb{limb}-{k}", lf.Vector(start).lerp(lf.Vector(end), t), (r, r, r), "bark")
        self.model.fuse()
        fewer(self.model.skin, faces)

    def join(self, shape, paint, turn, at):
        """Turn and move a shape made about the middle, and join it on."""
        shape.data.transform(self.model._transform() @ lf.Matrix.Translation(at) @ turn.to_matrix().to_4x4())
        self.model.details.append((shape, paint))

    def soft(self, faces, paint, radii, at):
        """A soft round shape of this many faces."""
        self.count += 1
        piece = lf.Model(f"{self.model.name}-{self.count}", resolution=0.08 * max(radii), **SIZE)
        piece.part("blob", (0, 0, 0), radii, paint)
        piece.fuse()
        piece.skin.data.transform(piece._transform().inverted())
        fewer(piece.skin, faces)
        self.join(piece.skin, paint, lf.tilt(UP, 0), at)

    def leaf(self, corners, paint, around, out, z, droop, long, wide, middle=(0, 0, 0)):
        """A thin round leaf pointing out from a middle, hanging this far down from level, its face raised a little."""
        bpy.ops.mesh.primitive_cone_add(vertices=corners, radius1=1, radius2=0, depth=1, end_fill_type="NGON", calc_uvs=False)
        shape = bpy.context.active_object
        shape.data.transform(lf.Matrix.Diagonal((long, wide, 0.3 * wide, 1)))
        turn = lf.tilt(UP, around)
        self.join(shape, paint, turn @ lf.tilt(SIDE, droop), lf.Vector(middle) + turn @ lf.Vector((out, 0, z)))

    def cloud(self, middle, r, start, low, high):
        """A soft cloud of leaves: a shaded round, six leaves hanging round its edge and four lying over its top."""
        self.soft(24, low, (0.66 * r, 0.66 * r, 0.42 * r), lf.Vector(middle) - lf.Vector((0, 0, 0.06 * r)))
        for k in range(6):
            self.leaf(10, low, start + 60 * k, 0.60 * r, 0.02 * r, 38, 0.52 * r, 0.46 * r, middle)
        for k in range(4):
            self.leaf(8, high, start + 30 + 90 * k, 0.33 * r, (0.36 + 0.05 * k) * r, 24, 0.50 * r, 0.46 * r, middle)

    def finish(self):
        self.model.paint()
        low = self.sway_from
        return self.model.finish(sway=lambda part, point: max(0.0, point.z - low) / (self.height - low))


# Sapling: a slim stem and its first leaves, in crossed pairs, a small one at the tip.
sapling = Tree("sapling", 0.6, 60, [((0, 0, 0), (0.012, 0, 0.30), 0.026, 0.018), ((0.012, 0, 0.30), (0, 0, 0.55), 0.018, 0.012)], 0.1)
for around, out, z, droop, long, wide in (
    (20, 0.115, 0.27, 14, 0.120, 0.090), (200, 0.115, 0.31, 14, 0.120, 0.090),
    (110, 0.100, 0.40, 4, 0.110, 0.084), (290, 0.100, 0.43, 4, 0.110, 0.084),
    (30, 0.060, 0.530, -30, 0.080, 0.062), (210, 0.060, 0.545, -30, 0.080, 0.062),
):
    sapling.leaf(10, "leaf", around, out, z, droop, long, wide)

# Young: a slender trunk, forked once, two small clouds and one over them.
young = Tree("young", 1.4, 90, [
    ((0, 0, 0.02), (0.02, 0, 0.45), 0.060, 0.042),
    ((0.02, 0, 0.45), (-0.02, 0, 1.0), 0.042, 0.030),
    ((0.02, 0, 0.42), (0.24, 0.06, 0.78), 0.034, 0.024),
    ((0.01, 0, 0.50), (-0.24, -0.04, 0.88), 0.034, 0.024),
], 0.4)
young.cloud((0.25, 0.08, 0.80), 0.27, 10, "kit-grass-deep", "leaf")
young.cloud((-0.25, -0.06, 0.90), 0.26, 40, "kit-grass-deep", "leaf")
young.cloud((0.0, 0.0, 1.15), 0.33, 0, "leaf-deep", "spirit-leaf")

# Grown: a stout trunk with three limbs spread to every side, each with its cloud, and the biggest cloud over them.
grown = Tree("grown", SIZE["cells"], 140, [
    ((0, 0, 0.04), (0.03, 0, 0.35), 0.150, 0.100),
    ((0.03, 0, 0.35), (0, 0, 0.95), 0.100, 0.085),
    ((0, 0, 0.95), (0.03, 0, 1.75), 0.080, 0.055),
    ((0.02, 0, 0.78), (0.46, 0.16, 1.48), 0.070, 0.045),
    ((0, 0, 0.88), (-0.36, 0.32, 1.64), 0.065, 0.045),
    ((0, 0, 0.70), (-0.10, -0.48, 1.42), 0.065, 0.045),
], 0.8)
grown.cloud((0.48, 0.18, 1.56), 0.50, 10, "kit-grass-deep", "leaf")
grown.cloud((-0.38, 0.36, 1.70), 0.48, 40, "kit-grass-deep", "leaf")
grown.cloud((-0.12, -0.50, 1.50), 0.49, 0, "kit-grass-deep", "leaf")
grown.cloud((0.04, 0.0, 2.08), 0.64, 20, "leaf-deep", "spirit-leaf")

lf.export(lf.out_path("round-tree.glb"), {"sapling": sapling.finish(), "young": young.finish(), "grown": grown.finish()})
