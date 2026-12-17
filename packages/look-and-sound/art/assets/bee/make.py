# The bee: a round, fuzzy, friendly bee, small beside the rabbit (0.18 cells long), that comes once flowers bloom.
# Retuned to the family of Mick's pictures of 0.2's pine-kit forest (increment_2edeac68bf14, ADR-0030 D1): a softer
# gold of its own, which the kit has none of, and bands in the kit's darkest shade.
#   pnpm art make bee blender
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

bee = lf.Model("bee", **lf.STYLE["sizes"]["bee"])

# Facing +X, in modelling units about 0.8 long; the library fits it to 0.18 cells. A plump body and a big round head.
bee.part("body", (-0.08, 0, 0.27), (0.30, 0.25, 0.25), "bee-gold")
bee.part("head", (0.23, 0, 0.31), (0.19, 0.19, 0.18), "bee-gold")
bee.fuse()

bee.fur({"body": 0.012, "head": 0.006})
bee.decimate()

# Big dark eyes, each with a white shine, and a little blush below each.
for side in (1, -1):
    bee.detail("eye", (0.375, 0.088 * side, 0.36), (0.035, 0.052, 0.075), "eye-dark")
    bee.detail("shine", (0.405, 0.094 * side, 0.39), (0.012, 0.018, 0.018), "shine", subdivisions=1)
    bee.detail("cheek", (0.365, 0.14 * side, 0.26), (0.022, 0.04, 0.024), "cheek-blush", subdivisions=1)

# Two dark bands round the body, the kit's shadow green: thin slices standing just proud of the skin, so their edges
# are clean.
for x, radius in ((0.01, 0.27), (-0.19, 0.265)):
    bee.detail("band", (x, 0, 0.27), (0.065, radius, radius), "kit-shadow")

# Two small rounded wings standing up off the back, a little apart: the moving part "wings" (asset.json's parts), their
# own mesh where they sit on the back, so the game can flap them by transform.
WINGS = [((-0.10, 0.13 * side, 0.62), (0.13, 0.025, 0.18)) for side in (1, -1)]
for centre, radii in WINGS:
    bee.detail("wing", centre, radii, "wing", part="wings")


# The wings also sway: still at the root, most at the tip. The body moves by its instance transform.
def wings(part, point):
    for (cx, cy, cz), (rx, ry, rz) in WINGS:
        if ((point.x - cx) / rx) ** 2 + ((point.y - cy) / ry) ** 2 + ((point.z - cz) / rz) ** 2 < 1.1:
            return (point.z - (cz - rz)) / (2 * rz) * 0.6
    return 0.0


bee.paint()
lf.export(lf.out_path("bee.glb"), {"default": bee.finish(sway=wings)})
