# The rabbit in Blender, remade on the 5.6 models (increment_8d7bf2a35748, ADR-0045): a pale, round rabbit with warm
# brown ears and back, in nine pieces that meet at joints, so the game moves its head, ears, legs and tail by themselves.
#   pnpm art make rabbit blender
# The same parts, sizes and colours as make.sculta. The library fuses one soft skin a model and joins on only plain round
# details, so each soft moving part is fused as a small model of its own here and handed over as a part's shape.
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "blender"))
import lf_art as lf  # noqa: E402

import bpy  # noqa: E402

SIZE = lf.STYLE["sizes"]["rabbit"]
rabbit = lf.Model("rabbit", **SIZE)

# Facing +X, sitting on its haunches, in modelling units about 0.8 long; the library fits it to 0.75 cells. The skin is
# the pale chest and belly; the brown rump behind overlaps it, a shape of its own, so the line between is one clean curve.
rabbit.part("chest", (0.020, 0, 0.175), (0.200, 0.152, 0.145), "cream")
rabbit.part("neck", (0.140, 0, 0.260), (0.110, 0.105, 0.110), "cream")
rabbit.fuse()


def soft(owner, name, faces, paint, blobs, turn=None, at=None):
    """Blobs fused into one soft shape of this many faces, turned and moved, joined to a moving part, or (owner None) the body."""
    model = lf.Model(f"{owner or 'body'}{name}", resolution=0.012, **SIZE)
    for k, (centre, radii) in enumerate(blobs):
        model.part(f"{name}{k}", centre, radii, paint)
    model.fuse()
    skin = model.skin
    # Back in the script's own units, then to where the rabbit's skin was fitted.
    skin.data.transform(model._transform().inverted())
    if turn is not None:
        skin.data.transform(turn.to_matrix().to_4x4())
    if at is not None:
        skin.data.transform(lf.Matrix.Translation(at))
    skin.data.transform(rabbit._transform())
    modifier = skin.modifiers.new("facets", "DECIMATE")
    modifier.ratio = min(1.0, faces / sum(len(polygon.vertices) - 2 for polygon in skin.data.polygons))
    lf.select_only(skin)
    bpy.ops.object.modifier_apply(modifier="facets")
    (rabbit.details if owner is None else rabbit.moving.setdefault(owner, [])).append((skin, paint))


soft(None, "rump", 220, "fawn", [((-0.125, 0, 0.215), (0.212, 0.186, 0.190))])


# The head: a round skull and soft cheeks, and a face of two lit eyes and a nose. Its joint is the neck.
soft("head", "skull", 240, "cream", [((0.215, 0, 0.405), (0.150, 0.140, 0.134)), ((0.300, 0, 0.362), (0.082, 0.096, 0.068))])
for side in (1, -1):
    rabbit.detail("eye", (0.294, 0.114 * side, 0.424), (0.024, 0.019, 0.034), "eye-dark", part="head")
    rabbit.detail("shine", (0.303, 0.128 * side, 0.437), (0.010, 0.009, 0.012), "shine", subdivisions=1, part="head")
rabbit.detail("nose", (0.386, 0, 0.378), (0.018, 0.024, 0.016), "nose-pink", subdivisions=1, part="head")

for side, l_or_r in ((1, "l"), (-1, "r")):
    # A tall leaf-shaped ear, pink inside.
    lean = lf.tilt((1, 0, 0), -13 * side) @ lf.tilt((0, 1, 0), -14)
    root = (0.170, 0.066 * side, 0.490)
    soft(f"ear{l_or_r}", "leaf", 84, "fawn", [((0, 0, 0.10), (0.034, 0.050, 0.110)), ((0, 0, 0.19), (0.028, 0.041, 0.095))], lean, root)
    soft(f"ear{l_or_r}", "pink", 24, "ear-pink", [((0.025, 0, 0.145), (0.016, 0.031, 0.105))], lean, root)
    # A round brown haunch on a long pale foot; and a short front leg with a small paw.
    soft(f"hind{l_or_r}", "haunch", 72, "fawn", [((-0.130, 0.138 * side, 0.130), (0.125, 0.062, 0.115))])
    soft(f"hind{l_or_r}", "foot", 48, "cream", [((-0.040, 0.146 * side, 0.036), (0.120, 0.046, 0.036))])
    soft(f"fore{l_or_r}", "leg", 64, "cream", [((0.155, 0.074 * side, 0.115), (0.046, 0.042, 0.095)), ((0.180, 0.074 * side, 0.034), (0.060, 0.043, 0.034))])

# The tail, a puff held up behind.
soft("tail", "puff", 72, "cream", [((-0.335, 0, 0.270), (0.082, 0.086, 0.086))])

rabbit.decimate(room=100)


# The ears' tips give a little in the air: what stands higher than the head is ear.
def ears(part, point):
    return (point.z - 0.62) / 0.24


rabbit.paint()
lf.export(lf.out_path("rabbit.glb"), {"default": rabbit.finish(sway=ears)})
