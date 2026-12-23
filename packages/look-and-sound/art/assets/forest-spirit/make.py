# The forest spirit: the player's own little spirit, the living shadow of a small girl (ADR-0040 D10).
# She is a shadow puppet: drawn outlines, thin as paper, cut into the pieces a girl bends at, so the game can move her
# smoothly through any pose instead of flipping through frames. In one flat shade the pieces melt into one silhouette.
# Two views: "stand", facing the camera (thin along X), and "side", in profile (thin along Y, facing +X). Each view is
# its body (her bodice) and named moving parts: her head, two low bunches of hair, her skirt, and upper and lower arms,
# thighs, shins and feet; the side view's parts carry the same names ending in "side". Her eyes are parts of their own,
# so the game can light them, turn them and close them. Nothing rises from her round crown (ADR-0038 D1).
# Every outline is a few named points with a smooth curve through them, or a limb: a stroke of the brush from joint to
# joint, thicker where she is. The joints the game turns them about are in src/spirit-puppet.ts, held to these outlines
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


def limb(a, ra, b, rb, cap=4):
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


def arms_and_legs(view, sides, end=""):
    """Her limbs through their joints, thick to thin: sides is {"l": joints, "r": joints}."""
    for k, (shoulder, elbow, wrist, hip, knee, ankle, foot) in sides.items():
        view.piece(f"upperarm{k}{end}", [limb(shoulder, 0.0225, elbow, 0.0115)])
        # Her hand is the round end of her forearm, a little wider than her wrist.
        view.piece(f"forearm{k}{end}", [limb(elbow, 0.0115, wrist, 0.0135)])
        view.piece(f"thigh{k}{end}", [limb(hip, 0.023, knee, 0.016)])
        view.piece(f"shin{k}{end}", [limb(knee, 0.016, ankle, 0.0110)])
        view.piece(f"foot{k}{end}", [foot])


def flipped(joints):
    return [(-j[0], j[1]) if isinstance(j, tuple) else mirror(j) for j in joints]


lf.start()

# Facing the camera ---------------------------------------------------------------------------------------------------
front = View("stand", side_on=False)
# A big round child's head, her hair cut round it to her cheeks, and a small chin.
half_head = [(0.052, 0.691), (0.095, 0.659), (0.116, 0.608), (0.114, 0.556), (0.103, 0.520), (0.080, 0.513), (0.040, 0.487)]
front.piece("head", [smooth([(0, 0.700), *half_head, (0, 0.479), *reversed(mirror(half_head))])])
# A bunch of hair hanging either side, tied low by her cheek: narrow at the tie, full, and flicked out at its tip.
bunch = [(0.100, 0.566), (0.122, 0.556), (0.160, 0.535), (0.181, 0.480), (0.176, 0.425), (0.197, 0.372), (0.150, 0.388), (0.122, 0.435), (0.114, 0.500), (0.108, 0.538)]
for k, points in (("l", bunch), ("r", mirror(bunch))):
    front.piece(f"hair{k}", [smooth(points)], sway=(0.55, 0.38))
# Her bodice: a short neck, small sloping shoulders, a little waist.
half_body = [(0.021, 0.500), (0.022, 0.468), (0.050, 0.449), (0.054, 0.415), (0.043, 0.365), (0.046, 0.320)]
front.piece("body", [smooth([*half_body, *reversed(mirror(half_body))], steps=2)])
# Her skirt, a bell with a wavy hem.
hem = [(0.139, 0.222), (0.112, 0.203), (0.084, 0.214), (0.056, 0.196), (0.028, 0.208)]
half_skirt = [(0.034, 0.398), (0.050, 0.362), (0.096, 0.300), *hem]
front.piece("skirt", [smooth([*half_skirt, (0, 0.193), *reversed(mirror(half_skirt))], steps=2)], sway=(0.38, 0.2))
left = [(0.049, 0.431), (0.094, 0.342), (0.124, 0.244), (0.036, 0.262), (0.041, 0.142), (0.043, 0.028), smooth([(0.033, 0.034), (0.055, 0.034), (0.073, 0.014), (0.060, 0.0015), (0.034, 0.0015), (0.029, 0.014)], steps=2)]
arms_and_legs(front, {"l": left, "r": flipped(left)})
for k in (1, -1):
    front.piece("eyes", [oval(k * 0.043, 0.572, 0.0135, 0.019)], paint="shine", half=0.0005, at=THIN + 0.0005)
    front.piece("pupils", [oval(k * 0.043, 0.570, 0.0065, 0.010, 6)], paint="eye-dark", half=0.0005, at=THIN + 0.0015)

# In profile ----------------------------------------------------------------------------------------------------------
# Drawn about her hips, and set over by 0.012 so her origin is under the middle of her outline.
side = View("side", side_on=True, across=0.012)
# A round forehead, a button nose, a small chin, and her hair round behind to her nape.
side.piece("headside", [smooth([
    (0.006, 0.700), (0.062, 0.686), (0.099, 0.645), (0.106, 0.600), (0.104, 0.578), (0.117, 0.561), (0.106, 0.547), (0.107, 0.530),
    (0.094, 0.497), (0.056, 0.486), (0.024, 0.506), (-0.024, 0.504), (-0.080, 0.522), (-0.108, 0.586), (-0.092, 0.650), (-0.048, 0.690),
], steps=2)])
bunch = [(-0.044, 0.560), (-0.072, 0.566), (-0.112, 0.535), (-0.131, 0.480), (-0.124, 0.425), (-0.141, 0.374), (-0.092, 0.392), (-0.062, 0.440), (-0.052, 0.505)]
for k, along in (("l", 0.0), ("r", 0.014)):
    side.piece(f"hair{k}side", [smooth([(u + along, v) for u, v in bunch])], sway=(0.55, 0.38))
side.piece("body", [smooth([(0.022, 0.530), (0.020, 0.468), (0.036, 0.430), (0.034, 0.380), (0.038, 0.320), (-0.042, 0.320), (-0.030, 0.380), (-0.036, 0.430), (-0.024, 0.462), (-0.018, 0.530)], steps=2)])
side.piece("skirtside", [smooth([
    (0.026, 0.398), (0.040, 0.362), (0.078, 0.300), (0.116, 0.222), (0.092, 0.204), (0.064, 0.214), (0.036, 0.196), (0.008, 0.208),
    (-0.022, 0.194), (-0.050, 0.207), (-0.082, 0.196), (-0.118, 0.215), (-0.084, 0.300), (-0.046, 0.362), (-0.030, 0.398),
], steps=2)], sway=(0.38, 0.2))
foot = smooth([(-0.020, 0.030), (0.010, 0.040), (0.040, 0.022), (0.050, 0.008), (0.040, 0.0018), (-0.018, 0.0018), (-0.024, 0.012)], steps=2)
near = [(0.0, 0.430), (-0.020, 0.334), (0.008, 0.238), (0.0, 0.262), (0.006, 0.142), (0.0, 0.028), foot]
arms_and_legs(side, {"l": near, "r": near}, "side")
side.piece("eyesside", [oval(0.070, 0.578, 0.0105, 0.019)], paint="shine", half=THIN + 0.001)
side.piece("pupilsside", [oval(0.074, 0.576, 0.0055, 0.010, 6)], paint="eye-dark", half=THIN + 0.002)

lf.export(lf.out_path("forest-spirit.glb"), {**front.solids(), **side.solids()})
