# The heron in Blender (increment_57501cd71d2c, ADR-0040 D7, ADR-0045): a tall, calm wading bird, soft blue-grey with darker
# long feathers, a pale S of a neck, a dark plume trailing from its head and a long, round-tipped gold bill. Two states at one
# scale: `stand`, on two long legs with its wings folded, its whole neck turning at the chest to reach the water before its
# feet; and `fly`, its neck tucked, its legs trailing and its broad wings spread, each turning at its shoulder.
#   pnpm art make heron blender
# The same parts, sizes and colours as make.sculta. Each soft piece is fused as a small model of its own here.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["heron"]


def fewer(skin, faces):
    """Decimate a skin to this many faces."""
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")


def cord(*points):
    """Blobs along a smooth curve through points (x, y, z, radius), close enough to fuse into one even, tapering cord."""
    points = [lf.Vector(point) for point in points]
    ends = [2 * points[0] - points[1], *points, 2 * points[-1] - points[-2]]
    blobs = []
    for a, b, c, d in zip(ends, ends[1:], ends[2:], ends[3:]):
        steps = max(1, round((c - b).to_3d().length / 0.028))
        for k in range(steps):
            t = k / steps
            at = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)
            blobs.append((at.to_3d(), (at.w * 0.88,) * 3))
    return blobs + [(points[-1].to_3d(), (points[-1].w * 0.88,) * 3)]


class Heron:
    """One state: the soft blue-grey body, then the soft pieces joined to it or to one of its moving parts."""

    def __init__(self, name, faces, blobs):
        # Facing +X, in modelling units of about a cell.
        self.model = lf.Model(name, resolution=0.018, **SIZE)
        for k, (centre, radii, *turn) in enumerate(blobs):
            self.model.part(f"body{k}", centre, radii, "cloud-shade", rotation=turn[0] if turn else None)
        self.model.fuse()
        fewer(self.model.skin, faces)

    def soft(self, owner, name, faces, paint, blobs, resolution=0.012):
        """Blobs fused into one shape of this many faces, joined to a moving part, or (owner None) the body."""
        piece = lf.Model(f"{self.model.name}-{owner or 'body'}{name}", resolution=resolution, **SIZE)
        for k, (centre, radii, *turn) in enumerate(blobs):
            piece.part(f"{name}{k}", centre, radii, paint, rotation=turn[0] if turn else None)
        piece.fuse()
        skin = piece.skin
        skin.data.transform(piece._transform().inverted())
        fewer(skin, faces)
        skin.data.transform(self.model._transform())
        (self.model.details if owner is None else self.model.moving.setdefault(owner, [])).append((skin, paint))

    def head(self, owner, x, z):
        """Its small pale head at (x, z): two lit eyes, a dark stripe over each running back into the plume, and its bill."""
        self.soft(owner, "skull", 90, "petal-white", [((x, 0, z), (0.092, 0.068, 0.066))])
        self.soft(owner, "bill", 64, "bill-gold", cord((x + 0.05, 0, z - 0.012, 0.040), (x + 0.20, 0, z - 0.028, 0.031), (x + 0.385, 0, z - 0.052, 0.026)))
        self.soft(owner, "plume", 72, "kit-stone-dark", [((x - 0.020, 0, z + 0.046), (0.075, 0.046, 0.030)), *cord((x - 0.07, 0, z + 0.040, 0.032), (x - 0.16, 0, z + 0.000, 0.028), (x - 0.26, 0, z - 0.080, 0.022))])
        for side in (1, -1):
            self.model.detail("eye", (x + 0.042, 0.056 * side, z + 0.012), (0.019, 0.014, 0.021), "eye-dark", part=owner)
            self.model.detail("shine", (x + 0.050, 0.067 * side, z + 0.021), (0.008, 0.006, 0.008), "shine", subdivisions=1, part=owner)

    def finish(self):
        self.model.paint()
        return self.model.finish()


# Standing: its body held up at the breast, sloping back to its tail, its folded wings along its sides.
up = lf.tilt((0, 1, 0), -20)
stand = Heron("stand", 220, [((0, 0, 0.695), (0.265, 0.150, 0.155), up), ((0.130, 0, 0.730), (0.130, 0.115, 0.130))])
for side in (1, -1):
    stand.soft(None, f"wing{side}", 76, "cloud-shade", [((-0.030, 0.112 * side, 0.715), (0.215, 0.060, 0.120), up)])
    stand.soft(None, f"long{side}", 76, "kit-stone", [((-0.170, 0.095 * side, 0.640), (0.230, 0.062, 0.075), lf.tilt((0, 1, 0), -26))])
