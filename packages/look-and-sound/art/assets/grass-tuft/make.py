# The short grass in Blender, made again for the 5.6 art pass (increment_42f0d03722cf, ADR-0045): lush, grazed and dry. One
# stands in every green cell, so it is ten slim blades and no more: a small soft fountain, each blade rising from one foot and
# arching over, wide and low, so that from above she sees their lit backs and not dark spikes. Most wear the painted ground's
# own green, so that tufts side by side read as one soft meadow.
#   pnpm art make grass-tuft blender
# The same blades, sizes and colours as make.sculta, in cells, each state at its true height.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["grass-tuft"]
UP = (0, 0, 1)
# How far from the middle each blade stands, and each: which way it leans (degrees), how tall it is, how far it reaches out,
# how broad it is, and its colour. Seven arch over all round, long and short by turns, and three stand up in the middle.
FOOT = 0.045
BLADES = (
    (0, 0.18, 0.3, 0.075, "kit-grass"),
    (48, 0.23, 0.24, 0.07, "leaf"),
    (100, 0.17, 0.31, 0.075, "kit-grass"),
    (150, 0.22, 0.25, 0.07, "spirit-leaf"),
    (204, 0.18, 0.3, 0.075, "kit-grass"),
    (255, 0.23, 0.23, 0.07, "leaf"),
    (308, 0.17, 0.3, 0.075, "kit-grass"),
    (25, 0.28, 0.11, 0.065, "kit-grass"),
    (140, 0.3, 0.09, 0.065, "leaf"),
    (265, 0.27, 0.12, 0.065, "spirit-leaf"),
)
# A blade's slices, from its foot up, before it closes to its tip: how high up it each is, how far out along its reach, and how much of its breadth it has.
CUTS = ((0, 0, 0.8), (0.74, 0.4, 1))


class Tuft:
    """One state: blades, each a shape of its own, round one foot."""

    def __init__(self, name, height):
        self.model, self.shapes = lf.Model(name, cells=height, along=SIZE["along"]), []

    def blade(self, turn, tall, reach, wide, paint):
        """A closed skin lofted over three-cornered slices: it rises, arches over and closes to its tip."""
        points = []
        for up, out, broad in CUTS:
            x, half, thick = FOOT + reach * out, 0.5 * wide * broad, 0.12 * wide * broad
            points += [(x + thick, 0, tall * up), (x - thick, half, tall * up), (x - thick, -half, tall * up)]
        points.append((FOOT + reach, 0, tall))
        faces = [(2, 1, 0)]
        for k in range(3):
            n = (k + 1) % 3
            faces += [(k, n, n + 3), (k, n + 3, k + 3), (k + 3, n + 3, 6)]
        mesh = bpy.data.meshes.new(f"{self.model.name}-{len(self.shapes)}")
        mesh.from_pydata(points, [], faces)
        shape = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.scene.collection.objects.link(shape)
        shape.data.transform(lf.tilt(UP, turn).to_matrix().to_4x4())
        self.shapes.append((shape, paint))

    def finish(self):
        # The first blade stands for the library's fused skin, and the rest are its details; each is painted its own colour.
        (self.model.skin, paint), *self.model.details = self.shapes
        self.model.part("blade", (0, 0, 0), (1, 1, 1), paint)
        self.model.paint()
        # The tips give in the wind and the foot stays still; cropped stubs hardly move.
        return self.model.finish(sway=lambda part, point: point.z / SIZE["cells"])


def tuft(name, tall, reach, paints=None):
    """Every blade this much of its lush height and reach."""
    made = Tuft(name, SIZE["cells"] * tall)
    for turn, high, out, wide, paint in BLADES:
        made.blade(turn, high * tall, out * reach, wide, (paints or {}).get(paint, paint))
    return made.finish()


DRY = {"leaf": "kit-olive", "kit-grass": "kit-olive", "spirit-leaf": "ground-straw"}
lf.export(lf.out_path("grass-tuft.glb"), {
    "lush": tuft("lush", 1, 1),
    "grazed": tuft("grazed", 0.4, 0.6),
    "dry": tuft("dry", 0.7, 1.2, DRY),
})
