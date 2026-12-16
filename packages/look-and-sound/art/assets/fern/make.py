# The fern: a low rosette of six broad, soft fronds arching out of one centre, in the look of the pine kit's Fern_01
# to Fern_03, made fresh from named parts (nothing of the kit's files). Broad pointed leaves, never spiky.
#   pnpm art make fern blender
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

SIZE = lf.STYLE["sizes"]["fern"]

# Modelling units about 1 tall; the library fits the fern to 0.45 cells. Each frond leaves the crown at its heading
# and arches along a curve from the crown (BASE high, START out) over its lift to its tip: out by reach, its tip down
# at tip. Three long low fronds and three shorter, more upright ones between them, leaf and leaf-deep.
BASE, START = 0.10, 0.08
FRONDS = [
    # heading, reach, lift, tip, half-width, colour
    (15, 0.78, 0.80, 0.16, 0.17, "leaf"),
    (75, 0.64, 1.06, 0.36, 0.16, "leaf-deep"),
    (135, 0.76, 0.84, 0.18, 0.17, "leaf"),
    (195, 0.64, 1.10, 0.38, 0.16, "leaf-deep"),
    (255, 0.78, 0.78, 0.14, 0.17, "leaf"),
    (315, 0.64, 1.04, 0.34, 0.16, "leaf-deep"),
]
# Each frond is three soft pieces, each spanning its stretch of the curve (0 the crown, 1 the tip): narrow at the
# crown, broadest in the middle, a rounded point at the tip, which is leaf-light.
PIECES = [(0.0, 0.36, 0.8), (0.36, 0.7, 1.0), (0.7, 1.0, 0.7)]
THICK = 0.06


def frond_point(reach, lift, tip, t):
    """Where a frond is at t: (out from the centre, up)."""
    return START + reach * t, (1 - t) ** 2 * BASE + 2 * t * (1 - t) * lift + t * t * tip


fern = lf.Model("default", cells=SIZE["cells"], along=SIZE["along"], resolution=0.024)
fern.part("crown", (0, 0, 0.07), (0.13, 0.13, 0.09), "leaf-deep")
REACH = {"crown": START}
for i, (heading, reach, lift, tip, width, paint) in enumerate(FRONDS):
    a = math.radians(heading)
    for k, (t0, t1, broad) in enumerate(PIECES):
        (o0, z0), (o1, z1) = frond_point(reach, lift, tip, t0), frond_point(reach, lift, tip, t1)
        out, up = (o0 + o1) / 2, (z0 + z1) / 2
        length = math.hypot(o1 - o0, z1 - z0) * 0.6
        pitch = math.degrees(math.atan2(z1 - z0, o1 - o0))
        rotation = lf.tilt((0, 0, 1), heading) @ lf.tilt((0, 1, 0), -pitch)
        name = f"frond{i}_{k}"
        fern.part(name, (out * math.cos(a), out * math.sin(a), up), (length, width * broad, THICK),
                  "leaf-light" if k == 2 else paint, rotation=rotation)
        REACH[name] = START + reach
fern.fuse()
fern.decimate(room=0)
fern.paint()


def to_tips(part, point):
    # The fronds sway more the further out they reach, their tips most; the crown stays put.
    return (math.hypot(point.x, point.y) - 0.1) / (REACH[part.name] - 0.1)


lf.export(lf.out_path("fern.glb"), {"default": fern.finish(sway=to_tips)})
