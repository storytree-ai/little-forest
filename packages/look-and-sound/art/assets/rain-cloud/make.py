# The rain cloud in Blender (increment_5019b9fd9bb1, ADR-0045): one broad soft cloud, two domes over a low even base, with
# its shaded belly showing under it.
#   pnpm art make rain-cloud blender
# The same parts and colours as make.sculta, in cells. It is laid out upright, its length along x, facing the game's
# +z (Blender's -y), and then leans back by LEAN, the camera's height over the forest, so that turned to the camera it is
# square to it (rain-cloud.test.ts holds that). Nobody ever sees its back, so each part is only its front half.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["rain-cloud"]
LEAN = lf.tilt((1, 0, 0), -50)

# Each lobe: across, up, how wide, how tall, how deep; smaller than Sculta's, for metaballs swell where they meet.
CLOUD = (
    (0.00, 0.25, 0.58, 0.13, 0.20),
    (-0.72, 0.27, 0.22, 0.17, 0.17),
    (0.74, 0.26, 0.20, 0.15, 0.16),
    (-0.21, 0.61, 0.29, 0.29, 0.28),
    (0.34, 0.50, 0.23, 0.23, 0.24),
    (-0.56, 0.47, 0.15, 0.15, 0.17),
    (0.08, 0.43, 0.20, 0.13, 0.18),
)
# Its belly: the low lobes again, this far down and behind.
DOWN, BEHIND = 0.085, 0.05


def fused(name, faces, lobes, back):
    """Lobes fused into the front half of one soft shape, of about this many faces, leant back."""
    own = lf.Model(name, resolution=0.03, **SIZE)
    for k, (x, up, wide, tall, deep) in enumerate(lobes):
        own.part(f"{name}{k}", (x, back, up), (wide, deep, tall), "shine")
    own.fuse()
    skin = own.skin
    skin.data.transform(own._transform().inverted())
    bm = bmesh.new()
    bm.from_mesh(skin.data)
    bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, back, 0), plane_no=(0, 1, 0), clear_outer=True)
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


model = lf.Model("default", **SIZE)
model.part("cloud", (0, 0, 0), (1, 1, 1), "shine")
model.skin = fused("cloud", 640, CLOUD, 0)
model.details.append((fused("belly", 230, [(x, up - DOWN, wide, tall, deep * 0.6) for x, up, wide, tall, deep in CLOUD[:3]], BEHIND), "cloud-shade"))
model.paint()
lf.export(lf.out_path("rain-cloud.glb"), {"default": model.finish()})
