# The forest spirit: the player's own little spirit, the living shadow of a small, curious girl (ADR-0040 D10).
# She is a shadow puppet: drawn outlines, thin as paper, cut into the pieces a girl bends at, so the game can move her
# smoothly through any pose instead of flipping through frames. In her one hue, in flat steps like layers of thin paper,
# the pieces melt into one silhouette with her face, her hair and her arms still to be seen in it.
# Two views: "stand", facing the camera (thin along X), and "side", in profile (thin along Y, facing +X). Each view is
# its body (her bodice) and named moving parts: her head, her long loose hair in two halves (in profile, its nearer and
# further locks), her dress, and upper arms in puffed sleeves, forearms, thighs, shins and bare feet; the side view's
# parts carry the same names ending in "side". Her face, eyes, the lights in them and her mouth are parts of their own, so
# the game can turn them, close her eyes and turn her smile. Nothing rises from her round crown (ADR-0038 D1).
# Every outline is a few named points with a smooth curve through them, or a stroke of the brush: a limb from joint to
# joint, or a lock of hair. The joints the game turns them about are in src/spirit-puppet.ts, held to these outlines
# by a test. What trails behind her (hair, hem) carries sway, 0 where it is tied to 1 at its tip.
#   pnpm art make forest-spirit
import math
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import bmesh  # noqa: E402
import bpy  # noqa: E402
import lf_art as lf  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.geometry import tessellate_polygon  # noqa: E402

SHADOW = "spirit-shadow"
# Half her thickness, in cells: paper.
THIN = 0.006


def smooth(points, steps=3):
    """A closed curve through the points (Catmull-Rom), this many steps from each to the next."""
    out = []
    n = len(points)
    for i in range(n):
        a, b, c, d = (points[(i + k) % n] for k in (-1, 0, 1, 2))
        for s in range(steps):
            t = s / steps
            out.append(tuple(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t**3) for k in (0, 1)))
    return out


def limb(a, ra, b, rb, cap=3):
    """A stroke from joint a to joint b, ra and rb half its width at each, round at both ends."""
    angle = math.atan2(b[1] - a[1], b[0] - a[0])
    ends = [(b, rb, angle - math.pi / 2), (a, ra, angle + math.pi / 2)]
    return [(p[0] + r * math.cos(start + math.pi * k / cap), p[1] + r * math.sin(start + math.pi * k / cap)) for p, r, start in ends for k in range(cap + 1)]


def mirror(points):
    return [(-u, v) for u, v in points]


def oval(u, v, ru, rv, n=8):
    return [(u + ru * math.cos(2 * math.pi * k / n), v + rv * math.sin(2 * math.pi * k / n)) for k in range(n)]


class View:
    """One view, in its own plane: u across it (to the viewer's right), v up, in cells, her sole at 0 and crown at 0.7."""

    def __init__(self, name, side_on, across=0.0):
        self.name, self.side_on, self.across, self.pieces = name, side_on, across, {}

    def piece(self, name, outlines, paint=SHADOW, half=THIN, sway=None, at=0.0):
        """A piece of her: its outlines, half its thickness, and how far toward the viewer it lies."""
        self.pieces.setdefault(name, []).append((outlines, paint, half, sway, at))

    def place(self, u, v, w):
        """A point of the plane, w toward the viewer, in Blender's axes."""
        u += self.across
        return Vector((u, -w, v)) if self.side_on else Vector((w, u, v))

    def solids(self):
        meshes = {}
        for name, drawn in self.pieces.items():
            bm = bmesh.new()
            weight = bm.verts.layers.float.new("_SWAY")
            paints = []
            for outlines, paint, half, sway, at in drawn:
                for outline in outlines:
                    front = [bm.verts.new(self.place(u, v, at + half)) for u, v in outline]
                    back = [bm.verts.new(self.place(u, v, at - half)) for u, v in outline]
                    for ring in (front, back):
                        for vert, (_, v) in zip(ring, outline):
                            vert[weight] = 0.0 if sway is None else max(0.0, min(1.0, (v - sway[0]) / (sway[1] - sway[0])))
                    n = len(outline)
                    faces = []
                    for tri in tessellate_polygon([[Vector((u, v, 0)) for u, v in outline]]):
                        faces += [bm.faces.new([front[i] for i in tri]), bm.faces.new([back[i] for i in tri])]
                    for i in range(n):
                        j = (i + 1) % n
                        faces += [bm.faces.new((front[i], back[i], front[j])), bm.faces.new((front[j], back[i], back[j]))]
                    bmesh.ops.recalc_face_normals(bm, faces=faces)
                    paints += [lf.colour(paint)] * len(faces)
            mesh = bpy.data.meshes.new(f"{self.name}-{name}")
            bm.to_mesh(mesh)
            bm.free()
            layer = mesh.color_attributes.new("Col", "BYTE_COLOR", "CORNER")
            for polygon, rgb in zip(mesh.polygons, paints):
                for loop in polygon.loop_indices:
                    layer.data[loop].color_srgb = (*rgb, 1.0)
            obj = bpy.data.objects.new(mesh.name, mesh)
            bpy.context.scene.collection.objects.link(obj)
            meshes[name] = obj
        points = [v.co for obj in meshes.values() for v in obj.data.vertices]
        low, high = (Vector(f(p[i] for p in points) for i in range(3)) for f in (min, max))
        print("LF_SPIRIT", self.name, "low", tuple(round(c, 4) for c in low), "high", tuple(round(c, 4) for c in high))
        shift = Vector((-(low.x + high.x) / 2, -(low.y + high.y) / 2, -low.z))
        if shift.length > 0.003:
            raise ValueError(f"{self.name} is drawn {tuple(shift)} off its middle or its ground, so its joints would be too")
        for obj in meshes.values():
            obj.data.transform(lf._scale_shift(1.0, shift))
        body = meshes.pop("body")
        return {self.name: body, **{f"{self.name}-{part}": obj for part, obj in meshes.items()}}


