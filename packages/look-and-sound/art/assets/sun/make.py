# The sun in Blender (increment_ea80e9b2aa23, ADR-0045): a soft round face, a little domed, in a ring of twelve blunt rays,
# long and short by turns, that stand clear of it.
#   pnpm art make sun blender
# The same parts and colours as make.sculta; the library scales them to cells. It is laid out upright, facing the game's +z
# (Blender's -y), and then leans back by LEAN, the camera's height over the forest, so that turned to the camera it is square
# to it (sun.test.ts holds that). Nobody ever sees its back, so each part is only its front half. The rays are a moving part:
# the game turns them slowly about the face.
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["sun"]
LEAN = lf.tilt((1, 0, 0), -50)

RAYS = 12
# Each ray: how far out along it each bead sits, and how big the bead; its outer end is blunt.
LONG = ((0.78, 0.104), (0.86, 0.098), (0.94, 0.082), (1.00, 0.064))
SHORT = ((0.75, 0.084), (0.81, 0.076), (0.87, 0.060))


def leant(name, faces, parts):
    """Parts, (centre, radii) each, fused into the front half of soft shapes, of about this many faces, leant back."""
    own = lf.Model(name, resolution=0.018, **SIZE)
    for k, (centre, radii) in enumerate(parts):
        own.part(f"{name}{k}", centre, radii, "petal-yellow")
    own.fuse()
    skin = own.skin
    skin.data.transform(own._transform().inverted())
    bm = bmesh.new()
    bm.from_mesh(skin.data)
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, 0, 0), plane_no=(0, 1, 0), clear_outer=True)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(skin.data)
    bm.free()
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / len(skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")
    skin.data.transform(LEAN.to_matrix().to_4x4())
    return skin


beads = []
for k in range(RAYS):
    turn = 2 * math.pi * k / RAYS
    for out, big in LONG if k % 2 == 0 else SHORT:
        beads.append(((out * math.sin(turn), 0, out * math.cos(turn)), (big, big * 0.8, big)))

model = lf.Model("default", **SIZE)
model.part("face", (0, 0, 0), (1, 1, 1), "petal-yellow")
model.skin = leant("face", 300, [((0, 0, 0), (0.56, 0.24, 0.56))])
model.moving["rays"] = [(leant("rays", 560, beads), "bloom-centre")]
model.paint()
lf.export(lf.out_path("sun.glb"), {"default": model.finish()})
