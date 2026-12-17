# The flower she plants: a simple daisy through its growth states, seedling, bud, bloom (in three petal colourways)
# and wilt, each a named mesh in one GLB.
#   pnpm art make flower blender
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

SIZE = lf.STYLE["sizes"]["flower"]
# Modelled about 0.86 units tall in bloom (the size state, fitted to 0.4 cells); every other state is fitted to its
# own modelled height at the same rate, so the four read at true relative size.
BLOOM_TOP = 0.86


def model(name, top):
    return lf.Model(name, cells=SIZE["cells"] * top / BLOOM_TOP, along=SIZE["along"], resolution=0.014)


def stem(m, top, paint="kit-grass-deep", lean=0.0):
    """A soft stem from the ground to top, leaning lean towards +X at the top: overlapping ellipsoids."""
    steps = 4
    for i in range(steps):
        z = top * (i + 0.5) / steps
        m.part(f"stem{i}", (lean * (z / top) ** 2, 0, z), (0.036, 0.036, top / steps * 0.75), paint)


def leaves(m, z, length, paint="kit-grass", droop=0.0):
    """Two round leaves either side of the stem, lifted towards the sky (or, wilting, hanging)."""
    for side in (1, -1):
        m.part(f"leaf_{'l' if side > 0 else 'r'}", (0.0, side * (length * 0.9), z + length * 0.35 * (1 - 2 * droop)),
               (0.05 + length * 0.3, length, 0.03), paint, rotation=lf.tilt((1, 0, 0), side * (28 - 60 * droop)))


def head(m, centre, tilt_deg, petals, centre_paint="bloom-centre", spread=0.17, droop=0.0):
    """A daisy head: a domed centre ringed by eight round petals, its face tilted tilt_deg towards +X."""
    face = lf.tilt((0, 1, 0), tilt_deg)
    cx, cy, cz = centre
    m.part("centre", centre, (0.085, 0.085, 0.06), centre_paint, rotation=face)
    for k in range(8):
        a = math.radians(k * 45 + 22.5)
        # Out along the face, and down by droop as the petals hang.
        local = lf.Vector((math.cos(a) * spread, math.sin(a) * spread, -droop * spread))
        at = face @ local
        petal = face @ lf.tilt((0, 0, 1), k * 45 + 22.5) @ lf.tilt((0, 1, 0), droop * 55)
        m.part(f"petal{k}", (cx + at.x, cy + at.y, cz + at.z - 0.02), (0.115, 0.07, 0.026), petals, rotation=petal)


def rising(part, point):
    """Stem, leaves and petals sway, rising from 0 at the ground to 1 at the top of the bloom."""
    return point.z / BLOOM_TOP


states = {}

# Seedling: two round, fresh leaves on a short stem: just planted, and plainly hers.
seedling = model("seedling", 0.36)
stem(seedling, 0.18)
for side in (1, -1):
    seedling.part(f"leaf_{'l' if side > 0 else 'r'}", (0.0, side * 0.12, 0.25), (0.12, 0.12, 0.035), "kit-olive",
                  rotation=lf.tilt((1, 0, 0), side * 40))
seedling.part("tip", (0.0, 0, 0.24), (0.04, 0.04, 0.05), "kit-grass")
seedling.fuse()
seedling.decimate()
seedling.paint()
states["seedling"] = seedling.finish(sway=rising)

# Bud: a taller stem and its two leaves, a closed green bud on top.
bud = model("bud", 0.76)
stem(bud, 0.62, lean=0.03)
leaves(bud, 0.26, 0.13)
bud.part("bud", (0.03, 0, 0.67), (0.075, 0.075, 0.095), "kit-olive")
bud.part("sepal", (0.03, 0, 0.61), (0.085, 0.085, 0.05), "kit-grass")
bud.fuse()
bud.decimate()
bud.paint()
states["bud"] = bud.finish(sway=rising)

# Bloom, in three petal colourways: the white daisy, pink and violet.
for name, petals in (("bloom", "petal-white"), ("bloom-pink", "petal-pink"), ("bloom-violet", "petal-violet")):
    bloom = model(name, BLOOM_TOP)
    stem(bloom, 0.74, lean=0.04)
    leaves(bloom, 0.26, 0.14)
    head(bloom, (0.05, 0, 0.78), 22, petals)
    bloom.fuse()
    bloom.decimate()
    bloom.paint()
    states[name] = bloom.finish(sway=rising)

# Wilt: the stem bowed over, the head hanging and its petals drooping, faded to the kit's dry dirt and sand.
wilt = model("wilt", 0.66)
for i, (x, z) in enumerate(((0.0, 0.1), (0.01, 0.28), (0.05, 0.45), (0.13, 0.57), (0.23, 0.6))):
    wilt.part(f"stem{i}", (x, 0, z), (0.036, 0.036, 0.11), "ground-dirt",
              rotation=lf.tilt((0, 1, 0), [0, 5, 25, 55, 85][i]))
leaves(wilt, 0.16, 0.12, "ground-dirt", droop=0.6)
head(wilt, (0.32, 0, 0.5), 115, "ground-sand", centre_paint="ground-dirt", spread=0.15, droop=0.5)
wilt.fuse()
wilt.decimate()
wilt.paint()
states["wilt"] = wilt.finish(sway=rising)

lf.export(lf.out_path("flower.glb"), states)