# How wide a lock of hair is down its length, against its widest.
LOCK = (0.85, 1.0, 1.0, 0.72, 0.16)


def lock(points, widest):
    """A lock of loose hair down through these points: full at its root and middle, narrowing to a soft tip."""
    n = len(points) - 1
    across = []
    for i, (u, v) in enumerate(points):
        (au, av), (bu, bv) = points[max(0, i - 1)], points[min(n, i + 1)]
        long = math.hypot(bu - au, bv - av)
        half = widest * LOCK[i]
        across.append((half * (bv - av) / long, half * (au - bu) / long))
    one, other = ([(u + k * du, v + k * dv) for (u, v), (du, dv) in zip(points, across)] for k in (1, -1))
    return smooth([*one, *reversed(other)], steps=2)


def arms_and_legs(view, sides, end=""):
    """Her limbs through their joints, short and soft: sides is {"l": joints, "r": joints}."""
    for k, (shoulder, elbow, wrist, hip, knee, ankle, foot, sleeve) in sides.items():
        # A puffed sleeve round the top of her arm goes with it.
        view.piece(f"upperarm{k}{end}", [limb(shoulder, 0.022, elbow, 0.0145), sleeve])
        # Her hand is the round end of her forearm, a little wider than her wrist.
        view.piece(f"forearm{k}{end}", [limb(elbow, 0.0145, wrist, 0.0175)])
        view.piece(f"thigh{k}{end}", [limb(hip, 0.027, knee, 0.0205)])
        view.piece(f"shin{k}{end}", [limb(knee, 0.0205, ankle, 0.0150)])
        view.piece(f"foot{k}{end}", [foot])


def flipped(joints):
    return [(-j[0], j[1]) if isinstance(j, tuple) else mirror(j) for j in joints]


lf.start()

# Facing the camera ---------------------------------------------------------------------------------------------------
front = View("stand", side_on=False)
# A small child's head, more than a third of her, round with her hair, which falls loose from it behind her shoulders.
half_head = [(0.060, 0.691), (0.108, 0.660), (0.134, 0.610), (0.137, 0.555), (0.122, 0.503), (0.088, 0.468), (0.042, 0.450)]
front.piece("head", [smooth([(0, 0.700), *half_head, (0, 0.446), *reversed(mirror(half_head))], steps=2)])
# Her hair, three soft wavy locks to a side, from under the crown to her waist.
locks = [
    lock([(0.104, 0.565), (0.127, 0.488), (0.112, 0.415), (0.136, 0.350), (0.160, 0.312)], 0.030),
    lock([(0.074, 0.555), (0.094, 0.475), (0.080, 0.395), (0.106, 0.325), (0.090, 0.268)], 0.032),
    lock([(0.026, 0.555), (0.034, 0.475), (0.028, 0.395), (0.040, 0.325), (0.028, 0.268)], 0.034),
]
front.piece("hairl", locks, sway=(0.53, 0.27))
front.piece("hairr", [mirror(points) for points in locks], sway=(0.53, 0.27))
# Her face, under a fringe swept to one side.
front.piece("face", [smooth([
    (-0.103, 0.540), (-0.093, 0.496), (-0.060, 0.465), (0, 0.454), (0.060, 0.465), (0.093, 0.496), (0.103, 0.540),
    (0.086, 0.577), (0.040, 0.575), (-0.018, 0.598), (-0.058, 0.578), (-0.088, 0.574),
], steps=2)], paint="petal-violet", half=0.0005, at=THIN + 0.0005)
# Big dark eyes, low on her face and wide apart, a light in each, and a small smile.
for k in (1, -1):
    front.piece("eyes", [oval(k * 0.052, 0.522, 0.0190, 0.0265)], paint="eye-dark", half=0.0005, at=THIN + 0.0015)
    front.piece("shines", [oval(k * 0.052 + 0.007, 0.536, 0.0048, 0.0058, 5)], paint="shine", half=0.0005, at=THIN + 0.0025)
