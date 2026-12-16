# The round tree she plants: a soft, lumpy round canopy of fused blobs on a short, thick trunk, as sapling, young and
# grown. In the spirit of storytree 0.2's banded dome trees, made fresh from named parts (nothing of 0.2's code or kit).
#   pnpm art make round-tree blender
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

CEILING = lf.STYLE["ceilings"]["tree"]


def round_tree(state, height, lumps, trunk):
    """One growth state, modelled in cells about its true height (the library fits it exactly).

    The trunk is short and thick, thickening as it grows; the canopy is one round crown with lumps round its waist and
    on top, the same at every height, so all three states read as one tree.
    """
    s = height / 2.5
    tree = lf.Model(state, cells=height, along="height", resolution=0.04 * s)

    tree.part("roots", (0, 0, 0.05 * s), (1.35 * trunk * s, 1.35 * trunk * s, 0.07 * s), "bark")
    tree.part("trunk", (0, 0, 0.50 * s), (trunk * s, trunk * s, 0.55 * s), "bark")
    tree.part("crown", (0, 0, 1.66 * s), (0.70 * s, 0.70 * s, 0.62 * s), "leaf")
    tree.part("cap", (0.04 * s, 0, 2.08 * s), (0.36 * s, 0.36 * s, 0.32 * s), "leaf-light")
    for i in range(lumps):
        a = math.radians(360 * i / lumps + 20)
        # Lumps round the waist of the crown, deep green; a ring above them, light, where the sun falls.
        tree.part(f"waist_{i}", (0.58 * s * math.cos(a), 0.58 * s * math.sin(a), 1.42 * s), (0.36 * s,) * 3, "leaf-deep")
        b = a + math.pi / lumps
        tree.part(f"top_{i}", (0.40 * s * math.cos(b), 0.40 * s * math.sin(b), 1.95 * s), (0.32 * s,) * 3, "leaf-light")
    tree.fuse()
    tree.fur({}, default=0.012 * s)

    # The style sheet's facets, unless the state would pass the tree ceiling: then larger faces, as big things get.
    area = sum(polygon.area for polygon in tree.skin.data.polygons)
    tree.decimate(facet_area=max(lf.STYLE["facetArea"], area / (CEILING - 30)))

    # The canopy in bands, as 0.2's dome trees: deep green underneath and round the waist, leaf green in the middle,
    # light green on the top where it faces the sky. By height, not nearest lump, so the bands are clean rather than
    # flecked where the fused lumps meet.
    def bands(part, centre, normal):
        if part.paint == "bark":
            return None
        if centre.z < 1.40 * s or normal.z < -0.25:
            return "leaf-deep"
        if centre.z > 1.85 * s and normal.z > 0.3:
            return "leaf-light"
        return "leaf"

    tree.paint(bands)

    canopy_low = 1.0 * s

    # The canopy sways, most at its top; the trunk stands still.
    def canopy(part, point):
        return (point.z - canopy_low) / (2.45 * s - canopy_low) if point.z > canopy_low else 0.0

    return tree.finish(sway=canopy)


# The same tree at three heights; the trunk thickens as it grows, from a slim stem to a stout one.
lf.export(
    lf.out_path("round-tree.glb"),
    {
        "sapling": round_tree("sapling", 0.6, 3, trunk=0.09),
        "young": round_tree("young", 1.4, 4, trunk=0.13),
        "grown": round_tree("grown", 2.5, 5, trunk=0.17),
    },
)
