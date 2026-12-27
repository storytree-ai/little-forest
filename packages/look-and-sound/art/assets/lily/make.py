# The water lily in Blender (increment_1bee12497a5d, ADR-0040 D7, ADR-0045): one broad round leaf lying on the water, notched as a
# lily's is, deep green at its rim and lighter within; and on it an open flower of two rings of pointed pink petals round a
# golden middle, a piece of its own, so the game opens it, and bows it when the water has gone.
#   pnpm art make lily blender
# The same parts, sizes and colours as make.sculta. The leaf's notch is where its two lobes part, not a cut.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["lily"]
UP, SIDE = (0, 0, 1), (0, 1, 0)


def fewer(skin, faces):
    """Decimate a skin to this many faces."""
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")


# About 1 wide, in modelling units. Each leaf is shaped four times as thick as it is and then flattened, for a skin that thin
# comes out ragged.
THICK = 4
LEAF = [((-0.110, 0, 0), (0.390, 0.440, 0.022)), ((0.170, 0.235, 0), (0.270, 0.255, 0.022)), ((0.170, -0.235, 0), (0.270, 0.255, 0.022))]


def leaf(model, size, up, paint):
    for k, ((x, y, _), (rx, ry, rz)) in enumerate(LEAF):
        model.part(f"lobe{k}", (x * size, y * size, 0), (rx * size, ry * size, rz * THICK), paint)
    model.fuse()
    model.skin.data.transform(model._transform().inverted())
    model.skin.data.transform(lf.Matrix.Translation((0, 0, up)) @ lf.Matrix.Diagonal((1, 1, 1 / THICK, 1)))


lily = lf.Model("lily", resolution=0.03, **SIZE)
leaf(lily, 1.0, 0.022, "leaf-deep")
fewer(lily.skin, 110)
# In its own units again, so fitted anew.
lily.scale, lily.shift = 1.0, lf.Vector((0, 0, 0))
lily._fit(lily.skin)

within = lf.Model("within", resolution=0.03, **SIZE)
leaf(within, 0.80, 0.036, "leaf")
fewer(within.skin, 70)
within.skin.data.transform(lily._transform())
lily.details.append((within.skin, "leaf"))


def petal(turn, lean, out, up, long, wide, paint):
    """One pointed petal of the flower, a long thin bud of a shape, leaned up from the leaf."""
    face = lf.tilt(UP, turn) @ lf.tilt(SIDE, -lean)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=5, ring_count=3, radius=1, calc_uvs=False)
    shape = bpy.context.active_object
    # Its poles are its two points.
    shape.data.transform(lf.tilt(SIDE, 90).to_matrix().to_4x4())
    shape.data.transform(lf.Matrix.Diagonal((long, wide, 0.024, 1)))
    shape.data.transform(lily._transform() @ lf.Matrix.Translation(face @ lf.Vector((out, 0, 0)) + lf.Vector((-0.05, 0, up))) @ face.to_matrix().to_4x4())
    lily.moving.setdefault("flower", []).append((shape, paint))


for k in range(6):
    petal(60 * k, 24, 0.170, 0.075, 0.165, 0.076, "petal-pink")
for k in range(4):
    petal(90 * k + 30, 56, 0.110, 0.095, 0.135, 0.062, "petal-white")
lily.detail("middle", (-0.05, 0, 0.125), (0.060, 0.060, 0.045), "bloom-centre", subdivisions=1, part="flower")

lily.paint()
lf.export(lf.out_path("lily.glb"), {"default": lily.finish()})
