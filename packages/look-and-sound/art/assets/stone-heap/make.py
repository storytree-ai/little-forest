# The stone heap: three or four round stones leaning together, one bigger at the back, lighter on top and darker
# underneath. In the look of the pine kit's low heaps (its Rock_04, 05, 06 and 07), made fresh from named parts
# (nothing of the kit's files).
#   pnpm art make stone-heap blender
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

# Modelled in cells at about its true size, 0.8 long; the library fits it exactly.
heap = lf.Model("default", **lf.STYLE["sizes"]["stone-heap"], resolution=0.012)

# The big stone at the back, a little taller than the rest, and three smaller ones leaning on it at the front and
# sides, each tilted as if it had settled against its neighbour. They only just touch, so each keeps its own crown.
heap.part("back", (-0.12, 0.0, 0.17), (0.22, 0.20, 0.18), "stone", rotation=lf.tilt((1, 0, 0), 8))
heap.part("front", (0.12, -0.10, 0.10), (0.15, 0.13, 0.11), "stone", rotation=lf.tilt((0, 1, 0), -18))
heap.part("side", (0.06, 0.15, 0.09), (0.14, 0.12, 0.10), "stone", rotation=lf.tilt((1, 0, 0), -16))
heap.part("pebble", (0.26, 0.06, 0.06), (0.10, 0.09, 0.07), "stone", rotation=lf.tilt((0, 1, 0), -10))
heap.fuse()

# Restraint: no fur, so the stones stay smooth; the decimation gives them broad facets, as the boulder's.
heap.decimate(facet_area=4 * lf.STYLE["facetArea"])


# Lit on top, warm grey round the sides, shadowed underneath and in the creases where two stones meet (a face about
# as near the next stone as its own), so each stone keeps its outline: by each face's facing, so the bands are broad
# and clean.
def shade(part, centre, normal):
    near, next_ = sorted(each.distance(centre) for each in heap.parts)[:2]
    if next_ - near < 0.12 and normal.z < 0.85:
        return "stone-dark"
    if normal.z > 0.85:
        return "stone-light"
    if normal.z < -0.25:
        return "stone-dark"
    return "stone"


heap.paint(shade)

# Stones do not bend.
lf.export(lf.out_path("stone-heap.glb"), {"default": heap.finish()})
