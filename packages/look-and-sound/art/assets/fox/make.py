# The fox in Blender (increment_6ed071776438, ADR-0045): a slim, gentle fox in quiet russet, cream at its throat, cheeks and
# the tip of its big tail, on dark legs, in seven pieces that meet at joints, so the game moves its head, legs and tail.
# Its cubs are the same fox drawn small.
#   pnpm art make fox blender
# The same parts, sizes and colours as make.sculta. The library fuses one soft skin a model and joins on only plain round
# details, so each other soft shape is fused as a small model of its own here and handed over, as the rabbit's are.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["fox"]
fox = lf.Model("fox", **SIZE)

# Facing +X, standing, in modelling units about 1.5 long; the library fits it to 1.6 cells. The skin is the russet back,
# from the haunches up into the neck.
fox.part("back", (0.040, 0, 0.375), (0.270, 0.118, 0.125), "fox-red")
fox.part("haunch", (-0.150, 0, 0.370), (0.165, 0.128, 0.145), "fox-red")
fox.part("neck", (0.300, 0, 0.465), (0.110, 0.092, 0.125), "fox-red")
fox.fuse()


def soft(owner, name, faces, paint, blobs, turn=None, at=None):
    """Blobs fused into one soft shape of this many faces, turned and moved, joined to a moving part, or (owner None) the body."""
    model = lf.Model(f"{owner or 'body'}{name}", resolution=0.012, **SIZE)
    for k, (centre, radii) in enumerate(blobs):
        model.part(f"{name}{k}", centre, radii, paint)
    model.fuse()
    skin = model.skin
    # Back in the script's own units, then to where the fox's skin was fitted.
    skin.data.transform(model._transform().inverted())
    if turn is not None:
        skin.data.transform(turn.to_matrix().to_4x4())
    if at is not None:
        skin.data.transform(lf.Matrix.Translation(at))
    skin.data.transform(fox._transform())
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")
    (fox.details if owner is None else fox.moving.setdefault(owner, [])).append((skin, paint))


soft(None, "chest", 80, "cream", [((0.290, 0, 0.375), (0.115, 0.088, 0.135))])

# The head, big for its body: a round russet skull over cream cheeks and a short soft muzzle, two tall ears, two lit eyes
# and a dark nose. Given at its own size, and drawn BIG times it, about the neck.
BIG = 1.28


def h(x, y, z):
    return ((x - 0.360) * BIG + 0.350, y * BIG, (z - 0.520) * BIG + 0.510)


def r(*radii):
    return tuple(radius * BIG for radius in radii)


soft("head", "skull", 160, "fox-red", [(h(0.430, 0, 0.600), r(0.135, 0.132, 0.118)), (h(0.540, 0, 0.582), r(0.125, 0.052, 0.045))])
soft("head", "cheeks", 120, "cream", [(h(0.455, 0, 0.548), r(0.110, 0.128, 0.072)), (h(0.570, 0, 0.542), r(0.110, 0.050, 0.038))])
for side in (1, -1):
    lean = lf.tilt((1, 0, 0), -16 * side) @ lf.tilt((0, 1, 0), -10)
    root = h(0.385, 0.078 * side, 0.680)
    soft("head", f"ear{side}", 40, "fox-red", [(r(0, 0, 0.04), r(0.030, 0.052, 0.075)), (r(0, 0, 0.10), r(0.020, 0.028, 0.075))], lean, root)
    soft("head", f"in{side}", 16, "cream", [(r(0.022, 0, 0.065), r(0.014, 0.027, 0.062))], lean, root)
    fox.detail("eye", h(0.530, 0.079 * side, 0.622), r(0.020, 0.016, 0.027), "eye-dark", part="head")
    fox.detail("shine", h(0.541, 0.088 * side, 0.632), r(0.009, 0.008, 0.010), "shine", subdivisions=1, part="head")
fox.detail("nose", h(0.672, 0, 0.576), r(0.022, 0.025, 0.020), "eye-dark", subdivisions=1, part="head")

# A big soft tail, cream at its tip.
soft("tail", "brush", 100, "fox-red", [((-0.340, 0, 0.400), (0.130, 0.055, 0.060)), ((-0.520, 0, 0.375), (0.190, 0.115, 0.118))])
soft("tail", "tip", 60, "cream", [((-0.690, 0, 0.365), (0.115, 0.092, 0.095))])

# Slim legs, russet above and dark below, each with a small paw.
for name, x, side, thigh in (("forel", 0.250, 1, 0.052), ("forer", 0.250, -1, 0.052), ("hindl", -0.180, 1, 0.080), ("hindr", -0.180, -1, 0.080)):
    soft(name, "thigh", 40, "fox-red", [((x, 0.074 * side, 0.290), (thigh, 0.048, 0.120))])
    soft(name, "sock", 48, "bark-dark", [((x + 0.004, 0.076 * side, 0.130), (0.034, 0.034, 0.125)), ((x + 0.026, 0.076 * side, 0.028), (0.052, 0.038, 0.028))])

fox.decimate(room=40)


# The tail's tip gives a little in the air.
def brush(part, point):
    return (-0.45 - point.x) / 0.35


fox.paint()
lf.export(lf.out_path("fox.glb"), {"default": fox.finish(sway=brush)})
