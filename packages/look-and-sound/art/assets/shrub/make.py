# The shrub she plants: a low, round, leafy mound straight from the ground (no trunk), with a few pink blossoms dotted
# on its top, so it reads as hers and not the meadow's bush. Three growth states: sprout, young and grown.
#   pnpm art make shrub blender
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

SIZE = lf.STYLE["sizes"]["shrub"]
BLOSSOM = 20  # a blossom is one icosahedron (subdivisions=1): 20 triangles


def model(name, height):
    """One state, modelled in cells at its true height; the library fits it to exactly that height."""
    return lf.Model(name, cells=height, along=SIZE["along"], resolution=0.03 * height / SIZE["cells"] + 0.004)


def rising(top, most):
    """Leaves sway, rising from still at the ground to most at the top."""
    return lambda part, point: most * max(0.0, point.z) / top


def blossoms(m, at, size):
    """Small flat pink blossoms facing the sky (and a little outwards), dotted on the leaves."""
    for i, (x, y, z) in enumerate(at):
        m.detail(f"blossom_{i}", (x, y, z), (size, size, size * 0.55), "petal-pink", subdivisions=1)


def leafy(m, top, light_from):
    """Deep green underneath and round the foot, leaf green round the middle, light green on the tops of the lumps
    where they face the sky."""

    def bands(part, centre, normal):
        if part.paint == "stem":
            return None
        if centre.z < 0.25 * top or normal.z < -0.3:
            return "leaf-deep"
        if part.name.startswith(("top", "cap")) and centre.z > light_from and centre.z > part.centre[2] and normal.z > 0.6:
            return "leaf-light"
        return "leaf"

    m.paint(bands)


# Sprout: a tiny leafy shoot, 0.2 cells: a short stem and three round leaves lifted round a light green tip.
sprout = model("sprout", 0.2)
sprout.part("stem", (0, 0, 0.06), (0.018, 0.018, 0.07), "stem")
for i in range(3):
    a = 360 * i / 3 + 30
    out = (0.055 * math.cos(math.radians(a)), 0.055 * math.sin(math.radians(a)))
    sprout.part(f"leaf_{i}", (out[0], out[1], 0.12), (0.06, 0.034, 0.012), "leaf",
                rotation=lf.tilt((0, 0, 1), a) @ lf.tilt((0, 1, 0), -32))
sprout.part("tip", (0, 0, 0.165), (0.026, 0.026, 0.035), "leaf-light")
sprout.fuse()
sprout.decimate(room=0)
sprout.paint()
states = {"sprout": sprout.finish(sway=rising(0.2, 1.0))}

# Young: a small round clump, 0.45 cells: a core, four lumps round it and a cap, with one blossom opening on top.
young = model("young", 0.45)
young.part("core", (0, 0, 0.18), (0.21, 0.20, 0.17), "leaf-deep")
for i in range(4):
    a = math.radians(90 * i + 20)
    young.part(f"lump_{i}", (0.16 * math.cos(a), 0.15 * math.sin(a), 0.17), (0.12, 0.12, 0.11), "leaf")
young.part("cap", (0.0, 0, 0.32), (0.14, 0.14, 0.12), "leaf")
young.fuse()
young.fur({}, default=0.004)
young.decimate(room=BLOSSOM)
blossoms(young, [(0.07, 0.02, 0.425)], 0.04)
leafy(young, 0.45, 0.28)
states["young"] = young.finish(sway=rising(0.45, 0.7))

# Grown: the full flowering shrub, 0.8 cells: a broad round mound of lumps from the ground, a ring of six round its
# foot, five above them and a cap, and seven pink blossoms dotted over its top.
grown = model("grown", SIZE["cells"])
grown.part("core", (0, 0, 0.33), (0.36, 0.34, 0.30), "leaf-deep")
for i in range(6):
    a = math.radians(60 * i + 10)
    grown.part(f"foot_{i}", (0.33 * math.cos(a), 0.31 * math.sin(a), 0.18), (0.17, 0.17, 0.15), "leaf-deep")
TOPS = 5
for i in range(TOPS):
    a = math.radians(72 * i + 40)
    grown.part(f"top_{i}", (0.24 * math.cos(a), 0.23 * math.sin(a), 0.46), (0.17, 0.17, 0.15), "leaf", stiffness=3.0)
grown.part("cap", (0.0, 0, 0.62), (0.19, 0.19, 0.17), "leaf", stiffness=3.0)
grown.fuse()
grown.fur({}, default=0.003)
SPOTS = [(0.06, 0.04, 0.785)]
for i in range(TOPS):
    # On each top lump's upper, outer shoulder, a little round from its middle so they do not line up.
    a = math.radians(72 * i + 40 + 14)
    SPOTS.append((0.33 * math.cos(a), 0.31 * math.sin(a), 0.585))
SPOTS.append((-0.12, -0.10, 0.73))
grown.decimate(room=BLOSSOM * len(SPOTS))
blossoms(grown, SPOTS, 0.06)
leafy(grown, 0.8, 0.5)
states["grown"] = grown.finish(sway=rising(0.8, 0.5))

lf.export(lf.out_path("shrub.glb"), states)
