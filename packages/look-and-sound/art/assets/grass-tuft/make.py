# The grass tuft: a small clump of a few soft, rounded blades, the most numerous thing in the meadow and what the
# rabbits graze. Three states: lush, grazed (short stubs) and dry (pale and drooping).
#   pnpm art make grass-tuft blender
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

LUSH = lf.STYLE["sizes"]["grass-tuft"]["cells"]

# Modelling units about 1 tall for the lush tuft; the library fits each state to its height in cells. The blades fan
# out from a low mound, each a flat soft ellipsoid leaning out by its lean (degrees) towards its heading.
BLADES = [
    # heading, lean, length, colour
    (0, 12, 0.95, "meadow-3"),
    (60, 34, 0.78, "meadow-1"),
    (120, 26, 0.86, "meadow-3"),
    (180, 36, 0.74, "meadow-1"),
    (240, 24, 0.84, "meadow-3"),
    (300, 32, 0.76, "meadow-1"),
]


def tuft(state, cells, stub=1.0, droop=0.0, blade_paint=None, base_paint="meadow-1"):
    """One state: the blades cut to stub of their length and leaning droop degrees further out."""
    model = lf.Model(state, cells=cells, along="height", resolution=0.03)
    model.part("base", (0, 0, 0.06), (0.22, 0.22, 0.1), base_paint)
    for i, (heading, lean, length, paint) in enumerate(BLADES):
        length *= stub
        lean += droop
        a, b = math.radians(heading), math.radians(lean)
        out = (math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), math.cos(b))
        centre = tuple(0.05 * out[k] * (k < 2) + out[k] * length / 2 for k in range(3))
        rotation = lf.tilt((-math.sin(a), math.cos(a), 0), lean) @ lf.tilt((0, 0, 1), heading + 90)
        model.part(f"blade_{i}", centre, (0.17, 0.07, length * 0.46), blade_paint or paint, rotation=rotation)
    model.fuse()
    model.decimate(facet_area=0.0024)
    model.paint()
    return model, max(length * stub for _, _, length, _ in BLADES)


def sway(height):
    # The tips sway most; the mound stays put.
    return lambda part, point: point.z / height


lush, lush_height = tuft("lush", LUSH)
grazed, grazed_height = tuft("grazed", LUSH * 0.48, stub=0.48, droop=8)
dry, dry_height = tuft("dry", LUSH * 0.75, droop=16, blade_paint="wilt", base_paint="wilt")
lf.export(lf.out_path("grass-tuft.glb"), {
    "lush": lush.finish(sway=sway(lush_height)),
    "grazed": grazed.finish(sway=sway(grazed_height)),
    "dry": dry.finish(sway=sway(dry_height)),
})