stand.soft(None, "tail", 50, "kit-stone-dark", [((-0.330, 0, 0.575), (0.140, 0.080, 0.042), lf.tilt((0, 1, 0), -26))])
stand.soft("neck", "s", 210, "petal-white", cord((0.170, 0, 0.670, 0.092), (0.275, 0, 0.790, 0.084), (0.315, 0, 0.920, 0.064), (0.250, 0, 1.040, 0.052), (0.205, 0, 1.150, 0.048), (0.250, 0, 1.270, 0.048), (0.340, 0, 1.340, 0.052)))
stand.head("neck", 0.395, 1.358)
for side, leg in ((1, "legl"), (-1, "legr")):
    y = 0.068 * side
    stand.soft(leg, "thigh", 40, "cloud-shade", [((0.010, y, 0.560), (0.062, 0.050, 0.110))])
    stand.soft(leg, "shank", 56, "earth", cord((0.010, y, 0.490, 0.028), (-0.005, y, 0.285, 0.031), (0.010, y, 0.030, 0.026)))
    stand.soft(leg, "foot", 48, "earth", [((0.055, y, 0.020), (0.092, 0.034, 0.020)), ((0.045, y + 0.028, 0.020), (0.070, 0.030, 0.020), lf.tilt((0, 0, 1), 28)), ((0.045, y - 0.028, 0.020), (0.070, 0.030, 0.020), lf.tilt((0, 0, 1), -28))])
stand_mesh = stand.finish()

# Flying: the same body held level, its neck folded back on itself, its legs trailing behind.
fly = Heron("fly", 200, [((0, 0, 0), (0.265, 0.150, 0.145)), ((0.130, 0, 0.010), (0.130, 0.115, 0.120))])
fly.soft(None, "tail", 56, "kit-stone", [((-0.300, 0, 0.005), (0.170, 0.095, 0.038))])
fly.soft(None, "s", 124, "petal-white", cord((0.190, 0, 0.000, 0.090), (0.330, 0, -0.045, 0.082), (0.405, 0, 0.020, 0.068), (0.330, 0, 0.095, 0.058), (0.345, 0, 0.140, 0.055), (0.440, 0, 0.140, 0.055)))
fly.head(None, 0.500, 0.140)
for side in (1, -1):
    y = 0.045 * side
    fly.soft(None, f"shank{side}", 48, "earth", cord((-0.180, y, -0.055, 0.032), (-0.500, y, -0.045, 0.029), (-0.780, y, -0.040, 0.024)))
    fly.soft(None, f"foot{side}", 36, "earth", [((-0.840, y, -0.040), (0.105, 0.036, 0.018))])
    # A broad wing, pale before and dark behind, rising from its shoulder and levelling out to a round tip.
    wing = "wingl" if side > 0 else "wingr"
    rise, level = lf.tilt((1, 0, 0), 10 * side), lf.tilt((1, 0, 0), -3 * side)
    fly.soft(wing, "blade", 128, "cloud-shade", [((0.065, 0.370 * side, 0.112), (0.165, 0.340, 0.040), rise), ((0.055, 0.690 * side, 0.144), (0.160, 0.390, 0.038), level)], 0.016)
    fly.soft(wing, "edge", 130, "kit-stone-dark", [((-0.070, 0.380 * side, 0.092), (0.195, 0.330, 0.022), rise), ((-0.055, 0.710 * side, 0.125), (0.190, 0.410, 0.021), level)], 0.014)

# Both at the standing heron's scale: the library fits a state to its own size, so fly is given the width that comes to.
meshes = [fly.model.skin, *(shape for shape, _ in fly.model._all_details())]
ys = [vertex.co.y for mesh in meshes for vertex in mesh.data.vertices]
fly.model.cells = (max(ys) - min(ys)) / fly.model.scale * stand.model.scale
fly.model.along = "width"
fly_mesh = fly.finish()
print("LF_HERON stand", stand.model.scale, stand.model.shift, "fly", fly.model.scale, fly.model.shift)

lf.export(lf.out_path("heron.glb"), {"stand": stand_mesh, "fly": fly_mesh})
