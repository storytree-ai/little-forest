# The leafy bush: a soft, round mound of fused leafy lumps sitting on the ground, like the round tree's crown with no
# trunk, deep green underneath and lighter on top. In the look of the pine kit's leafy bushes (its Leafy_Bush_01, 02
# and 03: low round mounds of small leaves), made fresh from named parts (nothing of the kit's files).
#   pnpm art make bush blender
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

CEILING = lf.STYLE["ceilings"]["scenery"]

# Modelled in cells at about its true size, 0.7 tall and a little over a cell long; the library fits it exactly.
bush = lf.Model("default", **lf.STYLE["sizes"]["bush"], resolution=0.02)

# One broad low mound, longer than wide, with lumps round its foot, deep green, and a few above them where the sun
# falls, so its outline is a run of soft bumps rather than one dome.
bush.part("mound", (0, 0, 0.27), (0.50, 0.40, 0.27), "leaf-deep")
FOOT = 7
for i in range(FOOT):
    a = math.radians(360 * i / FOOT + 10)
    bush.part(f"foot_{i}", (0.44 * math.cos(a), 0.34 * math.sin(a), 0.20), (0.20, 0.20, 0.18), "pine")
TOP = 4
for i in range(TOP):
    a = math.radians(360 * i / TOP + 35)
    bush.part(f"top_{i}", (0.30 * math.cos(a), 0.23 * math.sin(a), 0.52), (0.19, 0.19, 0.16), "leaf", stiffness=3.0)
bush.fuse()
bush.fur({}, default=0.006)

# The scenery ceiling would be passed at the family's facet size, so larger faces, as big things get.
area = sum(polygon.area for polygon in bush.skin.data.polygons)
bush.decimate(facet_area=max(lf.STYLE["facetArea"], area / (CEILING - 30)))


# Deep underneath and round the foot, leaf-deep round the middle and between the lumps, and leaf only on the crowns of
# the top lumps, where they face the sky: by lump rather than by height, so each top lump shows as its own light bump
# instead of the fused top going one flat light cap.
def bands(part, centre, normal):
    if centre.z < 0.20 or normal.z < -0.25:
        return "pine"
    if part.name.startswith("top_") and centre.z > part.centre[2] and normal.z > 0.4:
        return "leaf"
    return "leaf-deep"


bush.paint(bands)


# Only its top sways, and only a little: a bush is stiffer than a fern; its foot stays put.
def top(part, point):
    return 0.4 * (point.z - 0.30) / 0.40 if point.z > 0.30 else 0.0


lf.export(lf.out_path("bush.glb"), {"default": bush.finish(sway=top)})
