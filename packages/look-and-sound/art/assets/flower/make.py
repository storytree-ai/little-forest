# The flower in Blender, remade for the 5.6 art pass (increment_7a33d175d97c, ADR-0045): seedling, bud, and the bloom in
# its three petal colours. Six broad round petals in a shallow cup round a golden middle, on one slim stem that bends at
# two joints: the upper stem ("neck") on the lower, and the head, with the last of the stem, on the neck. So the flower that opened is the one that
# droops: the game bows its neck and hangs its head, and there is no wilted model apart.
#   pnpm art make flower blender
# The same parts, sizes and colours as make.sculta. Each soft piece is fused as a small model of its own here.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["flower"]
# How tall each state stands, in modelling units. The bloom, the size state, is fitted to 0.4 cells and the others at the
# same rate, so they stand at their true sizes to one another.
TOPS = {"seedling": 0.34, "bud": 0.78, "bloom": 0.93}
STEM = 0.034
# How far the face is turned from the sky toward its front (+X), which the game turns toward her.
FACE = 38


def fewer(skin, faces):
    """Decimate a skin to this many faces."""
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")


def stalk(points):
    """Blobs along a line from point to point, close enough to fuse into one even stem."""
    blobs = []
    for a, b in zip(points, points[1:]):
        a, b = lf.Vector(a), lf.Vector(b)
        steps = max(1, round((b - a).length / 0.03))
        blobs += [(a.lerp(b, k / steps), (STEM * 0.88,) * 3, None) for k in range(steps)]
    return blobs + [(lf.Vector(points[-1]), (STEM * 0.88,) * 3, None)]


class Flower:
    """One state: its stem from the ground, then the soft pieces joined to it or to one of its moving parts."""

    def __init__(self, name, stem, faces):
        height = SIZE["cells"] * TOPS[name.split("-")[0]] / TOPS["bloom"]
        # A moving part's name ends in its state's, as in make.sculta, where no two parts may have one name.
        self.own = name.split("-")[-1]
        self.model = lf.Model(name, cells=height, along=SIZE["along"], resolution=0.016)
        for k, (centre, radii, _) in enumerate(stalk(stem)):
            self.model.part(f"stem{k}", centre, radii, "leaf-deep")
        self.model.fuse()
        fewer(self.model.skin, faces)

    def soft(self, owner, name, faces, paint, blobs, turn=None, at=(0, 0, 0)):
        """Blobs fused into one shape of this many faces, turned and moved, joined to a moving part, or (None) the body."""
        piece = lf.Model(f"{self.model.name}-{owner or 'body'}{name}", resolution=0.016, **SIZE)
        for k, (centre, radii, rotation) in enumerate(blobs):
            piece.part(f"{name}{k}", centre, radii, paint, rotation=rotation)
        piece.fuse()
        skin = piece.skin
        skin.data.transform(piece._transform().inverted())
        if turn is not None:
            skin.data.transform(turn.to_matrix().to_4x4())
        skin.data.transform(lf.Matrix.Translation(at))
        fewer(skin, faces)
        skin.data.transform(self.model._transform())
        (self.model.details if owner is None else self.model.moving.setdefault(owner + self.own, [])).append((skin, paint))

    def leaf(self, owner, side, at, radii, lift, paint, faces):
        """A round leaf out to one side from where it meets the stem, lifted toward the sky."""
        self.soft(owner, f"leaf{'l' if side > 0 else 'r'}", faces, paint, [((0, side * radii[1] * 0.92, 0), radii, None)],
                  lf.tilt((1, 0, 0), side * lift), at)

    def finish(self):
        self.model.paint()
        # All of it gives in the wind, more the higher it is; less than the most, so a hung head stays on its bent stem.
        return self.model.finish(sway=lambda part, point: point.z / 1.25)


states = {}

# Seedling: two fresh round leaves held up on a short stem, and the point of the next between them.
seedling = Flower("seedling", [(0, 0, 0.02), (0, 0, 0.20)], 40)
for side in (1, -1):
    seedling.leaf("head", side, (0, 0, 0.20), (0.095, 0.135, 0.034), 34, "spirit-leaf", 56)
seedling.soft("head", "tip", 24, "spirit-leaf", [((0, 0, 0.25), (0.036, 0.036, 0.060), None)])
states["seedling"] = seedling.finish()

# Bud: the grown stem and leaves, and a fat closed bud, its pale petals showing out of their green cup.
bud = Flower("bud", [(0, 0, 0.02), (0, 0, 0.36)], 56)
for side, z in ((1, 0.16), (-1, 0.22)):
    bud.leaf(None, side, (0, 0, z), (0.066, 0.135, 0.032), 34, "leaf-deep", 40)
bud.soft("neck", "stem", 30, "leaf-deep", stalk([(0, 0, 0.35), (0.01, 0, 0.50)]))
bud.soft("head", "stem", 24, "leaf-deep", stalk([(0.01, 0, 0.49), (0.02, 0, 0.62)]))
bud.soft("head", "petals", 64, "petal-white", [((0, 0, 0.085), (0.070, 0.070, 0.095), None)], lf.tilt((0, 1, 0), 14), (0.02, 0, 0.62))
bud.soft("head", "cup", 64, "kit-grass", [((0, 0, 0.035), (0.088, 0.088, 0.066), None)], lf.tilt((0, 1, 0), 14), (0.02, 0, 0.62))
states["bud"] = bud.finish()

# Bloom, in three petal colours: each petal reaches out and a little up, so the head is an open face from above and a
# hanging bell when it droops, the green cup at its back.
for name, petals in (("bloom", "petal-white"), ("bloom-pink", "petal-pink"), ("bloom-violet", "petal-violet")):
    bloom = Flower(name, [(0, 0, 0.02), (0, 0, 0.46)], 44)
    for side, z in ((1, 0.17), (-1, 0.24)):
        bloom.leaf(None, side, (0, 0, z), (0.070, 0.150, 0.032), 34, "leaf-deep", 32)
    bloom.soft("neck", "stem", 26, "leaf-deep", stalk([(0, 0, 0.45), (0.01, 0, 0.60)]))
    bloom.soft("head", "stem", 20, "leaf-deep", stalk([(0.01, 0, 0.59), (0.02, 0, 0.71)]))
    ring = []
    for k in range(6):
        out = lf.tilt((0, 0, 1), k * 60 + 30)
        ring.append((out @ lf.Vector((0.165, 0, 0.092)), (0.130, 0.106, 0.032), out @ lf.tilt((0, 1, 0), -32)))
    ring.append(((0, 0, 0.035), (0.09, 0.09, 0.03), None))
    face, at = lf.tilt((0, 1, 0), FACE), (0.02, 0, 0.71)
    bloom.soft("head", "petals", 176, petals, ring, face, at)
    bloom.soft("head", "middle", 40, "bloom-centre", [((0, 0, 0.070), (0.080, 0.080, 0.050), None)], face, at)
    bloom.soft("head", "cup", 28, "leaf-deep", [((0, 0, 0.010), (0.066, 0.066, 0.042), None)], face, at)
    states[name] = bloom.finish()

lf.export(lf.out_path("flower.glb"), states)
