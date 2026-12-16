# The fallen log: a friendly, round log lying in the grass, a soft cylinder of bark with a few darker grooves along
# it, a light cut end with a hint of rings, and a dark hollow at the other end, so it reads as a log at game scale.
# In the look of the pine kit's fallen hollow logs (its Log_01 and Log_02), made fresh from named parts (nothing of
# the kit's files). Nothing sharp: no splinters, no snapped branches; a rabbit could hop on it.
#   pnpm art make log blender
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

# Modelled in cells at about its true size, 1.0 long and lying along x; the library fits it exactly.
RADIUS = 0.14
log = lf.Model("default", **lf.STYLE["sizes"]["log"], resolution=0.012)

# The trunk: five soft lengths along x, overlapping so the side runs straight, a little thicker at the root end (-x),
# the end ones short so each end is blunt, a cut end rather than a point. (Flat stiff discs at the ends, tried, flared
# them into a bone.)
LENGTHS = ((-0.36, 0.12, 1.05), (-0.18, 0.17, 1.03), (0.0, 0.17, 1.0), (0.18, 0.17, 0.98), (0.36, 0.12, 0.97))
for number, (x, half, thick) in enumerate(LENGTHS):
    log.part(f"length-{number}", (x, 0, RADIUS), (half, RADIUS * thick, RADIUS * thick), "bark")
log.fuse()

# Restraint: a little fur so the bark is not a perfect tube, then the family's facets (the ceiling wins).
log.fur(default=0.004)
log.decimate()

# Bark round the sides, with a few dark grooves running straight along it (by angle round the log). Each end is cut
# light: the near end (+x, the end the camera meets) hollow, dark in its middle, the root end with a darker ring a
# little in from its edge.
GROOVES = (0.6, 1.9, 3.3)
END = 0.42


def shade(part, centre, normal):
    across = math.hypot(centre.y, centre.z - RADIUS) / RADIUS
    if centre.x > END and normal.x > 0.5:
        return "bark-dark" if across < 0.55 else "cut-wood"
    if centre.x < -END and normal.x < -0.5:
        return "bark" if 0.45 < across < 0.6 else "cut-wood"
    angle = math.atan2(centre.z - RADIUS, centre.y) % math.tau
    if any(abs((angle - groove + math.pi) % math.tau - math.pi) < 0.2 for groove in GROOVES) and abs(centre.x) < 0.36:
        return "bark-dark"
    return "bark"


log.paint(shade)

# A fallen log does not bend.
lf.export(lf.out_path("log.glb"), {"default": log.finish()})
