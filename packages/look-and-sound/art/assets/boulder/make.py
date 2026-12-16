# The boulder: one round, friendly stone sitting in the grass, a soft, slightly flattened lump with a few broad
# facets, lighter on top and darker underneath. In the look of the pine kit's smooth boulders (its Rock_01, 02, 03, 08
# and 09), made fresh from named parts (nothing of the kit's files).
#   pnpm art make boulder blender
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

# Modelled in cells at about its true size, 0.5 long; the library fits it exactly.
rock = lf.Model("default", **lf.STYLE["sizes"]["boulder"], resolution=0.012)

# One broad body, a little longer than wide and lower than both, with a shoulder rising off-centre and a low haunch
# to the other side, so it is lopsided like a real stone rather than an egg.
rock.part("body", (0, 0, 0.16), (0.22, 0.17, 0.17), "stone")
rock.part("shoulder", (0.06, 0.03, 0.23), (0.13, 0.12, 0.10), "stone")
rock.part("haunch", (-0.10, -0.04, 0.11), (0.12, 0.11, 0.09), "stone")
rock.fuse()

# Restraint: no fur, so it stays a smooth stone; the decimation gives it its facets. Larger than the family's facets,
# as the kit's boulders have a few broad planes rather than many small ones.
rock.decimate(facet_area=7 * lf.STYLE["facetArea"])


# Lit on top, warm grey round its sides, shadowed underneath: by each face's facing, so the bands are broad and clean.
def shade(part, centre, normal):
    if normal.z > 0.88:
        return "stone-light"
    if normal.z < -0.3:
        return "stone-dark"
    return "stone"


rock.paint(shade)

# A stone does not bend.
lf.export(lf.out_path("boulder.glb"), {"default": rock.finish()})
