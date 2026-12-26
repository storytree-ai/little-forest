# Long grass in Blender, made for the 5.6 art pass (increment_5807ed55b053, ADR-0045): short, tall and long. A full, soft
# clump of slim leaves standing close in rings, a rabbit's breadth across at the foot and leaning out at their tips: low ones
# all round, close enough to hide a rabbit, taller, lighter ones up through them, no two side by side one height, and on the long one alone a few ripe straw plumes, so it is told from the tufts
# and the painted ferns at a glance.
#   pnpm art make long-grass blender
# The same parts, sizes and colours as make.sculta, in cells, each state at its true height.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["long-grass"]
UP, SIDE = (0, 0, 1), (0, 1, 0)
# How broad a leaf is at each height up it, each a slice of it. The low ones, whose arch makes the outline, have a slice more.
PLAIN = ((0, 0.8), (0.5, 1), (1, 0.28))
ARCHED = ((0, 0.8), (0.4, 1), (0.75, 0.82), (1, 0.3))


class Clump:
    """One state: leaves and plumes, each a shape of its own, standing round one foot."""

    def __init__(self, name, height):
        self.model, self.height, self.shapes = lf.Model(name, cells=height, along=SIZE["along"]), height, []

    def loft(self, slices, paint, turn):
        """A closed skin over three-cornered slices, each its height, how far out it is, its half width and its thickness."""
        points = [point for z, out, half, thick in slices for point in ((out + thick, 0, z), (out - thick, half, z), (out - thick, -half, z))]
        top = 3 * (len(slices) - 1)
        faces = [(2, 1, 0), (top, top + 1, top + 2)]
        for low in range(0, top, 3):
            for k in range(3):
                a, b = low + k, low + (k + 1) % 3
                faces += [(a, b, b + 3), (a, b + 3, a + 3)]
        mesh = bpy.data.meshes.new(f"{self.model.name}-{len(self.shapes)}")
        mesh.from_pydata(points, [], faces)
        shape = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.scene.collection.objects.link(shape)
        self.join(shape, paint, turn)

    def join(self, shape, paint, turn):
        shape.data.transform(turn.to_matrix().to_4x4())
        self.shapes.append((shape, paint))

    def ring(self, count, start, tall, foot, reach, wide, paint, cuts=PLAIN):
        """A ring of leaves: each stands up from the ground this far out from the middle, arches out the higher it goes, is
        broadest near its middle and ends in a blunt tip."""
        for k in range(count):
            high = tall * (1 - 0.16 * (k % 2))
            slices = [(high * t, foot + reach * t * (0.06 + 0.94 * t), 0.5 * wide * w, 0.12 * wide * w) for t, w in cuts]
            self.loft(slices, paint, lf.tilt(UP, start + 360 * k / count))

    def plumes(self, count, start, tall, foot, reach, size):
        """Seed heads round the clump, each on the end of a thin stalk and leaning on out."""
        for k in range(count):
            turn = lf.tilt(UP, start + 360 * k / count)
            self.loft([(tall * t, foot + reach * t * (0.06 + 0.94 * t), 0.014, 0.008) for t in (0, 1)], "leaf", turn)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=5, ring_count=3, radius=1, calc_uvs=False)
            head = bpy.context.active_object
            place = lf.Matrix.Translation((foot + reach, 0, tall)) @ lf.tilt(SIDE, 22).to_matrix().to_4x4()
            head.data.transform(place @ lf.Matrix.Translation((0, 0, 0.8 * size)) @ lf.Matrix.Diagonal((0.4 * size, 0.4 * size, size, 1)))
            self.join(head, "ground-baked", turn)

    def finish(self):
        # The first leaf stands for the library's fused skin, and the rest are its details; each is painted its own colour.
        (self.model.skin, paint), *self.model.details = self.shapes
        self.model.part("leaf", (0, 0, 0), (1, 1, 1), paint)
        self.model.paint()
        # The whole clump gives in the wind, its foot still and its tips the most.
        return self.model.finish(sway=lambda part, point: point.z / SWAYS[self.model.name])


# How high up each state sways its most: the smaller ones, stiffer, never quite do.
SWAYS = {"short": 0.45, "tall": 0.6, "long": 0.85}

# Short: the first few leaves, opening.
short = Clump("short", 0.3)
short.ring(5, 15, 0.2, 0.05, 0.1, 0.075, "leaf-deep", ARCHED)
short.ring(2, 60, 0.3, 0.022, 0.05, 0.065, "leaf")

# Tall: a ring of low leaves, and more standing up through it.
tall = Clump("tall", 0.55)
tall.ring(6, 0, 0.34, 0.12, 0.17, 0.12, "leaf-deep", ARCHED)
tall.ring(5, 20, 0.47, 0.08, 0.12, 0.105, "leaf")
tall.ring(3, 75, 0.55, 0.04, 0.06, 0.09, "spirit-leaf")

# Long: the same rings, broader and fuller, and three plumes over them.
long = Clump("long", SIZE["cells"])
long.ring(9, 0, 0.52, 0.23, 0.25, 0.16, "leaf-deep", ARCHED)
long.ring(6, 20, 0.67, 0.15, 0.2, 0.15, "leaf")
long.ring(3, 75, 0.77, 0.06, 0.12, 0.12, "spirit-leaf")
long.plumes(3, 40, 0.68, 0.02, 0.17, 0.1)

lf.export(lf.out_path("long-grass.glb"), {"short": short.finish(), "tall": tall.finish(), "long": long.finish()})
