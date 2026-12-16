# The pine: a friendly picture-book pine, soft rounded tiers stacked into a cone on a short trunk, as sapling, young
# and grown. In the look of the pine kit's Pine_Leaves on Pine_Trunk and storytree 0.2's tiered conifer with its
# lighter top, made fresh from named parts (nothing of the kit's files or 0.2's code). Never spiky needles.
#   pnpm art make pine blender
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

CEILING = lf.STYLE["ceilings"]["tree"]
GROWN = lf.STYLE["sizes"]["pine"]["cells"]

# The grown pine's tiers, bottom to top, in cells: where each tier's skirt sits, how far it reaches out, and how
# thick it is. Each narrower and a little thinner than the one below, so together they make a cone.
TIERS = [(0.86, 0.54, 0.12), (1.26, 0.44, 0.11), (1.62, 0.35, 0.10), (1.95, 0.25, 0.09)]


def pine(state, height, tiers, trunk):
    """One growth state, modelled in cells about its true height (the library fits it exactly).

    A short trunk on a little flare of roots; on it tiers soft skirts, each a wide flat ring with a rounded shoulder
    above it, the tip a small round point. Smaller states have fewer tiers, the lowest ones, so they read as the same
    tree younger.
    """
    s = height / GROWN
    tree = lf.Model(state, cells=height, along="height", resolution=0.04 * s)

    tree.part("roots", (0, 0, 0.05 * s), (1.25 * trunk * s, 1.25 * trunk * s, 0.06 * s), "bark")
    tree.part("trunk", (0, 0, 0.48 * s), (trunk * s, trunk * s, 0.50 * s), "bark")
    chosen = TIERS[:tiers]
    for i, (z, reach, thick) in enumerate(chosen):
        tree.part(f"skirt_{i}", (0, 0, z * s), (reach * s, reach * s, thick * s), "pine")
        tree.part(f"shoulder_{i}", (0, 0, (z + 0.13) * s), (0.55 * reach * s, 0.55 * reach * s, 0.14 * s), "pine")
    top = chosen[-1][0] + 0.32
    tree.part("tip", (0, 0, top * s), (0.11 * s, 0.11 * s, 0.22 * s), "leaf-deep")
    tree.fuse()
    tree.fur({}, default=0.010 * s)

    # The style sheet's facets, unless the state would pass the tree ceiling: then larger faces, as big things get.
    area = sum(polygon.area for polygon in tree.skin.data.polygons)
    tree.decimate(facet_area=max(lf.STYLE["facetArea"], area / (CEILING - 30)))

    # The tiers deep pine green, lighter on their tops where they face the sky, and the tip all light, as 0.2's
    # conifer; the trunk bark.
    def tops(part, centre, normal):
        if part.paint != "pine":
            return None
        return "leaf-deep" if normal.z > 0.3 else "pine"

    tree.paint(tops)

    low = chosen[0][0] - chosen[0][2]
    high = top + 0.22

    # The tiers sway, more the higher they are; the trunk stands still.
    def tiers_sway(part, point):
        z = point.z / s
        return (z - low) / (high - low) if z > low else 0.0

    return tree.finish(sway=tiers_sway)


# The same pine at three heights, more tiers as it grows; the trunk thickens from a slim stem to a stout one.
lf.export(
    lf.out_path("pine.glb"),
    {
        "sapling": pine("sapling", 0.65, 2, trunk=0.07),
        "young": pine("young", 1.5, 3, trunk=0.10),
        "grown": pine("grown", GROWN, 4, trunk=0.12),
    },
)