front.piece("mouth", [smooth([(-0.027, 0.496), (0, 0.484), (0.027, 0.496), (0.017, 0.478), (0, 0.471), (-0.017, 0.478)], steps=1)], paint="eye-dark", half=0.0005, at=THIN + 0.0015)
# Her bodice: small round shoulders and no waist yet, hardly any neck.
half_body = [(0.024, 0.475), (0.028, 0.440), (0.050, 0.424), (0.054, 0.390), (0.050, 0.345), (0.052, 0.300)]
front.piece("body", [smooth([*half_body, *reversed(mirror(half_body))], steps=2)])
# Her dress to her knees, swinging out to a hem of soft scallops.
hem = [(0.146, 0.172), (0.128, 0.152), (0.102, 0.160), (0.078, 0.143), (0.052, 0.153), (0.026, 0.139)]
half_skirt = [(0.042, 0.390), (0.060, 0.335), (0.100, 0.250), *hem]
front.piece("skirt", [smooth([*half_skirt, (0, 0.150), *reversed(mirror(half_skirt))], steps=2)], sway=(0.37, 0.145))
left = [(0.050, 0.400), (0.090, 0.328), (0.114, 0.250), (0.034, 0.230), (0.038, 0.120), (0.040, 0.028), smooth([(0.024, 0.030), (0.040, 0.040), (0.056, 0.030), (0.063, 0.013), (0.052, 0.0015), (0.027, 0.0015), (0.018, 0.013)], steps=1), oval(0.063, 0.390, 0.034, 0.031, 7)]
arms_and_legs(front, {"l": left, "r": flipped(left)})

# In profile ----------------------------------------------------------------------------------------------------------
# Drawn about her hips, and set over by 0.0095 so her origin is under the middle of her outline.
side = View("side", side_on=True, across=0.0095)
# A round forehead, a button nose, a small chin, and her hair round behind.
brow_to_chin = [(0.121, 0.604), (0.121, 0.566), (0.131, 0.547), (0.121, 0.529), (0.117, 0.500), (0.096, 0.468)]
side.piece("headside", [smooth([
    (0.004, 0.700), (0.062, 0.689), (0.104, 0.655), *brow_to_chin, (0.052, 0.452), (0.004, 0.456),
    (-0.060, 0.468), (-0.110, 0.510), (-0.132, 0.572), (-0.118, 0.638), (-0.066, 0.685),
], steps=2)])
side.piece("faceside", [smooth([*brow_to_chin, (0.054, 0.456), (0.022, 0.484), (0.014, 0.530), (0.040, 0.566), (0.078, 0.590)], steps=2)], paint="petal-violet", half=THIN + 0.001)
side.piece("eyesside", [oval(0.078, 0.526, 0.0160, 0.0265)], paint="eye-dark", half=THIN + 0.002)
side.piece("shinesside", [oval(0.085, 0.539, 0.0048, 0.0058, 5)], paint="shine", half=THIN + 0.003)
side.piece("mouthside", [smooth([(0.074, 0.492), (0.094, 0.484), (0.112, 0.495), (0.105, 0.475), (0.089, 0.472)], steps=2)], paint="eye-dark", half=THIN + 0.002)
# Her hair down her back, the locks on her further side a little behind.
side.piece("hairlside", [
    lock([(-0.030, 0.555), (-0.056, 0.478), (-0.050, 0.402), (-0.066, 0.342), (-0.054, 0.288)], 0.034),
    lock([(-0.096, 0.565), (-0.118, 0.488), (-0.108, 0.412), (-0.126, 0.345), (-0.150, 0.306)], 0.027),
], sway=(0.53, 0.27))
side.piece("hairrside", [
    lock([(-0.062, 0.560), (-0.088, 0.482), (-0.080, 0.402), (-0.098, 0.330), (-0.088, 0.268)], 0.036),
], sway=(0.53, 0.27))
side.piece("body", [smooth([(0.032, 0.500), (0.032, 0.445), (0.044, 0.410), (0.046, 0.350), (0.048, 0.300), (-0.046, 0.300), (-0.038, 0.350), (-0.044, 0.410), (-0.034, 0.445), (-0.030, 0.500)], steps=2)])
# Her dress flares out behind her.
side.piece("skirtside", [smooth([
    (0.034, 0.390), (0.054, 0.335), (0.084, 0.250), (0.112, 0.170), (0.092, 0.152), (0.066, 0.160), (0.040, 0.143), (0.014, 0.153),
    (-0.014, 0.141), (-0.042, 0.153), (-0.072, 0.145), (-0.100, 0.160), (-0.130, 0.158), (-0.146, 0.182), (-0.100, 0.258), (-0.056, 0.335), (-0.034, 0.390),
], steps=2)], sway=(0.37, 0.145))
foot = smooth([(-0.022, 0.030), (0.010, 0.040), (0.038, 0.026), (0.050, 0.011), (0.040, 0.0018), (-0.018, 0.0018), (-0.026, 0.013)], steps=1)
near = [(0.0, 0.400), (-0.016, 0.324), (0.008, 0.246), (0.0, 0.230), (0.006, 0.120), (0.0, 0.028), foot, oval(-0.002, 0.390, 0.034, 0.031, 7)]
arms_and_legs(side, {"l": near, "r": near}, "side")

lf.export(lf.out_path("forest-spirit.glb"), {**front.solids(), **side.solids()})
