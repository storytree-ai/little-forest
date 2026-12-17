# The forest edge around the meadow, and the gap animals come and go through: three modular pieces in one GLB.
#   pnpm art make forest-edge-gap blender
#
#   gap          the opening: two big round bushes and an arch of leafy branches with pink blossoms over a little
#                earth path, open at ground level about one cell wide. The one place the eye goes to at the edge.
#   edge         a straight run of dark, soft bushes, laid end to end every 2 cells.
#   edge-corner  a round clump where two runs meet.
#
# Every piece runs along its width (the game's z) with its meadow side to +X. Modelling units are cells, so each
# piece comes out near its own size; the library fits each to the width given here. The edge is 2.2 cells wide but
# tiles every 2: its end bushes overlap the next piece's, so a run shows no seam and keeps one rhythm of bushes, a
# bush every 2/3 of a cell. The gap takes 3 cells of a run, the corner 1.
# Its greens and its path are the palette's kit family (ADR-0030 D1), softer and a little less saturated than the
# earlier leaf greens and orange earth, so the gap sits among the flattened kit bushes and pines; only the arch's pink
# blossoms keep their own colour, the one bright mark at the edge.
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

CEILING = lf.STYLE["ceilings"]["scenery"]
PITCH = 2 / 3


def facets(model, details):
    """Decimate to the facet size, or to the scenery ceiling (less the details' faces) where that is bigger."""
    area = sum(polygon.area for polygon in model.skin.data.polygons)
    model.decimate(max(lf.STYLE["facetArea"], area / (CEILING - details)))


def leafy(model, amount=0.035):
    """Leafy, lumpy bushes: a coarser noise than an animal's fur, so the outline breaks into a few big tufts."""
    model.fur(default=amount, scale=7.0)


# The gap ------------------------------------------------------------------------------------------------------------

gap = lf.Model("gap", 3.4, "width", resolution=0.035)

# Two big round bushes, brighter than the edge, either side of an opening a cell wide.
for side in (1, -1):
    gap.part(f"bush_{side}", (0, 1.05 * side, 0.6), (0.6, 0.5, 0.62), "kit-grass-deep")
    gap.part(f"bush_low_{side}", (0.15, 1.35 * side, 0.32), (0.4, 0.35, 0.34), "kit-grass-deep")
    gap.part(f"bush_back_{side}", (-0.25, 0.85 * side, 0.4), (0.35, 0.3, 0.4), "kit-grass-deep")

# An arch of leafy branches over the opening, from bush top to bush top.
ARCH = [(0.72 * math.cos(math.radians(a)), 1.02 + 0.44 * math.sin(math.radians(a))) for a in (15, 40, 65, 90, 115, 140, 165)]
for i, (y, z) in enumerate(ARCH):
    gap.part(f"arch_{i}", (0.05, y, z), (0.24, 0.22, 0.2), "kit-grass")
gap.fuse()
leafy(gap)

# Pink blossoms on the arch and the bushes, and a little earth path through the opening, as joined-on details.
BLOSSOMS = [(0.27, y, z + 0.1) for y, z in ARCH[1:-1]] + [(0.45, 0.95, 0.95), (0.45, -0.95, 0.95), (0.55, 1.25, 0.55), (0.55, -1.2, 0.5)]
for i, at in enumerate(BLOSSOMS):
    gap.detail(f"blossom_{i}", at, (0.09, 0.09, 0.08), "petal-pink", subdivisions=1)
gap.detail("path", (0.15, 0, 0.0), (0.75, 0.42, 0.03), "ground-dirt", subdivisions=2)
facets(gap, details=20 * len(BLOSSOMS) + 80)
gap.paint()


# The arch and its blossoms sway, so the gap moves gently while the edge stands still; the big bushes' tops a little.
def gap_sway(part, point):
    if part.name.startswith("arch"):
        return (point.z - 0.9) / 0.6
    if part.name.startswith("bush"):
        return (point.z - 0.6) / 0.7 * 0.4
    return 0.0


# The edge -----------------------------------------------------------------------------------------------------------

edge = lf.Model("edge", 2.2, "width", resolution=0.035)
edge.part("hedge", (0, 0, 0.3), (0.42, 1.0, 0.3), "kit-pine-light")
# Three bushes a pitch apart, the middle one a little taller; the outer two overlap the next piece's.
for i, (y, height, paint) in enumerate(((-PITCH, 0.52, "kit-pine-light"), (0, 0.58, "kit-grass-deep"), (PITCH, 0.52, "kit-pine-light"))):
    edge.part(f"bush_{i}", (0, y, height), (0.42, 0.42, 0.4), paint)
for y in (-PITCH / 2, PITCH / 2):
    edge.part(f"front_{y:+.2f}", (0.22, y, 0.25), (0.25, 0.25, 0.25), "kit-pine-light")
edge.fuse()
leafy(edge)
facets(edge, details=0)
edge.paint()


# The corner ---------------------------------------------------------------------------------------------------------

corner = lf.Model("edge-corner", 1.2, "width", resolution=0.035)
corner.part("clump", (0, 0, 0.58), (0.45, 0.45, 0.45), "kit-grass-deep")
for i, (x, y) in enumerate(((0.3, 0.3), (0.3, -0.3), (-0.3, 0.3), (-0.3, -0.3))):
    corner.part(f"lobe_{i}", (x, y, 0.3), (0.3, 0.3, 0.3), "kit-pine-light")
corner.fuse()
leafy(corner)
facets(corner, details=0)
corner.paint()

lf.export(lf.out_path("forest-edge-gap.glb"), {
    "gap": gap.finish(sway=gap_sway),
    "edge": edge.finish(),
    "edge-corner": corner.finish(),
})
